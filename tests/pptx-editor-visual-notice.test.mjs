import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = (file) => readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');

test('PowerPoint visual omissions are carried on the explicit editor save without changing the Markdown', () => {
  const hook = source('hooks/use-open-converted-markdown.ts');
  const converter = source('components/growth/pptx-import-converter.tsx');
  assert.match(converter, /void openInEditor\(result\)/);
  assert.match(hook, /createImportedDocument\(result\.markdown,/);
  assert.match(hook, /if \(source === 'pptx'\) actions\.setPptxVisualNotice\([\s\S]*?result\.omittedVisualSlides\?\.length[\s\S]*?\{ id, slides: result\.omittedVisualSlides \} : null\);/);
  assert.match(hook, /if \(source === 'pdf' \|\| source === 'scan-pdf'\) actions\.setPdfConversionNotice/);
  const editor = source('app/(ko)/page.tsx');
  assert.match(editor, /pptxVisualNotice\?\.id === activeDocumentId \? pptxVisualNotice\.slides : null/);
  assert.match(editor, /data-pptx-coverage-notice/);
  assert.match(editor, /href=\{localePaths\.imageToText\.ko\}/);
});

test('dismissing a PowerPoint notice is scoped to the document and leaves PDF state alone', () => {
  const js = ts.transpileModule(source('stores/editor-store.ts'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS },
  }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, require: createRequire(import.meta.url) });
  const store = exports.useEditorStore;
  const a = store.getState().actions;
  const pdf = { id: 'pdf', message: 'PDF coverage' };
  const pptx = { id: 'deck', slides: [2, 4] };
  a.setPdfConversionNotice(pdf);
  a.setPptxVisualNotice(pptx);
  a.setActiveDocument(pptx.id);
  a.dismissPptxVisualNotice('another');
  assert.equal(store.getState().pptxVisualNotice, pptx);
  a.dismissPptxVisualNotice(pptx.id);
  assert.equal(store.getState().pptxVisualNotice, null);
  assert.equal(store.getState().activeDocumentId, pptx.id);
  assert.equal(store.getState().pdfConversionNotice, pdf);
  a.setPptxVisualNotice({ id: 'next-deck', slides: [2] });
  a.dismissPptxVisualNotice(pptx.id);
  assert.equal(store.getState().pptxVisualNotice.id, 'next-deck');
  a.setPptxVisualNotice(null);
  assert.equal(store.getState().pptxVisualNotice, null);
});
