import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { marked } from 'marked';
import ts from 'typescript';

function moduleUrl(path, resolve = source => source) {
  const src = resolve(readFileSync(new URL(path, import.meta.url), 'utf8'));
  const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
}
const csvModule = moduleUrl('../src/lib/delimited-to-markdown.ts');
const { workbookToMarkdown, XLSX_ALL_SHEET_LIMIT } = await import(moduleUrl('../src/lib/xlsx-workbook-markdown.ts',
  s => s.replace('./delimited-to-markdown', csvModule)));
const sheet = (name, csv, attributes = {}) => ({ name, csv, range: 'A1:A2', merged: false, missingFormulas: 0, ...attributes });
const fixture = items => ({
  sheets: items.map(({ name }) => ({ name })),
  async load(index) {
    if (items[index].error) throw new Error(items[index].error);
    return items[index];
  },
});

test('workbook keeps sheet order and preserves Korean and the only populated row', async () => {
  const book = fixture([
    sheet('첫째', '코드,금액\n0007,100'),
    { name: '빈 시트', error: 'XLSX_EMPTY' },
    sheet('마지막', '"0020"'),
  ]);
  const out = await workbookToMarkdown(book, true);
  assert.equal(out.converted, 2);
  assert.equal(out.empty, 1);
  assert.equal(out.singleRow, 1);
  assert.match(out.markdown, /^## 첫째\n\n\| 코드 \| 금액 \|\n[\s\S]*\| 0007 \| 100 \|\n\n## 마지막\n\n\| 열 1 \|[\s\S]*\| 0020 \|/);
});

test('worksheet headings are text and cannot add HTML or Markdown links', async () => {
  const { markdown } = await workbookToMarkdown(fixture([sheet('https://test.invalid\n[photo](https://example.test) <img>', '코드\n001')]), true);
  const html = marked.parse(markdown, { gfm: true });
  assert.match(html, /^<h2>/);
  assert.equal((html.match(/<h2>/g) ?? []).length, 1);
  assert.doesNotMatch(html, /<a\s|<img\s|<img>/i);
  assert.match(html, /<table>/);
});

test('a hidden-row or malformed worksheet aborts atomically with its visible position', async () => {
  for (const code of ['XLSX_HIDDEN', 'XLSX_INVALID']) {
    await assert.rejects(workbookToMarkdown(fixture([sheet('A', 'x\ny'), { name: 'B', error: code }]), true),
      e => e.message === 'XLSX_SHEET' && e.position === 2 && e.cause.message === code);
  }
});

test('all-empty, over-count, and aggregate UTF-8 result size are bounded', async () => {
  await assert.rejects(workbookToMarkdown(fixture([{ name: 'A', error: 'XLSX_EMPTY' }]), true), { message: 'XLSX_EMPTY' });
  await assert.rejects(workbookToMarkdown(fixture(Array(XLSX_ALL_SHEET_LIMIT + 1).fill(sheet('A', 'x\ny'))), true),
    { message: 'XLSX_WORKBOOK_LIMIT' });
  await assert.rejects(workbookToMarkdown(fixture(Array(6).fill(sheet('A', 'x\n' + '한'.repeat(65536)))), true),
    { message: 'XLSX_WORKBOOK_LIMIT' });
});

test('aborted conversions stop between sheets and never return a partial document', async () => {
  const controller = new AbortController();
  const input = fixture([sheet('A', 'x\ny'), sheet('B', 'x\ny')]);
  const { load } = input;
  let calls = 0;
  input.load = index => {
    if (++calls === 1) controller.abort();
    return load(index);
  };
  await assert.rejects(workbookToMarkdown(input, true, controller.signal), { name: 'AbortError' });
  assert.equal(calls, 1);
});
