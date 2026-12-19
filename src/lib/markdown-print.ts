import { Marked, type Token, type Tokens } from 'marked';

import { PRINT_INPUT_MAX, type PrintNode, type PrintReply, type Tag } from './markdown-print-input';
const MAX_NODES = 15_000;
const MAX_DEPTH = 24;
const lexer = new Marked({ gfm: true });

const titles = ['h1', 'h2', 'h3', 'h4', 'h5', 'h6'] as const;
const entities: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®',
};
const entityText = (text: string) =>
  text.replace(/&(#x[\da-f]{1,8}|#\d{1,10}|amp|lt|gt|quot|apos|nbsp|copy|reg);/gi, (raw, value: string) => {
    const key = value.toLowerCase();
    if (!key.startsWith('#')) return entities[key] ?? raw;
    const n = key.startsWith('#x') ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : '\ufffd';
  });

// The text-only HWPX extractor emits this restricted table syntax for
// merged cells. Translate it directly to inert nodes, never to a DOM or
// general-purpose HTML. Any unrecognized markup or ambiguous span fails closed.
function readHancomTable(raw: string, depth: number, visit: (depth: number) => void): PrintNode {
  let offset = 0;
  const token = /[ \t\n]*(<table>|<tr>|<\/table>|<\/tr>|<td(?: colspan="([1-9][0-9]?)")?(?: rowspan="([1-9][0-9]{0,2})")?>)/y;
  const rows: { tag: 'tr'; children: PrintNode[] }[] = [];
  const covered: number[] = [];
  let lastCovered = 0;
  function next() {
    token.lastIndex = offset;
    const match = token.exec(raw);
    if (!match) throw new Error('Unsupported extracted table');
    offset = token.lastIndex;
    return match;
  }
  if (next()[1] !== '<table>') throw new Error('Unsupported extracted table');
  visit(depth + 1); // tbody
  for (let start = next(); start[1] !== '</table>'; start = next()) {
    if (start[1] !== '<tr>' || rows.length >= 501) throw new Error('Unsupported extracted row');
    visit(depth + 2);
    const rowIndex = rows.length;
    const children: PrintNode[] = [];
    let column = 0;
    for (let cell = next(); cell[1] !== '</tr>'; cell = next()) {
      if (!cell[1].startsWith('<td')) throw new Error('Unsupported extracted cell');
      const colSpan = Number(cell[2] ?? 1), rowSpan = Number(cell[3] ?? 1);
      while ((covered[column] ?? 0) > rowIndex) column++;
      if (column + colSpan > 20 || rowIndex + rowSpan > 501) throw new Error('Extracted table span limit');
      for (let i = column; i < column + colSpan; i++) {
        if ((covered[i] ?? 0) > rowIndex) throw new Error('Overlapping extracted table cells');
        covered[i] = rowIndex + rowSpan;
      }
      column += colSpan;
      lastCovered = Math.max(lastCovered, rowIndex + rowSpan);
      visit(depth + 3);
      const end = raw.indexOf('</td>', offset);
      if (end < 0) throw new Error('Unclosed extracted cell');
      const content = raw.slice(offset, end);
      // A bounded exact break is the only markup inside a cell.
      const parts = content.split('<br>');
      if (parts.some(text => text.includes('<'))) throw new Error('Unsupported extracted cell contents');
      const text: PrintNode[] = [];
      for (let i = 0; i < parts.length; i++) {
        if (i) { visit(depth + 4); text.push({ tag: 'br', children: [] }); }
        if (parts[i]) { visit(depth + 4); text.push(entityText(parts[i])); }
      }
      children.push({ tag: 'td', children: text,
        ...(colSpan > 1 ? { colSpan } : {}), ...(rowSpan > 1 ? { rowSpan } : {}) });
      offset = end + 5;
    }
    if (!children.length && !covered.some(end => end > rowIndex)) throw new Error('Empty extracted row');
    rows.push({ tag: 'tr', children });
  }
  if (!rows.length || lastCovered > rows.length || raw.slice(offset).trim()) throw new Error('Incomplete extracted table');
  return { tag: 'table', children: [{ tag: 'tbody', children: rows }] };
}

// Only the plain-text caller opts into emitting a web address as literal text.
function plainWebAddress(raw: string): string | undefined {
  const address = entityText(raw);
  if (address.length > 2048 || !/^https?:\/\/[^/]/i.test(address) || /[\s\p{C}<>"\\]/u.test(address)) return;
  try {
    const parsed = new URL(address);
    if ((parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
        parsed.hostname && !parsed.username && !parsed.password) return address;
  } catch { /* Keep the label only. */ }
}

export function prepareMarkdownPrint(input: string, hancomReadOnly = false, includePlainWebAddresses = false, wideViewerTables = false): PrintReply {
  if (input.length > PRINT_INPUT_MAX || new TextEncoder().encode(input).length > PRINT_INPUT_MAX) return { error: 'limit' };
  const cleaned = input.replace(/^\uFEFF/, '');
  if (!cleaned.trim()) return { error: 'empty' };
  let hasFallback = false;
  let extractedTables = 0;
  let count = 0;
  let extraLinkBytes = 0;
  const encoder = includePlainWebAddresses ? new TextEncoder() : undefined;
  const limit = new RangeError('print document limit');
  const visit = (depth: number) => {
    if (depth > MAX_DEPTH || ++count > MAX_NODES) throw limit;
  };
  const node = (tag: Tag, children: PrintNode[] = []): PrintNode => ({ tag, children });
  function walk(tokens: Token[], depth: number, inline = false, insideTableCell = false): PrintNode[] {
    const result: PrintNode[] = [];
    const inner = (parts: Token[]) => walk(parts, depth + 1, true, insideTableCell);
    for (const token of tokens) {
      visit(depth);
      // A GFM table cell occupies one source line. Recognize its explicit
      // break without parsing source HTML or carrying attributes into the view.
      if (insideTableCell && inline && token.type === 'html' && /^<br[ \t]*\/?>$/i.test(token.raw)) {
        result.push(node('br'));
        continue;
      }
      switch (token.type) {
        case 'space': case 'def': case 'checkbox': break;
        case 'heading': {
          const t = token as Tokens.Heading;
          result.push(node(titles[t.depth - 1], inner(t.tokens)));
          break;
        }
        case 'paragraph': {
          const t = token as Tokens.Paragraph;
          result.push(node('p', inner(t.tokens)));
          break;
        }
        case 'text': {
          const t = token as Tokens.Text;
          const parts = t.tokens ? inner(t.tokens) : [entityText(t.text)];
          if (inline) result.push(...parts);
          else result.push(node('p', parts));
          break;
        }
        case 'strong': case 'em': case 'del': {
          const t = token as Tokens.Strong | Tokens.Em | Tokens.Del;
          result.push(node(t.type, inner(t.tokens)));
          break;
        }
        case 'escape': result.push((token as Tokens.Escape).text); break;
        case 'codespan': result.push(node('code', [(token as Tokens.Codespan).text])); break;
        case 'code': result.push(node('pre', [node('code', [(token as Tokens.Code).text])])); break;
        case 'br': result.push(node('br')); break;
        case 'hr': result.push(node('hr')); break;
        case 'blockquote':
          result.push(node('blockquote', walk((token as Tokens.Blockquote).tokens, depth + 1)));
          break;
        case 'list': {
          const t = token as Tokens.List;
          const children = t.items.map(item => {
            visit(depth + 1);
            const prefix = item.task ? [node('span', [item.checked ? '☑ ' : '☐ '])] : [];
            return node('li', [...prefix, ...walk(item.tokens, depth + 2)]);
          });
          result.push(t.ordered && typeof t.start === 'number'
            ? { tag: 'ol', start: t.start, children }
            : node(t.ordered ? 'ol' : 'ul', children));
          break;
        }
        case 'table': {
          const t = token as Tokens.Table;
          if (!t.header.length || t.header.length > (wideViewerTables ? 50 : 20) || t.rows.length > 500) throw limit;
          const row = (cells: Tokens.TableCell[], tag: 'th' | 'td') => {
            visit(depth + 1);
            return node('tr', cells.map((cell, i) => {
              visit(depth + 2);
              const align = t.align[i];
              const children = walk(cell.tokens, depth + 1, true, true);
              return align === 'left' || align === 'center' || align === 'right'
                ? { tag, children, align } : node(tag, children);
            }));
          };
          result.push(node('table', [
            node('thead', [row(t.header, 'th')]), node('tbody', t.rows.map(r => row(r, 'td'))),
          ]));
          break;
        }
        case 'link': {
          hasFallback = true;
          const t = token as Tokens.Link;
          // URLs never become href/src or print actions.
          const label = t.tokens.length ? inner(t.tokens) : [entityText(t.text)];
          const address = includePlainWebAddresses ? plainWebAddress(t.href) : undefined;
          if (address && address !== entityText(t.text) && encoder) {
            const suffix = t.text.trim() ? ` (${address})` : address;
            extraLinkBytes += encoder.encode(suffix).byteLength;
            // Repeated references can amplify a long destination far beyond input size.
            if (extraLinkBytes > PRINT_INPUT_MAX) throw limit;
            visit(depth + 1);
            label.push(suffix);
          }
          result.push(node('span', label));
          break;
        }
        case 'image': {
          hasFallback = true;
          const alt = entityText((token as Tokens.Image).text);
          result.push(node('imagePlaceholder', alt ? [alt] : []));
          break;
        }
        case 'html':
          if (hancomReadOnly && !inline && /^[ \t]{0,3}<table(?:[ \t]|>)/i.test(token.raw)) {
            result.push(readHancomTable(token.raw, depth, visit));
            extractedTables++;
            break;
          }
          // Ordinary Markdown still never turns source HTML into elements.
          hasFallback = true;
          result.push(inline ? token.raw : node('p', [token.raw]));
          break;
        default:
          hasFallback = true;
          // Includes raw HTML. React renders this as literal text, never as markup.
          result.push(inline ? token.raw : node('p', [token.raw]));
      }
    }
    return result;
  }
  try {
    const nodes = walk(lexer.lexer(cleaned), 0);
    if (hancomReadOnly && !extractedTables) return { error: 'invalid' };
    return nodes.length ? { nodes, hasFallback } : { error: 'empty' };
  } catch (error) {
    return { error: error === limit || error instanceof RangeError ? 'limit' : 'invalid' };
  }
}
