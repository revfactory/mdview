import type { HwpWordWorkerResult } from './hwp-word-result';

export function buildHwpWord(markdown: string, signal: AbortSignal, locale: 'ko' | 'en' = 'ko'): Promise<HwpWordWorkerResult> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL('../workers/hwp-to-docx.worker.ts', import.meta.url));
    let settled = false;
    function finish(action: () => void) {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      signal.removeEventListener('abort', abort);
      worker.terminate();
      action();
    }
    const abort = () => finish(() => reject(signal.reason));
    const fail = () => finish(() => resolve({ kind: 'failed' }));
    const timer = window.setTimeout(fail, 25_000);
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = ({ data }: MessageEvent<HwpWordWorkerResult>) => finish(() => resolve(data));
    worker.onerror = fail;
    worker.onmessageerror = fail;
    try { worker.postMessage(locale === 'en' ? { source: markdown, locale } : markdown); } catch { fail(); }
  });
}
