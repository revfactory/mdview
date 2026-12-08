import { db } from './index';
import { mergePaginatedSource, type SavedPageVersion } from './chunks';

import { WORKSPACE_EXPORT_MAX_DOCUMENTS } from '@/lib/workspace-export-selection';
export { WORKSPACE_EXPORT_MAX_DOCUMENTS } from '@/lib/workspace-export-selection';
export const WORKSPACE_EXPORT_MAX_BYTES = 32 * 1024 * 1024;
const WORKSPACE_EXPORT_MAX_PAGES = 1_000;
const MAX_MANIFEST_TITLE = 250;
const RESERVED = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i;

export type WorkspaceExportFile = {
  name: string; title: string; kind: 'markdown' | 'pdf'; data: string | Blob;
};
export type WorkspaceExport = { files: WorkspaceExportFile[]; savedAt: string };
export class WorkspaceExportError extends Error {
  constructor(public readonly code: 'empty' | 'count' | 'size' | 'incomplete') {
    super(code);
  }
}

function exportName(title: string, kind: WorkspaceExportFile['kind'], used: Set<string>): string {
  const ext = kind === 'pdf' ? '.pdf' : '.md';
  const clean = title.normalize('NFC').replace(kind === 'pdf' ? /\.pdf$/i : /\.(?:md|markdown)$/i, '')
    .replace(/[<>:"/\\|?*\p{C}]/gu, '_').replace(/^[.\s]+|[.\s]+$/g, '');
  let stem = Array.from(clean).slice(0, 52).join('').replace(/[.\s]+$/g, '') || '문서';
  if (RESERVED.test(stem)) stem = '_' + stem;
  for (let i = 1; ; i++) {
    const suffix = i === 1 ? '' : ' (' + i + ')';
    const name = stem + suffix + ext;
    const key = name.toLowerCase().normalize('NFC');
    if (!used.has(key)) { used.add(key); return name; }
  }
}

/** A single read-only snapshot; fail the archive rather than silently drop an item. */
export function readWorkspaceExport(signal: AbortSignal, selectedIds?: readonly string[]): Promise<WorkspaceExport> {
  signal.throwIfAborted();
  const selected = selectedIds && [...selectedIds];
  return db.transaction('r', db.documents, db.chunks, db.files, async () => {
    const keys = selected ?? await db.documents.limit(WORKSPACE_EXPORT_MAX_DOCUMENTS + 1).primaryKeys();
    signal.throwIfAborted();
    if (!keys.length) throw new WorkspaceExportError('empty');
    if (keys.length > WORKSPACE_EXPORT_MAX_DOCUMENTS) throw new WorkspaceExportError('count');
    if (new Set(keys).size !== keys.length) throw new WorkspaceExportError('incomplete');
    const files: WorkspaceExportFile[] = [];
    let remaining = WORKSPACE_EXPORT_MAX_BYTES;
    const encoder = new TextEncoder();
    const names = new Set<string>();
    const consume = (bytes: number) => {
      remaining -= bytes;
      if (remaining < 0) throw new WorkspaceExportError('size');
    };
    const consumeText = (value: string) => {
      if (value.length > remaining) throw new WorkspaceExportError('size');
      consume(encoder.encode(value).length);
    };
    for (const id of keys) {
      signal.throwIfAborted();
      const doc = await db.documents.get(id);
      if (!doc || typeof doc.title !== 'string') throw new WorkspaceExportError('incomplete');
      const kind = doc.kind ?? 'markdown';
      let data: string | Blob;
      if (kind === 'pdf') {
        const stored = await db.files.get(id);
        if (!(stored?.blob instanceof Blob) || stored.blob.size === 0 || stored.size !== stored.blob.size ||
          (doc.fileSize !== undefined && doc.fileSize !== stored.blob.size)) throw new WorkspaceExportError('incomplete');
        data = stored.blob;
        consume(data.size);
      } else if (kind === 'markdown' && doc.isChunked) {
        const count = doc.chunkCount;
        if (!Number.isSafeInteger(count) || !count || count < 1) throw new WorkspaceExportError('incomplete');
        if (count > WORKSPACE_EXPORT_MAX_PAGES) throw new WorkspaceExportError('size');
        const pageKeys = await db.chunks.where('docId').equals(id).limit(count + 1).primaryKeys();
        if (pageKeys.length !== count) throw new WorkspaceExportError('incomplete');
        const pages = new Array<SavedPageVersion>(count);
        let textUnits = 0;
        for (const key of pageKeys) {
          signal.throwIfAborted();
          const page = await db.chunks.get(key);
          if (!page || page.id === undefined || typeof page.markdown !== 'string' ||
            !Number.isSafeInteger(page.chunkIndex) || page.chunkIndex < 0 || page.chunkIndex >= count ||
            pages[page.chunkIndex]) throw new WorkspaceExportError('incomplete');
          consumeText(page.markdown);
          textUnits += page.markdown.length;
          pages[page.chunkIndex] = { id: page.id, docId: page.docId, chunkIndex: page.chunkIndex, markdown: page.markdown, htmlContent: '' };
        }
        data = mergePaginatedSource({ source: doc.content, pages });
        // Exact stored source needs no added separators, reconstructed pages use LF.
        consume(data.length - textUnits);
      } else if (kind === 'markdown' && typeof doc.content === 'string') {
        data = doc.content;
        consumeText(data);
      } else throw new WorkspaceExportError('incomplete');
      const title = Array.from(doc.title.slice(0, MAX_MANIFEST_TITLE * 2)).slice(0, MAX_MANIFEST_TITLE).join('');
      files.push({ name: exportName(title, kind, names), title, kind, data });
    }
    signal.throwIfAborted();
    return { files, savedAt: new Date().toISOString() };
  });
}
