import { DocxLimitError } from '../lib/docx-input';
import { markdownToDocx } from '../lib/markdown-to-docx';

self.onmessage = async ({ data }: MessageEvent<string>) => {
  try {
    const result = await markdownToDocx(data);
    self.postMessage(result, { transfer: [result.bytes] });
  } catch (error) {
    const kind = error instanceof DocxLimitError ? 'limit'
      : error instanceof Error && error.message === 'empty' ? 'empty' : 'failed';
    self.postMessage({ error: kind });
  }
};
