import { DelimitedTableError, delimitedToMarkdown } from './delimited-to-markdown';
import { markdownXlsxLimitReport } from './markdown-xlsx-limits';
import type { XlsxWorkbook } from './xlsx-to-markdown';

export const XLSX_ALL_SHEET_LIMIT = 12;
const outputLimit = 1024 * 1024;

export class XlsxSheetConversionError extends Error {
  constructor(readonly position: number, cause: unknown) {
    super('XLSX_SHEET', { cause });
  }
}

function heading(name: string, locale: 'ko' | 'en') {
  // Render worksheet titles as literal text, not HTML, links or Markdown.
  const plain = name.replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ').trim() || (locale === 'en' ? 'Sheet' : '시트');
  return '## ' + plain.replace(/[!-/:-@\[-`{-~]/g, c => '&#' + c.charCodeAt(0) + ';');
}

export async function workbookToMarkdown(book: XlsxWorkbook, firstRowHeader: boolean, signal?: AbortSignal, locale: 'ko' | 'en' = 'ko', keepZeroPadding = false, selected?: readonly number[], preserveCellLineBreaks = false, formatCalendarDates = false) {
  if ((selected?.length ?? book.sheets.length) > XLSX_ALL_SHEET_LIMIT) throw new Error('XLSX_WORKBOOK_LIMIT');
  const indices = selected ?? book.sheets.map((_, index) => index);
  const included = new Set(indices);
  if (selected && (!selected.length || included.size !== selected.length ||
    selected.some(index => !Number.isInteger(index) || index < 0 || index >= book.sheets.length))) {
    throw new Error('XLSX_SELECTION');
  }
  const encoder = new TextEncoder();
  const sections: string[] = [];
  const shapes: { bytes: number; rows: number; columns: number }[] = [];
  let bytes = 0, empty = 0, missingFormulas = 0, normalizedWhitespaceCells = 0, singleRow = 0;
  let merged = false, omittedVisuals = 0, zeroPadded = 0, calendarDates = 0;
  for (const [index, { name }] of book.sheets.entries()) {
    if (!included.has(index)) continue;
    signal?.throwIfAborted();
    const data = await book.load(index, signal, keepZeroPadding, '', formatCalendarDates).catch((error: unknown) => {
      signal?.throwIfAborted();
      if (error instanceof Error && error.message === 'XLSX_EMPTY') return undefined;
      throw new XlsxSheetConversionError(index + 1, error);
    });
    signal?.throwIfAborted();
    if (!data) { empty++; continue; }
    let table;
    try {
      try {
        table = delimitedToMarkdown(data.csv, 'csv', firstRowHeader, { allowSingleColumn: true, headerLanguage: locale, preserveCellLineBreaks });
      } catch (error) {
        if (!firstRowHeader || !(error instanceof DelimitedTableError) || error.code !== 'records') throw error;
        // A single populated row still contributes all its data.
        table = delimitedToMarkdown(data.csv, 'csv', false, { allowSingleColumn: true, headerLanguage: locale, preserveCellLineBreaks });
        singleRow++;
      }
    } catch (error) {
      throw new XlsxSheetConversionError(index + 1, error);
    }
    const title = heading(name, locale) + '\n\n';
    const section = title + table.markdown + '\n';
    const tableBytes = encoder.encode(table.markdown).byteLength;
    shapes.push({ bytes: tableBytes, rows: data.rows + Number(table.syntheticHeaders), columns: data.columns });
    bytes += encoder.encode(title).byteLength + tableBytes + 1;
    if (bytes > outputLimit) throw new Error('XLSX_WORKBOOK_LIMIT');
    sections.push(section);
    missingFormulas += data.missingFormulas;
    normalizedWhitespaceCells += table.normalizedWhitespaceCells;
    merged ||= data.merged;
    if (data.omittedVisuals) omittedVisuals++;
    zeroPadded += data.zeroPadded ?? 0;
    calendarDates += data.calendarDates ?? 0;
  }
  if (!sections.length) throw new Error('XLSX_EMPTY');
  return { markdown: sections.join(''), reverseLimits: markdownXlsxLimitReport(bytes, shapes), converted: sections.length, empty, missingFormulas, normalizedWhitespaceCells, singleRow, merged, omittedVisuals, syntheticHeaders: !firstRowHeader, ...(keepZeroPadding ? { zeroPadded } : {}), ...(formatCalendarDates ? { calendarDates } : {}) };
}
