import { reserveBatchOutputName } from './hwp-batch';

export const HWPX_BATCH_MAX_FILES = 10;
export const HWPX_BATCH_MAX_FILE_BYTES = 256 * 1024;
export const HWPX_BATCH_MAX_INPUT_BYTES = 1024 * 1024;
export const HWPX_BATCH_MAX_OUTPUT_BYTES = 8 * 1024 * 1024;

const MARKDOWN_EXT = /\.(?:md|markdown)$/i;
// Control characters that are not legal in XML 1.0, excluding tab, LF and CR.
const XML_FORBIDDEN_CONTROLS = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/;

type BatchInput = Pick<File, 'name' | 'size' | 'arrayBuffer'>;
type ErrorCode = 'format' | 'size' | 'empty' | 'encoding' | 'unreadable' | 'output-limit';
export type HwpxBatchItem =
  | { fileName: string; outputName: string; buffer: ArrayBuffer; error?: never }
  | { fileName: string; error: ErrorCode; outputName?: never; buffer?: never };

export function checkHwpxBatch(files: readonly Pick<File, 'size'>[]): 'count' | 'total-size' | undefined {
  if (!files.length || files.length > HWPX_BATCH_MAX_FILES) return 'count';
  let total = 0;
  for (const { size } of files) {
    if (!Number.isSafeInteger(size) || size < 0) return 'total-size';
    total += size;
    if (total > HWPX_BATCH_MAX_INPUT_BYTES) return 'total-size';
  }
}

export async function convertHwpxBatch(
  files: readonly BatchInput[],
  generate: (text: string, signal?: AbortSignal) => Promise<ArrayBuffer>,
  options: { signal?: AbortSignal; onProgress?: (done: number, total: number) => void } = {},
): Promise<HwpxBatchItem[]> {
  const limit = checkHwpxBatch(files);
  if (limit) throw new RangeError(limit);
  const { signal, onProgress } = options;
  const items: HwpxBatchItem[] = [];
  const used = new Set<string>();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let remaining = HWPX_BATCH_MAX_OUTPUT_BYTES;
  for (const file of files) {
    signal?.throwIfAborted();
    const fileName = file.name;
    let item: HwpxBatchItem;
    if (!MARKDOWN_EXT.test(fileName)) item = { fileName, error: 'format' };
    else if (file.size > HWPX_BATCH_MAX_FILE_BYTES) item = { fileName, error: 'size' };
    else {
      try {
        const data = await file.arrayBuffer();
        signal?.throwIfAborted();
        if (data.byteLength !== file.size) throw new Error('unexpected file size');
        let markdown: string | undefined;
        try { markdown = decoder.decode(data); } catch { /* Invalid UTF-8; do not guess an encoding. */ }
        if (markdown === undefined || XML_FORBIDDEN_CONTROLS.test(markdown)) item = { fileName, error: 'encoding' };
        else if (!markdown.trim()) item = { fileName, error: 'empty' };
        else {
          const buffer = await generate(markdown, signal);
          signal?.throwIfAborted();
          if (!buffer.byteLength) item = { fileName, error: 'unreadable' };
          else if (buffer.byteLength > remaining) item = { fileName, error: 'output-limit' };
          else {
            remaining -= buffer.byteLength;
            item = { fileName, outputName: reserveBatchOutputName(fileName, used, true), buffer };
          }
        }
      } catch {
        signal?.throwIfAborted();
        item = { fileName, error: 'unreadable' };
      }
    }
    items.push(item);
    onProgress?.(items.length, files.length);
  }
  signal?.throwIfAborted();
  return items;
}
