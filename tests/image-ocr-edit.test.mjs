import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const exports = {};
const source = readFileSync(new URL('../src/lib/image-ocr-edit.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } });
vm.runInNewContext(outputText, { exports });
const { prepareImageOcrCorrection, IMAGE_OCR_MAX_EDIT_LENGTH } = exports;

test('manual image OCR correction preserves interior whitespace, literal markup, Korean, and leading zeros', () => {
  const result = prepareImageOcrCorrection('  품목 00123\r\n<표>  값\u0000\r마지막  ');
  assert.equal(result.kind, 'ready');
  assert.equal(result.text, '품목 00123\n<표>  값\n마지막');
});

test('an empty or oversized edit cannot replace the last exportable OCR text', () => {
  assert.equal(prepareImageOcrCorrection('\n \u0000\u000b\u000c').kind, 'empty');
  assert.equal(prepareImageOcrCorrection('가'.repeat(IMAGE_OCR_MAX_EDIT_LENGTH)).kind, 'ready');
  assert.equal(prepareImageOcrCorrection('가'.repeat(IMAGE_OCR_MAX_EDIT_LENGTH + 1)).kind, 'limit');
});
