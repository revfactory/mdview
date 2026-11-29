import type { HwpxBatchItem } from './hwpx-batch';

const options = {
  paperSize: 'A4', orientation: 'portrait', marginTop: 20, marginBottom: 20,
  marginLeft: 20, marginRight: 20, fontSize: 10, fontFamily: '맑은 고딕', lineHeight: 1.6,
};

export function generateBatchHwpx(markdown: string, signal?: AbortSignal): Promise<ArrayBuffer> {
  return new Promise((resolve, reject) => {
    signal?.throwIfAborted();
    const worker = new Worker(new URL('../workers/hwp-generator.worker.ts', import.meta.url));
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
    const fail = () => finish(() => reject(new Error('HWPX 변환을 완료하지 못했습니다.')));
    const timer = window.setTimeout(fail, 15_000);
    signal?.addEventListener('abort', abort, { once: true });
    worker.onerror = fail;
    worker.onmessageerror = fail;
    worker.onmessage = ({ data }) => {
      if (data.type === 'complete' && data.buffer instanceof ArrayBuffer) finish(() => resolve(data.buffer));
      else if (data.type !== 'progress') fail();
    };
    try { worker.postMessage({ type: 'generate', markdown, requireContent: true, options }); }
    catch { fail(); }
  });
}

export async function createHwpxBatchZip(items: readonly HwpxBatchItem[]): Promise<Blob> {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const item of items) {
    if (item.outputName !== undefined) zip.file(item.outputName, item.buffer, { createFolders: false });
  }
  return zip.generateAsync({ type: 'blob', compression: 'STORE' });
}
