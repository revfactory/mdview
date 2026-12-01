import { reservePortableBatchName, validateHwpBatch } from './hwp-batch';
import { HWP_WORD_BATCH_OUTPUT_MAX, type HwpWordBatchError, type LocalDocumentBatchItem } from './hwp-word-batch';
import { describeDirectPdfFailure, PDF_DIRECT_MAX_BYTES } from './pdf-direct';
import { pdfCoverageNotice, type PdfMarkdownResult } from './pdf-to-markdown';
import type { HwpWordWorkerResult } from './hwp-word-result';

const FILE_DEADLINE_MS = 30_000;
type Input = Pick<File, 'name' | 'size'>;
type Item = LocalDocumentBatchItem<'hwpx'>;
type Options<F extends Input> = {
  read: (file: F, signal: AbortSignal) => Promise<PdfMarkdownResult>;
  write: (markdown: string, signal: AbortSignal) => Promise<HwpWordWorkerResult>;
  signal: AbortSignal;
  onProgress?: (complete: number, total: number) => void;
};

export async function convertPdfHwpxBatch<F extends Input>(
  files: readonly F[], { read, write, signal, onProgress }: Options<F>,
): Promise<Item[]> {
  signal.throwIfAborted();
  validateHwpBatch(files);
  const items: Item[] = [];
  const names = new Set<string>();
  const encoder = new TextEncoder();
  let remaining = HWP_WORD_BATCH_OUTPUT_MAX;

  async function convertFile(file: F): Promise<Item> {
    const fail = (error: HwpWordBatchError): Item => ({ file: file.name, error });
    if (!/\.pdf$/i.test(file.name)) return fail('format');
    if (!file.size || file.size > PDF_DIRECT_MAX_BYTES) return fail('size');
    const controller = new AbortController();
    const stop = () => controller.abort(signal.reason);
    signal.addEventListener('abort', stop, { once: true });
    const deadline = setTimeout(() => controller.abort(), FILE_DEADLINE_MS);
    try {
      let parsed: PdfMarkdownResult;
      try {
        parsed = await read(file, controller.signal);
        controller.signal.throwIfAborted();
      } catch (reason) {
        signal.throwIfAborted();
        return fail(controller.signal.aborted ? 'timeout' :
          describeDirectPdfFailure(reason).kind === 'no-text' ? 'no-text' : 'unreadable');
      }
      if (!parsed.markdown.trim()) return fail('no-text');
      const partial = !!pdfCoverageNotice(parsed);
      let built: HwpWordWorkerResult = { kind: 'failed' };
      if (!partial) {
        try { built = await write(parsed.markdown, controller.signal); }
        catch { signal.throwIfAborted(); }
      }
      signal.throwIfAborted();
      const nativeBytes = !controller.signal.aborted && built.kind === 'ready' && !built.hasFallback && built.bytes.byteLength
        ? built.bytes : undefined;
      if (!nativeBytes && parsed.markdown.length > remaining) return fail('output-limit');
      const bytes = nativeBytes ? new Uint8Array(nativeBytes) : encoder.encode(parsed.markdown);
      if (bytes.length > remaining) return fail('output-limit');
      remaining -= bytes.length;
      const name = reservePortableBatchName(file.name, names,
        nativeBytes ? 'pdf-to-hwpx' : partial ? 'pdf-to-partial-md' : 'pdf-to-md');
      return { file: file.name, output: { name, kind: nativeBytes ? 'hwpx' : 'markdown', bytes, warning: partial } };
    } finally {
      clearTimeout(deadline);
      signal.removeEventListener('abort', stop);
    }
  }

  onProgress?.(0, files.length);
  for (const file of files) {
    signal.throwIfAborted();
    const item = await convertFile(file);
    signal.throwIfAborted();
    items.push(item);
    onProgress?.(items.length, files.length);
  }
  signal.throwIfAborted();
  return items;
}
