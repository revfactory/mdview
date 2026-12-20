import TurndownService from 'turndown';

import { HTML_SOURCE_MAX_BYTES } from './html-source-file';
const MAX_NODES = 8000;
const MAX_DEPTH = 45;
const ordinal = /^-?\d{1,6}$/;

const htmlNamespace = 'http://www.w3.org/1999/xhtml';
const supported = new Set([
  'p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'strong', 'b', 'em', 'i',
  'br', 'hr', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'del', 's', 'strike',
  'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'td', 'th',
]);
const blockWrappers = new Set(['main', 'article', 'section', 'header', 'footer', 'aside', 'nav', 'figure', 'figcaption', 'address']);
const cellBlock = 'p, div, br, hr, h1, h2, h3, h4, h5, h6, ul, ol, li, blockquote, pre, table';
const ignored = new Set([
  'head', 'title', 'meta', 'base', 'link', 'script', 'style', 'template', 'noscript',
  'iframe', 'object', 'embed', 'img', 'picture', 'audio', 'video', 'source', 'track',
  'canvas', 'form', 'input', 'textarea', 'button', 'select', 'option',
]);

function cleanText(s: string) {
  return s.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '\ufffd');
}

export function htmlSourceToMarkdown(source: string, owner: Document = document) {
  if (source.length > HTML_SOURCE_MAX_BYTES || new TextEncoder().encode(source).byteLength > HTML_SOURCE_MAX_BYTES) {
    throw new Error('HTML_SOURCE_LIMIT');
  }
  if (!source.trim()) throw new Error('HTML_SOURCE_EMPTY');
  // Parse in a template (its own inert document), and never attach, hydrate or
  // reinsert any original input node. Copy only known element names and text.
  const template = owner.createElement('template');
  template.innerHTML = source;
  const inert = template.content.ownerDocument;
  const root = inert.createElement('div');
  let count = 0;
  let simplifiedTable = false;
  let addedTableHeaders = false;
  let keptListNumbers = false;

  function copy(node: Node, target: Node, depth: number) {
    if (++count > MAX_NODES || depth > MAX_DEPTH) throw new Error('HTML_SOURCE_LIMIT');
    if (node.nodeType === 3) {
      target.appendChild(inert.createTextNode(cleanText(node.nodeValue ?? '')));
      return;
    }
    if (node.nodeType !== 1) return;
    const el = node as Element;
    const tag = el.localName;
    if (el.namespaceURI !== htmlNamespace || ignored.has(tag) || el.hasAttribute('hidden')) return;
    const name = supported.has(tag) ? tag : blockWrappers.has(tag) ? 'div' : '';
    const next = name ? inert.createElement(name) : target;
    // Keep just the numeric metadata used by the Markdown conversion; never
    // retain resource URLs, event handlers, styles, or active form values.
    if (name === 'ol') {
      const start = el.getAttribute('start') ?? '';
      if (ordinal.test(start)) (next as Element).setAttribute('start', start);
      if (el.hasAttribute('reversed')) (next as Element).setAttribute('reversed', '');
    }
    if (name === 'li') {
      const value = el.getAttribute('value') ?? '';
      if (ordinal.test(value)) (next as Element).setAttribute('value', value);
    }
    if ((name === 'td' || name === 'th') && ['rowspan', 'colspan'].some(attr => el.hasAttribute(attr) && el.getAttribute(attr) !== '1')) {
      (next as Element).setAttribute('data-mdview-span', '');
    }
    if (name) target.appendChild(next);
    for (const child of Array.from(el.childNodes)) copy(child, next, depth + 1);
  }
  for (const node of Array.from(template.content.childNodes)) copy(node, root, 0);

  // Markdown renderers count up automatically. Keep non-sequential source
  // labels as text on bullets rather than silently renumbering the document.
  for (const list of Array.from(root.querySelectorAll('ol'))) {
    const items = Array.from(list.children).filter(item => item.localName === 'li');
    const reversed = list.hasAttribute('reversed');
    const start = list.getAttribute('start');
    let number = start === null ? (reversed ? items.length : 1) : Number(start);
    if (!items.length) continue;
    let needsLabels = reversed || number < 0;
    const numbers = items.map(item => {
      const value = item.getAttribute('value');
      if (value !== null && Number(value) !== number) {
        number = Number(value);
        needsLabels = true;
      }
      const current = number;
      number += reversed ? -1 : 1;
      return current;
    });
    if (!needsLabels) continue;
    keptListNumbers = true;
    items.forEach((item, index) => {
      const number = numbers[index];
      const label = inert.createElement('span');
      label.setAttribute('data-mdview-list-label', String(number));
      label.textContent = number + '.';
      const first = item.firstElementChild;
      const children = Array.from(item.childNodes);
      const leadingNodes = first ? children.slice(0, children.indexOf(first)) : [];
      const container = first?.localName === 'p' &&
        leadingNodes.every(node => node.nodeType === 3 && !node.textContent?.trim()) ? first : item;
      container.insertBefore(label, container.firstChild);
    });
    const bullets = inert.createElement('ul');
    while (list.firstChild) bullets.appendChild(list.firstChild);
    list.parentNode!.replaceChild(bullets, list);
  }

  const md = new TurndownService({ headingStyle: 'atx', bulletListMarker: '-', codeBlockStyle: 'fenced', emDelimiter: '*', strongDelimiter: '**' });
  const escape = md.escape.bind(md);
  md.escape = text => escape(text.replace(/[&<>]/g, ch => ch === '&' ? '&amp;' : ch === '<' ? '&lt;' : '&gt;'));
  md.addRule('explicitListLabel', {
    filter: node => node.nodeName === 'SPAN' && node.hasAttribute('data-mdview-list-label'),
    replacement: (_content, node) => node.getAttribute('data-mdview-list-label') + '\\. ',
  });
  md.addRule('strikethrough', { filter: node => /^(?:DEL|S|STRIKE)$/.test(node.nodeName), replacement: content => content ? '~~' + content + '~~' : '' });
  md.addRule('boundedTable', {
    filter: 'table',
    replacement: (_content, node) => {
      const table = node as HTMLTableElement;
      const captions = Array.from(table.children).filter(el => el.localName === 'caption').map(el => md.escape((el.textContent ?? '').trim()));
      const rows = Array.from(table.rows);
      const readable = (el: Element) => {
        const parts: string[] = [];
        function walk(node: Node) {
          if (node.nodeType === 3) parts.push(node.nodeValue ?? '');
          else if (node.nodeType === 1) {
            const tag = (node as Element).localName;
            const boundary = ['p', 'div', 'br', 'hr', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'td', 'th', 'tr', 'ul', 'ol', 'li', 'pre', 'blockquote'].includes(tag);
            if (boundary) parts.push(' ');
            for (const child of Array.from(node.childNodes)) walk(child);
            if (boundary) parts.push(' ');
          }
        }
        walk(el);
        return parts.join('').replace(/\s+/gu, ' ').trim();
      };
      const cellText = (cell: HTMLTableCellElement) => md.escape(readable(cell)).replace(/[|]/g, '\\|');
      const cells = rows.map(row => Array.from(row.cells));
      const grid = cells.map(row => row.map(cellText));
      const columns = grid[0]?.length ?? 0;
      // Editors often wrap every cell in one paragraph. Remove that structural
      // wrapper only if it is the entire cell, with no further block boundary.
      const complexCell = (cell: HTMLTableCellElement) => {
        const firstBlock = cell.querySelector(cellBlock);
        if (!firstBlock) return false;
        if (firstBlock.localName !== 'p' && firstBlock.localName !== 'div') return true;
        if (firstBlock.parentNode !== cell || firstBlock.querySelector(cellBlock)) return true;
        return Array.from(cell.childNodes).some(node => node !== firstBlock &&
          (node.nodeType !== 3 || !!node.textContent?.trim()));
      };
      const complexContents = cells.some(row => row.some(complexCell));
      const native = columns > 0 && grid.every(row => row.length === columns) &&
        !table.querySelector('[data-mdview-span]') && !complexContents;
      if (!native) {
        simplifiedTable = true;
        // Keep nested text as text only; do not emit raw HTML in the download.
        const fallback = md.escape(readable(table));
        return '\n\n' + (complexContents
          ? fallback : [...captions, ...grid.map(row => row.join(' | '))].filter(Boolean).join('\n\n')) + '\n\n';
      }
      const firstRow = rows[0];
      if (firstRow.parentElement?.localName !== 'thead' && !Array.from(firstRow.cells).every(cell => cell.localName === 'th')) {
        addedTableHeaders = true;
        grid.unshift(Array.from({ length: columns }, (_, i) => String(i + 1)));
      }
      grid.splice(1, 0, Array(columns).fill('---'));
      return '\n\n' + [...captions, grid.map(row => '| ' + row.join(' | ') + ' |').join('\n')].filter(Boolean).join('\n\n') + '\n\n';
    },
  });
  const markdown = md.turndown(root).trim();
  if (!markdown) throw new Error('HTML_SOURCE_EMPTY');
  return { markdown: markdown + '\n', simplifiedTable, addedTableHeaders, keptListNumbers };
}
