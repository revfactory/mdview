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
test('single-row output explains preserved data and generated column headers in both languages', () => {
  assert.match(ko.oneRowAsData, /한 행.*데이터로 보존.*기본 열 이름/);
  assert.match(en.oneRowAsData, /one row.*kept as data.*column headers/);
});
