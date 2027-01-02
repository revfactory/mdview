import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/xlsx-markdown-download-name.ts', import.meta.url), 'utf8');
const exports = {};
vm.runInNewContext(ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
} }).outputText, { exports });
const { xlsxMarkdownDownloadName: name } = exports;

test('Excel downloads distinguish workbook, sheet, range and multi-sheet selection', () => {
  assert.equal(name('매출.XLSX', { sheet: '서울', range: 'B2:D20' }), '매출-서울-B2-D20.md');
  assert.equal(name('매출.xlsx', { sheet: '서울', range: 'B2' }), '매출-서울-B2.md');
  assert.equal(name('매출.xlsx', { workbook: 'all', converted: 6 }), '매출-workbook.md');
  assert.equal(name('매출.xlsx', { workbook: 'selected', converted: 2 }), '매출-selected-2-sheets.md');
});

test('download names normalize Unicode, prevent path and device names, and stay below 255 bytes', () => {
  assert.equal(name('cafe\u0301.xlsx', { sheet: '서울', range: 'path/abc' }), 'café-서울.md');
  assert.equal(name('NUL.report.xlsx', { sheet: 'A/B:C\u202e' }), '_NUL.report-A_B_C_.md');
  assert.equal(name(' . .xlsx', { sheet: '..' }), 'workbook-sheet.md');
  const stem = '🧾'.repeat(45);
  const result = name(stem + '.xlsx', { sheet: stem, range: 'XFD1048576:XFD1048576' });
  assert.ok(Buffer.byteLength(result) < 255);
  assert.equal(Array.from(result).filter(c => c === '🧾').length, 52);
  assert.ok(result.endsWith('-XFD1048576-XFD1048576.md'));
});
