import JSZip from 'jszip';
import { Lexer, type Token, type Tokens } from 'marked';

export const MARKDOWN_TABLE_MAX_BYTES = 256 * 1024;
const MAX_ROWS = 501;
const MAX_COLUMNS = 50;
const MAX_CELL_LENGTH = 32767;
export type TableExportProblem = 'empty' | 'table' | 'multiple' | 'width' | 'limit' | 'characters';

export class TableExportError extends Error {
  constructor(readonly code: TableExportProblem) {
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

function plain(items: Token[], depth = 0): string {
  if (depth > 30) throw new TableExportError('limit');
  return items.map(item => {
    switch (item.type) {
      case 'strong':
      case 'em':
      case 'del':
      case 'link': return plain((item as Tokens.Strong | Tokens.Em | Tokens.Del | Tokens.Link).tokens, depth + 1);
      case 'image': return plain((item as Tokens.Image).tokens, depth + 1);
      case 'text': {
        const token = item as Tokens.Text;
        // Marked can normalize numeric entities in text. Decode the source once so
        // invalid XML characters still reach our validation instead of disappearing.
        return token.tokens ? plain(token.tokens, depth + 1) : entities(token.raw);
      }
      case 'codespan': return (item as Tokens.Codespan).text;
      case 'escape': return (item as Tokens.Escape).text;
      case 'br': return '\n';
      default: return item.raw;
    }
  }).join('');
}

// Count cells in the original line so Marked cannot silently truncate an extra cell
// or turn a following prose line into a padded row. Require explicit empty cells.
function sourceColumnCount(line: string) {
  const trimmed = line.trim();
  const pipes: number[] = [];
  let escaped = false;
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed[i] === '|' && !escaped) pipes.push(i);
    escaped = trimmed[i] === '\\' && !escaped;
  }
  if (!pipes.length) return 0;
  const first = Number(pipes[0] === 0);
  const last = Number(pipes.at(-1) === trimmed.length - 1);
  return pipes.length + 1 - first - last;
}

function checkXmlText(text: string) {
  if (text.length > MAX_CELL_LENGTH) throw new TableExportError('limit');
  if (/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/u.test(text)) {
    throw new TableExportError('characters');
  }
}

export function parseMarkdownTable(input: string): string[][] {
  if (input.length > MARKDOWN_TABLE_MAX_BYTES || new TextEncoder().encode(input).length > MARKDOWN_TABLE_MAX_BYTES) {
    throw new TableExportError('limit');
  }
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
  if (tables.length !== 1) throw new TableExportError('multiple');
  const table = tables[0];
  const width = table.header.length;
  if (!width || width > MAX_COLUMNS || table.rows.length >= MAX_ROWS) throw new TableExportError('limit');
  const lines = table.raw.trimEnd().split('\n');
  if (lines.length !== table.rows.length + 2 || lines.some(line => sourceColumnCount(line) !== width)) {
    throw new TableExportError('width');
  }

  return [table.header, ...table.rows].map(row => row.map(cell => {
    const text = plain(cell.tokens);
    checkXmlText(text);
    return text;
  }));
}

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

export async function markdownTableToXlsx(input: string) {
  const rows = parseMarkdownTable(input);
  const columns = rows[0].length;
  const zip = new JSZip();
  zip.file('[Content_Types].xml', DECL + '<Types xmlns="' + TYPES + '">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'
    + '<Default Extension="xml" ContentType="application/xml"/>'
    + '<Override PartName="/xl/workbook.xml" ContentType="' + MIME + '.sheet.main+xml"/>'
    + '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="' + MIME + '.worksheet+xml"/></Types>');
  zip.file('_rels/.rels', DECL + '<Relationships xmlns="' + PACKAGE_REL + '">'
    + '<Relationship Id="rId1" Type="' + OFFICE_REL + '/officeDocument" Target="xl/workbook.xml"/></Relationships>');
  zip.file('xl/workbook.xml', DECL + '<workbook xmlns="' + SHEET + '" xmlns:r="' + OFFICE_REL + '">'
    + '<sheets><sheet name="Markdown" sheetId="1" r:id="rId1"/></sheets></workbook>');
  zip.file('xl/_rels/workbook.xml.rels', DECL + '<Relationships xmlns="' + PACKAGE_REL + '">'
    + '<Relationship Id="rId1" Type="' + OFFICE_REL + '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>');
  const body = rows.map((cells, i) => {
    const row = i + 1;
    return '<row r="' + row + '">' + cells.map((cell, col) =>
      '<c r="' + columnLabel(col) + row + '" t="inlineStr"><is><t xml:space="preserve">' + xmlText(cell)
      + '</t></is></c>').join('') + '</row>';
  }).join('');
  zip.file('xl/worksheets/sheet1.xml', DECL + '<worksheet xmlns="' + SHEET + '">'
    + '<dimension ref="A1:' + columnLabel(columns - 1) + rows.length + '"/>'
    + '<sheetData>' + body + '</sheetData></worksheet>');
  return { bytes: await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' }), rows, columns };
}
