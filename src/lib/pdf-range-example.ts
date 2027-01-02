export const PDF_RANGE_SAMPLE_URL = '/examples/pdf-selected-pages-sample.pdf';
export const PDF_RANGE_SAMPLE = { start: 2, end: 2 } as const;
// The public, synthetic sample is capped while reading, not after buffering.
const SAMPLE_MAX = 8 * 1024;

export async function loadPdfRangeSample(signal: AbortSignal, request: typeof fetch = fetch) {
  signal.throwIfAborted();
  const response = await request(PDF_RANGE_SAMPLE_URL, {
    signal, mode: 'same-origin', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
  });
  if (!response.ok || !response.body) throw new Error('Sample PDF is unavailable');
  const reader = response.body.getReader();
  const bytes = new Uint8Array(SAMPLE_MAX);
  let offset = 0;
  try {
    while (true) {
      signal.throwIfAborted();
      const { value, done } = await reader.read();
      signal.throwIfAborted();
      if (done) break;
      if (value.length > bytes.length - offset) throw new Error('Sample PDF exceeds its size limit');
      bytes.set(value, offset);
      offset += value.length;
    }
  } catch (error) {
    void reader.cancel().catch(() => {});
    throw error;
  } finally {
    reader.releaseLock();
  }
  if (!offset) throw new Error('Sample PDF is empty');
  return new File([bytes.subarray(0, offset)], 'mdview-pdf-range-sample.pdf', { type: 'application/pdf' });
}
