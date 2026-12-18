import { openBoundedOfficeArchive } from './docx-package';
import { TABLE_MAX_BYTES, TABLE_MAX_COLUMNS, TABLE_MAX_RECORDS } from './delimited-to-markdown';

import { XLSX_FILE_LIMIT } from './table-file-limits';
export { XLSX_FILE_LIMIT } from './table-file-limits';
const metaLimit = 128 * 1024;
const sheetLimit = 2 * 1024 * 1024;
// A plain inline-string cell has six markup markers (c, is, t and their close tags).
// Allow a full short-text grid, its row tags, and modest worksheet metadata. The
// XML byte, scanned-cell and used-range limits still apply independently.
const worksheetMarkupLimit = 6 * TABLE_MAX_RECORDS * TABLE_MAX_COLUMNS + 2 * TABLE_MAX_RECORDS + 2048;
const typesPart = '[Content_Types].xml';
const rootPart = '_rels/.rels';
const workbookPart = 'xl/workbook.xml';
const workbookRels = 'xl/_rels/workbook.xml.rels';
const stringsPart = 'xl/sharedStrings.xml';
const stylesPart = 'xl/styles.xml';
const sheetPart = /^xl\/worksheets\/sheet[1-9]\d{0,5}\.xml$/;
const contentNs = 'http://schemas.openxmlformats.org/package/2006/content-types';
const packageNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
const namespaces = [
  { sheet: 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships' },
  { sheet: 'http://purl.oclc.org/ooxml/spreadsheetml/main', rel: 'http://purl.oclc.org/ooxml/officeDocument/relationships' },
];
const xlsxType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml';
const worksheetType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml';
const stringsType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml';
const stylesType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml';

function fail(code = 'XLSX_INVALID'): never { throw new Error(code); }

function parse(xml: string, markupLimit: number) {
  let count = 0;
  for (let i = xml.indexOf('<'); i !== -1; i = xml.indexOf('<', i + 1)) if (++count > markupLimit) fail('XLSX_LIMIT');
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.doctype || doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml', 'parsererror').length) fail();
  return doc.documentElement;
}
const is = (e: Element, ns: string, name: string) => e.localName === name && e.namespaceURI === ns;
const children = (e: Element, ns: string, name: string) => [...e.children].filter(el => is(el, ns, name));
function one(e: Element, ns: string, name: string, required = true) {
  const matches = children(e, ns, name);
  if (matches.length > 1 || (required && !matches.length)) fail();
  return matches[0] as Element | undefined;
}
const relationshipType = (e: Element) => e.getAttribute('Type') ?? '';
const internal = (e: Element) => ['', 'Internal'].includes(e.getAttribute('TargetMode') ?? '');
const attr = (e: Element, k: string) => e.getAttribute(k) ?? '';
function literal(e: Element) {
  if (e.children.length) fail();
  return e.textContent ?? '';
}

function stringText(e: Element, ns: string) {
  let out = '';
  for (const t of e.children) {
    if (is(t, ns, 't')) out += literal(t);
    else if (is(t, ns, 'r')) {
      const text = one(t, ns, 't', false);
      if (text) out += literal(text);
    }
    if (out.length > 16000) fail('XLSX_LIMIT');
  }
  // Decode SpreadsheetML's UTF-16 escapes once (not recursively).
  const decoded = out.replace(/_x([0-9A-Fa-f]{4})_/g, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
  for (const character of decoded) {
    if (character.length === 1 && character.charCodeAt(0) >= 0xd800 && character.charCodeAt(0) <= 0xdfff) fail();
  }
  return decoded;
}

type Sheet = { name: string; part: string };
type SheetTable = { csv: string; range: string; rows: number; columns: number; missingFormulas: number; merged: boolean; omittedVisuals?: true; zeroPadded?: number; calendarDates?: number };
type NumberFormat = { zeroWidth: number; calendarDate: boolean };
const rawNumber: NumberFormat = { zeroWidth: 0, calendarDate: false };

// Match only complete, explicit year-first date formats. Do not try to
// interpret Excel's sections, locale modifiers, literals or time tokens.
export function isXlsxWholeDatePattern(pattern: string): boolean {
  return /^yyyy([-./])m{1,2}\1d{1,2}(?![\s\S])/i.test(pattern);
}

export function xlsxCalendarDate(value: string, date1904: boolean): string | undefined {
  // Do not round away time, infer dates from text, or invent Excel's
  // non-existent 1900-02-29. Both epochs are converted without local time.
  if (!/^(0|[1-9]\d{0,6})(?:\.0{1,16})?(?![\s\S])/.test(value)) return;
  const serial = Number(value);
  if (!date1904 && (serial === 0 || serial === 60)) return;
  const epoch = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 31);
  const offset = !date1904 && serial > 60 ? serial - 1 : serial;
  const time = epoch + offset * 86400000;
  if (time > Date.UTC(9999, 11, 31)) return;
  return new Date(time).toISOString().slice(0, 10);
}

function columnName(column: number) {
  let name = '';
  for (; column > 0; column = Math.floor((column - 1) / 26)) {
    name = String.fromCharCode(65 + (column - 1) % 26) + name;
  }
  return name;
}
const columnNumber = (letters: string) => [...letters].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0);

export function parseXlsxCellRange(raw: string) {
  if (raw.length > 40) fail('XLSX_RANGE');
  const text = raw.trim();
  if (!text) return;
  const match = /^\$?([A-Za-z]{1,3})\$?([1-9]\d{0,6})(?:\s*:\s*\$?([A-Za-z]{1,3})\$?([1-9]\d{0,6}))?$/.exec(text);
  if (!match) return fail('XLSX_RANGE');
  const firstCol = columnNumber(match[1].toUpperCase()), lastCol = columnNumber((match[3] ?? match[1]).toUpperCase());
  const firstRow = Number(match[2]), lastRow = Number(match[4] ?? match[2]);
  if (lastCol < firstCol || lastRow < firstRow || lastCol > 16384 || lastRow > 1048576
    || lastCol - firstCol + 1 > TABLE_MAX_COLUMNS || lastRow - firstRow + 1 > TABLE_MAX_RECORDS) fail('XLSX_RANGE');
  return { firstRow, firstCol, lastRow, lastCol };
}

function concealmentFlag(e: Element, key: string) {
  const raw = e.getAttribute(key);
  if (raw === null || ['0', 'false'].includes(raw.trim())) return false;
  if (['1', 'true'].includes(raw.trim())) return true;
  return fail('XLSX_HIDDEN');
}

export function checkXlsxRangeVisibility(bounds: ReturnType<typeof parseXlsxCellRange>,
  hiddenRows: readonly string[], hiddenColumns: readonly (readonly [string, string])[], hiddenByDefault: boolean) {
  if (hiddenByDefault) fail('XLSX_HIDDEN');
  if (!hiddenRows.length && !hiddenColumns.length) return;
  if (!bounds) return fail('XLSX_HIDDEN');
  function index(raw: string, limit: number) {
    if (!/^[1-9]\d{0,6}$/.test(raw) || Number(raw) > limit) return fail('XLSX_HIDDEN');
    return Number(raw);
  }
  for (const row of hiddenRows) {
    const n = index(row, 1048576);
    if (n >= bounds.firstRow && n <= bounds.lastRow) fail('XLSX_HIDDEN_RANGE');
  }
  for (const [min, max] of hiddenColumns) {
    const lo = index(min, 16384), hi = index(max, 16384);
    if (lo > hi) fail('XLSX_HIDDEN');
    if (lo <= bounds.lastCol && hi >= bounds.firstCol) fail('XLSX_HIDDEN_RANGE');
  }
}

export type XlsxWorkbook = { sheets: readonly { name: string }[]; load: (index: number, signal?: AbortSignal, keepZeroPadding?: boolean, cellRange?: string, formatCalendarDates?: boolean) => Promise<SheetTable> };

export async function openXlsxFile(file: File, signal?: AbortSignal): Promise<XlsxWorkbook> {
  if (!/\.xlsx$/i.test(file.name)) fail('XLSX_TYPE');
  if (file.size > XLSX_FILE_LIMIT) fail('XLSX_LIMIT');
  const buffer = await file.arrayBuffer();
  signal?.throwIfAborted();
  return openXlsxWorkbook(buffer, signal);
}

export async function openXlsxWorkbook(buffer: ArrayBuffer, signal?: AbortSignal): Promise<XlsxWorkbook> {
  if (buffer.byteLength > XLSX_FILE_LIMIT) fail('XLSX_LIMIT');
  const archive = openBoundedOfficeArchive(buffer, name =>
    [typesPart, rootPart, workbookPart, workbookRels, stringsPart, stylesPart].includes(name) || sheetPart.test(name));
  if (archive.hasPart('xl/vbaproject.bin')) fail('XLSX_TYPE');
  const read = async (part: string, size: number, markup: number, abort = signal) => {
    return parse(await archive.readXml(part, size, abort), markup);
  };
  const types = await read(typesPart, metaLimit, 4000);
  if (!is(types, contentNs, 'Types')) fail();
  const overrides = new Map<string, string>();
  for (const el of children(types, contentNs, 'Override')) {
    const part = attr(el, 'PartName');
    if (overrides.has(part.toLowerCase())) fail();
    overrides.set(part.toLowerCase(), attr(el, 'ContentType'));
  }
  if (overrides.get('/' + workbookPart) !== xlsxType) fail('XLSX_TYPE');
  const root = await read(rootPart, metaLimit, 4000);
  if (!is(root, packageNs, 'Relationships')) fail();
  const documents = children(root, packageNs, 'Relationship').filter(e =>
    namespaces.some(n => relationshipType(e) === n.rel + '/officeDocument'));
  if (documents.length !== 1 || !internal(documents[0]) ||
    ![workbookPart, '/' + workbookPart].includes(attr(documents[0], 'Target'))) fail();
  const book = await read(workbookPart, metaLimit, 4000);
  const n = namespaces.find(value => is(book, value.sheet, 'workbook'));
  if (!n) fail();
  const rel = await read(workbookRels, metaLimit, 4000);
  if (!is(rel, packageNs, 'Relationships')) fail();
  const relations = new Map<string, Element>();
  for (const e of children(rel, packageNs, 'Relationship')) {
    const id = attr(e, 'Id');
    if (!id || relations.has(id)) fail();
    relations.set(id, e);
  }
  const list = one(book, n.sheet, 'sheets')!;
  const sheets: Sheet[] = [];
  const workbookSheets = children(list, n.sheet, 'sheet');
  const hiddenParts = new Set<string>();
  const targetPart = (target: string) => target.startsWith('/') ? target.slice(1) : 'xl/' + target;
  for (const el of workbookSheets) {
    if (!['hidden', 'veryHidden'].includes(attr(el, 'state'))) continue;
    const rel = relations.get(el.getAttributeNS(n.rel, 'id') ?? '');
    if (rel && internal(rel) && relationshipType(rel) === n.rel + '/worksheet') {
      hiddenParts.add(targetPart(attr(rel, 'Target')).toLowerCase());
    }
  }
  for (const el of workbookSheets) {
    const state = attr(el, 'state');
    if (['hidden', 'veryHidden'].includes(state)) continue;
    if (state && state !== 'visible') fail();
    const elRel = relations.get(el.getAttributeNS(n.rel, 'id') ?? '');
    if (!elRel || !internal(elRel)) fail();
    if (relationshipType(elRel) !== n.rel + '/worksheet') continue;
    const part = targetPart(attr(elRel, 'Target'));
    if (hiddenParts.has(part.toLowerCase())) fail('XLSX_HIDDEN_ALIAS');
    if (!sheetPart.test(part) || overrides.get('/' + part) !== worksheetType || !archive.hasPart(part)) fail();
    const name = attr(el, 'name');
    if (!name || name.length > 128) fail();
    sheets.push({ name, part });
    if (sheets.length > 30) fail('XLSX_LIMIT');
  }
  if (!sheets.length) fail('XLSX_EMPTY');

  let strings: readonly string[] | undefined;
  async function readStrings(abort?: AbortSignal) {
    if (strings) return strings;
    const references = [...relations.values()].filter(e => relationshipType(e) === n!.rel + '/sharedStrings');
    if (references.length !== 1 || !internal(references[0]) ||
      !['sharedStrings.xml', '/' + stringsPart].includes(attr(references[0], 'Target')) ||
      overrides.get('/' + stringsPart.toLowerCase()) !== stringsType) fail();
    const root = await read(stringsPart, sheetLimit, 75000, abort);
    if (!is(root, n!.sheet, 'sst')) fail();
    strings = children(root, n!.sheet, 'si').map(e => stringText(e, n!.sheet));
    return strings;
  }

  let cachedFormats: readonly NumberFormat[] | undefined;
  async function readNumberFormats(abort?: AbortSignal) {
    if (cachedFormats) return cachedFormats;
    const refs = [...relations.values()].filter(e => relationshipType(e) === n!.rel + '/styles');
    if (!refs.length && !archive.hasPart(stylesPart) && !overrides.has('/' + stylesPart)) return cachedFormats = [];
    if (refs.length !== 1 || !internal(refs[0]) ||
      !['styles.xml', '/' + stylesPart].includes(attr(refs[0], 'Target')) ||
      overrides.get('/' + stylesPart) !== stylesType) fail();
    const ns = n!.sheet;
    const styleSheet = await read(stylesPart, metaLimit, 8000, abort);
    abort?.throwIfAborted();
    if (!is(styleSheet, ns, 'styleSheet')) fail();
    const numFmts = one(styleSheet, ns, 'numFmts', false);
    const customFormats = new Map<string, NumberFormat>();
    let overridesBuiltinDate = false;
    for (const format of numFmts ? children(numFmts, ns, 'numFmt') : []) {
      const id = attr(format, 'numFmtId');
      // A nonstandard redefinition makes the built-in date ID ambiguous.
      if (id === '14') overridesBuiltinDate = true;
      // Other IDs below 164 can denote localized built-in formats.
      if (!/^[1-9]\d{2,8}$/.test(id) || Number(id) < 164) continue;
      if (customFormats.has(id)) fail();
      const pattern = attr(format, 'formatCode');
      customFormats.set(id, {
        zeroWidth: pattern.length >= 2 && pattern.length <= 16 && !/[^0]/.test(pattern) ? pattern.length : 0,
        calendarDate: isXlsxWholeDatePattern(pattern),
      });
    }
    const cellFormats = one(styleSheet, ns, 'cellXfs', false);
    cachedFormats = cellFormats ? children(cellFormats, ns, 'xf').map(format => {
      if (!['', '1', 'true'].includes(attr(format, 'applyNumberFormat'))) return rawNumber;
      const id = attr(format, 'numFmtId');
      return id === '14' && !overridesBuiltinDate
        ? { zeroWidth: 0, calendarDate: true }
        : customFormats.get(id) ?? rawNumber;
    }) : [];
    return cachedFormats;
  }

  function uses1904Calendar() {
    // Strict OOXML or an explicit non-compatibility date base can use other
    // serial semantics. The normal stored-value path still handles them.
    if (n !== namespaces[0] || attr(book, 'conformance') === 'strict') fail('XLSX_DATE_STYLE');
    const properties = one(book, n.sheet, 'workbookPr', false);
    const compatible = properties?.getAttribute('dateCompatibility')?.trim();
    if (compatible !== undefined && !['1', 'true'].includes(compatible)) fail('XLSX_DATE_STYLE');
    const value = properties?.getAttribute('date1904')?.trim();
    if (value === undefined || value === '0' || value === 'false') return false;
    if (value === '1' || value === 'true') return true;
    return fail('XLSX_DATE_STYLE');
  }

  return {
    sheets: sheets.map(({ name }) => ({ name })),
    async load(index, abort, keepZeroPadding = false, cellRange = '', formatCalendarDates = false) {
      const bounds = parseXlsxCellRange(cellRange);
      const sheet = sheets[index];
      if (!sheet || !Number.isInteger(index)) fail();
      const ns = n.sheet;
      const formats = keepZeroPadding || formatCalendarDates ? await readNumberFormats(abort).catch(() => {
        abort?.throwIfAborted();
        return fail(formatCalendarDates ? 'XLSX_DATE_STYLE' : 'XLSX_ZERO_STYLE');
      }) : [];
      let date1904 = false;
      if (formatCalendarDates) {
        try { date1904 = uses1904Calendar(); } catch { fail('XLSX_DATE_STYLE'); }
      }
      let zeroPadded = 0, calendarDates = 0;
      const worksheet = await read(sheet.part, sheetLimit, worksheetMarkupLimit, abort);
      if (!is(worksheet, ns, 'worksheet')) fail();
      const sheetData = one(worksheet, ns, 'sheetData')!;
      const rows = children(sheetData, ns, 'row');
      // A single explicit rectangle can exclude hidden cells. Unknown
      // visibility or a whole-sheet request stays blocked, before conversion.
      const hiddenRows = rows.filter(row => concealmentFlag(row, 'hidden')).map(row => attr(row, 'r'));
      const hiddenColumns = children(worksheet, ns, 'cols').flatMap(cols => children(cols, ns, 'col')
        .filter(col => concealmentFlag(col, 'hidden')).map(col => [attr(col, 'min'), attr(col, 'max')] as const));
      const hiddenByDefault = children(worksheet, ns, 'sheetFormatPr').some(format => concealmentFlag(format, 'zeroHeight'));
      checkXlsxRangeVisibility(bounds, hiddenRows, hiddenColumns, hiddenByDefault);
      const cells = new Map<number, Map<number, string>>();
      let firstRow = Number.POSITIVE_INFINITY, firstCol = Number.POSITIVE_INFINITY;
      let lastRow = 0, lastCol = 0, missingFormulas = 0, seen = 0, chars = 0;
      let shared: readonly string[] | undefined;
      for (const row of rows) {
        for (const cell of children(row, ns, 'c')) {
          abort?.throwIfAborted();
          if (++seen > 26000) fail('XLSX_LIMIT');
          const value = one(cell, ns, 'v', false);
          const inline = one(cell, ns, 'is', false);
          const formula = one(cell, ns, 'f', false);
          if (!value && !inline && !formula) continue; // Style-only cells are not table data.
          const ref = /^([A-Z]{1,3})([1-9]\d{0,6})$/.exec(attr(cell, 'r'));
          const rowNumber = ref ? Number(ref[2]) : 0;
          if (!ref || !rowNumber || (row.hasAttribute('r') && attr(row, 'r') !== ref[2])) fail();
          const colNumber = columnNumber(ref[1]);
          if (bounds) {
            if (rowNumber > 1048576 || colNumber > 16384) fail();
            // Never read values/formulas or shared-string entries for cells outside the requested rectangle.
            if (rowNumber < bounds.firstRow || rowNumber > bounds.lastRow || colNumber < bounds.firstCol || colNumber > bounds.lastCol) continue;
          }
          let text = value ? literal(value) : '';
          if (formula && !text) missingFormulas++;
          const cellType = attr(cell, 't');
          if (cellType === 'inlineStr' && inline) text = stringText(inline, ns);
          else if (cellType === 's' && text) {
            if (!/^(0|[1-9]\d{0,6})$/.test(text)) fail();
            shared ??= await readStrings(abort);
            const ix = Number(text);
            if (ix >= shared.length) fail();
            text = shared[ix];
          } else if (cellType === 'b' && text) {
            if (!['0', '1'].includes(text)) fail();
            text = text === '1' ? 'TRUE' : 'FALSE';
          } else if (!['', 'n', 'inlineStr', 's', 'str', 'b', 'd', 'e'].includes(cellType)) fail();
          // Only format an existing numeric value, including a formula's saved
          // result. Never evaluate the formula or invent a missing value.
          if (formats.length && value && text && (cellType === '' || cellType === 'n')) {
            const style = attr(cell, 's');
            const format = /^(0|[1-9]\d{0,3})(?![\s\S])/.test(style) ? formats[Number(style)] : undefined;
            if (formatCalendarDates && format?.calendarDate) {
              const date = xlsxCalendarDate(text, date1904);
              if (date) { text = date; calendarDates++; }
            } else if (keepZeroPadding && format && format.zeroWidth > text.length &&
              /^(0|[1-9]\d{0,14})(?![\s\S])/.test(text)) {
              text = text.padStart(format.zeroWidth, '0');
              zeroPadded++;
            }
          }
          if (!text && !formula) continue; // Explicit empty cells do not extend the used range.
          if (rowNumber > 1048576 || colNumber > 16384) fail();
          if (text.length > 16000 ||
            (chars += text.length) > TABLE_MAX_BYTES) fail('XLSX_LIMIT');
          let cellsInRow = cells.get(rowNumber);
          if (!cellsInRow) cells.set(rowNumber, cellsInRow = new Map());
          if (cellsInRow.has(colNumber)) fail();
          cellsInRow.set(colNumber, text);
          firstRow = Math.min(firstRow, rowNumber);
          firstCol = Math.min(firstCol, colNumber);
          lastRow = Math.max(lastRow, rowNumber);
          lastCol = Math.max(lastCol, colNumber);
          // Stop before allocating a sparse sheet's rectangular output.
          if (lastRow - firstRow + 1 > TABLE_MAX_RECORDS || lastCol - firstCol + 1 > TABLE_MAX_COLUMNS) fail('XLSX_LIMIT');
        }
      }
      if (!lastRow) fail(bounds ? 'XLSX_RANGE_EMPTY' : 'XLSX_EMPTY');
      if (bounds) ({ firstRow, firstCol, lastRow, lastCol } = bounds);
      const csv = Array.from({ length: lastRow - firstRow + 1 }, (_, r) => {
        const row = cells.get(firstRow + r);
        return Array.from({ length: lastCol - firstCol + 1 }, (_, c) =>
          '"' + (row?.get(firstCol + c) ?? '').replace(/"/g, '""') + '"').join(',');
      }).join('\n');
      if (new TextEncoder().encode(csv).byteLength > TABLE_MAX_BYTES) fail('XLSX_LIMIT');
      const range = columnName(firstCol) + firstRow + ':' + columnName(lastCol) + lastRow;
      const omittedVisuals = ['drawing', 'legacyDrawing', 'legacyDrawingHF', 'picture'].some(name => children(worksheet, ns, name).length > 0);
      return { csv, range, rows: lastRow - firstRow + 1, columns: lastCol - firstCol + 1, missingFormulas,
        merged: !!one(worksheet, ns, 'mergeCells', false), ...(omittedVisuals ? { omittedVisuals: true } : {}),
        ...(keepZeroPadding ? { zeroPadded } : {}), ...(formatCalendarDates ? { calendarDates } : {}) };
    },
  };
}
