import { DOCX_MAX_BYTES, openBoundedOfficeArchive } from './docx-package';

const odtNamespace = (name: string) => 'urn:oasis:names:tc:opendocument:xmlns:' + name + ':1.0';
const office = odtNamespace('office');
const text = odtNamespace('text');
const table = odtNamespace('table');
const style = odtNamespace('style');
const manifest = odtNamespace('manifest');
export const ODT_MIME = 'application/vnd.oasis.opendocument.text';
const writerWebMime = ODT_MIME + '-web';
export const ODT_MAX_BYTES = DOCX_MAX_BYTES;
const maxContent = 2 * 1024 * 1024;
const maxOutput = 1024 * 1024;
const maxDepth = 40;
const keepParts = new Set(['mimetype', 'content.xml', 'styles.xml', 'META-INF/manifest.xml']);

type Warning = 'inline' | 'object' | 'list' | 'table' | 'hidden';
export type OdtMarkdownResult = { markdown: string; warnings: Warning[]; synthesizedTableHeaders: boolean };

const is = (element: Element, ns: string, name: string) =>
  element.namespaceURI === ns && element.localName === name;
const has = (element: Element, ns: string, name: string) => element.getElementsByTagNameNS(ns, name).length > 0;
const get = (element: Element, ns: string, name: string) => element.getAttributeNS(ns, name);

function invalid(): never { throw new Error('ODT_INVALID'); }

function parse(xml: string, ns: string, root: string): Element {
  let markup = 0;
  for (let i = xml.indexOf('<'); i !== -1; i = xml.indexOf('<', i + 1)) {
    if (++markup > 40000) throw new Error('ODT_SIZE');
  }
  const parsed = new DOMParser().parseFromString(xml, 'application/xml');
  if (parsed.doctype || !is(parsed.documentElement, ns, root) ||
      parsed.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml', 'parsererror').length) invalid();
  return parsed.documentElement;
}

function escapeLine(line: string) {
  // Only our structure below may become Markdown. Link labels are inert even
  // if they look like URLs; no document relationships or fields are resolved.
  return line.trim().replace(/[!#$&*+<>@[\\\]_`|~:]/g, c => '&#' + c.charCodeAt(0) + ';')
    .replace(/www\./gi, s => s.slice(0, -1) + '&#46;')
    .replace(/^(\d{1,9})([.)])(?=[ \t]|$)/, (_, n: string, c: string) => n + '&#' + c.charCodeAt(0) + ';')
    .replace(/^[-=]/, c => '&#' + c.charCodeAt(0) + ';');
}

export async function convertOdtFile(file: File, signal?: AbortSignal, locale: 'ko' | 'en' = 'ko') {
  const templateName = /\.oth$/i.test(file.name);
  if (!templateName && !/\.odt$/i.test(file.name)) throw new Error('ODT_TYPE');
  if (file.size > ODT_MAX_BYTES) throw new Error('ODT_SIZE');
  if (!file.size) throw new Error('ODT_EMPTY');
  signal?.throwIfAborted();
  return odtToMarkdown(await file.arrayBuffer(), signal, locale, templateName);
}

export async function odtToMarkdown(buffer: ArrayBuffer, signal?: AbortSignal, locale: 'ko' | 'en' = 'ko', templateName = false): Promise<OdtMarkdownResult> {
  signal?.throwIfAborted();
  if (buffer.byteLength > ODT_MAX_BYTES) throw new Error('ODT_SIZE');

  let rawContent: string, rawStyles: string | undefined;
  try {
    const archive = openBoundedOfficeArchive(buffer, name => keepParts.has(name));
    const mime = await archive.readXml('mimetype', 128, signal);
    // The .oth extension reaches only the Writer/Web diagnostic, never conversion.
    if (mime !== writerWebMime && (templateName || mime !== ODT_MIME)) invalid();
    const files = parse(await archive.readXml('META-INF/manifest.xml', 256 * 1024, signal), manifest, 'manifest');
    if (has(files, manifest, 'encryption-data')) throw new Error('ODT_ENCRYPTED');
    const entries = [...files.children].filter(e => is(e, manifest, 'file-entry'));
    const root = entries.filter(e => get(e, manifest, 'full-path') === '/');
    if (root.length !== 1 || get(root[0], manifest, 'media-type') !== mime ||
        entries.filter(e => get(e, manifest, 'full-path') === 'content.xml').length !== 1) invalid();
    // Identify Writer/Web for recovery, but do not convert this template subtype.
    if (mime === writerWebMime) throw new Error('ODT_WRITER_WEB');
    rawContent = await archive.readXml('content.xml', maxContent, signal);
    if (archive.hasPart('styles.xml')) rawStyles = await archive.readXml('styles.xml', maxContent, signal);
  } catch (error) {
    signal?.throwIfAborted();
    const code = error instanceof Error ? error.message : '';
    if (code === 'ODT_ENCRYPTED' || code === 'ODT_SIZE' || code === 'ODT_WRITER_WEB') throw error;
    if (code === 'DOCX_BROWSER') throw new Error('ODT_BROWSER');
    invalid();
  }

  const root = parse(rawContent, office, 'document-content');
  const styles = rawStyles ? parse(rawStyles, office, 'document-styles') : undefined;
  const bodies = [...root.children].filter(e => is(e, office, 'body'));
  if (bodies.length !== 1 || bodies[0].children.length !== 1 || !is(bodies[0].children[0], office, 'text')) invalid();
  const body = bodies[0].children[0];
  const revisions = ['tracked-changes', 'change', 'change-start', 'change-end'];
  if (revisions.some(tag => has(body, text, tag))) throw new Error('ODT_REVISIONS');
  // Hidden character styles cannot be safely resolved by a plain-text reader.
  for (const doc of [root, styles]) {
    if (!doc) continue;
    if ([...doc.getElementsByTagNameNS(style, 'text-properties')].some(e =>
      ['none', 'condition'].includes(get(e, text, 'display') ?? ''))) throw new Error('ODT_HIDDEN_STYLE');
  }

  // Only unambiguous one-level bullet and decimal styles get markers.
  // Markdown ordered-list markers allow up to nine decimal digits.
  const maxListNumber = 999_999_999;
  const listStart = (value: string) => /^[1-9][0-9]{0,8}$/.test(value) ? Number(value) : undefined;
  type ListStyle = 'bullet' | 'unsupported' | number;
  const listStyles = new Map<string, ListStyle>();
  for (const doc of [root, styles]) {
    if (!doc) continue;
    for (const container of doc.children) {
      if (!is(container, office, 'automatic-styles') && !is(container, office, 'styles')) continue;
      for (const definition of container.children) {
        if (!is(definition, text, 'list-style')) continue;
        const name = get(definition, style, 'name');
        if (!name) continue;
        const first = [...definition.children].filter(e => get(e, text, 'level') === '1');
        const level = first.length === 1 ? first[0] : undefined;
        let kind: ListStyle = 'unsupported';
        if (level && is(level, text, 'list-level-style-bullet') && get(level, text, 'bullet-char')?.trim()) {
          kind = 'bullet';
        } else if (level && is(level, text, 'list-level-style-number') &&
          get(level, style, 'num-format') === '1' && get(level, style, 'num-suffix') === '.' &&
          (get(level, style, 'num-prefix') ?? '') === '' &&
          (get(level, text, 'display-levels') ?? '1') === '1') {
          kind = listStart(get(level, text, 'start-value') ?? '1') ?? 'unsupported';
        }
        const existing = listStyles.get(name);
        listStyles.set(name, existing === undefined || existing === kind ? kind : 'unsupported');
      }
    }
  }

  const warnings = new Set<Warning>();
  const blocks: string[] = [];
  let synthesizedTableHeaders = false;
  let emitted = 0;
  let previousDecimal: '.' | ')' | undefined;
  let expanded = 0;
  function charge(size: number) {
    expanded += size;
    if (expanded > maxOutput) throw new Error('ODT_SIZE');
  }
  const append = (block: string, decimal?: '.' | ')') => {
    if (!block) return;
    emitted += block.length + 2;
    if (emitted > maxOutput) throw new Error('ODT_SIZE');
    blocks.push(block);
    previousDecimal = decimal;
  };
  function depthCheck(depth: number) {
    if (depth > maxDepth) throw new Error('ODT_SIZE');
  }
  function hidden(element: Element) {
    const visibility = get(element, text, 'display');
    if (visibility !== null && !['true', 'visible'].includes(visibility)) return true;
    return false;
  }
  function readInline(p: Element, depth: number): string {
    depthCheck(depth);
    const out: string[] = [];
    let size = 0;
    for (const n of p.childNodes) {
      if (n.nodeType === 3 || n.nodeType === 4) {
        const raw = (n.nodeValue ?? '').replace(/[\u0000-\u0020]+/g, ' ');
        charge(raw.length);
        out.push(raw); size += raw.length;
      } else if (n.nodeType === 1) {
        const e = n as Element;
        let chunk = '';
        if (hidden(e) || is(e, text, 'hidden-text')) warnings.add('hidden');
        else if (is(e, text, 'span') || is(e, text, 'a')) {
          if (is(e, text, 'a') || get(e, text, 'style-name')) warnings.add('inline');
          chunk = readInline(e, depth + 1);
        } else if (is(e, text, 's')) {
          const n = get(e, text, 'c') ?? '1';
          if (!/^[1-9][0-9]{0,2}$/.test(n) || Number(n) > 256) throw new Error('ODT_SIZE');
          charge(Number(n));
          chunk = ' '.repeat(Number(n));
        } else if (is(e, text, 'tab')) chunk = ' ';
        else if (is(e, text, 'line-break')) chunk = '\n';
        else if (is(e, text, 'soft-page-break') || is(e, text, 'bookmark') ||
                 is(e, text, 'bookmark-start') || is(e, text, 'bookmark-end')) continue;
        else warnings.add('object');
        out.push(chunk); size += chunk.length;
      }
      if (size > maxOutput) throw new Error('ODT_SIZE');
    }
    return out.join('');
  }
  function paragraph(p: Element, inline = false): string {
    if (hidden(p) || has(p, text, 'hidden-paragraph')) {
      warnings.add('hidden');
      return '';
    }
    const raw = readInline(p, 0).trim();
    const escaped = raw.split('\n').map(escapeLine).join(inline ? ' ' : '  \n');
    if (!escaped) return '';
    const level = get(p, text, 'outline-level');
    if (!inline && is(p, text, 'h') && /^[1-6]$/.test(level ?? '')) {
      if (raw.includes('\n')) warnings.add('inline');
      return '#'.repeat(Number(level)) + ' ' + raw.split('\n').map(escapeLine).join(' ');
    }
    return escaped;
  }
  function markdownTable(block: Element, depth: number) {
    depthCheck(depth);
    if (['table-column', 'table-column-group'].some(tag =>
      [...block.getElementsByTagNameNS(table, tag)].some(e =>
        (get(e, table, 'visibility') ?? 'visible') !== 'visible' || get(e, table, 'display') === 'false'))) {
      warnings.add('hidden');
      return;
    }
    const rows: Element[] = [];
    let simple = true, headers = 0;
    for (const item of block.children) {
      if (is(item, table, 'table-row')) rows.push(item);
      else if (is(item, table, 'table-header-rows')) {
        for (const row of item.children) {
          if (!is(row, table, 'table-row')) { simple = false; continue; }
          if (rows.length) simple = false;
          headers++; rows.push(row);
        }
      } else if (!is(item, table, 'table-column') && !is(item, table, 'table-columns')) {
        simple = false; warnings.add('table');
      }
    }
    if (rows.length > 500) throw new Error('ODT_SIZE');
    let width = 0, tableChars = 0;
    const result = rows.map((row, i) => {
      if (get(row, table, 'number-rows-repeated') || get(row, table, 'visibility')) simple = false;
      if (get(row, table, 'visibility') && get(row, table, 'visibility') !== 'visible') {
        warnings.add('hidden'); return [];
      }
      const cells = [...row.children];
      if (cells.length > 80) throw new Error('ODT_SIZE');
      if (i === 0) width = cells.length;
      if (width !== cells.length || !width || width > 40) simple = false;
      return cells.map(cell => {
        // Never repeat stored values or invent a geometry for merged cells.
        if (!is(cell, table, 'table-cell')) { simple = false; return ''; }
        if (get(cell, table, 'number-columns-spanned') || get(cell, table, 'number-rows-spanned') ||
            get(cell, table, 'number-columns-repeated')) simple = false;
        const parts: string[] = [];
        for (const element of cell.children) {
          if (is(element, text, 'p') || is(element, text, 'h')) parts.push(paragraph(element, true));
          else { simple = false; warnings.add('table'); }
        }
        const joined = parts.filter(Boolean).join(' ');
        tableChars += joined.length + 3;
        if (tableChars > maxOutput) throw new Error('ODT_SIZE');
        return joined;
      });
    });
    if (!result.some(r => r.some(Boolean))) return;
    if (!simple || headers > 1 || !result[0]?.some(Boolean) && headers === 1) {
      warnings.add('table');
      for (const row of result) for (const value of row) append(value);
      return;
    }
    if (!headers) synthesizedTableHeaders = true;
    const header = headers ? result[0] : Array.from({ length: width }, (_, i) => (locale === 'en' ? 'Column ' : '열 ') + (i + 1));
    const line = (cells: string[]) => '| ' + cells.join(' | ') + ' |';
    append([line(header), line(header.map(() => '---')), ...result.slice(headers).map(line)].join('\n'));
  }
  function simpleList(list: Element, depth: number): boolean {
    depthCheck(depth);
    const name = get(list, text, 'style-name');
    const kind = name ? listStyles.get(name) : undefined;
    if (!kind || kind === 'unsupported' || !list.children.length ||
        get(list, text, 'continue-list') !== null) return false;
    const decimal = typeof kind === 'number';
    if (decimal && (get(list, text, 'continue-numbering') ?? 'false') !== 'false') return false;
    const items = [...list.children];
    if (items.some((item, index) => !is(item, text, 'list-item') || hidden(item) ||
      get(item, text, 'style-override') !== null ||
      ((!decimal || index !== 0) && get(item, text, 'start-value') !== null) ||
      item.children.length !== 1 || !is(item.children[0], text, 'p'))) return false;
    const override = get(items[0], text, 'start-value');
    const firstNumber = typeof kind === 'number' ? (override === null ? kind : listStart(override)) : undefined;
    if (decimal && (firstNumber === undefined || firstNumber + items.length - 1 > maxListNumber)) return false;

    // Separate adjacent ordered lists so a renderer does not merge their starts.
    const delimiter = decimal ? (previousDecimal === '.' ? ')' : '.') : undefined;
    let valueSize = 0;
    const values = items.map(item => {
      signal?.throwIfAborted();
      const value = paragraph(item.children[0]);
      valueSize += value.length;
      if (valueSize > maxOutput) throw new Error('ODT_SIZE');
      return value;
    });
    if (delimiter && values.some(value => !value)) {
      // An empty or hidden item would renumber every item that follows it.
      warnings.add('list');
      for (const value of values) append(value);
      return true;
    }

    let size = 0;
    const lines: string[] = [];
    for (const [index, value] of values.entries()) {
      if (!value) continue;
      const marker = delimiter && firstNumber !== undefined ? (firstNumber + index) + delimiter + ' ' : '- ';
      const line = marker + value.replaceAll('\n', '\n' + ' '.repeat(marker.length));
      size += line.length + 1;
      if (size > maxOutput) throw new Error('ODT_SIZE');
      lines.push(line);
    }
    append(lines.join('\n'), delimiter);
    return true;
  }
  function scan(container: Element, depth: number, insideList = false) {
    depthCheck(depth);
    for (const element of container.children) {
      signal?.throwIfAborted();
      if (hidden(element)) { warnings.add('hidden'); continue; }
      if (is(element, text, 'p') || is(element, text, 'h')) append(paragraph(element));
      else if (is(element, table, 'table')) markdownTable(element, depth + 1);
      else if (is(element, text, 'list')) {
        if (insideList || !simpleList(element, depth + 1)) { warnings.add('list'); scan(element, depth + 1, true); }
      } else if (is(element, text, 'list-item') || is(element, text, 'list-header')) scan(element, depth + 1, true);
      else if (is(element, text, 'section')) {
        // External linked sections are not followed, not even when a local
        // body is cached underneath their source element.
        if ([...element.children].some(e => is(e, text, 'section-source'))) warnings.add('object');
        else scan(element, depth + 1, insideList);
      } else if (is(element, text, 'sequence-decls') || is(element, text, 'user-field-decls') ||
                 is(element, text, 'variable-decls')) continue;
      else warnings.add('object');
    }
  }
  scan(body, 0);
  if (!blocks.length) throw new Error('ODT_EMPTY');
  return { markdown: blocks.join('\n\n') + '\n', warnings: [...warnings], synthesizedTableHeaders };
}
