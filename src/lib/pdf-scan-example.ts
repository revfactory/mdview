export const SCAN_EXAMPLE_PATH = '/examples/mdview-ocr-sample.pdf';

export async function loadScanExample(signal: AbortSignal): Promise<File> {
  try {
    const response = await fetch(SCAN_EXAMPLE_PATH, {
      signal, redirect: 'error', credentials: 'omit',
    });
    if (!response.ok || response.headers.get('content-type')?.split(';')[0] !== 'application/pdf') {
      throw new Error('Unexpected practice file');
    }
    const bytes = await response.blob();
    signal.throwIfAborted();
    if (!bytes.size || bytes.size > 128 * 1024) throw new Error('Unexpected practice file size');
    return new File([bytes], 'MDView-스캔-예제.pdf', { type: 'application/pdf' });
  } catch (error) {
    signal.throwIfAborted();
    throw new ScanExampleError(error);
  }
}

export class ScanExampleError extends Error {
  constructor(cause: unknown) {
    super('예제 파일을 불러오지 못했습니다. 다시 시도하거나 내 PDF를 선택해 주세요.', { cause });
  }
}
