import { prepareMarkdownPrint } from './markdown-print';
import type { PrintNode, PrintReply } from './markdown-print-input';

export type PlainTextReply = { text: string; hasFallback: boolean } | Extract<PrintReply, { error: string }>;

const inner = (children: PrintNode[]): string => children.map(inline).join('');
function inline(node: PrintNode): string {
  return typeof node === 'string' ? node : node.tag === 'br' ? '\n' : inner(node.children);
}

function renderList(node: Exclude<PrintNode, string>, depth = 0): string {
  const indent = '  '.repeat(depth);
  return node.children.map((item, index) => {
    if (typeof item === 'string') return indent + item;
    const prefix = node.tag === 'ol' ? ((node.start ?? 1) + index) + '. ' : '- ';
    const children = [...item.children];
    const first = children[0];
    const task = typeof first !== 'string' && first?.tag === 'span' && ['☑ ', '☐ '].includes(inner(first.children))
      ? inline(children.shift()!) : '';
    let result = indent + prefix + task;
    let started = false;
    for (const child of children) {
      if (typeof child !== 'string' && (child.tag === 'ul' || child.tag === 'ol')) {
        result += '\n' + renderList(child, depth + 1);
        started = true;
      } else {
        const content = block(child);
        if (!content) continue;
        const continuation = indent + ' '.repeat(prefix.length);
        if (started) result += '\n' + continuation;
        result += content.replace(/\n(?=[^\n])/g, '\n' + continuation);
        started = true;
      }
    }
    // A final table cell can be empty; its trailing tab still separates columns.
    return started ? result : result.trimEnd();
  }).join('\n');
}

function block(node: PrintNode): string {
  if (typeof node === 'string') return node;
  if (node.tag === 'hr') return '';
  if (node.tag === 'ol' || node.tag === 'ul') return renderList(node);
  if (node.tag === 'blockquote') return blocks(node.children);
  if (node.tag === 'table') {
    return node.children.flatMap(group => typeof group === 'string' ? [] : group.children)
      .map(row => typeof row === 'string' ? row : row.children.map(cell => inline(cell).replace(/[\t\r\n]+/g, ' ')).join('\t'))
      .join('\n');
  }
  return inline(node);
}
function blocks(nodes: PrintNode[]) {
  return nodes.map(block).filter(text => text.trim()).join('\n\n');
}

export function markdownToPlainText(source: string, keepWebAddresses = false): PlainTextReply {
  if (source.includes('\0')) return { error: 'invalid' };
  // Tab-separated output is not constrained by the printable page width.
  const parsed = prepareMarkdownPrint(source, false, keepWebAddresses, true);
  if ('error' in parsed) return parsed;
  const text = blocks(parsed.nodes);
  return text ? { text: text + '\n', hasFallback: parsed.hasFallback } : { error: 'empty' };
}
