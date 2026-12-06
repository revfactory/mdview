import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import domino from '@mixmark-io/domino';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, mocks = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
    .replace('import.meta.url', '"file:///isolated-worker-entry.js"');
  const js = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const exported = {};
  new Function('exports', 'require', js)(exported, name => mocks[name] ?? require(name));
  return exported;
}

const { DocxConverter } = load('../src/components/growth/docx-converter.tsx', {
  '@/lib/analytics': { analytics: {} },
  '@/lib/docx-converter-messages': load('../src/lib/docx-converter-messages.ts'),
  '@/lib/docx-input': {},
});
for (const locale of ['ko', 'en']) {
  test(`own file and pasted content precede the separate example on the ${locale} Markdown to Word page`, () => {
    const page = domino.createDocument(renderToStaticMarkup(React.createElement(DocxConverter, { locale })));
    const file = page.querySelector('input#docx-file');
    const source = page.querySelector('textarea#docx-source');
    const convert = page.querySelector('button[type=submit]');
    const example = page.querySelector('[aria-labelledby=docx-example-heading]');
    assert.ok(file.compareDocumentPosition(source) & 4);
    assert.ok(source.compareDocumentPosition(convert) & 4);
    assert.ok(convert.compareDocumentPosition(example) & 4);
    assert.equal(file.type, 'file');
    assert.equal(file.accept, '.md,.markdown,.txt');
    const drop = page.querySelector('[data-docx-file-drop]');
    assert.ok(drop.contains(file));
    assert.ok(drop.querySelector('#docx-drop-help')?.textContent.trim());
    assert.equal(file.getAttribute('aria-describedby'), 'docx-help docx-drop-help');
    assert.ok(page.querySelector('label[for=docx-file]'));
    assert.ok(page.querySelector('label[for=docx-source]'));
    assert.equal(example.querySelector('button').type, 'button');
    assert.ok(convert.disabled);
  });
}
