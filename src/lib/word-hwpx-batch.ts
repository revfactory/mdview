import { DOCX_MAX_BYTES } from './docx-package';
import { reservePortableBatchName, validateHwpBatch } from './hwp-batch';
import { HWP_WORD_BATCH_OUTPUT_MAX, type LocalDocumentBatchItem, type HwpWordBatchError } from './hwp-word-batch';
import type { WordHwpxResult } from './word-to-hwpx';

type Input = Pick<File, 'name' | 'size'>;
type Options<F extends Input> = {
  convert: (file: F, signal: AbortSignal) => Promise<WordHwpxResult>;
  signal: AbortSignal;
  onProgress?: (complete: number, total: number) => void;
};

export async function convertWordHwpxBatch<F extends Input>(
  files: readonly F[], { convert, signal, onProgress }: Options<F>,
): Promise<LocalDocumentBatchItem<'hwpx'>[]> {
  signal.throwIfAborted();
  validateHwpBatch(files);
  const items: LocalDocumentBatchItem<'hwpx'>[] = [];
  const names = new Set<string>();
  const encoder = new TextEncoder();
  let remaining = HWP_WORD_BATCH_OUTPUT_MAX;

  async function one(file: F): Promise<LocalDocumentBatchItem<'hwpx'>> {
    const fail = (error: HwpWordBatchError) => ({ file: file.name, error });
    if (!/\.docx$/i.test(file.name)) return fail('format');
    if (!file.size || file.size > DOCX_MAX_BYTES) return fail('size');
    let result: WordHwpxResult;
    try {
      result = await convert(file, signal);
    } catch (e) {
      signal.throwIfAborted();
      const code = e instanceof Error ? e.message : '';
      return fail(code === 'DOCX_EMPTY' ? 'empty' : code === 'DOCX_SIZE' || code === 'HWPX_SIZE' ? 'limit' : 'unreadable');
    }
    signal.throwIfAborted();
    const kind = result.kind;
    if (kind === 'markdown' && result.markdown.length > remaining) return fail('output-limit');
    const bytes = kind === 'hwpx' ? new Uint8Array(result.bytes) : encoder.encode(result.markdown);
    if (!bytes.length) return fail('failed');
    if (bytes.length > remaining) return fail('output-limit');
    remaining -= bytes.length;
    const name = reservePortableBatchName(file.name, names, kind === 'hwpx' ? 'docx-to-hwpx' : 'docx-to-md');
    return { file: file.name, output: { name, kind, bytes, warning: kind === 'hwpx' && result.hasFormattingLimits } };
  }

  onProgress?.(0, files.length);
  for (const file of files) {
    signal.throwIfAborted();
    const item = await one(file);
    signal.throwIfAborted();
    items.push(item);
    onProgress?.(items.length, files.length);
  }
  signal.throwIfAborted();
  return items;
}
