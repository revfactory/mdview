import { prepareMarkdownPrint } from '@/lib/markdown-print';

self.onmessage = (event: MessageEvent<unknown>) => {
  // Accept only native messages from the dedicated Worker's implicit port.
  if (!event.isTrusted || event.origin !== '' || event.source !== null) return;
  const request = event.data;
  if (typeof request === 'string') self.postMessage(prepareMarkdownPrint(request));
  else if (request && typeof request === 'object' && 'mode' in request && request.mode === 'viewer' &&
      'source' in request && typeof request.source === 'string') {
    self.postMessage(prepareMarkdownPrint(request.source, false, false, true));
  } else if (request && typeof request === 'object' && 'hancomReadOnly' in request &&
      request.hancomReadOnly === true && 'source' in request && typeof request.source === 'string') {
    self.postMessage(prepareMarkdownPrint(request.source, true));
  }
};
