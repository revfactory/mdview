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

test('explicit XLSX rectangles outside hidden rows and inclusive column spans can be shared', () => {
  const bounds = exports.parseXlsxCellRange('B2:D4');
  assert.doesNotThrow(() => exports.checkXlsxRangeVisibility(bounds, ['1', '5'], [['1', '1'], ['5', '11']], false));
  for (const n of ['2','3','4']) {
    assert.throws(() => exports.checkXlsxRangeVisibility(bounds, [n], [], false), { message:'XLSX_HIDDEN_RANGE' });
  }
  for (const span of [['1','2'], ['4','5'], ['2','4'], ['1','7']]) {
    assert.throws(() => exports.checkXlsxRangeVisibility(bounds, [], [span], false), { message:'XLSX_HIDDEN_RANGE' });
  }
});

test('whole-sheet and uncertain hidden XLSX metadata stay blocked', () => {
  const bounds = exports.parseXlsxCellRange('B2:D4');
  assert.doesNotThrow(() => exports.checkXlsxRangeVisibility(undefined, [], [], false));
  assert.throws(() => exports.checkXlsxRangeVisibility(undefined, ['9'], [], false), { message:'XLSX_HIDDEN' });
  assert.throws(() => exports.checkXlsxRangeVisibility(bounds, [], [], true), { message:'XLSX_HIDDEN' });
  for (const n of ['', '0', '   9', '1048577']) {
    assert.throws(() => exports.checkXlsxRangeVisibility(bounds, [n], [], false), { message:'XLSX_HIDDEN' });
  }
  for (const span of [['','5'], ['5','4'], ['5','16385']]) {
    assert.throws(() => exports.checkXlsxRangeVisibility(bounds, [], [span], false), { message:'XLSX_HIDDEN' });
  }
});

test('whole Excel dates normalize without timezone drift across the 1900 and 1904 systems', () => {
  const date = exports.xlsxCalendarDate;
  assert.equal(date('1', false), '1900-01-01');
  assert.equal(date('59', false), '1900-02-28');
  assert.equal(date('61', false), '1900-03-01');
  assert.equal(date('0', true), '1904-01-01');
  assert.equal(date('39448.000', false), '2008-01-01');
  assert.equal(date('37986', true), '2008-01-01');
  assert.equal(date('2958465', false), '9999-12-31');
  assert.equal(date('2957003', true), '9999-12-31');
});

test('skip fictitious leap day, time-bearing, noncanonical and unsupported Excel serials', () => {
  const date = exports.xlsxCalendarDate;
  for (const value of ['0', '60', '60.00', '39448.5', '-1', '+39448', '3e4', '039448', '39448\n',
    '2008-01-01', '1.000000000000001', '2958466', '99999999999999999']) {
    assert.equal(date(value, false), undefined, value);
  }
  assert.equal(date('2957004', true), undefined);
});

test('year-first Excel date formats accept only consistent plain date separators', () => {
  const date = exports.isXlsxWholeDatePattern;
  for (const value of ['yyyy-mm-dd', 'yyyy/m/d', 'yyyy.mm.dd', 'YYYY/MM/DD', 'yyyy-m-dd', 'yyyy.mm.d']) {
    assert.equal(date(value), true, value);
  }
  for (const value of ['yyyy-mm/dd', 'yyyy.mm.dd hh:mm', 'yyyy-mm-dd;@', '[Red]yyyy/mm/dd',
    'yyyy"/"mm"/"dd', 'yyyy-mm-dd\n', 'yyyy-mm-dd ', 'yyyy-mmm-dd', '00000', 'mm/dd/yyyy', '']) {
    assert.equal(date(value), false, value);
  }
});
