import { prepareMarkdownPrint } from '@/lib/markdown-print';

self.onmessage = ({ data }: MessageEvent<string>) => {
  self.postMessage(typeof data === 'string' ? prepareMarkdownPrint(data) : { error: 'invalid' });
};
