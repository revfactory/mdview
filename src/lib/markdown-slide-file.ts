import { SLIDE_MARKDOWN_MAX_BYTES } from './markdown-slide-limits';
import { decodeImportedText } from './text-import-encoding';

/** Decode one supported local draft without guessing at an unmarked encoding. */
export function readSlideMarkdownBytes(bytes: ArrayBuffer, korean = false): string {
  if (bytes.byteLength > SLIDE_MARKDOWN_MAX_BYTES) throw new Error('SLIDE_MARKDOWN_LIMIT');
  const standard = decodeImportedText(bytes);
  if (standard.kind === 'needs-encoding' && new Uint8Array(bytes).includes(0)) throw new Error('FILE_ENCODING');
  if (standard.kind === 'needs-encoding' && !korean) throw new Error('FILE_LEGACY');
  const decoded = standard.kind === 'needs-encoding' ? decodeImportedText(bytes, true) : standard;
  if (decoded.kind !== 'decoded') throw new Error('FILE_ENCODING');
  if (new TextEncoder().encode(decoded.text).byteLength > SLIDE_MARKDOWN_MAX_BYTES) {
    throw new Error('SLIDE_MARKDOWN_LIMIT');
  }
  if (!decoded.text.trim()) throw new Error('SLIDE_MARKDOWN_EMPTY');
  return decoded.text;
}

/** Keep a valid .pptx suffix and headroom for browser-added download suffixes. */
export function slidePptxFilename(fileName: string): string {
  const suffix = '.pptx';
  const device = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i;
  const cleaned = fileName.normalize('NFC').replace(/\.(?:md|markdown)$/i, '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]/g, '_')
    .trim().replace(/^[. ]+|[. ]+$/g, '');
  const portable = device.test(cleaned) ? '_' + cleaned : cleaned;
  const encoder = new TextEncoder();
  let stem = '', bytes = 0;
  for (const character of portable) {
    bytes += encoder.encode(character).length;
    if (bytes > 240 - suffix.length) break;
    stem += character;
  }
  return (stem.replace(/[. ]+$/g, '') || 'markdown-slides') + suffix;
}
