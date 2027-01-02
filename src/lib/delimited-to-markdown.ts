import { TABLE_MAX_BYTES } from './table-file-limits';
export { TABLE_MAX_BYTES } from './table-file-limits';

export const TABLE_MAX_RECORDS = 501;
export const TABLE_MAX_COLUMNS = 50;
const maxMarkdownChars = 2 * 1024 * 1024;

export type TableDelimiter = 'csv' | 'tsv' | 'semicolon' | 'pipe';
export type TableInputFormat = TableDelimiter | 'lines';
type TableErrorCode = 'empty' | 'size' | 'columns' | 'records' | 'shape' | 'quote' | 'control';

export class DelimitedTableError extends Error {
  constructor(readonly code: TableErrorCode, readonly record?: number, readonly expectedColumns?: number) {
    super(code);
    this.name = 'DelimitedTableError';
  }
}

export type MarkdownTablePreview = {
  headers: string[];
  rows: string[][];
  totalRows: number;
  totalColumns: number;
  clippedCells: boolean;
};

export interface DelimitedMarkdownResult {
  markdown: string;
  normalizedWhitespaceCells: number;
  syntheticHeaders: boolean;
  keptOnlyRowAsData?: true;
  tablePreview?: MarkdownTablePreview;
}

// Single pass; quoted fields can contain delimiters and line breaks. No formula,
// URL or markup interpretation occurs at the input boundary.
export function parseRecords(raw: string, format: TableInputFormat): string[][] {
  if (raw.length > TABLE_MAX_BYTES || new TextEncoder().encode(raw).length > TABLE_MAX_BYTES) {
    throw new DelimitedTableError('size');
  }
  const input = raw.startsWith('\uFEFF') ? raw.slice(1) : raw;
  if (!input.trim()) throw new DelimitedTableError('empty');
  if (/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(input)) throw new DelimitedTableError('control');
  if (format === 'lines') {
    // Explicitly selected plain text: quotes, commas and semicolons are
    // literal cell data. Keep empty records except the terminal split sentinel.
    const lines = input.split(/\r\n|[\r\n]/, TABLE_MAX_RECORDS + 2);
    if (/[\r\n]$/.test(input)) lines.pop();
    if (lines.length > TABLE_MAX_RECORDS) throw new DelimitedTableError('records');
    return lines.map(line => [line]);
  }
  const delimiter = { tsv: '\t', semicolon: ';', csv: ',', pipe: '|' }[format];
  const records: string[][] = [];
  let row: string[] = [];
  let value = '';
  let state: 'field' | 'quoted' | 'closed' = 'field';
  let pending = false;

  const cell = () => {
    if (row.length >= TABLE_MAX_COLUMNS) throw new DelimitedTableError('columns', records.length + 1);
    row.push(value);
    value = '';
    state = 'field';
  };
  const record = () => {
    cell();
    if (records.length >= TABLE_MAX_RECORDS) throw new DelimitedTableError('records');
    if (records.length && row.length !== records[0].length) {
      throw new DelimitedTableError('shape', records.length + 1, records[0].length);
    }
    records.push(row);
    row = [];
    pending = false;
  };

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    pending = true;
    if (state === 'quoted') {
      if (char !== '"') value += char;
      else if (input[i + 1] === '"') { value += '"'; i++; }
      else state = 'closed';
      continue;
    }
    if (char === delimiter) { cell(); continue; }
    if (char === '\r' || char === '\n') {
      if (char === '\r' && input[i + 1] === '\n') i++;
      record();
      continue;
    }
    if (state === 'closed') throw new DelimitedTableError('quote', records.length + 1);
    if (char === '"' && !value) state = 'quoted';
    else if (char === '"' && format !== 'tsv') throw new DelimitedTableError('quote', records.length + 1);
    else value += char;
  }
  if (state === 'quoted') throw new DelimitedTableError('quote', records.length + 1);
  if (pending) record();
  return records;
}

// A local .csv can use the system list separator. Keep the existing comma
// default if it already makes a valid table or the alternative is ambiguous.
export function detectCsvDelimiter(raw: string): 'csv' | 'semicolon' {
  if (!raw.includes(';') || raw.length > TABLE_MAX_BYTES) return 'csv';
  try {
    const comma = parseRecords(raw, 'csv');
    if ((comma[0]?.length ?? 0) >= 2) return 'csv';
  } catch (error) {
    if (!(error instanceof DelimitedTableError)) throw error;
    if (error.code === 'size' || error.code === 'control') return 'csv';
  }
  try {
    const semi = parseRecords(raw, 'semicolon');
    if (semi.length > 1 && (semi[0]?.length ?? 0) >= 2) return 'semicolon';
  } catch (error) {
    if (!(error instanceof DelimitedTableError)) throw error;
  }
  return 'csv';
}

// Spreadsheet exports can include an explicit separator preamble. Only remove
// an exact directive on the first line of a .csv file when its body is a valid
// multi-column table. Leave pasted text, non-CSV files and malformed input alone.
export function readCsvFileTable(raw: string): { text: string; delimiter: 'csv' | 'semicolon'; hasPreamble: boolean } {
  const match = raw.match(/^\uFEFF?sep=([,;])(?:\r\n|[\r\n])/i);
  if (match && raw.length <= TABLE_MAX_BYTES && new TextEncoder().encode(raw).length <= TABLE_MAX_BYTES) {
    const delimiter = match[1] === ';' ? 'semicolon' : 'csv';
    const text = raw.slice(match[0].length);
    try {
      const records = parseRecords(text, delimiter);
      if ((records[0]?.length ?? 0) >= 2) return { text, delimiter, hasPreamble: true };
    } catch (error) {
      if (!(error instanceof DelimitedTableError)) throw error;
    }
  }
  return { text: raw, delimiter: detectCsvDelimiter(raw), hasPreamble: false };
}

// Recovery only: leave a valid CSV alone, including intentional single columns.
export function pipeCsvRecoveryColumns(raw: string): number | undefined {
  if (!raw.includes('|') || /^\uFEFF?sep=/i.test(raw)) return undefined;
  try {
    parseRecords(raw, 'csv');
    return undefined;
  } catch (error) {
    if (!(error instanceof DelimitedTableError)) throw error;
    if (error.code !== 'shape' && error.code !== 'quote') return undefined;
  }
  try {
    const rows = parseRecords(raw, 'pipe');
    if (rows.length < 2 || rows[0].length < 2) return undefined;
    if (raw.includes('\t')) {
      try {
        if (parseRecords(raw, 'tsv')[0].length > 1) return undefined;
      } catch (error) {
        if (!(error instanceof DelimitedTableError)) throw error;
      }
    }
    return rows[0].length;
  } catch (error) {
    if (!(error instanceof DelimitedTableError)) throw error;
  }
}

export type PastedDelimiter = TableDelimiter | 'ambiguous' | 'unknown';

// Only infer a separator when one parse matches the actual rectangular table.
// When a valid input contains multiple plausible separators, require a choice
// instead of converting successfully with the wrong columns.
export function detectPastedDelimiter(raw: string, firstRowHeader: boolean): PastedDelimiter {
  const options = [['tsv', '\t'], ['csv', ','], ['semicolon', ';']] as const;
  const present = options.filter(([, separator]) => raw.includes(separator));
  if (!present.length) { parseRecords(raw, 'tsv'); return 'unknown'; }
  // Preserve the specific parser error (shape, limits, etc.) for a clear input.
  if (present.length === 1) return present[0][0];
  let found: TableDelimiter | undefined;
  for (const [format] of present) {
    try {
      const records = parseRecords(raw, format);
      if ((records[0]?.length ?? 0) < 2 || (firstRowHeader && records.length < 2)) continue;
      if (found) return 'ambiguous';
      found = format;
    } catch (error) {
      if (!(error instanceof DelimitedTableError) || error.code === 'size' ||
          error.code === 'empty' || error.code === 'control') throw error;
    }
  }
  return found ?? 'unknown';
}

export function delimitedToMarkdown(
  raw: string, format: TableInputFormat, firstRowHeader: boolean,
  { allowSingleColumn = false, headerLanguage = 'ko', preserveCellLineBreaks = false, includeTablePreview = false, keepOnlyRowAsData = false }: { allowSingleColumn?: boolean; headerLanguage?: 'ko' | 'en'; preserveCellLineBreaks?: boolean; includeTablePreview?: boolean; keepOnlyRowAsData?: boolean } = {},
): DelimitedMarkdownResult {
  const records = parseRecords(raw, format);
  const width = records[0]?.length ?? 0;
  if (width < (allowSingleColumn || format === 'lines' ? 1 : 2)) throw new DelimitedTableError('columns', 1);
  const recovered = firstRowHeader && records.length === 1 && keepOnlyRowAsData;
  if (firstRowHeader && records.length < 2 && !recovered) throw new DelimitedTableError('records');

  const useHeader = firstRowHeader && !recovered;
  const syntheticHeaders = !useHeader;
  const headers = useHeader ? records[0] : records[0].map((_, i) => (headerLanguage === 'en' ? 'Column ' : '열 ') + (i + 1));
  const body = useHeader ? records.slice(1) : records;
  const flatten = (cell: string) => preserveCellLineBreaks ? cell.replace(/\t/g, ' ') : cell.replace(/\r\n|[\t\r\n]/g, ' ');
  let normalizedWhitespaceCells = 0;
  function encodeCell(rawCell: string): string {
    // Explicitly describe the only lossy transformation to the user.
    const flat = flatten(rawCell);
    if (flat !== rawCell) normalizedWhitespaceCells++;
    const encoded = flat
      .replace(/[!&*@<>`_~\\|\[\]():]/g, c => '&#' + c.charCodeAt(0) + ';')
      .replace(/www\./gi, match => match.slice(0, -1) + '&#46;')
      // Only newlines from the original cell may generate markup. An Excel
      // value containing a literal <br> was escaped above like other HTML.
      .replace(/\r\n|[\r\n]/g, '<br>');
    // Markdown trims leading/trailing spaces that are not encoded.
    let first = 0, last = encoded.length;
    while (first < last && encoded[first] === ' ') first++;
    while (last > first && encoded[last - 1] === ' ') last--;
    return '&#32;'.repeat(first) + encoded.slice(first, last) + '&#32;'.repeat(encoded.length - last);
  }
  const line = (items: string[]) => '| ' + items.join(' | ') + ' |\n';
  const lines = [line(headers.map(encodeCell)), line(headers.map(() => '---'))];
  let chars = lines[0].length + lines[1].length;
  for (const item of body) {
    const next = line(item.map(encodeCell));
    chars += next.length;
    if (chars > maxMarkdownChars) throw new DelimitedTableError('size');
    lines.push(next);
  }
  const result: DelimitedMarkdownResult = { markdown: lines.join(''), normalizedWhitespaceCells, syntheticHeaders };
  if (recovered) result.keptOnlyRowAsData = true;
  if (includeTablePreview) {
    let clippedCells = false;
    const previewRow = (row: string[]) => row.slice(0, 8).map(cell => {
      // Match the export's whitespace handling and treat every value as
      // text. Bound the DOM preview without truncating the generated file.
      const normalized = flatten(cell).replace(/\r\n?/g, '\n');
      if (normalized.length <= 180) return normalized;
      const characters = Array.from(normalized);
      if (characters.length <= 180) return normalized;
      clippedCells = true;
      return characters.slice(0, 179).join('') + '…';
    });
    result.tablePreview = {
      headers: previewRow(headers), rows: body.slice(0, 10).map(previewRow),
      totalRows: body.length, totalColumns: width, clippedCells,
    };
  }
  return result;
}
