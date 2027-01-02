import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import React, { act } from 'react';
import domino from '@mixmark-io/domino';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, deps = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, URL, Blob, AbortController, TextEncoder,
    require: name => name in deps ? deps[name] : require(name),
  });
  return exports;
}

test('xlsx drops localize rejection, retain output provenance and never reopen a busy workbook', async () => {
  const win = domino.createWindow('<html><body><div id="root"></div></body></html>');
  const previous = ['window', 'document', 'IS_REACT_ACT_ENVIRONMENT'].map(key => [key, Object.getOwnPropertyDescriptor(globalThis, key)]);
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: win },
    document: { configurable: true, value: win.document },
    IS_REACT_ACT_ENVIRONMENT: { configurable: true, value: true },
  });
  const reads = [];
  let release;
  const { XlsxTableConverter } = load('../src/components/growth/xlsx-converter.tsx', {
    '@/lib/local-file-drop': load('../src/lib/local-file-drop.ts'),
    '@/lib/xlsx-markdown-download-name': load('../src/lib/xlsx-markdown-download-name.ts'),
    '@/lib/xlsx-converter-messages': load('../src/lib/xlsx-converter-messages.ts'),
    '@/lib/analytics': { analytics: { xlsxMarkdownReady() {} } },
    '@/hooks/use-open-converted-markdown': { useOpenConvertedMarkdown: () => ({
      locked: { current: false }, clearOpenError() {}, discardSavedResult() {},
    }) },
    '@/lib/xlsx-to-markdown': { openXlsxFile: async file => {
      reads.push(file.name);
      if (file.name === 'broken.xlsx') throw Error('Invalid fixture');
      if (file.name === 'pending.xlsx') await new Promise(resolve => { release = resolve; });
      const one = file.name === 'one.xlsx';
      return { sheets: [{ name: 'Sheet1' }], load: async () => ({
        csv: one ? '0007' : file.name + '\n00123', rows: one ? 1 : 2, columns: 1, range: one ? 'B2' : 'B2:B3',
      }) };
    } },
    '@/lib/delimited-to-markdown': load('../src/lib/delimited-to-markdown.ts', {
      './table-file-limits': load('../src/lib/table-file-limits.ts'),
    }),
    '@/lib/xlsx-workbook-markdown': { XlsxSheetConversionError: class extends Error {} },
    '@/lib/markdown-xlsx-limits': { markdownXlsxLimitReport: () => ({}) },
    '@/components/growth/xlsx-converter-example': { XlsxConverterExample: () => null },
    '@/components/growth/copy-markdown-result': { CopyMarkdownResult: () => null },
    'next/link': ({ children }) => children,
  });
  const container = win.document.getElementById('root');
  const root = require('react-dom/client').createRoot(container);
  async function drop(files, items = []) {
    const event = new win.Event('drop', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'dataTransfer', { value: { types: ['Files'], files, items } });
    await act(async () => container.querySelector('[data-xlsx-drop]').dispatchEvent(event));
    assert.equal(event.defaultPrevented, true);
  }
  async function fire(node, type) {
    await act(async () => node.dispatchEvent(new win.Event(type, { bubbles: true, cancelable: true })));
  }
  const f = (name, size = 500) => ({ name, size });
  try {
    await act(async () => root.render(React.createElement(XlsxTableConverter, { locale: 'en' })));
    assert.match(container.querySelector('#xlsx-drop-help').textContent, /drop one/);
    await drop([f('first.xlsx'), f('ignored.xlsx')]);
    assert.match(container.querySelector('[role=alert]').textContent, /one .xlsx workbook, not a folder or multiple/);
    assert.deepEqual(reads, []);
    await drop([f('first.xlsx')]);
    await fire(container.querySelector('form'), 'submit');
    const old = container.querySelector('a[download]').getAttribute('href');
    assert.equal(container.querySelector('a[download]').getAttribute('download'), 'first-Sheet1-B2-B3.md');
    assert.match(container.querySelector('[data-xlsx-result-source]').textContent, /first\.xlsx/);
    await drop([f('empty.xlsx', 0)]);
    assert.match(container.querySelector('[role=alert]').textContent, /empty.*previous workbook/);
    await drop([f('broken.xlsx')]);
    assert.match(container.querySelector('[role=alert]').textContent, /previous workbook/);
    await drop([f('pending.xlsx')]);
    await drop([f('ignored.xlsx')]);
    const cancel = Array.from(container.querySelectorAll('button')).find(x => x.textContent === 'Cancel');
    await fire(cancel, 'click');
    await act(async () => release());
    assert.match(container.querySelector('[data-xlsx-source]').textContent, /first\.xlsx/);
    assert.deepEqual(reads, ['first.xlsx', 'broken.xlsx', 'pending.xlsx']);
    await drop([f('second.xlsx')]);
    assert.match(container.querySelector('[data-xlsx-source]').textContent, /second\.xlsx/);
    assert.match(container.querySelector('[data-xlsx-result-source]').textContent, /first\.xlsx/);
    assert.equal(container.querySelector('a[download]').getAttribute('href'), old);
    assert.equal(container.querySelector('a[download]').getAttribute('download'), 'first-Sheet1-B2-B3.md');
    assert.equal((await fetch(old)).status, 200);
    await fire(container.querySelector('form'), 'submit');
    assert.match(container.querySelector('[data-xlsx-result-source]').textContent, /second\.xlsx/);
    assert.equal(container.querySelector('a[download]').getAttribute('download'), 'second-Sheet1-B2-B3.md');
    await assert.rejects(fetch(old));
    assert.ok(!container.querySelector('[data-xlsx-single-row]'));
    await drop([f('one.xlsx')]);
    await fire(container.querySelector('form'), 'submit');
    assert.ok(!container.querySelector('[role=alert]'));
    const oneRow = container.querySelector('a[download]');
    assert.equal(oneRow.getAttribute('download'), 'one-Sheet1-B2.md');
    assert.match(await (await fetch(oneRow.getAttribute('href'))).text(), /Column 1[\s\S]*0007/);
    assert.match(container.querySelector('[data-xlsx-single-row]').textContent, /one row.*kept as data/);
  } finally {
    await act(async () => root.unmount());
    for (const [key, descriptor] of previous) if (descriptor) Object.defineProperty(globalThis, key, descriptor); else delete globalThis[key];
  }
});
