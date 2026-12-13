import { markdownToPlainText } from '../lib/markdown-plain-text';

self.onmessage = (event: MessageEvent<unknown>) => {
  if (!event.isTrusted || event.origin !== '' || event.source !== null || typeof event.data !== 'string') return;
  self.postMessage(markdownToPlainText(event.data));
};
