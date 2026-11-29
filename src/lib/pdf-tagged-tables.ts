import type { PdfPageTable, PdfTextItem } from './pdf-to-markdown';

type Node = { role?: string; type?: string; id?: string; children?: Node[]; rowSpan?: number; colSpan?: number; scope?: string };
export type MarkedPageItem = PdfTextItem | {
  type: 'beginMarkedContent' | 'beginMarkedContentProps' | 'endMarkedContent';
  id?: string | null;
};

const MAX_TREE_NODES = 20_000;
const MAX_DEPTH = 40;
const MAX_ROWS = 250;
const MAX_COLUMNS = 24;
const ROW_GROUPS = new Set(['THead', 'TBody', 'TFoot']);
const TEXT_ROLES = new Set(['P', 'Span', 'Div', 'NonStruct']);
const TABLE_STRUCTURE = new Set(['Table', 'TR', 'TH', 'TD', ...ROW_GROUPS]);

/** Only consume a rectangular tagged table when the text source is unambiguous. */
type TaggedTablePlan = string[][][][];

export function taggedTablePlan(root: Node | null): TaggedTablePlan | undefined {
  if (!root) return;
  let size = 0;
  const ids = new Map<string, number>();
  const tables: Node[] = [];
  function scan(node: Node, depth: number, insideTable = false): boolean {
    if (++size > MAX_TREE_NODES || depth > MAX_DEPTH) return false;
    if (node.type === 'content' && node.id) ids.set(node.id, (ids.get(node.id) ?? 0) + 1);
    if (node.role === 'Table') {
      if (insideTable) return false;
      tables.push(node);
      insideTable = true;
    }
    return (node.children ?? []).every(child => scan(child, depth + 1, insideTable));
  }
  if (!scan(root, 0) || !tables.length) return;

  const result: TaggedTablePlan = [];
  for (const table of tables) {
    const rows = (table.children ?? []).flatMap(node =>
      node.role && ROW_GROUPS.has(node.role) ? node.children ?? [] : [node]);
    const columns = rows[0]?.children?.length ?? 0;
    if (rows.length < 2 || rows.length > MAX_ROWS || columns < 2 || columns > MAX_COLUMNS) return;

    const plan: string[][][] = [];
    for (const [index, row] of rows.entries()) {
      if (row.role !== 'TR' || row.children?.length !== columns) return;
      const planRow: string[][] = [];
      for (const cell of row.children) {
        if (cell.role !== (index ? 'TD' : 'TH') || (cell.rowSpan ?? 1) !== 1 || (cell.colSpan ?? 1) !== 1
          || (cell.scope !== undefined && cell.scope !== 'Column')) return;
        const leaves: string[] = [];
        function cellText(node: Node): boolean {
          if (node.type === 'content' && node.id && ids.get(node.id) === 1 && !node.children?.length) {
            leaves.push(node.id);
            return true;
          }
          return !!node.role && !TABLE_STRUCTURE.has(node.role) && TEXT_ROLES.has(node.role)
            && !!node.children?.length && node.children.every(cellText);
        }
        if (!cell.children?.length || !cell.children.every(cellText) || !leaves.length) return;
        planRow.push(leaves);
      }
      plan.push(planRow);
    }
    result.push(plan);
  }
  return result;
}

export function matchTaggedTables(plan: TaggedTablePlan, source: MarkedPageItem[]): {
  items: PdfTextItem[];
  tables: PdfPageTable[];
} | undefined {
  const wanted = new Set(plan.flat(3));
  const stack: (string | undefined)[] = [];
  const seen = new Set<string>();
  const byId = new Map<string, number[]>();
  const items: PdfTextItem[] = [];
  for (const item of source) {
    if ('str' in item) {
      const id = stack.at(-1);
      if (id && wanted.has(id)) {
        const indexes = byId.get(id) ?? [];
        indexes.push(items.length);
        byId.set(id, indexes);
      }
      items.push(item);
    } else if (item.type === 'endMarkedContent') {
      if (!stack.length) return;
      stack.pop();
    } else {
      const id = item.id ?? undefined;
      if (id && wanted.has(id)) {
        if (seen.has(id)) return;
        seen.add(id);
      }
      stack.push(id);
      if (stack.length > MAX_DEPTH) return;
    }
  }
  if (stack.length || byId.size !== wanted.size) return;

  const tables: PdfPageTable[] = [];
  for (const table of plan) {
    let first = -1;
    let last = -1;
    const rows: PdfTextItem[][][] = [];
    for (const row of table) {
      const values: PdfTextItem[][] = [];
      for (const cell of row) {
        let cellStart = -1;
        for (const id of cell) {
          const indexes = byId.get(id);
          if (!indexes) return;
          for (const index of indexes) {
            if (index <= last) return;
            // Never remove unclaimed visible text between table cells.
            if (last >= 0) {
              for (let i = last + 1; i < index; i++) if (items[i].str.trim()) return;
            } else first = index;
            if (cellStart < 0) cellStart = index;
            last = index;
          }
        }
        if (cellStart < 0) return;
        const cellItems = items.slice(cellStart, last + 1);
        if (!cellItems.some(item => item.str.trim())) return;
        values.push(cellItems);
      }
      rows.push(values);
    }
    tables.push({ start: first, end: last + 1, rows });
  }
  tables.sort((a, b) => a.start - b.start);
  if (tables.some((table, i) => table.start < 0 || (i > 0 && table.start < tables[i - 1].end))) return;
  return { items, tables };
}
