import type { PrintNode } from './markdown-print-input';

export const VIEWER_OUTLINE_MAX = 80;
const LABEL_MAX = 100;
const LABEL_SCAN_MAX = LABEL_MAX * 2 + 2;
type ElementNode = Exclude<PrintNode, string>;
type OutlineEntry = { id: string; label: string; level: number };

function headingLevel(tag: ElementNode['tag']) {
  return /^h[1-6]$/.test(tag) ? Number(tag[1]) : 0;
}

function headingLabel(nodes: PrintNode[]): string {
  let label = '';
  function collect(children: PrintNode[]) {
    for (const child of children) {
      if (label.length >= LABEL_SCAN_MAX) return;
      if (typeof child === 'string') label += child.slice(0, LABEL_SCAN_MAX - label.length);
      else if (child.tag === 'br') label += ' ';
      else collect(child.children);
    }
  }
  collect(nodes);
  const normalized = Array.from(label.replace(/\s+/g, ' ').trim());
  return normalized.length > LABEL_MAX || label.length >= LABEL_SCAN_MAX
    ? normalized.slice(0, LABEL_MAX).join('') + '…'
    : normalized.join('');
}

/** The viewer indexes its already bounded, inert preview tree, not raw source HTML. */
export function buildViewerOutline(nodes: PrintNode[]) {
  const entries: OutlineEntry[] = [];
  const ids = new Map<ElementNode, string>();
  let limited = false;
  function visit(children: PrintNode[]) {
    for (const node of children) {
      if (limited) return;
      if (typeof node === 'string') continue;
      const level = headingLevel(node.tag);
      if (level) {
        const label = headingLabel(node.children);
        if (!label) continue;
        if (entries.length >= VIEWER_OUTLINE_MAX) { limited = true; return; }
        const id = 'md-view-heading-' + (entries.length + 1);
        entries.push({ id, label, level });
        ids.set(node, id);
      } else {
        visit(node.children);
      }
    }
  }
  visit(nodes);
  return { entries, ids, limited };
}
