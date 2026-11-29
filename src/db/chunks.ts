import { db } from './index';

export interface ChunkRecord {
  id?: number;
  docId: string;
  chunkIndex: number;
  markdown: string;
  htmlContent: string;
  updatedAt: Date;
}

/**
 * 청크 배열 일괄 저장 (기존 청크 삭제 후 새로 저장)
 */
export async function saveChunks(
  docId: string,
  chunks: { index: number; markdown: string }[]
): Promise<void> {
  const now = new Date();
  const records: ChunkRecord[] = chunks.map((chunk) => ({
    docId,
    chunkIndex: chunk.index,
    markdown: chunk.markdown,
    htmlContent: '',
    updatedAt: now,
  }));

  await db.transaction('rw', db.chunks, async () => {
    await db.chunks.where('docId').equals(docId).delete();
    await db.chunks.bulkAdd(records);
  });
}

/**
 * Upgrade a legacy source without publishing its page records independently
 * of the metadata. Existing pages may be newer than the loaded source.
 */
export async function paginateLegacyDocument(
  docId: string,
  source: string,
  pages: { index: number; markdown: string }[],
): Promise<boolean> {
  return db.transaction('rw', db.documents, db.chunks, async () => {
    const current = await db.documents.get(docId);
    if (!current || current.kind === 'pdf' || current.content !== source) return false;
    const existing = await db.chunks.where('docId').equals(docId).sortBy('chunkIndex');
    if (existing.length) {
      // An earlier non-atomic attempt may have left identical derived pages.
      // Never replace pages which may contain independently saved edits.
      if (current.isChunked || existing.length !== pages.length ||
          existing.some((page, i) => page.chunkIndex !== pages[i].index || page.markdown !== pages[i].markdown)) return false;
    } else {
      await saveChunks(docId, pages);
    }
    await db.documents.update(docId, {
      isChunked: true,
      chunkCount: pages.length,
      updatedAt: new Date(),
    });
    return true;
  });
}

export interface PaginatedSourceSnapshot {
  readonly source: string | undefined;
  readonly pages: readonly Pick<ChunkRecord, 'id' | 'chunkIndex' | 'markdown'>[];
}

export class PaginatedSourceConflict extends Error {
  constructor() {
    super('저장된 페이지가 변경되었습니다.');
    this.name = 'PaginatedSourceConflict';
  }
}

async function readPages(docId: string): Promise<PaginatedSourceSnapshot['pages']> {
  const rows = await db.chunks.where('docId').equals(docId).sortBy('chunkIndex');
  return rows.map(({ id, chunkIndex, markdown }) => ({ id, chunkIndex, markdown }));
}

function sameSourceSnapshot(expected: PaginatedSourceSnapshot, current: PaginatedSourceSnapshot) {
  return expected.source === current.source && expected.pages.length === current.pages.length &&
    expected.pages.every((page, index) => {
      const saved = current.pages[index];
      return page.id === saved.id && page.chunkIndex === saved.chunkIndex && page.markdown === saved.markdown;
    });
}

/** Replace the source and its derived pages together, never resurrecting a deleted document. */
export async function replacePaginatedSource(
  docId: string,
  source: string,
  pages: { index: number; markdown: string }[],
  expected: PaginatedSourceSnapshot,
): Promise<PaginatedSourceSnapshot> {
  return db.transaction('rw', db.documents, db.chunks, async () => {
    const document = await db.documents.get(docId);
    if (!document?.isChunked || document.kind === 'pdf') {
      throw new PaginatedSourceConflict();
    }
    if (!sameSourceSnapshot(expected, { source: document.content, pages: await readPages(docId) })) {
      throw new PaginatedSourceConflict();
    }
    await saveChunks(docId, pages);
    await db.documents.update(docId, {
      content: source,
      chunkCount: pages.length,
      updatedAt: new Date(),
    });
    return { source, pages: await readPages(docId) };
  });
}

/**
 * 특정 청크 로드
 */
export async function getChunk(
  docId: string,
  chunkIndex: number
): Promise<ChunkRecord | undefined> {
  return db.chunks
    .where('[docId+chunkIndex]')
    .equals([docId, chunkIndex])
    .first();
}

/**
 * 청크 수 조회
 */
export async function getChunkCount(docId: string): Promise<number> {
  return db.chunks.where('docId').equals(docId).count();
}

/**
 * 청크 업데이트
 */
export async function updateChunk(
  docId: string,
  chunkIndex: number,
  markdown: string,
  htmlContent: string
): Promise<void> {
  const record = await db.chunks
    .where('[docId+chunkIndex]')
    .equals([docId, chunkIndex])
    .first();

  if (record && record.id !== undefined) {
    await db.chunks.update(record.id, {
      markdown,
      htmlContent,
      updatedAt: new Date(),
    });
  } else {
    await db.chunks.add({
      docId,
      chunkIndex,
      markdown,
      htmlContent,
      updatedAt: new Date(),
    });
  }
}

export type SavedPageVersion = Pick<ChunkRecord, 'docId' | 'chunkIndex' | 'markdown' | 'htmlContent'> & { id: number };

/** Compare and update the same saved page, never the page now occupying its position. */
export async function savePageVersion(
  expected: SavedPageVersion,
  markdown: string,
  htmlContent: string,
): Promise<SavedPageVersion> {
  return db.transaction('rw', db.documents, db.chunks, async () => {
    const document = await db.documents.get(expected.docId);
    const current = await db.chunks.get(expected.id);
    if (!document?.isChunked || document.kind === 'pdf' || !current ||
      current.docId !== expected.docId || current.chunkIndex !== expected.chunkIndex ||
      current.markdown !== expected.markdown || current.htmlContent !== expected.htmlContent) {
      throw new PaginatedSourceConflict();
    }
    if (markdown !== current.markdown || htmlContent !== current.htmlContent) {
      await db.chunks.update(expected.id, { markdown, htmlContent, updatedAt: new Date() });
    }
    return { ...expected, markdown, htmlContent };
  });
}

export function mergePaginatedSource({ source, pages }: PaginatedSourceSnapshot): string {
  let offset = 0;
  const matchesSource = typeof source === 'string' && pages.length > 0 &&
    pages.every((chunk, index) => {
      if (chunk.chunkIndex !== index || !source.startsWith(chunk.markdown, offset)) return false;
      offset += chunk.markdown.length;
      return true;
    }) && offset === source.length;

  // Splitter output already contains its original boundary whitespace. Only
  // omit extra separators when the saved source proves exact continuity.
  return matchesSource ? source : pages.map((chunk) => chunk.markdown).join('\n');
}

export function getPaginatedSourceSnapshot(docId: string): Promise<PaginatedSourceSnapshot> {
  return db.transaction('r', db.documents, db.chunks, async () => {
    const pages = await readPages(docId);
    const document = await db.documents.get(docId);
    return { source: document?.content, pages };
  });
}

/** 전체 청크 마크다운 병합 (내보내기용) */
export async function getAllChunksMarkdown(docId: string): Promise<string> {
  return mergePaginatedSource(await getPaginatedSourceSnapshot(docId));
}

/**
 * 문서의 모든 청크 삭제
 */
export async function deleteChunks(docId: string): Promise<void> {
  await db.chunks.where('docId').equals(docId).delete();
}
