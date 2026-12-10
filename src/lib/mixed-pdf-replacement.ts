import { validateHwpBatch } from './hwp-batch';
import { inspectMixedMarkdownSource, isMixedMarkdownSource, MIXED_MARKDOWN_SOURCE_MAX } from './mixed-markdown-source';

type LocalFile = Pick<File, 'name' | 'size' | 'arrayBuffer'>;

/** Validate before replacing a slot; leave the original files and their byte order alone. */
export async function replaceMixedPdf<F extends LocalFile>(
  files: readonly F[], index: number, replacement: F, signal: AbortSignal,
): Promise<F[]> {
  signal.throwIfAborted();
  if (!Number.isInteger(index) || !/\.pdf$/i.test(files[index]?.name ?? '') ||
    !isMixedMarkdownSource(replacement.name) || !replacement.size || replacement.size > MIXED_MARKDOWN_SOURCE_MAX) {
    throw new Error('MIXED_REPLACEMENT');
  }
  const next = files.map((file, i) => i === index ? replacement : file);
  validateHwpBatch(next);
  const bytes = await replacement.arrayBuffer();
  signal.throwIfAborted();
  if (bytes.byteLength !== replacement.size || inspectMixedMarkdownSource(new Uint8Array(bytes)) !== 'ready') {
    throw new Error('MIXED_REPLACEMENT');
  }
  return next;
}
