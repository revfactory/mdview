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
const limitsModule = moduleUrl('../src/lib/markdown-xlsx-limits.ts');
const fileLimitsModule = moduleUrl('../src/lib/table-file-limits.ts');
const csvModule = moduleUrl('../src/lib/delimited-to-markdown.ts', s => s.replaceAll('./table-file-limits', fileLimitsModule));
const { workbookToMarkdown, XLSX_ALL_SHEET_LIMIT } = await import(moduleUrl('../src/lib/xlsx-workbook-markdown.ts',
  s => s.replace('./delimited-to-markdown', csvModule).replace('./markdown-xlsx-limits', limitsModule)));
const sheet = (name, csv, attributes = {}) => ({ name, csv, rows: csv.split('\n').length, columns: csv.split('\n', 1)[0].split(',').length, range: 'A1:A2', merged: false, missingFormulas: 0, ...attributes });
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

test('Excel round-trip notes track UTF-8, cell count, and generated headers separately', async () => {
  const { markdownExceedsXlsxInputLimit, markdownXlsxLimitReport } = await import(limitsModule);
  assert.equal(markdownExceedsXlsxInputLimit('한'.repeat(87381) + 'X'), false);
  assert.equal(markdownExceedsXlsxInputLimit('한'.repeat(87381) + 'XX'), true);

  const large = '코드,설명\n' + Array.from({ length: 100 }, (_, i) => String(i).padStart(5, '0') + ',' + '한'.repeat(500)).join('\n');
  const combined = await workbookToMarkdown(fixture([sheet('수요', large), sheet('재고', large)]), true);
  assert.equal(new TextEncoder().encode(combined.markdown).byteLength, 302692);
  assert.deepEqual(combined.reverseLimits, { bytes: true, cells: false, rows: false, sheetsOverLimit: 0 });

  const escaped = await workbookToMarkdown(fixture([sheet('수요', large.replace(/한/g, '|'))]), true);
  assert.deepEqual(escaped.reverseLimits, { bytes: true, cells: false, rows: false, sheetsOverLimit: 1 });
  assert.deepEqual(markdownXlsxLimitReport(154936, [{ bytes: 77450, rows: 501, columns: 50 }, { bytes: 77450, rows: 501, columns: 50 }]),
    { bytes: false, cells: true, rows: false, sheetsOverLimit: 0 });
  const rows = await workbookToMarkdown(fixture([sheet('데이터', Array(501).fill('0').join('\n'))]), false);
  assert.deepEqual(rows.reverseLimits, { bytes: false, cells: false, rows: true, sheetsOverLimit: 1 });
});

test('workbook reports sheets with known drawings alongside cell-level omissions', async () => {
  const out = await workbookToMarkdown(fixture([
    sheet('일정', '코드\n00123', { missingFormulas: 2 }),
    sheet('시각화', '코드\n00456', { omittedVisuals: true, merged: true }),
  ]), true);
  assert.equal(out.omittedVisuals, 1);
  assert.equal(out.missingFormulas, 2);
  assert.equal(out.merged, true);
  assert.match(out.markdown, /00123[\s\S]*00456/);
});

test('English workbook mode localizes synthetic headings without translating cells or altering Korean mode', async () => {
  const book = fixture([sheet('수요', '00007'), sheet('Codes', 'code\n00041')]);
  const en = await workbookToMarkdown(book, true, undefined, 'en');
  const ko = await workbookToMarkdown(book, true);
  assert.match(en.markdown, /## 수요[\s\S]*\| Column 1 \|[\s\S]*00007[\s\S]*## Codes[\s\S]*00041/);
  assert.match(ko.markdown, /\| 열 1 \|/);
  assert.doesNotMatch(en.markdown, /\| 열 1 \|/);
});

test('the leading-zero option is opt-in for each sheet and reports only changed cells', async () => {
  const book = fixture([sheet('A', 'code\n1'), sheet('B', 'code\n2')]);
  const seen = [];
  book.load = async (index, signal, keepZeroPadding) => {
    seen.push([index, signal, keepZeroPadding]);
    return keepZeroPadding ? sheet(book.sheets[index].name, 'code\n000' + (index + 1), { zeroPadded: 1 })
      : sheet(book.sheets[index].name, 'code\n' + (index + 1));
  };
  const signal = new AbortController().signal;
  const raw = await workbookToMarkdown(book, true, signal, 'en');
  const padded = await workbookToMarkdown(book, true, signal, 'en', true);
  assert.doesNotMatch(raw.markdown, /000[12]/);
  assert.equal(raw.zeroPadded, undefined);
  assert.match(padded.markdown, /0001[\s\S]*0002/);
  assert.equal(padded.zeroPadded, 2);
  assert.deepEqual(seen, [[0, signal, false], [1, signal, false], [0, signal, true], [1, signal, true]]);
});

test('selected worksheets follow workbook order and never read omitted sheets', async () => {
  const book = fixture([
    sheet('첫째', 'code\n0007'),
    { name: 'Private', error: 'XLSX_HIDDEN' },
    sheet('Last', 'code\n0020'),
    ...Array.from({ length: 10 }, (_, index) => sheet('Unused ' + index, 'secret\n0009')),
  ]);
  const calls = [], load = book.load;
  book.load = async index => { calls.push(index); return load(index); };
  const result = await workbookToMarkdown(book, true, undefined, 'en', false, [2, 0]);
  assert.deepEqual(calls, [0, 2]);
  assert.equal(result.converted, 2);
  assert.match(result.markdown, /^## 첫째[\s\S]*0007[\s\S]*## Last[\s\S]*0020/);
  assert.doesNotMatch(result.markdown, /Private|Unused|secret|0009/);
  await assert.rejects(workbookToMarkdown(book, true), { message: 'XLSX_WORKBOOK_LIMIT' });
});

test('selected mode rejects empty, duplicate, invalid and excessive selections before reading', async () => {
  const book = fixture(Array(13).fill(sheet('Unselected', 'code\n0007')));
  book.load = async () => assert.fail('invalid selection must not read a sheet');
  for (const selected of [[], [0, 0], [-1], [0.5], [13], [NaN]]) {
    await assert.rejects(workbookToMarkdown(book, true, undefined, 'en', false, selected), { message: 'XLSX_SELECTION' });
  }
  await assert.rejects(workbookToMarkdown(book, true, undefined, 'en', false, Array.from({ length: 13 }, (_, i) => i)),
    { message: 'XLSX_WORKBOOK_LIMIT' });
});

test('an invalid selected sheet is reported at its original visible position without partial export', async () => {
  const book = fixture([sheet('Start', 'code\n0007'), sheet('Omitted', 'code\n0009'), { name: 'Rejected', error: 'XLSX_HIDDEN' }]);
  await assert.rejects(workbookToMarkdown(book, true, undefined, 'en', false, [2, 0]),
    e => e.message === 'XLSX_SHEET' && e.position === 3 && e.cause.message === 'XLSX_HIDDEN');
});

test('keeps opt-in cell breaks in all sheets, source-ordered selection and one-row fallback', async () => {
  const book = fixture([sheet('First', 'A,B\n"one\ntwo",0001'), sheet('Second', '"just\rone",0040')]);
  const all = await workbookToMarkdown(book, true, undefined, 'en', false, undefined, true);
  assert.match(all.markdown, /## First[\s\S]*one<br>two \| 0001[\s\S]*## Second[\s\S]*just<br>one \| 0040/);
  assert.equal(all.normalizedWhitespaceCells, 0);
  assert.equal(all.singleRow, 1);
  assert.equal((await workbookToMarkdown(book, true, undefined, 'en', false, [1, 0], true)).markdown, all.markdown);
  const selected = await workbookToMarkdown(book, false, undefined, 'en', false, [1], true);
  assert.match(selected.markdown, /^## Second\n\n\| Column 1 \| Column 2 \|/);
  assert.doesNotMatch(selected.markdown, /First/);
});

test('date formatting is opt-in and only counts dates from the selected workbook sheets', async () => {
  const book = fixture([sheet('First', 'Date\n39448'), sheet('Second', 'Date\n45444'), sheet('Last', 'Date\n39448')]);
  const calls = [];
  const rawLoad = book.load;
  book.load = async (index, signal, zeros, range, dates) => {
    calls.push({index, zeros, range, dates});
    return dates ? sheet(book.sheets[index].name, 'Date\n2008-01-01', {calendarDates:1}) : rawLoad(index);
  };
  const raw = await workbookToMarkdown(book, true, undefined, 'en', false, [0, 2]);
  const formatted = await workbookToMarkdown(book, true, undefined, 'en', false, [0, 2], false, true);
  assert.deepEqual(calls.map(c=>[c.index,c.dates]), [[0,false],[2,false],[0,true],[2,true]]);
  assert.match(raw.markdown, /39448/);
  assert.equal(raw.calendarDates, undefined);
  assert.match(formatted.markdown, /2008-01-01/);
  assert.doesNotMatch(formatted.markdown, /Second|39448/);
  assert.equal(formatted.calendarDates, 2);
});
