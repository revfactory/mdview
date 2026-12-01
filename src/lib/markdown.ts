import TurndownService from 'turndown';
import { gfm } from 'turndown-plugin-gfm';
import { marked } from 'marked';
import { markedMathExtension, markedFootnoteExtension } from './marked-extensions';

let turndownInstance: TurndownService | null = null;

function getTurndownService(): TurndownService {
  return turndownInstance ??= createMarkdownTurndownService();
}

export function createMarkdownTurndownService(): TurndownService {

  const service = new TurndownService({
    headingStyle: 'atx',
    hr: '---',
    bulletListMarker: '-',
    codeBlockStyle: 'fenced',
    fence: '```',
    emDelimiter: '*',
    strongDelimiter: '**',
    linkStyle: 'inlined',
  });

  service.use(gfm);

  // A literal hash run at the end of a visual heading would otherwise
  // become CommonMark's optional closing delimiter on the next import.
  service.addRule('literalHeadingClosingHashes', {
    filter: (node) => /^H[1-6]$/.test(node.nodeName) && /(^|[ \t])#+[ \t]*$/.test(node.textContent ?? ''),
    replacement: (content, node) => {
      const text = content.replace(/(^|[ \t])(#+)([ \t]*)$/, (_all, space: string, hashes: string, tail: string) =>
        space + hashes.replaceAll('#', '\\#') + tail);
      return `\n\n${'#'.repeat(Number(node.nodeName[1]))} ${text}\n\n`;
    },
  });

  // TipTap nests its checkbox inside a label, while the GFM plugin only
  // recognizes a checkbox directly inside a list item.
  service.addRule('editorTaskItem', {
    filter: (node) => node.nodeName === 'LI'
      && node.getAttribute('data-type') === 'taskItem'
      && node.parentElement?.getAttribute('data-type') === 'taskList',
    replacement: (content, node, options) => {
      const marker = node.getAttribute('data-checked') === 'true' ? '[x]' : '[ ]';
      const prefix = `${options.bulletListMarker}   `;
      const text = content.replace(/^\n+|\n+$/g, '');
      // GFM requires content after the checkbox marker. A non-breaking
      // space also keeps subsequent paragraphs and nested lists on new lines.
      const bodyElement = Array.from(node.children).find(child => child.tagName === 'DIV');
      const firstParagraph = bodyElement?.firstElementChild;
      const emptyFirstParagraph = firstParagraph?.tagName === 'P' && !firstParagraph.textContent?.trim()
        && !firstParagraph.children.length;
      const body = emptyFirstParagraph ? '&nbsp;' + (text ? '\n\n' + text : '') : text;
      const indented = body.replace(/\n(?=.)/g, `\n${' '.repeat(prefix.length)}`);
      return `${prefix}${marker} ${indented || '&nbsp;'}${node.nextSibling ? '\n' : ''}`;
    },
  });

  // Underline -> custom marker
  service.addRule('underline', {
    filter: ['u'],
    replacement: (content) => `<u>${content}</u>`,
  });

  // Superscript (exclude footnote refs)
  service.addRule('superscript', {
    filter: (node) => {
      return node.nodeName === 'SUP' && !node.classList.contains('footnote-ref');
    },
    replacement: (content) => `<sup>${content}</sup>`,
  });

  // Subscript
  service.addRule('subscript', {
    filter: ['sub'],
    replacement: (content) => `<sub>${content}</sub>`,
  });

  // Highlight / mark
  service.addRule('highlight', {
    filter: ['mark'],
    replacement: (content) => `==${content}==`,
  });

  // Math inline: <span class="math-inline" data-math="...">
  service.addRule('mathInline', {
    filter: (node) => {
      return node.nodeName === 'SPAN' && node.classList.contains('math-inline');
    },
    replacement: (_content, node) => {
      const math = (node as HTMLElement).getAttribute('data-math') || '';
      return `$${math}$`;
    },
  });

  // Math block: <div class="math-block" data-math="...">
  service.addRule('mathBlock', {
    filter: (node) => {
      return node.nodeName === 'DIV' && node.classList.contains('math-block');
    },
    replacement: (_content, node) => {
      const math = (node as HTMLElement).getAttribute('data-math') || '';
      return `\n\n$$\n${math}\n$$\n\n`;
    },
  });

  // Footnote ref: <sup class="footnote-ref"><a ...>[n]</a></sup>
  service.addRule('footnoteRef', {
    filter: (node) => {
      return node.nodeName === 'SUP' && node.classList.contains('footnote-ref');
    },
    replacement: (_content, node) => {
      const link = (node as HTMLElement).querySelector('a');
      const text = link?.textContent || '';
      // Extract ID from [n] format
      const id = text.replace(/[\[\]]/g, '');
      return `[^${id}]`;
    },
  });

  // Footnote section
  service.addRule('footnoteSection', {
    filter: (node) => {
      return node.nodeName === 'SECTION' && node.classList.contains('footnotes');
    },
    replacement: (_content, node) => {
      const items = (node as HTMLElement).querySelectorAll('li');
      let result = '\n';
      items.forEach((li) => {
        const id = li.id.replace('fn-', '');
        // Get text content without the backref link
        const p = li.querySelector('p');
        if (p) {
          const backref = p.querySelector('.footnote-backref');
          if (backref) backref.remove();
          result += `[^${id}]: ${p.textContent?.trim() || ''}\n`;
        }
      });
      return result;
    },
  });

  return service;
}

export function htmlToMarkdown(html: string): string {
  if (!html || html === '<p></p>') return '';

  const service = getTurndownService();
  return service.turndown(html);
}

let markedConfigured = false;

function ensureMarkedConfigured(): void {
  if (markedConfigured) return;

  marked.setOptions({
    gfm: true,
    breaks: true,
  });

  marked.use(markedMathExtension());
  marked.use(markedFootnoteExtension());

  markedConfigured = true;
}

export function markdownToHtml(md: string): string {
  if (!md) return '';

  ensureMarkedConfigured();
  const result = marked.parse(md, { async: false });

  return result;
}

// =============================================
// Worker-based async API (non-blocking)
// =============================================

let mdWorker: Worker | null = null;
let msgIdCounter = 0;
const pendingCallbacks = new Map<number, { resolve: (v: string) => void; reject: (e: Error) => void; timer: ReturnType<typeof setTimeout> }>();

function resetMarkdownWorker(reason: Error): void {
  mdWorker?.terminate();
  mdWorker = null;
  for (const callback of pendingCallbacks.values()) {
    clearTimeout(callback.timer);
    callback.reject(reason);
  }
  pendingCallbacks.clear();
}

function getMarkdownWorker(): Worker {
  if (mdWorker) return mdWorker;

  mdWorker = new Worker(
    new URL('../workers/markdown.worker.ts', import.meta.url)
  );

  mdWorker.onmessage = (e: MessageEvent) => {
    const { id, type, result, error } = e.data;
    const cb = pendingCallbacks.get(id);
    if (!cb) return;
    pendingCallbacks.delete(id);
    clearTimeout(cb.timer);

    if (type === 'error') {
      cb.reject(new Error(error));
    } else {
      cb.resolve(result);
    }
  };

  mdWorker.onerror = () => resetMarkdownWorker(new Error('Markdown worker failed'));
  mdWorker.onmessageerror = () => resetMarkdownWorker(new Error('Markdown worker response could not be read'));
  return mdWorker;
}

/** Non-blocking markdown → HTML conversion via Web Worker */
export function markdownToHtmlAsync(md: string): Promise<string> {
  if (!md) return Promise.resolve('');

  return new Promise<string>((resolve, reject) => {
    try {
      const worker = getMarkdownWorker();
      const id = ++msgIdCounter;
      const timer = setTimeout(() => resetMarkdownWorker(new Error('Markdown worker timed out')), 15_000);
      pendingCallbacks.set(id, { resolve, reject, timer });
      worker.postMessage({ type: 'toHtml', id, markdown: md });
    } catch (error) {
      resetMarkdownWorker(error instanceof Error ? error : new Error('Markdown worker unavailable'));
      reject(error);
    }
  }).catch(() => markdownToHtml(md));
}

/**
 * HTML → markdown runs on main thread (Turndown requires DOM).
 * Wrapped as async for API consistency.
 */
export function htmlToMarkdownAsync(html: string): Promise<string> {
  return Promise.resolve(htmlToMarkdown(html));
}
