import { Marked, type Token, type Tokens } from 'marked';

import { docxBodyWithoutFrontMatter, docxMarkdownFence } from './docx-input';
import { SLIDE_MARKDOWN_MAX_BYTES, SLIDE_EXPORT_MAX_SLIDES, SLIDE_EXPORT_BODY_LINES } from './markdown-slide-limits';
const segmenter = typeof Intl.Segmenter === 'function' ? new Intl.Segmenter(undefined, { granularity: 'grapheme' }) : undefined;
const parser = new Marked({ gfm: true });

type Kind = 'text' | 'bullet' | 'continuation' | 'subheading' | 'code';
type SlideLine = { text: string; kind: Kind; depth: number };
type OutlineSlide = { title: string; body: SlideLine[]; continued: boolean };
type Warning = 'images' | 'links' | 'tables' | 'html' | 'nesting';
export type SlideSplit = 'headings' | 'rules';
export type SlideOutlineOptions = { split?: SlideSplit; unwrapFence?: boolean; skipFrontMatter?: boolean };
export type SlideOutline = { slides: OutlineSlide[]; warnings: Warning[] };

function clean(s: string) {
  return s.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '\ufffd');
}

function entityText(text: string) {
  const known: Readonly<Record<string, string>> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
  return clean(text.replace(/&(?:#(x[\da-f]{1,6}|\d{1,7})|([a-z]{2,8}));/gi, (whole: string, value?: string, name?: string) => {
    if (name) return Object.hasOwn(known, name) ? known[name] : whole;
    if (!value) return whole;
    const n = /^x/i.test(value) ? parseInt(value.slice(1), 16) : Number(value);
    return n && n <= 0x10ffff ? String.fromCodePoint(n) : '\ufffd';
  }));
}

function wrapLines(value: string, width: number, keepSpaces = false) {
  const result: string[] = [];
  for (const raw of clean(value).replace(/\r\n?/g, '\n').split('\n')) {
    const source = keepSpaces ? raw.replace(/\t/g, '    ') : raw.replace(/\s+/gu, ' ').trim();
    if (!source && !keepSpaces) continue;
    let line: string[] = [], used = 0, lastSpace = -1;
    const units = (part: string) => /^[\u0020-\u007e]$/.test(part) ? 'MW@%&'.includes(part) ? 2 : 1 : 2;
    for (const { segment } of segmenter?.segment(source) ?? Array.from(source, segment => ({ segment }))) {
      const cost = units(segment);
      if (line.length && used + cost > width) {
        if (!keepSpaces && lastSpace > 0) {
          result.push(line.slice(0, lastSpace).join(''));
          line = line.slice(lastSpace + 1);
          used = line.reduce((sum, piece) => sum + units(piece), 0);
        } else {
          result.push(line.join(''));
          line = [];
          used = 0;
        }
        lastSpace = -1;
      }
      if (!keepSpaces && !line.length && segment === ' ') continue;
      if (segment === ' ') lastSpace = line.length;
      line.push(segment);
      used += cost;
    }
    const rest = line.join('');
    if (rest || keepSpaces) result.push(rest);
  }
  return result;
}

export function markdownSlideOutline(input: string, locale: 'ko' | 'en' = 'ko', options: SlideOutlineOptions = {}): SlideOutline {
  if (input.length > SLIDE_MARKDOWN_MAX_BYTES || new TextEncoder().encode(input).byteLength > SLIDE_MARKDOWN_MAX_BYTES) {
    throw new Error('SLIDE_MARKDOWN_LIMIT');
  }
  const unwrapped = options.unwrapFence ? docxMarkdownFence(input) ?? input : input;
  const source = options.skipFrontMatter ? docxBodyWithoutFrontMatter(unwrapped) ?? unwrapped : unwrapped;
  const splitAtRules = options.split === 'rules';
  const src = source.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');
  if (!src.trim()) throw new Error('SLIDE_MARKDOWN_EMPTY');
  const root = parser.lexer(src, parser.defaults);
  const warnings = new Set<Warning>();
  const out: OutlineSlide[] = [];
  const fallback = locale === 'ko' ? '제목 없는 슬라이드' : 'Untitled slide';
  let title = '', body: SlideLine[] = [], continued = false;
  let visited = 0;

  function guard(depth: number) {
    if (depth > 25 || ++visited > 7000) throw new Error('SLIDE_MARKDOWN_LIMIT');
  }
  function inline(tokens: Token[] | undefined, raw: string, depth: number): string {
    guard(depth);
    if (!tokens) return entityText(raw);
    return tokens.map(token => {
      guard(depth);
      switch (token.type) {
        case 'image': warnings.add('images'); return entityText((token as Tokens.Image).text);
        case 'link': {
          warnings.add('links');
          const link = token as Tokens.Link;
          return inline(link.tokens, link.text, depth + 1);
        }
        case 'checkbox': return ''; // The enclosing list item owns the task marker.
        case 'br': return '\n';
        case 'html': warnings.add('html'); return clean(token.raw ?? '');
        case 'codespan': return clean((token as Tokens.Codespan).text);
        default: {
          const item = token as Tokens.Generic;
          return item.tokens ? inline(item.tokens, '', depth + 1) : entityText(item.text ?? token.raw ?? '');
        }
      }
    }).join('');
  }

  function flush() {
    if (!title && !body.length) return;
    if (out.length >= SLIDE_EXPORT_MAX_SLIDES) throw new Error('SLIDE_MARKDOWN_LIMIT');
    out.push({ title: title || fallback, body, continued });
    body = [];
  }
  function add(text: string, kind: Kind = 'text', nesting = 0) {
    const depth = Math.min(nesting, 3);
    if (depth !== nesting) warnings.add('nesting');
    const rows = wrapLines(text, 54 - 5 * depth, kind === 'code');
    for (const [i, row] of rows.entries()) {
      if (body.length === SLIDE_EXPORT_BODY_LINES) {
        flush();
        continued = true;
      }
      body.push({ text: row, kind: kind === 'bullet' && i > 0 ? 'continuation' : kind, depth });
    }
  }
  function start(content: string) {
    flush();
    const [first, ...rest] = wrapLines(content, 39);
    title = first || '';
    continued = false;
    for (const piece of rest) add(piece, 'subheading');
  }

  function visit(tokens: Token[], depth: number, nesting: number, top: boolean) {
    for (const token of tokens) {
      guard(depth);
      switch (token.type) {
        case 'space': case 'def': break;
        case 'hr':
          // A parser token avoids splitting inside code fences, lists or Setext titles.
          if (splitAtRules && top && token.raw.trim() === '---') {
            flush();
            title = '';
            continued = false;
          } else add('—');
          break;
        case 'heading': {
          const t = token as Tokens.Heading;
          const label = inline(t.tokens, t.text, depth + 1);
          if (top && t.depth <= 2 && (!splitAtRules || (!title && !body.length && !continued))) start(label);
          else add(label, 'subheading', nesting);
          break;
        }
        case 'blockquote':
          visit((token as Tokens.Blockquote).tokens, depth + 1, nesting + 1, false);
          break;
        case 'list': {
          const list = token as Tokens.List;
          const startAt = typeof list.start === 'number' && Number.isSafeInteger(list.start) ? list.start : 1;
          for (const [i, item] of list.items.entries()) {
            guard(depth + 1);
            const marker = list.ordered ? String(startAt + i) + '. ' : '';
            const task = item.task ? (item.checked ? '[x] ' : '[ ] ') : '';
            let first = true;
            for (const part of item.tokens) {
              guard(depth + 1);
              // Marked emits a standalone checkbox for a tight task list and an
              // inline checkbox for a loose one; neither consumes the first row.
              if (part.type === 'space' || part.type === 'checkbox') continue;
              if (part.type === 'text' || part.type === 'paragraph') {
                const t = part as Tokens.Paragraph;
                const value = inline(t.tokens, t.text, depth + 2);
                add((first ? marker + task : '') + value, first && !list.ordered ? 'bullet' : 'text', nesting);
              } else visit([part], depth + 2, part.type === 'list' ? nesting + 1 : nesting, false);
              first = false;
            }
          }
          break;
        }
        case 'code': add((token as Tokens.Code).text, 'code', nesting); break;
        case 'table': {
          warnings.add('tables');
          const t = token as Tokens.Table;
          for (const row of [t.header, ...t.rows]) {
            guard(depth + 1);
            add(row.map(cell => inline(cell.tokens, cell.text, depth + 2)).join(' | '), 'text', nesting);
          }
          break;
        }
        case 'html': warnings.add('html'); add(token.raw ?? '', 'code', nesting); break;
        default: {
          const t = token as Tokens.Generic;
          add(inline(t.tokens, t.text ?? token.raw ?? '', depth + 1), 'text', nesting);
        }
      }
    }
  }
  visit(root, 0, 0, true);
  flush();
  if (!out.some(slide => slide.title !== fallback || slide.body.some(line => line.text.trim()))) {
    throw new Error('SLIDE_MARKDOWN_EMPTY');
  }
  return { slides: out, warnings: [...warnings] };
}
