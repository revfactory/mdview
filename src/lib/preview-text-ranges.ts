const BLOCKS = new Set([
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P', 'BLOCKQUOTE', 'PRE', 'LI',
  'OL', 'UL', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'HR', 'BR',
]);
export const PREVIEW_FIND_MAX_QUERY = 100;
export const PREVIEW_FIND_MAX_MATCHES = 200;

type TextPart = { node: Text; start: number; end: number };

/** Search copied preview text only. Inline formatting can split a phrase; separate paragraphs/cells cannot join it. */
export function findPreviewTextRanges(root: HTMLElement, query: string): { ranges: Range[]; limited: boolean } {
  const needle = query.trim();
  const ranges: Range[] = [];
  if (!needle || needle.length > PREVIEW_FIND_MAX_QUERY) return { ranges, limited: false };
  const literal = new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
  let parts: TextPart[] = [];
  let segments: string[] = [];
  let length = 0;
  let limited = false;

  function finish() {
    if (!length || limited) return;
    const text = segments.join('');
    literal.lastIndex = 0;
    let cursor = 0;
    for (let match = literal.exec(text); match; match = literal.exec(text)) {
      if (ranges.length === PREVIEW_FIND_MAX_MATCHES) { limited = true; break; }
      const start = match.index;
      const end = start + match[0].length;
      while (parts[cursor].end <= start) cursor++;
      let last = cursor;
      while (parts[last].end < end) last++;
      const range = root.ownerDocument.createRange();
      range.setStart(parts[cursor].node, start - parts[cursor].start);
      range.setEnd(parts[last].node, end - parts[last].start);
      ranges.push(range);
    }
    parts = [];
    segments = [];
    length = 0;
  }

  function walk(node: Node) {
    if (limited) return;
    if (node.nodeType === 3 && node.textContent) {
      const part = node.textContent;
      parts.push({ node: node as Text, start: length, end: length + part.length });
      segments.push(part);
      length += part.length;
    } else if (node.nodeType === 1) {
      const block = BLOCKS.has(node.nodeName);
      if (block) finish();
      for (const child of node.childNodes) walk(child);
      if (block) finish();
    }
  }

  walk(root);
  finish();
  return { ranges, limited };
}
