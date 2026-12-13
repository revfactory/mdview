import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const code = readFileSync(new URL('../src/components/growth/pdf-direct-converter.tsx', import.meta.url), 'utf8');
const js = ts.transpileModule(code, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
} }).outputText;

function setup(locale) {
  const state = [], refs = [], calls = [];
  let si, ri, reject;
  const exported = {};
  const mocks = {
    react: {
      useState(value) {
        const i = si++;
        if (!(i in state)) state[i] = value;
        return [state[i], next => { state[i] = next; }];
      },
      useRef(current) { return refs[ri++] ??= {current}; },
      useEffect() {},
    },
    'next/link': 'a',
    'next/dynamic': () => 'mock-scan',
    '@/components/growth/copy-markdown-result': {CopyMarkdownResult: 'mock-copy'},
    '@/hooks/use-open-converted-markdown': {useOpenConvertedMarkdown: () => ({
      locked: {current: false}, clearOpenError() {}, discardSavedResult() {},
    })},
    '@/lib/analytics': { analytics: {pdfMarkdownReady() {}, pdfMarkdownDownload() {}} },
    '@/lib/locale-paths': { localePaths: { scannedPdfToMarkdown: {en: '/en/ocr', ko: '/ocr'} } },
    '@/lib/local-file-drop': {},
    '@/lib/pdf-scan-output': {ocrHandoffRange: () => false},
    '@/lib/pdf-to-markdown': {pdfCoverageNotice: () => '', pdfColumnNotice: () => ''},
    '@/lib/pdf-direct': {
      directPdfMetaError: () => null,
      directPdfOutputName: (_name, range) => range ? 'pages-p1.md' : 'pages.md',
      describeDirectPdfFailure: err => ({kind: 'other', message: err.message}),
      async convertDirectPdf(file, options) {
        calls.push({file, range: options.range});
        if (!options.range) await new Promise((_, bad) => { reject = bad; });
        return {markdown: '# First', noTextPageCount: 0};
      },
    },
  };
  new Function('exports', 'require', js)(exported, name => mocks[name] ?? require(name));
  function find(node, predicate) {
    if (!node?.props) return undefined;
    if (predicate(node.props)) return node.props;
    return React.Children.toArray(node.props.children).map(child => find(child, predicate)).find(Boolean);
  }
  function get(test) { si = ri = 0; return find(exported.PdfDirectConverter({locale}), test); }
  return {get, calls, fail: () => reject(new Error('Synthetic conversion error'))};
}

for (const locale of ['ko','en']) test('PDF can return from one page to the selected whole file without another picker: ' + locale, async () => {
  const {get, calls, fail} = setup(locale);
  const toggle = checked => get(p => p['aria-controls'] === 'pdf-range-fields').onChange({currentTarget:{checked}});
  const file = new File(['%PDF-1.7'], 'pages.pdf', {type:'application/pdf'});
  const submit = () => get(p => typeof p.onSubmit === 'function').onSubmit({preventDefault(){}});
  const whole = () => get(p => p.id === 'pdf-convert-whole');
  const download = () => get(p => p.download);

  toggle(true);
  get(p => p.type === 'file').onChange({currentTarget:{files:[file], value:'unused'}});
  assert.equal(calls.length, 0);
  assert.equal(whole(), undefined);
  await submit();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(download().download, 'pages-p1.md');
  const last = download().href;

  toggle(false);
  assert.equal(calls.length, 1, 'scope change must not start a new conversion');
  assert.equal(download().href, last);
  assert.ok(whole(), 'user needs an action using the selected file');
  assert.equal(whole().type, 'button');
  whole().onClick();
  assert.equal(calls.length, 2);
  assert.equal(calls[1].file, file);
  assert.equal(calls[1].range, undefined);
  assert.equal(whole(), undefined);
  fail();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(download().href, last);
  assert.ok(whole(), 'failed whole conversion should be retryable');
  URL.revokeObjectURL(last);
});
