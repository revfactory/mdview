import type { PrintNode } from './markdown-print-input';

const allowedTags = new Set([
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'strong', 'em', 'del', 'code', 'pre',
  'blockquote', 'ol', 'ul', 'li', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'span',
]);
const css = `
  :root{color-scheme:light dark}
  body{margin:0;padding:1.25rem;font:1rem/1.6 system-ui,sans-serif;overflow-wrap:anywhere}
  main{max-width:52rem;margin:auto}
  pre{padding:1rem;overflow:auto;border:1px solid;overflow-wrap:normal}
  code{font-family:ui-monospace,monospace}
  blockquote{border-inline-start:.25rem solid;padding-inline-start:1rem;margin-inline:0}
  .table-scroll{overflow:auto}
  table{border-collapse:collapse;max-width:100%}
  th,td{border:1px solid;padding:.35rem .65rem;text-align:start}
  [data-align="left"]{text-align:left}
  [data-align="center"]{text-align:center}
  [data-align="right"]{text-align:right}
  @media print{body{padding:0}.table-scroll,pre{overflow:visible}pre{white-space:pre-wrap}}
`;
const entities: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (text: string) => text.replace(/[&<>"']/g, char => entities[char]);

/** Serialize the inert, bounded preview tree, never user HTML or rendered DOM. */
export function markdownPreviewHtmlFragment(nodes: PrintNode[], locale: 'ko' | 'en', offline = false) {
  const lang = locale === 'en' ? 'en' : 'ko';
  function render(node: PrintNode): string {
    if (typeof node === 'string') return esc(node);
    const { tag } = node;
    if (tag === 'br' || tag === 'hr') return '<' + tag + '>';
    if (tag === 'imagePlaceholder') {
      const label = lang === 'en' ? 'Image' : '이미지';
      return '<span>[' + label + (node.children.length ? ': ' + node.children.map(render).join('') : '') + ']</span>';
    }
    if (!allowedTags.has(tag)) return '';
    let attrs = '';
    if (tag === 'ol' && Number.isSafeInteger(node.start)) attrs = ' start="' + node.start + '"';
    if (offline && (tag === 'td' || tag === 'th') && (node.align === 'left' || node.align === 'center' || node.align === 'right')) {
      attrs = ' data-align="' + node.align + '"';
    }
    const contents = node.children.map(render).join('');
    const html = '<' + tag + attrs + '>' + contents + '</' + tag + '>';
    return offline && tag === 'table' ? '<div class="table-scroll">' + html + '</div>' : html;
  }

  return nodes.map(render).join('');
}

export function markdownPreviewHtml(nodes: PrintNode[], locale: 'ko' | 'en', title?: string) {
  const lang = locale === 'en' ? 'en' : 'ko';
  return '<!doctype html>\n<html lang="' + lang + '"><head><meta charset="utf-8">\n'
    + '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">\n'
    + '<meta name="viewport" content="width=device-width, initial-scale=1">\n'
    + '<title>' + esc(title || 'MDView') + '</title><style>' + css + '</style></head>\n'
    + '<body><main>' + markdownPreviewHtmlFragment(nodes, locale, true) + '</main></body></html>\n';
}
