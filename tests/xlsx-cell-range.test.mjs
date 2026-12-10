import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
const exports = {};
const source = readFileSync(new URL('../src/lib/xlsx-to-markdown.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
vm.runInNewContext(outputText, { exports, require: path => path === './delimited-to-markdown' ? { TABLE_MAX_RECORDS: 501, TABLE_MAX_COLUMNS: 50 } : {} });

test('explicit XLSX cell ranges accept lower case and absolute addresses without changing coordinates', () => {
  const b = exports.parseXlsxCellRange(' $b$2 : c5 ');
  assert.deepEqual({ ...b }, { firstRow: 2, firstCol: 2, lastRow: 5, lastCol: 3 });
  assert.deepEqual({ ...exports.parseXlsxCellRange('XFD1048576') }, { firstRow: 1048576, lastRow: 1048576, firstCol: 16384, lastCol: 16384 });
  assert.equal(exports.parseXlsxCellRange('  '), undefined);
});
test('explicit XLSX selection rejects reversed, oversized, multiple and formula-like ranges', () => {
  for (const s of ['A1:B502', 'A1:AY2', 'C2:A5', 'A5:A2', 'XFE1', 'A1048577', 'A0', 'A2,B3',
    'Sheet1!A1:B2', '=A1:B2', 'Ａ1', 'A1:A2:A3', 'A 1', 'A0000001', ' '.repeat(50)]) {
    assert.throws(() => exports.parseXlsxCellRange(s), { message: 'XLSX_RANGE' }, s);
  }
});
