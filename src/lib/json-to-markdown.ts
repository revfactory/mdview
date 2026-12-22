// Turn JSON records into an inert GFM table without rounding number tokens
// or silently accepting duplicate field names. No evaluations or I/O.
export const JSON_TABLE_MAX_BYTES = 256 * 1024;
export const JSON_TABLE_MAX_ROWS = 500;
export const JSON_TABLE_MAX_COLUMNS = 50;
const MAX_DEPTH = 32;
const MAX_OUTPUT_BYTES = 1024 * 1024;
const encoder = new TextEncoder();

export type JsonTableErrorCode = 'empty' | 'size' | 'syntax' | 'duplicate' | 'depth' | 'shape' | 'rows' | 'columns' | 'choices';
export class JsonTableError extends Error {
  constructor(readonly code: JsonTableErrorCode, readonly recordCount?: number, readonly lineNumber?: number) {
    super(code);
  }
}

type JsonNumber = { digits: string };
type JsonObject = Map<string, JsonValue>;
type JsonValue = null | boolean | string | JsonNumber | JsonObject | JsonValue[];

function parse(source: string): JsonValue {
  let i = 0;
  const space = /[ \t\r\n]*/y;
  // Each token has definite bounds. Strings are unescaped using the native
  // parser; number literals are retained as written instead of becoming Number.
  const quoted = /"(?:[^"\\\u0000-\u001f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/y;
  const scalar = /true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;
  const syntax = (): never => { throw new JsonTableError('syntax'); };
  const skip = () => { space.lastIndex = i; space.exec(source); i = space.lastIndex; };
  const take = (ch: string) => {
    skip();
    if (source[i] !== ch) return false;
    i++;
    return true;
  };
  function readString() {
    quoted.lastIndex = i;
    const match = quoted.exec(source);
    if (!match) return syntax();
    i = quoted.lastIndex;
    return JSON.parse(match[0]) as string;
  }
  function value(depth: number): JsonValue {
    if (depth > MAX_DEPTH) throw new JsonTableError('depth');
    skip();
    if (take('{')) {
      const obj: JsonObject = new Map();
      if (take('}')) return obj;
      do {
        skip();
        const key = readString();
        if (obj.has(key)) throw new JsonTableError('duplicate');
        if (!take(':')) return syntax();
        obj.set(key, value(depth + 1));
      } while (take(','));
      return take('}') ? obj : syntax();
    }
    if (take('[')) {
      const items: JsonValue[] = [];
      if (take(']')) return items;
      do { items.push(value(depth + 1)); } while (take(','));
      return take(']') ? items : syntax();
    }
    if (source[i] === '"') return readString();
    scalar.lastIndex = i;
    const match = scalar.exec(source);
    if (!match) return syntax();
    i = scalar.lastIndex;
    switch (match[0]) {
      case 'true': return true;
      case 'false': return false;
      case 'null': return null;
      default: return { digits: match[0] };
    }
  }
  const parsed = value(0);
  skip();
  if (i !== source.length) return syntax();
  return parsed;
}

function asJson(value: JsonValue): string {
  if (value instanceof Map) return '{' + [...value].map(([key, v]) => JSON.stringify(key) + ':' + asJson(v)).join(',') + '}';
  if (Array.isArray(value)) return '[' + value.map(asJson).join(',') + ']';
  if (value !== null && typeof value === 'object') return value.digits;
  return JSON.stringify(value);
}

function visibleCell(text: string) {
  return /[\u0000-\u001f\u007f-\u009f\uD800-\uDFFF]/u.test(text) ? JSON.stringify(text)
    .replace(/[\u007f-\u009f]/g, c => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0')) : text;
}

function plainCell(visible: string) {
  // Leave no pipes, markup, native link syntax or bare URL/email autolinks.
  const safe = visible.replace(/[!$&*@<>\x60_~\\|\[\]():]/g, c => '&#' + c.charCodeAt(0) + ';')
    .replace(/www\./gi, m => m.slice(0, -1) + '&#46;');
  const first = safe.length - safe.trimStart().length;
  if (first === safe.length) return [...safe].map(c => '&#' + c.charCodeAt(0) + ';').join('');
  const last = safe.trimEnd().length;
  const encodeSpaces = (part: string) => [...part].map(c => '&#' + c.charCodeAt(0) + ';').join('');
  return encodeSpaces(safe.slice(0, first)) + safe.slice(first, last) + encodeSpaces(safe.slice(last));
}

function boundedSource(raw: string): string {
  if (raw.length > JSON_TABLE_MAX_BYTES || encoder.encode(raw).byteLength > JSON_TABLE_MAX_BYTES) throw new JsonTableError('size');
  if (!raw.trim()) throw new JsonTableError('empty');
  return raw.replace(/^\uFEFF/, '');
}

function parseInput(raw: string): JsonValue {
  return parse(boundedSource(raw));
}

function parseJsonLines(raw: string): JsonObject[] {
  const source = boundedSource(raw);
  const records: JsonObject[] = [];
  for (const [index, line] of source.split('\n').entries()) {
    if (/^[ \t\r]*$/.test(line)) continue;
    try {
      const record = parse(line);
      if (!(record instanceof Map)) throw new JsonTableError('shape');
      records.push(record);
    } catch (cause) {
      if (cause instanceof JsonTableError) throw new JsonTableError(cause.code, undefined, index + 1);
      throw cause;
    }
  }
  return records;
}

export type JsonArrayChoice = { path: string[]; label: string; rows: number };
export function findJsonRecordArrays(raw: string): JsonArrayChoice[] {
  return recordArrays(parseInput(raw));
}

function recordArrays(parsed: JsonValue): JsonArrayChoice[] {
  const choices: JsonArrayChoice[] = [];
  function walk(node: JsonValue, path: string[]) {
    if (Array.isArray(node)) {
      if (node.length && node.every(item => item instanceof Map) &&
          node.some(item => item instanceof Map && item.size > 0)) {
        choices.push({ path, label: '$' + path.map(key => '[' + JSON.stringify(key) + ']').join(''), rows: node.length });
        if (choices.length > 50) throw new JsonTableError('choices');
      }
    } else if (node instanceof Map) {
      for (const [key, value] of node) walk(value, [...path, key]);
    }
  }
  if (parsed instanceof Map) walk(parsed, []);
  return choices;
}

export function inspectJsonObject(raw: string) {
  const parsed = parseInput(raw);
  if (!(parsed instanceof Map) || !parsed.size) throw new JsonTableError('shape');
  const choices = recordArrays(parsed);
  return choices.length
    ? { kind: 'choices' as const, choices }
    : { kind: 'table' as const, table: recordTable([parsed]) };
}

export type JsonRecordRange = { first: number; last: number };

export function validJsonRecordRange(range: JsonRecordRange, rows: number): boolean {
  return Number.isSafeInteger(range.first) && Number.isSafeInteger(range.last)
    && range.first >= 1 && range.last >= range.first && range.last <= rows
    && range.last - range.first + 1 <= JSON_TABLE_MAX_ROWS;
}

export type JsonTableFormat = 'json' | 'jsonl';

export function jsonToMarkdown(raw: string, path: readonly string[] = [], range?: JsonRecordRange, format: JsonTableFormat = 'json') {
  let parsed: JsonValue | undefined = format === 'jsonl' ? parseJsonLines(raw) : parseInput(raw);
  for (const key of path) {
    if (!(parsed instanceof Map)) throw new JsonTableError('shape');
    parsed = parsed.get(key);
  }
  if (!Array.isArray(parsed) || !parsed.length) throw new JsonTableError('shape');
  if (!parsed.every(item => item instanceof Map)) throw new JsonTableError('shape');
  if (range ? !validJsonRecordRange(range, parsed.length) : parsed.length > JSON_TABLE_MAX_ROWS) {
    throw new JsonTableError('rows', parsed.length);
  }
  return recordTable(range ? parsed.slice(range.first - 1, range.last) : parsed);
}

function recordTable(chosen: JsonObject[]) {
  const columns = new Set<string>();
  const records: JsonObject[] = [];
  for (const item of chosen) {
    for (const key of item.keys()) {
      columns.add(key);
      if (columns.size > JSON_TABLE_MAX_COLUMNS) throw new JsonTableError('columns');
    }
    records.push(item);
  }
  if (!columns.size) throw new JsonTableError('shape');
  const headers = [...columns];
  const line = (cells: string[]) => '| ' + cells.join(' | ') + ' |\n';
  const visibleHeaders = headers.map(visibleCell);
  const preview = { headers: [] as string[], rows: [] as string[][], clippedCells: false };
  const limit = 8;
  function clip(value: string) {
    let offset = 0;
    let length = 0;
    for (const character of value) {
      if (length === 160) {
        preview.clippedCells = true;
        return value.slice(0, offset) + '…';
      }
      offset += character.length;
      length++;
    }
    return value;
  }
  preview.headers = visibleHeaders.slice(0, limit).map(clip);
  const lines = [line(visibleHeaders.map(plainCell)), line(headers.map(() => '---'))];
  let bytes = encoder.encode(lines.join('')).byteLength;
  if (bytes > MAX_OUTPUT_BYTES) throw new JsonTableError('size');
  for (const record of records) {
    const cells = headers.map(key => {
      const v = record.get(key);
      return v === undefined ? '' : visibleCell(typeof v === 'string' ? v : asJson(v));
    });
    if (preview.rows.length < limit) preview.rows.push(cells.slice(0, limit).map(clip));
    const row = line(cells.map(plainCell));
    bytes += encoder.encode(row).byteLength;
    if (bytes > MAX_OUTPUT_BYTES) throw new JsonTableError('size');
    lines.push(row);
  }
  return { markdown: lines.join(''), rows: records.length, columns: headers.length, preview };
}
