const koreanAssets = [
  { url: '/examples/mdview-meeting-sample.hwpx', name: '예제-한글.hwpx', size: 3641, type: 'application/hwp+zip' },
  { url: '/examples/pdf-to-markdown-sample.pdf', name: '예제-PDF.pdf', size: 2635, type: 'application/pdf' },
] as const;
const englishAssets = [
  { url: '/examples/mdview-atlas-meeting-en.hwpx', name: 'sample-hancom.hwpx', size: 3586, type: 'application/hwp+zip' },
  { url: '/examples/pdf-selected-pages-sample.pdf', name: 'sample-text.pdf', size: 2204, type: 'application/pdf' },
] as const;

/** Only fetch these two public synthetic assets, and only after an explicit click. */
export async function loadMixedMarkdownSamples(signal: AbortSignal, request: typeof fetch = fetch, locale: 'ko' | 'en' = 'ko'): Promise<File[]> {
  return loadPublicSamples(locale === 'en' ? englishAssets : koreanAssets, signal, request);
}

/** The Word example needs only the same public English HWPX, not the PDF. */
export async function loadHancomWordSample(signal: AbortSignal, request: typeof fetch = fetch): Promise<File[]> {
  return loadPublicSamples([englishAssets[0]], signal, request);
}

/** One public HWPX for the viewer, in the current language. */
export async function loadHancomViewerSample(signal: AbortSignal, locale: 'ko' | 'en', request: typeof fetch = fetch): Promise<File> {
  const [file] = await loadPublicSamples([locale === 'en' ? englishAssets[0] : koreanAssets[0]], signal, request);
  return file;
}

/** The Hancom batch demo uses two public HWPX files, never the PDFs. */
export function loadHancomMarkdownBatchSample(signal: AbortSignal, locale: 'ko' | 'en', request: typeof fetch = fetch) {
  const pair = locale === 'en' ? [englishAssets[0], koreanAssets[0]] : [koreanAssets[0], englishAssets[0]];
  return loadPublicSamples(pair, signal, request);
}

async function loadPublicSamples(
  assets: readonly { url: string; name: string; size: number; type: string }[],
  signal: AbortSignal,
  request: typeof fetch,
): Promise<File[]> {
  const files: File[] = [];
  for (const asset of assets) {
    signal.throwIfAborted();
    const response = await request(asset.url, {
      signal, mode: 'same-origin', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer',
    });
    if (!response.ok || !response.body) throw new Error('Example file not available');
    const reader = response.body.getReader();
    const bytes = new Uint8Array(asset.size);
    let offset = 0;
    try {
      while (true) {
        signal.throwIfAborted();
        const { value, done } = await reader.read();
        signal.throwIfAborted();
        if (done) break;
        if (offset + value.byteLength > asset.size) throw new Error('Unexpected example file size');
        bytes.set(value, offset);
        offset += value.byteLength;
      }
    } catch (error) {
      void reader.cancel().catch(() => {});
      throw error;
    } finally {
      reader.releaseLock();
    }
    if (offset !== asset.size) throw new Error('Unexpected example file size');
    files.push(new File([bytes], asset.name, { type: asset.type }));
  }
  return files;
}
