/** Keep the browser's object URLs for one published batch, including partial results. */
export function createBatchDownloadUrls<T extends { outputName: string }>(
  items: readonly T[],
  makeBlob: (item: T) => Blob,
) {
  const urls = new Map<string, string>();
  function release() {
    for (const url of urls.values()) URL.revokeObjectURL(url);
    urls.clear();
  }
  try {
    for (const item of items) {
      urls.set(item.outputName, URL.createObjectURL(makeBlob(item)));
    }
  } catch (error) {
    release();
    throw error;
  }
  return { urls, release };
}
