const path = '/examples/mdview-image-ocr-sample.png';
const maxBytes = 64 * 1024;

export async function loadImageOcrSample(signal: AbortSignal, fetchImage = fetch): Promise<File> {
  signal.throwIfAborted();
  const response = await fetchImage(path, { signal, mode: 'same-origin', redirect: 'error', credentials: 'omit' });
  signal.throwIfAborted();
  if (!response.ok || response.headers.get('content-type')?.split(';')[0].trim() !== 'image/png') {
    throw new Error('sample response');
  }
  const blob = await response.blob();
  signal.throwIfAborted();
  if (!blob.size || blob.size > maxBytes) throw new Error('sample size');
  return new File([blob], 'mdview-image-ocr-sample.png', { type: 'image/png' });
}
