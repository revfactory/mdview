type ParsedCell = { colSpan: number; rowSpan: number; encodedText: string };
type PositionedCell = ParsedCell & { row: number; col: number };
export type HwpWordTableCell = { cols: number; encodedText: string; vertical?: 'restart' | 'continue' };
export type HwpWordTable = { columns: number; rows: HwpWordTableCell[][] };

export class UnsupportedHwpWordTable extends Error {
  constructor() { super('unsupported HWP table'); this.name = 'UnsupportedHwpWordTable'; }
}

const MAX_ROWS = 120;
const MAX_COLS = 24;
const MAX_CELLS = 1800;

/** Accept only the flat, escaped table subset produced by the HWP parser. */
export function parseHwpWordTable(raw: string): HwpWordTable | null {
  if (raw.length > 256 * 1024) return null;
  let cursor = 0;
  function take(re: RegExp) {
    re.lastIndex = cursor;
    const match = re.exec(raw);
    if (match) cursor = re.lastIndex;
    return match;
  }
  const whitespace = () => { take(/\s*/y); };
  whitespace();
  if (!take(/<table>/y)) return null;
  const rows: ParsedCell[][] = [];
  let count = 0;
  for (;;) {
    whitespace();
    if (take(/<\/table>/y)) break;
    if (!take(/<tr>/y) || rows.length === MAX_ROWS) return null;
    const row: ParsedCell[] = [];
    for (;;) {
      whitespace();
      if (take(/<\/tr>/y)) break;
      if (++count > MAX_CELLS || !take(/<td/y)) return null;
      let colSpan = 1, rowSpan = 1, colSeen = false, rowSeen = false;
      for (;;) {
        if (take(/>/y)) break;
        const attr = take(/ (colspan|rowspan)="([1-9]\d{0,2})"/y);
        if (!attr) return null;
        const value = Number(attr[2]);
        if (attr[1] === 'colspan') {
          if (colSeen || value > MAX_COLS) return null;
          colSeen = true; colSpan = value;
        } else {
          if (rowSeen || value > MAX_ROWS) return null;
          rowSeen = true; rowSpan = value;
        }
      }
      const pieces: string[] = [];
      for (;;) {
        const next = raw.indexOf('<', cursor);
        if (next < 0) return null;
        pieces.push(raw.slice(cursor, next));
        cursor = next;
        if (take(/<\/td>/y)) break;
        if (!take(/<br\s*\/?>/y)) return null; // Nested tables or unexpected HTML remain recoverable as Markdown.
        pieces.push('\n');
      }
      row.push({ colSpan, rowSpan, encodedText: pieces.join('') });
    }
    rows.push(row);
  }
  whitespace();
  if (cursor !== raw.length || !rows.length || !count) return null;

  const grid = rows.map(() => Array<PositionedCell | undefined>(MAX_COLS).fill(undefined));
  let columns = 0;
  for (const [row, cells] of rows.entries()) {
    let col = 0;
    for (const cell of cells) {
      while (col < MAX_COLS && grid[row][col]) col++;
      if (row + cell.rowSpan > rows.length || col + cell.colSpan > MAX_COLS) return null;
      const placed = { ...cell, row, col };
      for (let r = row; r < row + cell.rowSpan; r++) {
        for (let c = col; c < col + cell.colSpan; c++) {
          if (grid[r][c]) return null;
          grid[r][c] = placed;
        }
      }
      col += cell.colSpan;
      columns = Math.max(columns, col);
    }
  }
  const output: HwpWordTableCell[][] = [];
  for (const [row, slots] of grid.entries()) {
    const cells: HwpWordTableCell[] = [];
    for (let col = 0; col < columns;) {
      const cell = slots[col];
      if (!cell || cell.col !== col) return null; // Do not silently pad or shift malformed rows.
      const follow = cell.row !== row;
      cells.push({ cols: cell.colSpan, encodedText: follow ? '' : cell.encodedText,
        ...(cell.rowSpan > 1 ? { vertical: follow ? 'continue' : 'restart' } as const : {}) });
      col += cell.colSpan;
    }
    output.push(cells);
  }
  return { columns, rows: output };
}
