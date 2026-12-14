export class ScanWorkerError extends Error {}
export type OcrLanguage = 'mixed' | 'kor' | 'eng';

type Recognized = { text: string; confidence: number };

export function ocrClient(signal: AbortSignal, language: OcrLanguage = 'mixed') {
  const worker = new Worker('/ocr-v7/relay.mjs?mode=2', { type: 'module' });
  let pending: { onRecognizing?: () => void; resolve(value: Recognized): void; reject(reason: unknown): void } | undefined;
  let disposed = false;
  const close = (reason: unknown = new ScanWorkerError()) => {
    if (disposed) return;
    disposed = true;
    worker.terminate();
    signal.removeEventListener('abort', cancel);
    pending?.reject(reason);
    pending = undefined;
  };
  const cancel = () => close(signal.reason);
  signal.addEventListener('abort', cancel, { once: true });
  worker.onerror = () => close();
  worker.onmessageerror = () => close();
  worker.onmessage = event => {
    // Dedicated Worker: the implicit port is the one opened above.
    if (!event.isTrusted || event.origin !== '' || event.source !== null || !pending) return;
    const result: unknown = event.data;
    if (typeof result === 'object' && result && 'kind' in result && result.kind === 'recognizing') {
      const onRecognizing = pending.onRecognizing;
      pending.onRecognizing = undefined;
      onRecognizing?.();
      return;
    }
    if (typeof result !== 'object' || !result || !('kind' in result)
      || result.kind !== 'result' || !('text' in result) || typeof result.text !== 'string'
      || result.text.length > 150_000 || !('confidence' in result)
      || typeof result.confidence !== 'number' || !Number.isFinite(result.confidence)
      || result.confidence < 0 || result.confidence > 100) {
      close();
      return;
    }
    const resolve = pending.resolve;
    pending = undefined;
    resolve({ text: result.text, confidence: result.confidence });
  };
  return {
    recognize(png: Blob, onRecognizing?: () => void): Promise<Recognized> {
      signal.throwIfAborted();
      if (disposed || pending) throw new ScanWorkerError();
      return new Promise((resolve, reject) => {
        pending = { onRecognizing, resolve, reject };
        try { worker.postMessage({ kind: 'recognize', png, language, ...(onRecognizing ? { reportProgress: true } : {}) }); }
        catch { close(); }
      });
    },
    close,
  };
}

