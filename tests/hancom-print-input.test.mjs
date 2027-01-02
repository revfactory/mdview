import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

function moduleUrl(name, dependencies = {}) {
  let source = readFileSync(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8');
  for (const [key, value] of Object.entries(dependencies)) source = source.replace("'" + key + "'", JSON.stringify(value));
  return 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText).toString('base64');
}
const input = moduleUrl('markdown-print-input');
const { hancomPrintFileError, hancomPrintTextError } = await import(moduleUrl('hancom-print-input', {
  './hwp-batch': moduleUrl('hwp-batch'), './markdown-print-input': input,
}));
const { prepareMarkdownPrint } = await import(moduleUrl('markdown-print', {
  './markdown-print-input': input, marked: import.meta.resolve('marked'),
}));

test('Hancom print bounds original bytes and actual UTF-8 text independently', () => {
  assert.equal(hancomPrintFileError({ name: '회의.HWPX', size: 20 * 1024 * 1024 }), undefined);
  assert.match(hancomPrintFileError({ name: '회의.hwp', size: 20 * 1024 * 1024 + 1 }), /20 MB/);
  assert.match(hancomPrintFileError({ name: '회의.zip', size: 11 }), /\.hwp/);
  assert.match(hancomPrintFileError({ name: '회의.hwp', size: 0 }), /비어/);
  assert.match(hancomPrintTextError('한'.repeat(87382), false), /너무 큽니다/);
  assert.match(hancomPrintTextError(' ', false), /본문/);
});

test('Hancom print admits basic tables but does not silently flatten complex source tables', () => {
  const text = '# 월간 보고\n\n| ID | 상태 |\n| --- | --- |\n| 00123 | 완료 |';
  assert.equal(hancomPrintTextError(text, false), undefined);
  const print = prepareMarkdownPrint(text);
  assert.ok(print.nodes.some(x => x.tag === 'table'));
  assert.match(JSON.stringify(print), /00123/);
  assert.match(hancomPrintTextError(text, true), /병합/);
  assert.match(hancomPrintTextError('# 제목\n\n<table>\n<tr><td rowspan="2">x</td></tr>\n</table>', false), /병합/);
  assert.equal(hancomPrintTextError('태그 예시: &lt;table&gt;', false), undefined);
});

test('Hancom print validation returns English feedback without changing limits', () => {
  assert.match(hancomPrintFileError({ name: 'file.pdf', size: 6 }, 'en'), /\.hwp or \.hwpx/);
  assert.match(hancomPrintFileError({ name: 'file.hwp', size: 0 }, 'en'), /empty/);
  assert.match(hancomPrintTextError('# Doc', true, 'en'), /merged cells or nested tables/);
  assert.match(hancomPrintTextError('한'.repeat(87382), false, 'en'), /too large/);
  assert.equal(hancomPrintTextError('# Doc', false, 'en'), undefined);
});

test('read-only Hancom candidates still must have text within the exact byte limit', () => {
  const source = '<table>\n<tr><td colspan="2">Title</td></tr>\n</table>';
  assert.match(hancomPrintTextError(source, true, 'en'), /cannot print/);
  assert.equal(hancomPrintTextError(source, true, 'en', true), undefined);
  assert.match(hancomPrintTextError(' ', true, 'en', true), /No printable text/);
  assert.match(hancomPrintTextError('한'.repeat(90000), true, 'en', true), /too large/);
});
