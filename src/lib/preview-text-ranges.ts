const BLOCKS = new Set([
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'P', 'BLOCKQUOTE', 'PRE', 'LI',
  'OL', 'UL', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH', 'HR', 'BR',
]);
export const PREVIEW_FIND_MAX_QUERY = 100;
export const PREVIEW_FIND_MAX_MATCHES = 200;

type TextPart = { node: Text; start: number; end: number };
type NormalizedEdit = { start: number; end: number; originalStart: number; originalEnd: number };

function indexCanonicalText(text: string, segmenter: Intl.Segmenter) {
  const edits: NormalizedEdit[] = [];
  let delta = 0;
  for (const { segment, index } of segmenter.segment(text)) {
    const nfc = segment.normalize('NFC');
    if (nfc === segment) continue;
    const start = index + delta;
    edits.push({ start, end: start + nfc.length, originalStart: index, originalEnd: index + segment.length });
    delta += nfc.length - segment.length;
  }
  return {
    offset(index: number, end: boolean) {
      // Find the latest changed grapheme at or before this UTF-16 offset.
      let lo = 0, hi = edits.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        if (edits[mid].start <= index) lo = mid + 1;
        else hi = mid;
      }
      const edit = edits[lo - 1];
      if (!edit) return index;
      if (index >= edit.end) return index + edit.originalEnd - edit.end;
      if (index === edit.start) return edit.originalStart;
      return end ? edit.originalEnd : edit.originalStart;
    },
  };
}


/** Search copied preview text only. Inline formatting can split a phrase; separate paragraphs/cells cannot join it. */
export function findPreviewTextRanges(root: HTMLElement, query: string): { ranges: Range[]; limited: boolean } {
  const needle = query.trim();
  const ranges: Range[] = [];
  if (!needle || needle.length > PREVIEW_FIND_MAX_QUERY) return { ranges, limited: false };
  const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter() : undefined;
  const literal = new RegExp((segmenter ? needle.normalize('NFC') : needle).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'giu');
  let parts: TextPart[] = [];
  let segments: string[] = [];
  let length = 0;
  let limited = false;

  function finish() {
    if (!length || limited) return;
    const source = segments.join('');
    const nfc = segmenter ? source.normalize('NFC') : source;
    const indexed = segmenter && nfc !== source ? indexCanonicalText(source, segmenter) : undefined;
    literal.lastIndex = 0;
    let cursor = 0;
    for (let match = literal.exec(nfc); match; match = literal.exec(nfc)) {
      if (ranges.length === PREVIEW_FIND_MAX_MATCHES) { limited = true; break; }
      const matchEnd = match.index + match[0].length;
      const start = indexed?.offset(match.index, false) ?? match.index;
      const end = indexed?.offset(matchEnd, true) ?? matchEnd;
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
