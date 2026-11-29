export const DOCX_MAX_INPUT = 256 * 1024;
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const DOCX_FILE_PATTERN = /\.(md|markdown|txt)$/i;

export class DocxLimitError extends Error {}

export function checkDocxInput(input: string) {
  if (input.length > DOCX_MAX_INPUT || new TextEncoder().encode(input).length > DOCX_MAX_INPUT) {
    throw new DocxLimitError('input-size');
  }
}

export function docxFilename(name?: string) {
  const clean = (name ?? '').replace(DOCX_FILE_PATTERN, '').normalize('NFC')
    .replace(/[\p{C}<>:"/\\|?*]/gu, '_').trim().replace(/^[. ]+|[. ]+$/g, '');
  // Limit bytes as well as glyphs: long Korean names can exceed a 255-byte
  // file-system component even when they are fewer than 100 characters.
  const encoder = new TextEncoder();
  let size = 0;
  let stem = '';
  for (const c of Array.from(clean).slice(0, 100)) {
    size += encoder.encode(c).length;
    if (size > 180) break;
    stem += c;
  }
  stem = stem.replace(/[. ]+$/g, '');
  const safe = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem) ? `_${stem}` : stem;
  return `${safe || 'MDView'}.docx`;
}
