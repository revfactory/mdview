import { reservePortableBatchName } from './hwp-batch';
import { PRINT_INPUT_MAX } from './markdown-print-input';
import { readMarkdownPrintFile, type PrintLegacyEncoding } from './markdown-print-file';
import type { PlainTextReply } from './markdown-plain-text';

export const TEXT_BATCH_COUNT = 10;
export const TEXT_BATCH_BYTES = 1024 * 1024;
const TEXT_BATCH_OUTPUT_BYTES = 2 * 1024 * 1024;
type Input = Pick<File, 'name' | 'size' | 'arrayBuffer'>;
export type BatchTextError = 'format' | 'size' | 'encoding' | 'empty' | 'invalid' | 'limit' | 'output' | 'failed';
export type BatchTextRow = { fileName: string; error: BatchTextError; canTryLegacy?: true } |
  { fileName: string; outputName: string; bytes: Uint8Array<ArrayBuffer>; warning: boolean };

export function checkTextBatch(files: readonly Pick<Input, 'size'>[]) {
  if (files.length < 1 || files.length > TEXT_BATCH_COUNT) return 'count' as const;
  let total = 0;
  for (const file of files) {
    if (!Number.isSafeInteger(file.size) || file.size < 0 || (total += file.size) > TEXT_BATCH_BYTES) return 'total' as const;
  }
}

export async function convertTextBatch(files: readonly Input[], {
  signal, write, onProgress, encodings,
}: {
  signal: AbortSignal;
  write: (text: string, signal: AbortSignal) => Promise<PlainTextReply>;
  onProgress?: (completed: number, total: number) => void;
  encodings?: ReadonlyMap<number, PrintLegacyEncoding>;
}) {
  signal.throwIfAborted();
  const invalid = checkTextBatch(files);
  if (invalid) throw new RangeError(invalid);
  const names = new Set<string>();
  const rows: BatchTextRow[] = [];
  const encoder = new TextEncoder();
  let remaining = TEXT_BATCH_OUTPUT_BYTES;

  async function convert(file: Input, encoding?: PrintLegacyEncoding): Promise<BatchTextRow> {
    const fail = (error: BatchTextError, canTryLegacy?: true): BatchTextRow =>
      ({ fileName: file.name, error, ...(canTryLegacy ? { canTryLegacy } : {}) });
    if (!/\.(?:md|markdown)$/i.test(file.name)) return fail('format');
    if (file.size > PRINT_INPUT_MAX) return fail('size');
    if (!file.size) return fail('empty');
    try {
      const input = await file.arrayBuffer();
      signal.throwIfAborted();
      if (input.byteLength !== file.size) return fail('failed');
      const decoded = readMarkdownPrintFile(input, encoding);
      if ('error' in decoded) return fail(decoded.error === 'limit' ? 'size' : decoded.error, decoded.canTryLegacy);
      const result = await write(decoded.text, signal);
      signal.throwIfAborted();
      if ('error' in result) return fail(result.error);
      if (result.text.length > remaining) return fail('output');
      const bytes = encoder.encode(result.text);
      if (bytes.byteLength > remaining) return fail('output');
      if (!bytes.byteLength) return fail('empty');
      remaining -= bytes.byteLength;
      return { fileName: file.name, outputName: reservePortableBatchName(file.name, names, 'md-to-txt'), bytes, warning: result.hasFallback };
    } catch {
      signal.throwIfAborted();
      return fail('failed');
    }
  }
  onProgress?.(0, files.length);
  for (const [index, file] of files.entries()) {
    signal.throwIfAborted();
    rows.push(await convert(file, encodings?.get(index)));
    signal.throwIfAborted();
    onProgress?.(rows.length, files.length);
  }
  return rows;
}
