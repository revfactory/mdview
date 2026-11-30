import { DelimitedTableError, delimitedToMarkdown } from './delimited-to-markdown';
import type { XlsxWorkbook } from './xlsx-to-markdown';

export const XLSX_ALL_SHEET_LIMIT = 12;
const outputLimit = 1024 * 1024;

export class XlsxSheetConversionError extends Error {
  constructor(readonly position: number, cause: unknown) {
    super('XLSX_SHEET', { cause });
  }
}

function heading(name: string) {
  // Render worksheet titles as literal text, not HTML, links or Markdown.
  const plain = name.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim() || '시트';
  return '## ' + plain.replace(/[!-/:-@\[-`{-~]/g, c => '&#' + c.charCodeAt(0) + ';');
}

export async function workbookToMarkdown(book: XlsxWorkbook, firstRowHeader: boolean, signal?: AbortSignal) {
  if (book.sheets.length > XLSX_ALL_SHEET_LIMIT) throw new Error('XLSX_WORKBOOK_LIMIT');
  const encoder = new TextEncoder();
  const sections: string[] = [];
  let bytes = 0, empty = 0, missingFormulas = 0, normalizedWhitespaceCells = 0, singleRow = 0;
  let merged = false;
  for (const [index, { name }] of book.sheets.entries()) {
    signal?.throwIfAborted();
    const data = await book.load(index, signal).catch((error: unknown) => {
      signal?.throwIfAborted();
      if (error instanceof Error && error.message === 'XLSX_EMPTY') return undefined;
      throw new XlsxSheetConversionError(index + 1, error);
    });
    signal?.throwIfAborted();
    if (!data) { empty++; continue; }
    let table;
    try {
      try {
        table = delimitedToMarkdown(data.csv, 'csv', firstRowHeader, { allowSingleColumn: true });
      } catch (error) {
        if (!firstRowHeader || !(error instanceof DelimitedTableError) || error.code !== 'records') throw error;
        // A single populated row still contributes all its data.
        table = delimitedToMarkdown(data.csv, 'csv', false, { allowSingleColumn: true });
        singleRow++;
      }
    } catch (error) {
      throw new XlsxSheetConversionError(index + 1, error);
    }
    const section = heading(name) + '\n\n' + table.markdown + '\n';
    bytes += encoder.encode(section).byteLength;
    if (bytes > outputLimit) throw new Error('XLSX_WORKBOOK_LIMIT');
    sections.push(section);
    missingFormulas += data.missingFormulas;
    normalizedWhitespaceCells += table.normalizedWhitespaceCells;
    merged ||= data.merged;
  }
  if (!sections.length) throw new Error('XLSX_EMPTY');
  return { markdown: sections.join(''), converted: sections.length, empty, missingFormulas, normalizedWhitespaceCells, singleRow, merged, syntheticHeaders: !firstRowHeader };
}
