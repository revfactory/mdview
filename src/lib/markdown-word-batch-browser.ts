import type { ToolLocale } from './locale-paths';
import type { MarkdownWordReply } from './markdown-word-batch';

export function writeBatchMarkdownWord(source: string, signal: AbortSignal, locale: ToolLocale, keepWebLinks = false): Promise<MarkdownWordReply> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL('../workers/markdown-to-docx.worker.ts', import.meta.url));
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
    const fail = () => finish(() => resolve({ error: 'failed' }));
    const timer = window.setTimeout(() => finish(() => resolve({ error: 'timeout' })), 25_000);
    signal.addEventListener('abort', abort, { once: true });
    worker.onmessage = event => {
      if (!event.isTrusted || event.origin !== '' || event.source !== null) return;
      const result = event.data;
      if (result && typeof result === 'object') {
        if (result.bytes instanceof ArrayBuffer && typeof result.hasFallback === 'boolean') {
          finish(() => resolve({ bytes: result.bytes, hasFallback: result.hasFallback }));
          return;
        }
        if (result.error === 'empty' || result.error === 'limit' || result.error === 'failed') {
          finish(() => resolve({ error: result.error }));
          return;
        }
      }
      fail();
    };
    worker.onerror = fail;
    worker.onmessageerror = fail;
    try { worker.postMessage({ source, locale, keepWebLinks }); } catch { fail(); }
  });
}
