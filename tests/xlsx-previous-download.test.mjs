import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const exports = {};
const copySource = readFileSync(new URL('../src/lib/xlsx-converter-messages.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(copySource, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
vm.runInNewContext(outputText, { exports });
const { ko, en } = exports.xlsxConverterMessages;
test('previous Excel download uses an explicit label with the original range when available', () => {
  assert.equal(ko.previousDownload('A1:D3'), '이전 결과 다운로드 (A1:D3)');
  assert.equal(en.previousDownload('A1:D3'), 'Download previous result (A1:D3)');
  assert.notEqual(ko.previousDownload(), ko.download);
  assert.notEqual(en.previousDownload(), en.download);
});
test('single-row range recovery identifies the selection and the header choice in both languages', () => {
  assert.match(ko.rangeRecordsError, /선택한 범위가 한 행.*첫 행을 제목으로 사용/);
  assert.match(en.rangeRecordsError, /selected range has one row.*Use the first row as column headers/);
});
