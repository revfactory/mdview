import { DocxLimitError } from '../lib/docx-input';
import { markdownToDocx } from '../lib/markdown-to-docx';

self.onmessage = async (event: MessageEvent<unknown>) => {
  // A dedicated Worker talks to its creator through its implicit MessagePort,
  // not via Window.postMessage. Native port events have no origin or source.
  // Don't accept synthetic events or an unexpected transport/payload.
  if (!event.isTrusted || event.origin !== '' || event.source !== null) return;
  const request = event.data;
  if (!request || typeof request !== 'object' || !('source' in request) || typeof request.source !== 'string'
      || !('locale' in request) || (request.locale !== 'ko' && request.locale !== 'en')) return;
  try {
    const result = await markdownToDocx(request.source, { proofingLocale: request.locale });
    self.postMessage(result, { transfer: [result.bytes] });
  } catch (error) {
    const kind = error instanceof DocxLimitError ? 'limit'
      : error instanceof Error && error.message === 'empty' ? 'empty' : 'failed';
    self.postMessage({ error: kind });
  }
};
