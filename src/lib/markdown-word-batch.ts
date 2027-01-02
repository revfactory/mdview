import { checkDocxInput, DOCX_FILE_PATTERN, DOCX_MAX_INPUT } from './docx-input';
import { decodeImportedText } from './text-import-encoding';
import { reservePortableBatchName } from './hwp-batch';
import type { HwpWordBatchError, LocalDocumentBatchItem } from './hwp-word-batch';

export const MARKDOWN_WORD_BATCH_MAX_FILES = 10;
export const MARKDOWN_WORD_BATCH_MAX_FILE_BYTES = DOCX_MAX_INPUT;
export const MARKDOWN_WORD_BATCH_MAX_INPUT_BYTES = 1024 * 1024;
export const MARKDOWN_WORD_BATCH_MAX_OUTPUT_BYTES = 16 * 1024 * 1024;

type Input = Pick<File, 'name' | 'size' | 'arrayBuffer'>;
type ErrorCode = Exclude<HwpWordBatchError, 'pdf-password' | 'pdf-range' | 'odt-writer-web'>;
export type MarkdownWordBatchItem = LocalDocumentBatchItem<'docx', ErrorCode>;
export type MarkdownWordReply =
  | { bytes: ArrayBuffer; hasFallback: boolean }
  | { error: 'empty' | 'limit' | 'failed' | 'timeout' };

type BatchOptions = {
  signal: AbortSignal;
  write: (markdown: string, signal: AbortSignal) => Promise<MarkdownWordReply>;
  onProgress?: (finished: number, total: number) => void;
};

export function checkMarkdownWordBatch(files: readonly Pick<Input, 'size'>[]): 'count' | 'total-size' | undefined {
  if (!files.length || files.length > MARKDOWN_WORD_BATCH_MAX_FILES) return 'count';
  let bytes = 0;
  for (const file of files) {
    if (!Number.isSafeInteger(file.size) || file.size < 0) return 'total-size';
    bytes += file.size;
    if (bytes > MARKDOWN_WORD_BATCH_MAX_INPUT_BYTES) return 'total-size';
  }
}

/** Serialize reads and writes so several sized documents do not start workers simultaneously. */
export async function convertMarkdownWordBatch(
  files: readonly Input[], { signal, write, onProgress }: BatchOptions,
): Promise<MarkdownWordBatchItem[]> {
  signal.throwIfAborted();
  const invalid = checkMarkdownWordBatch(files);
  if (invalid) throw new RangeError(invalid);
  const results: MarkdownWordBatchItem[] = [];
  const used = new Set<string>();
  let remaining = MARKDOWN_WORD_BATCH_MAX_OUTPUT_BYTES;

  async function convert(file: Input): Promise<MarkdownWordBatchItem> {
    const fail = (error: ErrorCode): MarkdownWordBatchItem => ({ file: file.name, error });
    if (!DOCX_FILE_PATTERN.test(file.name)) return fail('format');
    if (file.size > MARKDOWN_WORD_BATCH_MAX_FILE_BYTES) return fail('size');
    if (!file.size) return fail('empty');

    let markdown: string;
    try {
      const data = await file.arrayBuffer();
      signal.throwIfAborted();
      if (data.byteLength !== file.size) return fail('unreadable');
      const reading = decodeImportedText(data);
      if (reading.kind !== 'decoded') return fail('unreadable');
      markdown = reading.text;
    } catch {
      signal.throwIfAborted();
      return fail('unreadable');
    }
    try {
      checkDocxInput(markdown);
    } catch {
      return fail('size');
    }
    if (!markdown.trim()) return fail('empty');

    let reply: MarkdownWordReply;
    try {
      reply = await write(markdown, signal);
    } catch {
      signal.throwIfAborted();
      return fail('failed');
    }
    signal.throwIfAborted();
    if ('error' in reply) return fail(reply.error);
    if (!reply.bytes.byteLength) return fail('failed');
    if (reply.bytes.byteLength > remaining) return fail('output-limit');

    remaining -= reply.bytes.byteLength;
    return { file: file.name, output: {
      name: reservePortableBatchName(file.name, used, 'md-to-docx'),
      kind: 'docx', bytes: new Uint8Array(reply.bytes), warning: reply.hasFallback,
    } };
  }

  onProgress?.(0, files.length);
  for (const file of files) {
    signal.throwIfAborted();
    const result = await convert(file);
    signal.throwIfAborted();
    results.push(result);
    onProgress?.(results.length, files.length);
  }
  signal.throwIfAborted();
  return results;
}
