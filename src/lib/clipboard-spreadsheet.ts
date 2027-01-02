import { TABLE_MAX_BYTES, TABLE_MAX_COLUMNS, TABLE_MAX_RECORDS } from './delimited-to-markdown';

const HTML_NS = 'http://www.w3.org/1999/xhtml';
const INLINE = new Set(['span', 'font', 'a', 'b', 'strong', 'i', 'em', 'u', 's', 'small', 'sup', 'sub']);
const MAX_NODES = 40_000;
const MAX_CELL = 32_767;

function hidden(el: Element): boolean {
  return el.hasAttribute('hidden') ||
    /(?:^|;)\s*(?:display\s*:\s*none|visibility\s*:\s*(?:hidden|collapse))\b/i.test(el.getAttribute('style') ?? '');
}

export type CopiedSpreadsheet = { tsv: string; rows: number; columns: number };

// Selection offsets are from the live textarea, whose line breaks are LF even
// when React's previous value or the clipboard contains CRLF.
export function insertClipboardPlainText(value: string, start: number, end: number, raw: string) {
  if (!raw || raw.length > 2 * TABLE_MAX_BYTES) return;
  const plain = raw.replace(/\r\n?/g, '\n');
  const next = value.slice(0, start) + plain + value.slice(end);
  if (next.length > TABLE_MAX_BYTES || new TextEncoder().encode(next).length > TABLE_MAX_BYTES) return;
  return { value: next, caret: start + plain.length };
}

/** An optional text-only alternative to ordinary clipboard paste. Never mounts HTML. */
export function copiedSpreadsheet(html: string, doc: Document = document): CopiedSpreadsheet | undefined {
  if (!html || html.length > 2 * TABLE_MAX_BYTES || !/<table[\s>]/i.test(html)) return;
  const template = doc.createElement('template');
  template.innerHTML = html;
  const tables = template.content.querySelectorAll('table');
  if (tables.length !== 1) return;
  const table = tables[0];
  if (table.namespaceURI !== HTML_NS || hidden(table) || table.querySelector('caption') ||
    Array.from(table.querySelectorAll('col, colgroup, thead, tbody, tfoot, tr')).some(hidden)) return;
  const rows = Array.from(table.rows);
  const columns = rows[0]?.cells.length ?? 0;
  if (!columns || columns > TABLE_MAX_COLUMNS || rows.length > TABLE_MAX_RECORDS) return;

  let nodes = 0;
  function text(node: Node, depth: number): string | undefined {
    if (depth > 32 || ++nodes > MAX_NODES) return;
    if (node.nodeType === 3) return node.nodeValue ?? '';
    if (node.nodeType === 8) return '';
    if (node.nodeType !== 1) return;
    const el = node as Element;
    if (el.namespaceURI !== HTML_NS || hidden(el)) return;
    if (el.localName === 'br') return '\n';
    if (depth && !INLINE.has(el.localName)) return;
    let value = '';
    for (const child of el.childNodes) {
      const part = text(child, depth + 1);
      if (part === undefined) return;
      value += part;
      if (value.length > MAX_CELL) return;
    }
    return value;
  }

  const body: string[] = [];
  let nonempty = false;
  for (const row of rows) {
    if (row.cells.length !== columns) return;
    const fields: string[] = [];
    for (const cell of row.cells) {
      if (cell.rowSpan !== 1 || cell.colSpan !== 1) return;
      const value = text(cell, 0);
      if (value === undefined || /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)) return;
      if (value.trim()) nonempty = true;
      fields.push(/["\t\r\n]/.test(value) || !value || (value.startsWith('\uFEFF') && body.length === 0 && fields.length === 0)
        ? '"' + value.replaceAll('"', '""') + '"' : value);
    }
    body.push(fields.join('\t'));
  }
  const tsv = body.join('\n');
  if (!nonempty || new TextEncoder().encode(tsv).length > TABLE_MAX_BYTES) return;
  return { tsv, rows: rows.length, columns };
}
