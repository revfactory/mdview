import { hasLegacyHwpmlHeader, HWPML_PREFIX_BYTES, LegacyHwpmlError, type HwpBatchItem } from './hwp-batch';

export function parseBatchHwpFile(file: File, signal?: AbortSignal) {
  return new Promise<{content: string; warnings: string[]; hasNestedTables: boolean; omittedPictures?: true}>((resolve, reject) => {
    signal?.throwIfAborted();
    const worker = new Worker(new URL('../workers/hwp-parser.worker.ts', import.meta.url));
    let settled = false;
    function finish(action: () => void) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
      worker.terminate();
      action();
    }
    const abort = () => finish(() => reject(signal?.reason));
    const timer = window.setTimeout(() => finish(() => reject(new Error('변환 시간이 초과되었습니다.'))), 25_000);
    signal?.addEventListener('abort', abort, { once: true });
    const failWorker = () => finish(() => reject(new Error('변환을 완료하지 못했습니다.')));
    worker.onerror = failWorker;
    worker.onmessageerror = failWorker;
    worker.onmessage = ({ data }) => {
      if (data.type === 'complete') finish(() => resolve({
        content: data.content || '', warnings: data.warnings || [], hasNestedTables: data.hasNestedTables === true,
        ...(data.omittedPictures === true ? { omittedPictures: true } : {}),
      }));
      if (data.type === 'error') finish(() => reject(new Error('파일을 변환하지 못했습니다.')));
    };
    void file.arrayBuffer().then(buffer => {
      if (!settled) worker.postMessage({ type: 'parse', file: buffer, batchTextOnly: true }, [buffer]);
    }).catch(error => finish(() => reject(error)));
  });
}

// Only the dedicated Markdown batch shows a format-specific recovery message.
export async function parseDedicatedBatchHwpFile(file: File, signal?: AbortSignal) {
  signal?.throwIfAborted();
  if (/\.hwp$/i.test(file.name)) {
    const prefix = await file.slice(0, HWPML_PREFIX_BYTES).arrayBuffer();
    signal?.throwIfAborted();
    if (hasLegacyHwpmlHeader(prefix)) throw new LegacyHwpmlError();
  }
  return parseBatchHwpFile(file, signal);
}

// The mixed picker accepts several formats. Check the container signature
// against its extension before handing it to the HWP/HWPX worker.
export async function parseMixedBatchHwpFile(file: File, signal: AbortSignal) {
  signal.throwIfAborted();
  const header = new Uint8Array(await file.slice(0, 8).arrayBuffer());
  signal.throwIfAborted();
  const signature = /\.hwpx$/i.test(file.name) ? [0x50, 0x4b, 3, 4]
    : [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1];
  if (!signature.every((byte, i) => byte === header[i])) throw new Error('Invalid Hancom document signature');
  return parseBatchHwpFile(file, signal);
}

export async function createHwpBatchZip(results: readonly HwpBatchItem[]): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const result of results) {
    if (result.outputName !== undefined) zip.file(result.outputName, result.markdown, { createFolders: false });
  }
  return zip.generateAsync({ type: 'blob', compression: 'STORE' });
}
