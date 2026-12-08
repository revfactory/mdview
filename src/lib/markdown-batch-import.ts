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
  const decoder = new TextDecoder('utf-8', { fatal: true });
  for (const file of files) {
    signal.throwIfAborted();
    let content: string;
    try {
      const bytes = await file.arrayBuffer();
      signal.throwIfAborted();
      content = decoder.decode(bytes);
    } catch {
      signal.throwIfAborted();
      throw new MarkdownBatchError(`파일을 UTF-8로 읽을 수 없습니다: ${file.name}. UTF-8로 저장하거나, 닫고 한 파일씩 가져와 주세요.`);
    }
    if (!content || content.includes('\0')) throw new MarkdownBatchError(`비어 있거나 마크다운 텍스트가 아닌 파일입니다: ${file.name}`);
    entries.push({ name: file.name, title: file.name.replace(MARKDOWN_EXTENSION, '') || '제목 없음', content });
  }
  return entries;
}
