import JSZip from 'jszip';
import { Lexer, type Token, type Tokens } from 'marked';

import { MARKDOWN_XLSX_MAX_ROWS, MARKDOWN_XLSX_MAX_CELLS, markdownExceedsXlsxInputLimit } from './markdown-xlsx-limits';
export { MARKDOWN_TABLE_MAX_BYTES } from './markdown-xlsx-limits';
const MAX_COLUMNS = 50;
const MAX_CELL_LENGTH = 32767;
const MAX_SHEETS = 12;
export type TableExportProblem = 'empty' | 'table' | 'multiple' | 'tableCount' | 'width' | 'limit' | 'inputSize' | 'cellCount' | 'rowCount' | 'characters';

export class TableExportError extends Error {
  constructor(readonly code: TableExportProblem, readonly tableIndex?: number) {
    super(code);
    this.name = 'TableExportError';
  }
}

const commonEntities: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®',
};
const entityPattern = /&(#x[\da-f]{1,8}|#\d{1,10}|amp|lt|gt|quot|apos|nbsp|copy|reg);/gi;
function entities(text: string) {
  return text.replace(entityPattern, (raw, encoded: string) => {
    const key = encoded.toLowerCase();
    if (!key.startsWith('#')) return commonEntities[key] ?? raw;
    const n = key.startsWith('#x') ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '\ufffd';
  });
}

function plain(items: Token[], depth = 0, htmlBreaks = true): string {
  if (depth > 30) throw new TableExportError('limit');
  return items.map(item => {
    switch (item.type) {
      case 'strong':
      case 'em':
      case 'del':
      case 'link': return plain((item as Tokens.Strong | Tokens.Em | Tokens.Del | Tokens.Link).tokens, depth + 1, htmlBreaks);
      case 'image': return plain((item as Tokens.Image).tokens, depth + 1, false);
      case 'text': {
        const token = item as Tokens.Text;
        // Marked can normalize numeric entities in text. Decode the source once so
        // invalid XML characters still reach our validation instead of disappearing.
        return token.tokens ? plain(token.tokens, depth + 1, htmlBreaks) : entities(token.raw);
      }
      case 'codespan': return (item as Tokens.Codespan).text;
      case 'escape': return (item as Tokens.Escape).text;
      case 'br': return '\n';
      // Only recognize an actual attribute-free HTML token. Escaped markup,
      // code spans and image labels remain literal and no HTML is evaluated.
      case 'html': return htmlBreaks && /^<br[ \t]*\/?>$/i.test(item.raw) ? '\n' : item.raw;
      default: return item.raw;
    }
  }).join('');
}

// Count cells in the original line so Marked cannot silently truncate an extra cell
// or turn a following prose line into a padded row.
function sourceColumns(line: string) {
  const trimmed = line.trim();
  const pipes: number[] = [];
  let escaped = false;
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '|' && !escaped) pipes.push(i);
    escaped = trimmed[i] === '\\' && !escaped;
  }
  if (!pipes.length) return { count: 0, bounded: false };
  const first = Number(pipes[0] === 0);
  const last = Number(pipes.at(-1) === trimmed.length - 1);
  return { count: pipes.length + 1 - first - last, bounded: first === 1 && last === 1 };
}

function checkXmlText(text: string) {
  if (text.length > MAX_CELL_LENGTH) throw new TableExportError('limit');
  if (/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u.test(text)) {
    throw new TableExportError('characters');
  }
}

function findTables(input: string): Tokens.Table[] {
  if (markdownExceedsXlsxInputLimit(input)) throw new TableExportError('inputSize');
  const md = input.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  if (!md.trim()) throw new TableExportError('empty');

  let tables: Tokens.Table[];
  try {
    tables = Lexer.lex(md, { gfm: true }).filter((token): token is Tokens.Table => token.type === 'table');
  } catch (error) {
    if (error instanceof RangeError) throw new TableExportError('limit');
    throw error;
  }
  if (!tables.length) throw new TableExportError('table');
  return tables;
}

// Help recover Markdown copied as one explicit outer Markdown code block.
// Do not treat untagged fences, other languages, or fenced examples in a
// longer document as input. Keep the interior unchanged except line endings.
export function recoverMarkdownTableFence(input: string): string | undefined {
  if (markdownExceedsXlsxInputLimit(input)) return;
  const lines = input.replace(/^\uFEFF/, '').split(/\r\n?|\n/);
  const blank = (line: string) => /^[\t ]*$/.test(line);
  const start = lines.findIndex(line => !blank(line));
  if (start < 0) return;
  const opening = /^ {0,3}(`{3,}|~{3,})[\t ]*(?:md|markdown)[\t ]*$/i.exec(lines[start]);
  if (!opening) return;
  const fence = opening[1];
  for (let i = start + 1; i < lines.length; i++) {
    const close = /^ {0,3}(`{3,}|~{3,})[\t ]*$/.exec(lines[i]);
    if (!close || close[1][0] !== fence[0] || close[1].length < fence.length) continue;
    if (!lines.slice(i + 1).every(blank)) return;
    const interior = lines.slice(start + 1, i).join('\n');
    try {
      findTables(interior);
      return interior;
    } catch {
      return;
    }
  }
}

function tableRows(table: Tokens.Table, allowTrailingBlanks = false): { rows: string[][]; paddedCells: number } {
  const width = table.header.length;
  if (!width || width > MAX_COLUMNS) throw new TableExportError('limit');
  if (table.rows.length >= MARKDOWN_XLSX_MAX_ROWS) throw new TableExportError('rowCount');
  const lines = table.raw.trimEnd().split('\n');
  if (lines.length !== table.rows.length + 2) throw new TableExportError('width');
  let paddedCells = 0;
  for (const [i, line] of lines.entries()) {
    const { count, bounded } = sourceColumns(line);
    if (count === width) continue;
    // Only explicitly pipe-bounded data rows may opt into GFM's trailing
    // blanks. Never accept prose, add columns or discard extra cells.
    if (!allowTrailingBlanks || i < 2 || !bounded || count < 1 || count >= width
      || table.rows[i - 2].slice(count).some(cell => cell.text !== '')) throw new TableExportError('width');
    paddedCells += width - count;
  }

  const rows = [table.header, ...table.rows].map(row => row.map(cell => {
    const text = plain(cell.tokens);
    checkXmlText(text);
    return text;
  }));
  return { rows, paddedCells };
}

export function parseMarkdownTable(input: string): string[][] {
  const tables = findTables(input);
  if (tables.length !== 1) throw new TableExportError('multiple');
  return tableRows(tables[0]).rows;
}

export type MarkdownWorksheet = { name: string; rows: string[][]; columns: number };

const SHEET = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const OFFICE_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE_REL = 'http://schemas.openxmlformats.org/package/2006/relationships';
const TYPES = 'http://schemas.openxmlformats.org/package/2006/content-types';
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml';
const DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

function columnLabel(index: number) {
  return (index >= 26 ? String.fromCharCode(64 + Math.floor(index / 26)) : '') + String.fromCharCode(65 + index % 26);
}

function xmlText(text: string) {
  return text.replace(/_(?=x[0-9a-f]{4}_)/gi, '_x005F_')
    .replace(/[&<>\r]/g, char => char === '&' ? '&amp;' : char === '<' ? '&lt;' : char === '>' ? '&gt;' : '&#13;');
}

const wrappedCellStyles = DECL + '<styleSheet xmlns="' + SHEET + '">'
  + '<fonts count="1"><font><sz val="11"/><name val="Calibri"/></font></fonts>'
  + '<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>'
  + '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>'
  + '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>'
  + '<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>'
  + '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1"/></xf></cellXfs>'
  + '<cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';

const hasCellLineBreak = (cell: string) => /[\r\n]/.test(cell);

async function writeWorkbook(sheets: MarkdownWorksheet[]) {
  const zip = new JSZip();
  const hasWrappedCells = sheets.some(sheet => sheet.rows.some(row => row.some(hasCellLineBreak)));
  zip.file('[Content_Types].xml', DECL + '<Types xmlns="' + TYPES + '">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="' + MIME + '.sheet.main+xml"/>'
    + sheets.map((_, i) => '<Override PartName="/xl/worksheets/sheet' + (i + 1) + '.xml" ContentType="' + MIME + '.worksheet+xml"/>').join('')
    + (hasWrappedCells ? '<Override PartName="/xl/styles.xml" ContentType="' + MIME + '.styles+xml"/>' : '')
    + '</Types>');
  zip.file('_rels/.rels', DECL + '<Relationships xmlns="' + PACKAGE_REL + '">'
    + '<Relationship Id="rId1" Type="' + OFFICE_REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.file('xl/workbook.xml', DECL + '<workbook xmlns="' + SHEET + '" xmlns:r="' + OFFICE_REL + '">'
    + '<sheets>' + sheets.map(({ name }, i) => '<sheet name="' + name + '" sheetId="' + (i + 1) + '" r:id="rId' + (i + 1) + '"/>').join('')
    + '</sheets></workbook>');
  zip.file('xl/_rels/workbook.xml.rels', DECL + '<Relationships xmlns="' + PACKAGE_REL + '">'
    + sheets.map((_, i) => '<Relationship Id="rId' + (i + 1) + '" Type="' + OFFICE_REL + '/worksheet" Target="worksheets/sheet' + (i + 1) + '.xml"/>').join('')
    + (hasWrappedCells ? '<Relationship Id="rId' + (sheets.length + 1) + '" Type="' + OFFICE_REL + '/styles" Target="styles.xml"/>' : '')
    + '</Relationships>');
  if (hasWrappedCells) zip.file('xl/styles.xml', wrappedCellStyles);
  for (const [index, { rows, columns }] of sheets.entries()) {
    const body = rows.map((cells, i) => {
      const row = i + 1;
      return '<row r="' + row + '">' + cells.map((cell, col) =>
        '<c r="' + columnLabel(col) + row + '"'
        + (hasWrappedCells && hasCellLineBreak(cell) ? ' s="1"' : '')
        + ' t="inlineStr"><is><t xml:space="preserve">' + xmlText(cell)
        + '</t></is></c>').join('') + '</row>';
    }).join('');
    zip.file('xl/worksheets/sheet' + (index + 1) + '.xml', DECL + '<worksheet xmlns="' + SHEET + '">'
      + '<dimension ref="A1:' + columnLabel(columns - 1) + rows.length + '"/>'
      + '<sheetData>' + body + '</sheetData></worksheet>');
  }
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
}

// A delimited table has no styles, numeric types or inferred formulas. Keep
// its rectangular grid as given; don't pass it through Markdown's cell rules.
export async function textGridToXlsx(rows: string[][]) {
  const columns = rows[0]?.length ?? 0;
  if (!rows.length || !columns) throw new TableExportError('empty');
  if (rows.length > MARKDOWN_XLSX_MAX_ROWS) throw new TableExportError('rowCount');
  if (columns > MAX_COLUMNS || rows.some(row => row.length !== columns)) throw new TableExportError('width');
  if (rows.length * columns > MARKDOWN_XLSX_MAX_CELLS) throw new TableExportError('cellCount');
  for (const row of rows) for (const cell of row) checkXmlText(cell);
  return { bytes: await writeWorkbook([{ name: 'Table', rows, columns }]), rows, columns };
}

export async function markdownTableToXlsx(input: string) {
  const rows = parseMarkdownTable(input);
  const columns = rows[0].length;
  return { bytes: await writeWorkbook([{ name: 'Markdown', rows, columns }]), rows, columns };
}

function workbookTables(input: string, locale: 'ko' | 'en', allowTrailingBlanks: boolean) {
  const tables = findTables(input);
  if (tables.length > MAX_SHEETS) throw new TableExportError('tableCount');
  let count = 0;
  let paddedCells = 0;
  const sheets = tables.map((table, index) => {
    let rows: string[][];
    try {
      const parsed = tableRows(table, allowTrailingBlanks);
      rows = parsed.rows;
      paddedCells += parsed.paddedCells;
    } catch (problem) {
      if (problem instanceof TableExportError && tables.length > 1) throw new TableExportError(problem.code, index + 1);
      throw problem;
    }
    // Names are always generated here, never sourced from the document.
    const columns = rows[0].length;
    count += rows.length * columns;
    if (count > MARKDOWN_XLSX_MAX_CELLS) throw new TableExportError('cellCount');
    return { name: tables.length === 1 ? 'Markdown' : (locale === 'en' ? 'Table ' : '표 ') + (index + 1), rows, columns };
  });
  return { sheets, paddedCells };
}

export function canFillMarkdownTableTrailingCells(input: string) {
  try {
    return workbookTables(input, 'en', true).paddedCells > 0;
  } catch {
    return false;
  }
}

export async function markdownTablesToXlsx(input: string, locale: 'ko' | 'en' = 'ko', allowTrailingBlanks = false) {
  const { sheets, paddedCells } = workbookTables(input, locale, allowTrailingBlanks);
  return { bytes: await writeWorkbook(sheets), sheets, paddedCells };
}

// Reuse validated preview cells, not clipped UI text or the old workbook package.
// Generate the worksheet name from a bounded ordinal, never from document content.
export async function markdownPreviewSheetToXlsx(
  sheets: readonly MarkdownWorksheet[], index: number, locale: 'en' | 'ko',
) {
  if (!Number.isInteger(index) || index < 0 || index >= MAX_SHEETS || !sheets[index]) {
    throw new TableExportError('table');
  }
  const { rows, columns } = sheets[index];
  if (!rows.length || !columns) throw new TableExportError('empty');
  if (rows.length > MARKDOWN_XLSX_MAX_ROWS) throw new TableExportError('rowCount');
  if (columns > MAX_COLUMNS || rows.some(row => row.length !== columns)) throw new TableExportError('width');
  if (rows.length * columns > MARKDOWN_XLSX_MAX_CELLS) throw new TableExportError('cellCount');
  for (const row of rows) for (const cell of row) checkXmlText(cell);
  const name = (locale === 'en' ? 'Table ' : '표 ') + (index + 1);
  return writeWorkbook([{ name, rows, columns }]);
}
