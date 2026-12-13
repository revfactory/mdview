import { SLIDE_MARKDOWN_MAX_BYTES } from './markdown-slide-limits';
import { decodeImportedText } from './text-import-encoding';

/** Decode one supported local draft without guessing at an unmarked encoding. */
export function readSlideMarkdownBytes(bytes: ArrayBuffer): string {
  if (bytes.byteLength > SLIDE_MARKDOWN_MAX_BYTES) throw new Error('SLIDE_MARKDOWN_LIMIT');
  const decoded = decodeImportedText(bytes);
  if (decoded.kind !== 'decoded') throw new Error('FILE_ENCODING');
  if (new TextEncoder().encode(decoded.text).byteLength > SLIDE_MARKDOWN_MAX_BYTES) {
    throw new Error('SLIDE_MARKDOWN_LIMIT');
  }
  if (!decoded.text.trim()) throw new Error('SLIDE_MARKDOWN_EMPTY');
  return decoded.text;
}
