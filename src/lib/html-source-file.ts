export const HTML_SOURCE_MAX_BYTES = 256 * 1024;

export async function readHtmlSourceFile(file: Pick<File, 'name' | 'size' | 'arrayBuffer'>) {
  if (!/\.html?$/i.test(file.name)) throw new Error('HTML_FILE_TYPE');
  if (file.size > HTML_SOURCE_MAX_BYTES) throw new Error('HTML_SOURCE_LIMIT');
  if (file.size === 0) throw new Error('HTML_SOURCE_EMPTY');
  const buffer = await file.arrayBuffer();
  if (buffer.byteLength > HTML_SOURCE_MAX_BYTES) throw new Error('HTML_SOURCE_LIMIT');
  let source: string;
  try {
    source = new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    throw new Error('HTML_FILE_ENCODING');
  }
  if (source.includes('\u0000')) throw new Error('HTML_FILE_ENCODING');
  return source;
}
