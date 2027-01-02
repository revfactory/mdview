import { DOCX_MAX_BYTES } from './docx-package';
import { docxFilename } from './docx-input';

export const WORD_HWPX_MIME = 'application/hwp+zip';

export function wordHwpxDetails(file: Pick<File, 'name' | 'size'>) {
  if (!/\.docx$/i.test(file.name)) throw new Error('DOCX_TYPE');
  if (!Number.isSafeInteger(file.size) || file.size < 1 || file.size > DOCX_MAX_BYTES) throw new Error('DOCX_SIZE');
  const stem = docxFilename(file.name.replace(/\.docx$/i, '')).replace(/\.docx$/, '');
  return { hwpx: stem + '.hwpx', markdown: stem + '.md' };
}
