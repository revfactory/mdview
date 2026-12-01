import type { WordGridInputCell } from './docx-to-markdown';

type Anchor = { text: string; col: number; columns: number; rows: number };
export type WordGrid = { columns: number; rows: Anchor[][] };

const MAX_COLUMNS = 40;
const MAX_ROWS = 256;
const MAX_COORDINATES = 8_000;

/** Resolves canonical OOXML gridSpan/vMerge after caller rejects nested/offset/unknown cells. */
export function resolveWordGrid(rows: readonly (readonly WordGridInputCell[])[], declaredColumns?: number): WordGrid | undefined {
  if (!rows.length || rows.length > MAX_ROWS || !rows[0].length) return;
  const out: Anchor[][] = [];
  let active = new Map<number, Anchor>();
  let columns = 0;
  for (const source of rows) {
    if (!source.length || source.length > MAX_COLUMNS) return;
    const target: Anchor[] = [];
    const next = new Map<number, Anchor>();
    let col = 0;
    for (const cell of source) {
      if (!Number.isInteger(cell.columns) || cell.columns < 1 || col + cell.columns > MAX_COLUMNS) return;
      if (cell.vertical === 'continue') {
        const previous = active.get(col);
        if (!previous || previous.columns !== cell.columns || cell.text.trim()) return;
        previous.rows++;
        next.set(col, previous);
      } else {
        const anchor = { text: cell.text, col, columns: cell.columns, rows: 1 };
        target.push(anchor);
        if (cell.vertical === 'restart') next.set(col, anchor);
        else if (cell.vertical !== 'none') return;
      }
      col += cell.columns;
    }
    if (!columns) {
      columns = col;
      if (columns * rows.length > MAX_COORDINATES || (declaredColumns !== undefined && declaredColumns !== columns)) return;
    } else if (col !== columns) return;
    for (const [start, cell] of active) if (next.get(start) !== cell && cell.rows === 1) return;
    // Do not write an empty HWPX row where vertical merges cover every cell.
    if (!target.length) return;
    out.push(target);
    active = next;
  }
  if ([...active.values()].some(cell => cell.rows === 1)) return;
  // Common malformed forms and any continuation carrying unexpected text fell
  // back above. New anchor texts and individual geometry are preserved.
  return { columns, rows: out };
}

