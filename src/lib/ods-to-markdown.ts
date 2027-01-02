import { openBoundedOfficeArchive } from './docx-package';
import { delimitedToMarkdown, TABLE_MAX_BYTES, TABLE_MAX_COLUMNS, TABLE_MAX_RECORDS } from './delimited-to-markdown';
import { XLSX_FILE_LIMIT } from './table-file-limits';

const ns = (s: string) => 'urn:oasis:names:tc:opendocument:xmlns:' + s + ':1.0';
const office = ns('office'), style = ns('style'), table = ns('table'), text = ns('text'), manifest = ns('manifest');
const mime = 'application/vnd.oasis.opendocument.spreadsheet';
const parts = new Set(['mimetype', 'content.xml', 'styles.xml', 'META-INF/manifest.xml']);
const is = (e: Element, n: string, l: string) => e.namespaceURI === n && e.localName === l;
const attr = (e: Element, n: string, l: string) => e.getAttributeNS(n, l);
export const ODS_MAX_BYTES = XLSX_FILE_LIMIT;
// Calc packages compress well: even a small archive can have several MiB
// of standard sheet markup. Bound only the content part at the higher cap.
const CONTENT_MAX_BYTES = 6 * 1024 * 1024;
const CONTENT_MAX_MARKUP = 180000;

function fail(code = 'INVALID'): never { throw new Error('ODS_' + code); }

function parse(xml: string, n: string, name: string, workbook = false) {
  let tags = 0;
  for (let i = xml.indexOf('<'); i !== -1; i = xml.indexOf('<', i + 1)) {
    if (++tags > (workbook ? CONTENT_MAX_MARKUP : 45000)) fail(workbook ? 'WORKBOOK_LIMIT' : 'LIMIT');
  }
  const d = new DOMParser().parseFromString(xml, 'application/xml');
  if (d.doctype || !is(d.documentElement, n, name) ||
      d.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml', 'parsererror').length) fail();
  return d.documentElement;
}

function repeat(e: Element, label: string) {
  const v = attr(e, table, 'number-' + label + '-repeated') ?? '1';
  if (!/^[1-9][0-9]{0,6}$/.test(v) || Number(v) > 1048576) fail('LIMIT');
  return Number(v);
}

type OdsRange = { firstRow: number; lastRow: number; firstCol: number; lastCol: number; label: string };
export function parseOdsCellRange(raw: string): OdsRange | undefined {
  if (raw.length > 40) fail('RANGE');
  const value = raw.trim();
  if (!value) return;
  const match = /^\$?([a-z]{1,3})\$?([1-9]\d{0,6})(?:[ \t]*:[ \t]*\$?([a-z]{1,3})\$?([1-9]\d{0,6}))?$/i.exec(value);
  if (!match) fail('RANGE');
  const col = (s: string) => Array.from(s.toUpperCase()).reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);
  const [left, top, right = left, bottom = top] = match.slice(1);
  const [firstCol, lastCol, firstRow, lastRow] = [col(left), col(right), Number(top), Number(bottom)];
  if (lastCol < firstCol || lastRow < firstRow || lastCol > 16384 || lastRow > 1048576 ||
    lastCol - firstCol + 1 > TABLE_MAX_COLUMNS || lastRow - firstRow + 1 > TABLE_MAX_RECORDS) fail('RANGE');
  const first = left.toUpperCase() + top, last = right.toUpperCase() + bottom;
  return { firstRow, lastRow, firstCol, lastCol, label: first === last ? first : first + ':' + last };
}

export type OdsResult = ReturnType<typeof delimitedToMarkdown> & { warnings: boolean; range?: string };
export type OdsBook = {
  names: readonly string[];
  convert(index: number, firstRowHeader: boolean, locale: 'ko' | 'en', signal?: AbortSignal, cellRange?: string): OdsResult;
};

export async function openOdsFile(file: File, signal?: AbortSignal): Promise<OdsBook> {
  if (!/\.ods$/i.test(file.name) || !file.size) fail('TYPE');
  if (file.size > ODS_MAX_BYTES) fail('LIMIT');
  signal?.throwIfAborted();
  return openOds(await file.arrayBuffer(), signal);
}

export async function openOds(buffer: ArrayBuffer, signal?: AbortSignal): Promise<OdsBook> {
  signal?.throwIfAborted();
  if (!buffer.byteLength || buffer.byteLength > ODS_MAX_BYTES) fail('LIMIT');
  let content: Element, styles: Element | undefined;
  try {
    const zip = openBoundedOfficeArchive(buffer, p => parts.has(p));
    if (await zip.readXml('mimetype', 128, signal) !== mime) fail();
    const files = parse(await zip.readXml('META-INF/manifest.xml', TABLE_MAX_BYTES, signal), manifest, 'manifest');
    if (files.getElementsByTagNameNS(manifest, 'encryption-data').length) fail('ENCRYPTED');
    const entries = [...files.children].filter(e => is(e, manifest, 'file-entry'));
    const roots = entries.filter(e => attr(e, manifest, 'full-path') === '/');
    if (roots.length !== 1 || attr(roots[0], manifest, 'media-type') !== mime ||
        entries.filter(e => attr(e, manifest, 'full-path') === 'content.xml').length !== 1) fail();
    const contentSize = zip.partSize('content.xml');
    if (contentSize !== undefined && contentSize > CONTENT_MAX_BYTES) fail('WORKBOOK_LIMIT');
    content = parse(await zip.readXml('content.xml', CONTENT_MAX_BYTES, signal), office, 'document-content', true);
    if (zip.hasPart('styles.xml')) styles = parse(await zip.readXml('styles.xml', 2 * 1024 * 1024, signal), office, 'document-styles');
  } catch (error) {
    signal?.throwIfAborted();
    if (error instanceof Error && ['ODS_LIMIT', 'ODS_ENCRYPTED', 'ODS_WORKBOOK_LIMIT'].includes(error.message)) throw error;
    fail();
  }
  const bodies = [...content.children].filter(e => is(e, office, 'body'));
  const body = bodies.length === 1 && bodies[0].children.length === 1 ? bodies[0].children[0] : undefined;
  if (!body || !is(body, office, 'spreadsheet')) fail();

  if (body.getElementsByTagNameNS(table, 'tracked-changes').length) fail('COMPLEX');

  // A Calc sheet's visibility is commonly stored in its table style, not on the sheet.
  // Skip hidden or unresolved sheet styles without exposing their names or cells.
  const sheetStyles = new Map<string, { display: string | null; parent: string | null } | null>();
  let defaultDisplay = true;
  for (const doc of [content, styles]) {
    if (!doc) continue;
    if ([...doc.getElementsByTagNameNS(style, 'text-properties')].some(e =>
      ['none', 'condition'].includes(attr(e, text, 'display') ?? ''))) fail('COMPLEX');
    for (const container of doc.children) {
      if (!is(container, office, 'automatic-styles') && !is(container, office, 'styles')) continue;
      for (const e of container.children) {
        if (attr(e, style, 'family') !== 'table') continue;
        const props = [...e.children].filter(p => is(p, style, 'table-properties'));
        const display = props.length === 1 ? attr(props[0], table, 'display') : null;
        if (is(e, style, 'default-style')) {
          if (props.length > 1 || (display !== null && display !== 'true')) defaultDisplay = false;
          continue;
        }
        if (!is(e, style, 'style')) continue;
        const name = attr(e, style, 'name');
        if (!name) continue;
        const value = { display, parent: attr(e, style, 'parent-style-name') };
        const prior = sheetStyles.get(name);
        sheetStyles.set(name, props.length > 1 || prior === null ||
          (prior && (prior.display !== value.display || prior.parent !== value.parent)) ? null : value);
      }
    }
  }
  function visible(e: Element) {
    const direct = attr(e, table, 'display');
    if (direct !== null && direct !== 'true') return false;
    let name = attr(e, table, 'style-name');
    let visibleOverride: boolean | undefined;
    for (let i = 0; name; i++) {
      if (i >= 20) return false;
      const info = sheetStyles.get(name);
      if (!info || (info.display !== null && !['true', 'false'].includes(info.display))) return false;
      if (info.display !== null) {
        if (info.display === 'false') return false;
        visibleOverride = true;
      }
      name = info.parent;
    }
    return visibleOverride ?? defaultDisplay;
  }
  const sheets = [...body.children].filter(e => is(e, table, 'table'));
  if (sheets.length > 60) fail('LIMIT');
  const available = sheets.filter(visible);
  if (!available.length) fail('EMPTY');
  return {
    names: available.map((e, i) => (attr(e, table, 'name') ?? '').replace(/[\p{C}]/gu, '').slice(0, 120) || String(i + 1)),
    convert(index, firstRowHeader, locale, job, cellRange) {
      job?.throwIfAborted();
      if (!Number.isInteger(index) || !available[index]) fail();
      return convertVisibleSheet(available[index], firstRowHeader, locale, job, parseOdsCellRange(cellRange ?? ''));
    },
  };
}

function convertVisibleSheet(sheet: Element, header: boolean, locale: 'ko' | 'en', signal?: AbortSignal, range?: OdsRange): OdsResult {
  let warnings = false, textCharge = 0;
  let rowIndex = 0, width = 0;
  const rows: string[][] = [];
  function charge(size: number) {
    textCharge += size;
    if (textCharge > TABLE_MAX_BYTES) fail('LIMIT');
  }
  function inline(p: Element, depth = 0): string {
    if (depth > 20) fail('LIMIT');
    let result = '';
    for (const n of p.childNodes) {
      if (n.nodeType === 3 || n.nodeType === 4) {
        const part = (n.nodeValue ?? '').replace(/[\u0000-\u0020]+/g, ' ');
        charge(part.length); result += part;
      } else if (n.nodeType === 1) {
        const e = n as Element;
        const display = attr(e, text, 'display');
        if (display !== null && display !== 'true' && display !== 'visible') warnings = true;
        else if (is(e, text, 'span') || is(e, text, 'a')) {
          if (is(e, text, 'a')) warnings = true;
          result += inline(e, depth + 1);
        } else if (is(e, text, 's')) {
          const count = attr(e, text, 'c') ?? '1';
          if (!/^[1-9][0-9]{0,2}$/.test(count)) fail('LIMIT');
          charge(Number(count)); result += ' '.repeat(Number(count));
        } else if (is(e, text, 'line-break')) result += '\n';
        else if (is(e, text, 'tab')) result += '\t';
        else warnings = true;
      }
    }
    return result;
  }
  function readCell(cell: Element) {
    const paragraphs = [];
    for (const e of cell.children) {
      if (is(e, text, 'p')) {
        const display = attr(e, text, 'display');
        if (display !== null && display !== 'true' && display !== 'visible') fail('COMPLEX');
        paragraphs.push(inline(e));
      }
      else warnings = true;
    }
    if (paragraphs.length) return paragraphs.join('\n');
    const kind = attr(cell, office, 'value-type');
    const keys: Record<string, string> = { string: 'string-value', float: 'value', currency: 'value',
      percentage: 'value', date: 'date-value', time: 'time-value', boolean: 'boolean-value' };
    const key = kind && Object.hasOwn(keys, kind) ? keys[kind] : undefined;
    const stored = key ? attr(cell, office, key) : null;
    if (stored !== null) {
      charge(stored.length);
      if (kind !== 'string') warnings = true;
      return stored;
    }
    if (attr(cell, table, 'formula') !== null || (kind && kind !== 'void')) warnings = true;
    return '';
  }
  const unsupportedVisibility = (e: Element) => (attr(e, table, 'visibility') ?? 'visible') !== 'visible' ||
    (attr(e, table, 'display') ?? 'true') !== 'true';
  function row(e: Element) {
    signal?.throwIfAborted();
    if (unsupportedVisibility(e)) fail('COMPLEX');
    const rowRepeat = repeat(e, 'rows');
    const rowEnd = rowIndex + rowRepeat;
    if (rowEnd > 1048576) fail('LIMIT');
    const rowStart = range ? Math.max(rowIndex, range.firstRow - 1) : rowIndex;
    const selectedRowEnd = range ? Math.min(rowEnd, range.lastRow) : rowEnd;
    let column = 0;
    const values: string[] = [];
    for (const c of e.children) {
      if (!is(c, table, 'table-cell') || ['columns-spanned', 'rows-spanned', 'matrix-columns-spanned', 'matrix-rows-spanned']
        .some(key => attr(c, table, 'number-' + key) !== null)) fail('COMPLEX');
      const n = repeat(c, 'columns');
      const colEnd = column + n;
      const selectedColStart = range ? Math.max(column, range.firstCol - 1) : column;
      const selectedColEnd = range ? Math.min(colEnd, range.lastCol) : colEnd;
      if (rowStart < selectedRowEnd && selectedColStart < selectedColEnd) {
        const value = readCell(c);
        if (value !== '') {
          if (!range && colEnd > TABLE_MAX_COLUMNS) fail('LIMIT');
          charge(value.length * (selectedColEnd - selectedColStart));
          const origin = range ? range.firstCol - 1 : 0;
          for (let i = selectedColStart; i < selectedColEnd; i++) values[i - origin] = value;
        }
      }
      column = colEnd;
    }
    if (values.length) {
      if (!range && rowEnd > TABLE_MAX_RECORDS) fail('LIMIT');
      charge(values.reduce((sum, value) => sum + value.length, 0) * (selectedRowEnd - rowStart));
      width = Math.max(width, values.length);
      const origin = range ? range.firstRow - 1 : 0;
      for (let i = rowStart; i < selectedRowEnd; i++) rows[i - origin] = values;
    }
    rowIndex = rowEnd;
  }
  function columns(group: Element) {
    if (unsupportedVisibility(group)) fail('COMPLEX');
    for (const e of group.children) {
      if (!is(e, table, 'table-column') || unsupportedVisibility(e)) fail('COMPLEX');
    }
  }
  for (const e of sheet.children) {
    if (is(e, table, 'table-row')) row(e);
    else if (is(e, table, 'table-header-rows') || is(e, table, 'table-rows')) {
      if (unsupportedVisibility(e)) fail('COMPLEX');
      for (const r of e.children) {
        if (!is(r, table, 'table-row')) fail('COMPLEX');
        row(r);
      }
    } else if (is(e, table, 'table-column')) {
      if (unsupportedVisibility(e)) fail('COMPLEX');
    } else if (is(e, table, 'table-columns') || is(e, table, 'table-header-columns')) columns(e);
    else if (['table-source','scenario','table-row-group','table-column-group'].some(k => is(e, table, k)) ||
             is(e, office, 'dde-source')) fail('COMPLEX');
    else warnings = true;
  }
  if (!rows.length) fail('EMPTY');
  const height = range ? range.lastRow - range.firstRow + 1 : rows.length;
  const outputColumns = range ? range.lastCol - range.firstCol + 1 : width;
  const csv = Array.from({ length: height }, (_, r) =>
    Array.from({ length: outputColumns }, (_, c) => '"' + (rows[r]?.[c] ?? '').replaceAll('"', '""') + '"').join(',')).join('\n');
  if (new TextEncoder().encode(csv).byteLength > TABLE_MAX_BYTES) fail('LIMIT');
  if (header && height < 2) fail('HEADER');
  const converted = delimitedToMarkdown(csv, 'csv', header, { allowSingleColumn: true, headerLanguage: locale, preserveCellLineBreaks: true, includeTablePreview: true });
  return { ...converted, warnings: warnings || converted.normalizedWhitespaceCells > 0, ...(range ? { range: range.label } : {}) };
}
