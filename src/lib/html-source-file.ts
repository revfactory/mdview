import { decodeImportedText } from './text-import-encoding';

export const HTML_SOURCE_MAX_BYTES = 256 * 1024;

export async function readHtmlSourceFile(file: Pick<File, 'name' | 'size' | 'arrayBuffer'>) {
  if (!/\.html?$/i.test(file.name)) throw new Error('HTML_FILE_TYPE');
  if (file.size > HTML_SOURCE_MAX_BYTES) throw new Error('HTML_SOURCE_LIMIT');
  if (file.size === 0) throw new Error('HTML_SOURCE_EMPTY');
  const buffer = await file.arrayBuffer();
  if (buffer.byteLength > HTML_SOURCE_MAX_BYTES) throw new Error('HTML_SOURCE_LIMIT');
  if (!buffer.byteLength) throw new Error('HTML_SOURCE_EMPTY');
  const decoded = decodeImportedText(buffer);
  if (decoded.kind !== 'decoded') throw new Error('HTML_FILE_ENCODING');
  return decoded.text;
}
