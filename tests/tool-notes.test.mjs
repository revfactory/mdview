import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import domino from '@mixmark-io/domino';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const root = new URL('../', import.meta.url);
const cache = new Map();
/** Loads a source module and its local imports; packages come from node_modules. */
function load(path) {
  const file = ['', '.ts', '.tsx'].map(end => path + end).find(name => /\.tsx?$/.test(name) && existsSync(new URL(name, root)));
  assert.ok(file, path);
  if (cache.has(file)) return cache.get(file).exports;
  const loaded = { exports: {} };
  cache.set(file, loaded);
  const { outputText } = ts.transpileModule(readFileSync(new URL(file, root), 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } });
  const local = name => name === 'next/link' ? { __esModule: true, default: ({ href, className, children }) => createElement('a', { href, className }, children) }
    : name.startsWith('@/') ? load('src/' + name.slice(2))
      : name.startsWith('.') ? load(new URL(name, new URL(file, 'file:///')).pathname.slice(1)) : require(name);
  new Function('module', 'exports', 'require', outputText)(loaded, loaded.exports, local);
  return loaded.exports;
}

const { toolNotes } = load('src/lib/tool-notes');
const { ToolNotes } = load('src/components/growth/tool-notes');
const slugs = Object.keys(toolNotes);
const panes = slug => toolNotes[slug].example.panes;
const code = (slug, index) => panes(slug)[index].code;
const rows = (slug, index) => panes(slug)[index].blocks.find(block => block.kind === 'table').rows;
const plain = value => JSON.parse(JSON.stringify(value));

test('each note belongs to one Korean tool page and is placed once, after the converter', () => {
  assert.equal(slugs.length, 24);
  const placed = [];
  for (const slug of readdirSync(new URL('src/app/(ko)/tools/', root), { withFileTypes: true }).filter(entry => entry.isDirectory()).map(entry => entry.name)) {
    const source = readFileSync(new URL(`src/app/(ko)/tools/${slug}/page.tsx`, root), 'utf8');
    const uses = [...source.matchAll(/<ToolNotes tool="([^"]+)"( className="md-print-screen")? \/>/g)];
    if (!uses.length) continue;
    assert.deepEqual(uses.map(match => match[1]), [slug]);
    assert.ok(source.indexOf('<ToolNotes') > source.lastIndexOf('<section'), `${slug}: notes follow the existing page`);
    // Pages that print their preview must keep the notes off the paper.
    assert.equal(Boolean(uses[0][2]), source.includes('md-print-shell'), slug);
    placed.push(slug);
  }
  assert.deepEqual(placed.sort(), [...slugs].sort());
});

test('notes render as static text with valid internal links', () => {
  for (const slug of slugs) {
    const html = renderToStaticMarkup(createElement(ToolNotes, { tool: slug }));
    const page = domino.createDocument(html);
    assert.equal(page.querySelectorAll('h2').length, 4, slug);
    assert.equal(page.querySelectorAll('figure').length, panes(slug).length, slug);
    assert.equal(page.querySelectorAll('script, img, iframe, input, button').length, 0, slug);
    for (const link of Array.from(page.querySelectorAll('a'))) {
      assert.ok(existsSync(new URL(`src/app/(ko)${link.getAttribute('href')}/page.tsx`, root)), `${slug}: ${link.getAttribute('href')}`);
    }
  }
});

test('no paragraph is reused between tools', () => {
  const seen = new Map();
  for (const slug of slugs) {
    const { example, uses, checks, faq } = toolNotes[slug];
    for (const paragraph of [example.title, example.intro, example.notice, uses.title, checks.title, ...checks.items,
      ...uses.items.flatMap(item => [item.title, item.text]), ...faq.flatMap(item => [item.question, item.answer])]) {
      assert.equal(seen.get(paragraph), undefined, `${slug} repeats: ${paragraph}`);
      seen.set(paragraph, slug);
    }
  }
});

test('published HTML, JSON and plain-text examples are what the converters return', () => {
  const { htmlSourceToMarkdown } = load('src/lib/html-source-to-markdown');
  assert.equal(htmlSourceToMarkdown(code('html-to-markdown', 0), domino.createDocument('')).markdown.trim(), code('html-to-markdown', 1));
  const { jsonToMarkdown, findJsonRecordArrays } = load('src/lib/json-to-markdown');
  const [choice] = findJsonRecordArrays(code('json-to-markdown', 0));
  assert.equal(jsonToMarkdown(code('json-to-markdown', 0), choice.path).markdown.trim(), code('json-to-markdown', 2));
  const { markdownToPlainText } = load('src/lib/markdown-plain-text');
  assert.equal(markdownToPlainText(code('markdown-to-text', 0)).text.trim(), code('markdown-to-text', 1));
  assert.match(markdownToPlainText(code('markdown-to-text', 0), true).text, /취소는 예약 화면 \(https:\/\/example\.com\/room\)에서 합니다\./);
});

test('published spreadsheet and slide examples are what the converters return', async () => {
  const { delimitedToXlsx } = load('src/lib/delimited-to-xlsx');
  assert.deepEqual(plain((await delimitedToXlsx(code('csv-to-xlsx', 0), 'csv')).rows), plain(rows('csv-to-xlsx', 1)));
  const { parseMarkdownTable } = load('src/lib/markdown-table-to-xlsx');
  const [first, second] = code('markdown-table-to-xlsx', 0).split('담당자는 아래와 같습니다.');
  assert.deepEqual(plain(parseMarkdownTable(first)), plain(rows('markdown-table-to-xlsx', 1)));
  assert.deepEqual(plain(parseMarkdownTable(second)), plain(rows('markdown-table-to-xlsx', 2)));
  const { markdownSlideOutline } = load('src/lib/markdown-slide-outline');
  const slides = markdownSlideOutline(code('markdown-to-pptx', 0), 'ko').slides;
  const shown = panes('markdown-to-pptx')[1].blocks;
  assert.deepEqual(slides.map((slide, index) => `${index + 1}장: ${slide.title}`), plain(shown.filter(block => block.kind === 'heading').map(block => block.text)));
  assert.deepEqual(slides.flatMap(slide => slide.body.map(item => item.text)), plain(shown.filter(block => block.kind !== 'heading').flatMap(block => block.items ?? [block.text])));
});
