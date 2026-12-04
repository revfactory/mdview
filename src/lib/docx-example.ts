export const DOCX_SAMPLE_URL = '/examples/word-to-markdown-sample.docx';
// The public, synthetic sample is capped while reading, not after buffering.
const SAMPLE_MAX = 64 * 1024;

export async function loadDocxSample(signal: AbortSignal, request: typeof fetch = fetch) {
  signal.throwIfAborted();
  const response = await request(DOCX_SAMPLE_URL, {
    signal, mode: 'same-origin', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
  });
  if (!response.ok || !response.body) throw new Error('Sample Word document is unavailable');
  const reader = response.body.getReader();
  const bytes = new Uint8Array(SAMPLE_MAX);
  let offset = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      if (value.length > bytes.length - offset) throw new Error('Sample Word document exceeds its size limit');
      bytes.set(value, offset);
      offset += value.length;
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (!offset) throw new Error('Sample Word document is empty');
  return new File([bytes.subarray(0, offset)], 'word-to-markdown-sample.docx', { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' });
}
