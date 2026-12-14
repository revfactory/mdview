import { markdownToPlainText } from '../lib/markdown-plain-text';

self.onmessage = (event: MessageEvent<unknown>) => {
  if (!event.isTrusted || event.origin !== '' || event.source !== null) return;
  const data = event.data;
  if (!data || typeof data !== 'object' || !('source' in data) || typeof data.source !== 'string'
      || !('keepWebAddresses' in data) || typeof data.keepWebAddresses !== 'boolean') return;
  self.postMessage(markdownToPlainText(data.source, data.keepWebAddresses));
};
