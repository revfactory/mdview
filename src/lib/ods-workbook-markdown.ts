import type { OdsBook } from './ods-to-markdown';

export const ODS_MIXED_MAX_SHEETS = 10;
const MAX_OUTPUT_BYTES = 1024 * 1024;

function heading(name: string, locale: 'ko' | 'en') {
  const label = name.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim() || (locale === 'en' ? 'Sheet' : '시트');
  return '## ' + label.replace(/[!-/:-@\[-`{-~]/g, char => '&#' + char.charCodeAt(0) + ';');
}

export type OdsWorkbookMarkdown = {
  markdown: string;
  converted: number;
  singleRow: number;
  empty: number;
  unsupported: number;
  warned: number;
};

/** One Markdown result per workbook. Each visible sheet keeps its own heading and table. */
export async function odsWorkbookToMarkdown(
  book: OdsBook, signal: AbortSignal, locale: 'ko' | 'en',
  betweenSheets?: () => Promise<void>,
): Promise<OdsWorkbookMarkdown> {
  signal.throwIfAborted();
  if (book.names.length > ODS_MIXED_MAX_SHEETS) throw new Error('ODS_WORKBOOK_LIMIT');
  const sections: string[] = [];
  const encoder = new TextEncoder();
  let bytes = 0, singleRow = 0, empty = 0, unsupported = 0, warned = 0;

  for (const [index, name] of book.names.entries()) {
    await betweenSheets?.();
    signal.throwIfAborted();
    let output;
    let synthetic = false;
    try {
      try {
        output = book.convert(index, true, locale, signal);
      } catch (error) {
        signal.throwIfAborted();
        if (!(error instanceof Error) || error.message !== 'ODS_HEADER') throw error;
        output = book.convert(index, false, locale, signal);
        synthetic = true;
      }
    } catch (error) {
      signal.throwIfAborted();
      if (error instanceof Error && error.message === 'ODS_EMPTY') empty++;
      else unsupported++;
      continue;
    }
    signal.throwIfAborted();
    const section = heading(name, locale) + '\n\n' + output.markdown.trimEnd() + '\n\n';
    bytes += encoder.encode(section).byteLength;
    if (bytes > MAX_OUTPUT_BYTES) throw new Error('ODS_WORKBOOK_LIMIT');
    sections.push(section);
    if (synthetic) singleRow++;
    if (output.warnings) warned++;
  }
  signal.throwIfAborted();
  if (!sections.length) throw new Error(unsupported ? 'ODS_COMPLEX' : 'ODS_EMPTY');
  return { markdown: sections.join('').trimEnd() + '\n', converted: sections.length, singleRow, empty, unsupported, warned };
}
