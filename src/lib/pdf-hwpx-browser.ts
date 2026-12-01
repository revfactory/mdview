import { HWPX_BATCH_MAX_FILE_BYTES, HWPX_BATCH_MAX_OUTPUT_BYTES } from './hwpx-batch';
import type { HwpWordWorkerResult } from './hwp-word-result';

export async function buildPdfHwpx(markdown: string, signal: AbortSignal): Promise<HwpWordWorkerResult> {
  signal.throwIfAborted();
  if (markdown.length > HWPX_BATCH_MAX_FILE_BYTES ||
      new TextEncoder().encode(markdown).length > HWPX_BATCH_MAX_FILE_BYTES) {
    return { kind: 'limit' };
  }
  const { generateBatchHwpx } = await import('./hwpx-batch-browser');
  signal.throwIfAborted();
  const bytes = await generateBatchHwpx(markdown, signal);
  signal.throwIfAborted();
  if (!bytes.byteLength) return { kind: 'failed' };
  if (bytes.byteLength > HWPX_BATCH_MAX_OUTPUT_BYTES) return { kind: 'limit' };
  return { kind: 'ready', bytes, hasFallback: false };
}
