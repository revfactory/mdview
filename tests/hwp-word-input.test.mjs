import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

function load(name, deps = {}) {
  let s = readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8');
  for (const [from, to] of Object.entries(deps)) s = s.replace(JSON.stringify(from).replaceAll('"', "'"), JSON.stringify(to));
  const js = ts.transpileModule(s, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;
}

const docx = load('docx-input');
const hwp = load('hwp-batch');
const { HWP_BATCH_MAX_FILE_BYTES } = await import(hwp);
const { DOCX_MAX_INPUT } = await import(docx);
const { hwpWordFileDetails, prepareHwpWordSource } = await import(load('hwp-word-input', {
  'marked': import.meta.resolve('marked'), './docx-input': docx, './hwp-batch': hwp,
}));

test('accepts corresponding local HWP extensions, yields safe output names and checks input size', () => {
  assert.deepEqual(hwpWordFileDetails({ name: '회의록.HWPX', size: HWP_BATCH_MAX_FILE_BYTES }),
    { format: 'hwpx', docxName: '회의록.docx', markdownName: '회의록.md' });
  assert.deepEqual(hwpWordFileDetails({ name: 'CON.hwp', size: 1 }),
    { format: 'hwp', docxName: '_CON.docx', markdownName: '_CON.md' });
  for (const name of ['hwp', 'x.hwpx.exe', 'x.md']) assert.throws(() => hwpWordFileDetails({ name, size: 10 }), /format/);
  for (const size of [0, -1, HWP_BATCH_MAX_FILE_BYTES + 1, Infinity, 1.5])
    assert.throws(() => hwpWordFileDetails({ name: 'file.hwp', size }), /size/);
});

test('preserves parsed Markdown verbatim and requires a readable body within UTF-8 limit', () => {
  const markdown = '회의록\n\n| 일 | 기한 |\n| --- | --- |\n| 초안 | 금요일 |\n';
  assert.deepEqual(prepareHwpWordSource(markdown), { markdown, hasComplexTable: false });
  for (const input of ['', '\uFEFF \n', '\n---\n\n---\n', '[x]: https://example.invalid'])
    assert.throws(() => prepareHwpWordSource(input), /empty/);
  assert.throws(() => prepareHwpWordSource('한'.repeat(Math.floor(DOCX_MAX_INPUT / 3) + 1)), /input-size/);
});

test('offers a recoverable fallback only for actual table markup, not literal code', () => {
  const table = '<table>\n<tr><td colspan="2">복합 표 &amp; 내용</td></tr>\n</table>\n';
  assert.deepEqual(prepareHwpWordSource(table), { markdown: table, hasComplexTable: true });
  for (const src of ['~~~html\n'+table+'~~~', '`<table>`', '&lt;table&gt;']) {
    assert.deepEqual(prepareHwpWordSource(src), { markdown: src, hasComplexTable: false });
  }
});
