import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
const source = readFileSync(new URL('../src/lib/markdown-table-xlsx-download-name.ts', import.meta.url), 'utf8');
const exports = {};
new Function('exports', ts.transpileModule(source, { compilerOptions: { target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS } }).outputText)(exports);
const name = exports.markdownTableXlsxDownloadName;

test('workbook and selected sheet use the original file stem while pasted input keeps the fallback', () => {
  assert.equal(name('회의 12.MARKDOWN'), '회의 12.xlsx');
  assert.equal(name('cafe\u0301.txt', 2), 'café-sheet-2.xlsx');
  assert.equal(name(), 'markdown-table.xlsx');
  assert.equal(name(undefined, 2), 'markdown-table-sheet-2.xlsx');
});
test('long Unicode and Windows-reserved names leave a portable xlsx suffix', () => {
  assert.equal(name('CON.md'), '_CON.xlsx');
  assert.equal(name('COM¹.report.md'), '_COM¹.report.xlsx');
  assert.equal(name('A:B?C.md'), 'A_B_C.xlsx');
  assert.equal(name(' . .md'), 'markdown-table.xlsx');
  const output = name('한🧪'.repeat(60)+'.md', 12);
  assert.ok(Buffer.byteLength(output, 'utf8') < 200);
  assert.match(output, /-sheet-12\.xlsx$/);
});
