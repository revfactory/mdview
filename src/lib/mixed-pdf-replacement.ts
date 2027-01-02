import { validateHwpBatch } from './hwp-batch';
import { inspectMixedMarkdownSource, isMixedMarkdownSource, MIXED_MARKDOWN_SOURCE_MAX } from './mixed-markdown-source';

type LocalFile = Pick<File, 'name' | 'size' | 'arrayBuffer'>;

/** Validate before replacing a slot; leave the original files and their byte order alone. */
type ReplaceableSource = 'pdf' | 'spreadsheet';

export async function replaceMixedSource<F extends LocalFile>(
  files: readonly F[], index: number, replacement: F, signal: AbortSignal, source: ReplaceableSource,
): Promise<F[]> {
  signal.throwIfAborted();
  const sourcePattern = source === 'pdf' ? /\.pdf$/i : /\.(?:ods|xlsx)$/i;
  if (!Number.isInteger(index) || !sourcePattern.test(files[index]?.name ?? '') ||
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

export function replaceMixedPdf<F extends LocalFile>(
  files: readonly F[], index: number, replacement: F, signal: AbortSignal,
): Promise<F[]> {
  return replaceMixedSource(files, index, replacement, signal, 'pdf');
}
