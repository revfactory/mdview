import { decodeImportedText } from './text-import-encoding';

const MARKDOWN_EXTENSION = /\.(?:md|markdown)$/i;

export const MARKDOWN_BATCH_LIMITS = { count: 50, fileBytes: 1024 * 1024, totalBytes: 8 * 1024 * 1024 } as const;

export interface MarkdownBatchEntry {
  readonly name: string;
  readonly title: string;
  readonly content: string;
}

export class MarkdownBatchError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'MarkdownBatchError';
  }
}

export function canSaveConvertedBatch(results: readonly Pick<Blob, 'size'>[]): boolean {
  const { count, fileBytes, totalBytes } = MARKDOWN_BATCH_LIMITS;
  return results.length > 0 && results.length <= count &&
    results.every(file => file.size > 0 && file.size <= fileBytes) &&
    results.reduce((sum, file) => sum + file.size, 0) <= totalBytes;
}

// Read no bytes at the drop target. Repeat these metadata checks before
// parsing, so both the existing picker and the drop path enforce the same limits.
export function validateMarkdownBatchFiles(files: readonly Pick<File, 'name' | 'size'>[]): void {
  const { count, fileBytes, totalBytes } = MARKDOWN_BATCH_LIMITS;
  if (!files.length || files.length > count) throw new MarkdownBatchError('한 번에 파일을 1~50개 선택해 주세요.');
  let total = 0;
  for (const file of files) {
    if (!MARKDOWN_EXTENSION.test(file.name)) throw new MarkdownBatchError('여러 파일을 가져올 때는 .md 또는 .markdown 파일만 지원합니다.');
    if (!file.size) throw new MarkdownBatchError(`내용이 없는 파일이 있습니다: ${file.name}`);
    if (file.size > fileBytes) throw new MarkdownBatchError(`파일 한 개는 1 MB까지 가져올 수 있습니다: ${file.name}`);
    total += file.size;
  }
  if (total > totalBytes) throw new MarkdownBatchError('선택한 파일의 전체 용량은 8 MB까지 가능합니다.');
}

/** Validate the entire selection before exposing anything for saving. */
export async function prepareMarkdownBatch(
  files: readonly File[],
  signal: AbortSignal,
): Promise<MarkdownBatchEntry[]> {
  signal.throwIfAborted();
  validateMarkdownBatchFiles(files);

  const entries: MarkdownBatchEntry[] = [];
  const encoder = new TextEncoder();
  let decodedTotal = 0;
  for (const file of files) {
    signal.throwIfAborted();
    let bytes: ArrayBuffer;
    try {
      bytes = await file.arrayBuffer();
    } catch {
      signal.throwIfAborted();
      throw new MarkdownBatchError(`파일을 읽을 수 없습니다: ${file.name}`);
    }
    signal.throwIfAborted();
    const decoded = decodeImportedText(bytes);
    if (decoded.kind === 'needs-encoding') {
      throw new MarkdownBatchError(`파일을 UTF-8 또는 BOM이 있는 UTF-16으로 읽을 수 없습니다: ${file.name}. UTF-8로 다시 저장해 주세요.`);
    }
    if (decoded.kind !== 'decoded' || !decoded.text) {
      throw new MarkdownBatchError(`비어 있거나 지원되는 마크다운 텍스트가 아닌 파일입니다: ${file.name}`);
    }
    const content = decoded.text;
    // UTF-16 can expand on conversion to UTF-8. Enforce storage limits on the
    // decoded batch as well as the file sizes checked before reading.
    const size = encoder.encode(content).byteLength;
    if (size > MARKDOWN_BATCH_LIMITS.fileBytes) throw new MarkdownBatchError(`읽은 본문이 파일당 1 MB를 넘습니다: ${file.name}`);
    decodedTotal += size;
    if (decodedTotal > MARKDOWN_BATCH_LIMITS.totalBytes) throw new MarkdownBatchError('읽은 본문의 전체 용량은 8 MB까지 가능합니다.');
    entries.push({ name: file.name, title: file.name.replace(MARKDOWN_EXTENSION, '') || '제목 없음', content });
  }
  return entries;
}
