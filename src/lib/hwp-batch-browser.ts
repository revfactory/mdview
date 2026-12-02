import type { HwpBatchItem } from './hwp-batch';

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

export async function createHwpBatchZip(results: readonly HwpBatchItem[]): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const result of results) {
    if (result.outputName !== undefined) zip.file(result.outputName, result.markdown, { createFolders: false });
  }
  return zip.generateAsync({ type: 'blob', compression: 'STORE' });
}
