const DEFAULT_CELL_MIN_WIDTH = 25;
const MAX_TABLE_CELLS = 1000;

function attributesAre(el: HTMLElement, allowed: string[]) {
  return Array.from(el.attributes).every(attr => allowed.includes(attr.name));
}

function elementsAre(el: HTMLElement, allowed: string[]) {
  return Array.from(el.childNodes).every(node => node.nodeType === 1
    ? allowed.includes((node as HTMLElement).tagName)
    : node.nodeType === 3 && !node.textContent?.trim());
}

function literal(value: string) {
  return value
    .replace(/[&<>\x60*_\[\]~\\!|#=:$@]/g, c => '&#' + c.charCodeAt(0) + ';')
    .replace(/www\./gi, match => match.slice(0, -1) + '&#46;');
}

/** Only the editor's default, rectangular, plain-text tables can be exported losslessly as pipe tables. */
export function portableEditorTable(node: HTMLElement): string | undefined {
  if (node.tagName !== 'TABLE' || !node.hasAttribute('data-id')
    || !attributesAre(node, ['data-id', 'style']) || !elementsAre(node, ['COLGROUP','TBODY'])) return;
  const [columns, body] = Array.from(node.children) as HTMLElement[];
  if (node.children.length !== 2 || columns?.tagName !== 'COLGROUP' || body?.tagName !== 'TBODY'
    || !attributesAre(columns, []) || !attributesAre(body, [])
    || !elementsAre(columns, ['COL']) || !elementsAre(body, ['TR'])) return;
  const width = columns.children.length;
  if (!width || body.children.length < 2 || body.children.length * width > MAX_TABLE_CELLS) return;
  if (!new RegExp('^min-width:\\s*' + width * DEFAULT_CELL_MIN_WIDTH + 'px;?$').test(node.getAttribute('style') ?? '')) return;
  if (Array.from(columns.children).some(col => !attributesAre(col as HTMLElement, ['style'])
    || !/^min-width:\s*25px;?$/.test(col.getAttribute('style') ?? ''))) return;
  const rows: string[] = [];
  for (const [i, row] of Array.from(body.children).entries()) {
    const tag = i === 0 ? 'TH' : 'TD';
    if (!attributesAre(row as HTMLElement, ['data-id']) || !elementsAre(row as HTMLElement, [tag]) || row.children.length !== width) return;
    const cells: string[] = [];
    for (const cell of Array.from(row.children) as HTMLElement[]) {
      if (!attributesAre(cell, ['data-id']) || !elementsAre(cell, ['P']) || cell.children.length !== 1) return;
      const p = cell.firstElementChild as HTMLElement;
      const value = p.textContent ?? '';
      if (!attributesAre(p, ['data-id']) || Array.from(p.childNodes).some(child => child.nodeType !== 3)
        || value !== value.trim() || /[^\S ]| {2}/.test(value)) return;
      cells.push(literal(value));
    }
    // A visually empty first row is not a useful heading. Retain the original HTML.
    if (i === 0 && cells.every(value => !value)) return;
    rows.push('| ' + cells.join(' | ') + ' |');
  }
  const delimiter = '| ' + Array.from({ length: width }, () => '---').join(' | ') + ' |';
  return [rows[0], delimiter, ...rows.slice(1)].join('\n');
}
