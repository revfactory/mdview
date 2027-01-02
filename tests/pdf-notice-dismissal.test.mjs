import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const original = readFileSync(new URL('../src/stores/editor-store.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(original, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;

test('closing a direct PDF notice is scoped to its document and leaves the next notice intact', () => {
  let state;
  const create = () => (initialize) => {
    state = initialize(value => {
      const next = typeof value === 'function' ? value(state) : value;
      if (state !== next) state = { ...state, ...next };
    });
    return { getState: () => state };
  };
  const exports = {};
  vm.runInNewContext(js, { exports, require: () => ({ create }) });
  const store = exports.useEditorStore;
  const a = store.getState().actions;
  const first = { id: 'first', message: 'Some text missing' };
  a.setActiveDocument(first.id);
  a.setPdfConversionNotice(first);
  a.dismissPdfConversionNotice('other');
  assert.equal(store.getState().pdfConversionNotice, first);
  a.dismissPdfConversionNotice(first.id);
  assert.equal(store.getState().pdfConversionNotice, null);
  assert.equal(store.getState().activeDocumentId, first.id);
  const second = { id: 'second', message: 'New result' };
  a.setPdfConversionNotice(second);
  a.dismissPdfConversionNotice(first.id);
  assert.equal(store.getState().pdfConversionNotice, second);
});
