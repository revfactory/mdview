import type { PlainTextReply } from './markdown-plain-text';

export function prepareMarkdownText(source: string, keepWebAddresses: boolean, signal: AbortSignal): Promise<PlainTextReply> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const worker = new Worker(new URL('../workers/markdown-plain-text.worker.ts', import.meta.url));
    const stop = () => finish(() => reject(signal.reason));
    const error = () => finish(() => reject(new Error('invalid')));
    const timer = setTimeout(error, 12_000);
    function finish(after: () => void) {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
      worker.terminate();
      after();
    }
    signal.addEventListener('abort', stop, { once: true });
    worker.onmessage = (event: MessageEvent<PlainTextReply>) => {
      if (event.isTrusted && event.origin === '' && event.source === null) finish(() => resolve(event.data));
    };
    worker.onerror = error;
    worker.onmessageerror = error;
    try { worker.postMessage({ source, keepWebAddresses }); } catch { error(); }
  });
}
