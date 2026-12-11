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

export function prepareMarkdownPrint(input: string): PrintReply {
  if (input.length > PRINT_INPUT_MAX || new TextEncoder().encode(input).length > PRINT_INPUT_MAX) return { error: 'limit' };
  const cleaned = input.replace(/^\uFEFF/, '');
  if (!cleaned.trim()) return { error: 'empty' };
  let hasFallback = false;
  let count = 0;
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
          if (!t.header.length || t.header.length > 20 || t.rows.length > 500) throw limit;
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
          result.push(node('span', t.tokens.length ? inner(t.tokens) : [entityText(t.text)]));
          break;
        }
        case 'image': {
          hasFallback = true;
          const alt = entityText((token as Tokens.Image).text);
          result.push(node('imagePlaceholder', alt ? [alt] : []));
          break;
        }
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
    return nodes.length ? { nodes, hasFallback } : { error: 'empty' };
  } catch (error) {
    return { error: error === limit || error instanceof RangeError ? 'limit' : 'invalid' };
  }
}
