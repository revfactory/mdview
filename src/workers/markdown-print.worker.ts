import { prepareMarkdownPrint } from '@/lib/markdown-print';

self.onmessage = (event: MessageEvent<unknown>) => {
  // Accept only native messages from the dedicated Worker's implicit port.
  if (!event.isTrusted || event.origin !== '' || event.source !== null || typeof event.data !== 'string') return;
  self.postMessage(prepareMarkdownPrint(event.data));
};
