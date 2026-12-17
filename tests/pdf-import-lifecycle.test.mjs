import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/components/features/import-export/pdf-import.tsx', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const flush = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve; const promise = new Promise(r => { resolve = r; }); return { promise, resolve }; };
function setup({ opening, excerpt, destroyRejects = false, importError, copyAllowed = true, dropped = false } = {}) {
  let unmount, destroyed = 0, opened = 0, imported = 0;
  const stateUpdates = [];
  const savedExcerpts = [];
  let excerptReads = 0;
  const loading = deferred();
  const task = { promise: loading.promise, destroy() { destroyed++; return destroyRejects ? Promise.reject(new Error('cleanup failed')) : Promise.resolve(); } };
  const react = { useState: initial => [initial, value => stateUpdates.push(value)], useRef: current => ({ current }), useCallback: fn => fn, useEffect: fn => { unmount = fn(); }, useLayoutEffect: () => {} };
  const jsx = (type, props) => ({ type, props });
  const exports = {};
  vm.runInNewContext(js, { exports, Error, Promise, require(name) {
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === '@/lib/pdf-file') return { validatePdfFileMeta: () => null, hasPdfHeader: () => true, pdfTitleFromFileName: () => 'test', formatFileSize: () => '1 KB' };
    if (name === '@/lib/pdfjs') return { openPdfDocument: async () => { opened++; return opening ? opening.promise : task; }, pdfAllowsTextCopy: async () => { if (copyAllowed instanceof Error) throw copyAllowed; return copyAllowed; }, readPdfExcerpt: async () => { excerptReads++; return excerpt ? excerpt.promise : 'text'; }, describePdfError: () => 'error' };
    if (name === '@/components/ui/button') return { Button: 'button' };
    return {};
  } });
  const file = { name: 'test.pdf', size: 10, slice: () => ({ arrayBuffer: async () => new ArrayBuffer(1) }), arrayBuffer: async () => new ArrayBuffer(1) };
  const root = exports.PdfImport({ open: true, initialFile: dropped ? file : undefined, onClose() {}, onImportComplete: async result => { assert.equal(result.file.name, file.name); imported++; savedExcerpts.push(result.excerpt); if (importError) throw importError; } });
  function find(node, type) { if (!node || typeof node !== 'object') return; if (Array.isArray(node)) return node.map(child => find(child, type)).find(Boolean); return node.type === type ? node : find(node.props?.children, type); }
  const input = find(root, 'input');
  const confirm = find(root, 'button');
  return { stateUpdates, savedExcerpts, excerptReads: () => excerptReads, hasAlternatePicker: !!input, confirm: confirm?.props.onClick, start: (f = file) => input.props.onChange({ target: { files: [f], value: 'test.pdf' } }), close: root.props.onClose, unmount: () => unmount(), counts: () => ({ destroyed, opened, imported }), loading, task, file };
}

test('closing a pending PDF load destroys immediately and ignores late completion', async () => {
  const h = setup(); h.start(); await flush(); h.close();
  assert.equal(h.counts().destroyed, 1);
  h.loading.resolve({ numPages: 1 }); await flush();
  assert.deepEqual(h.counts(), { destroyed: 1, opened: 1, imported: 0 });
});
test('unmount cancels excerpt work and consumes rejected destroy promises', async () => {
  const excerpt = deferred(); const h = setup({ excerpt, destroyRejects: true });
  h.start(); await flush(); h.loading.resolve({ numPages: 1 }); await flush(); h.unmount();
  assert.equal(h.counts().destroyed, 1); excerpt.resolve('late'); await flush();
  assert.equal(h.counts().imported, 0);
});
test('task created after close is immediately destroyed without importing', async () => {
  const opening = deferred(); const h = setup({ opening }); h.start(); await flush(); h.close();
  opening.resolve(h.task); await flush();
  assert.deepEqual(h.counts(), { destroyed: 1, opened: 1, imported: 0 });
});
test('closing during file read does not start PDF loading', async () => {
  const reading = deferred(); const h = setup(); h.start({ ...h.file, arrayBuffer: () => reading.promise }); await flush(); h.close();
  reading.resolve(new ArrayBuffer(1)); await flush();
  assert.equal(h.counts().opened, 0);
});
test('successful import commits once and disposes once', async () => {
  const h = setup(); h.start(); await flush(); h.loading.resolve({ numPages: 1 }); await flush();
  assert.deepEqual(h.counts(), { destroyed: 1, opened: 1, imported: 1 });
});

// Exercise the real async import catch branch, not only the source string.
test('quota failure prioritizes backup and warns against clearing site data', async () => {
  const error = new Error('quota'); error.name = 'QuotaExceededError';
  const h = setup({ importError: error });
  h.start(); await flush(); h.loading.resolve({ numPages: 1 }); await flush();
  const message = h.stateUpdates.find(value => typeof value === 'string' && value.includes('저장 공간'));
  assert.ok(message);
  assert.match(message, /먼저.*백업/);
  assert.match(message, /사이트 데이터.*지우지 마세요/);
  assert.ok(message.indexOf('백업') < message.indexOf('삭제'));
  assert.equal(h.counts().imported, 1);
  assert.equal(h.counts().destroyed, 1);
});

test('a preselected homepage file does not read or store any PDF until explicitly confirmed', async () => {
  const pending = setup({ dropped: true });
  await flush();
  assert.deepEqual(pending.counts(), { destroyed: 0, opened: 0, imported: 0 });
  assert.equal(typeof pending.confirm, 'function');
  assert.equal(pending.hasAlternatePicker, false);
  pending.close();
  await flush();
  assert.deepEqual(pending.counts(), { destroyed: 0, opened: 0, imported: 0 });

  const accepted = setup({ dropped: true });
  accepted.confirm();
  await flush();
  assert.equal(accepted.counts().opened, 1);
  assert.equal(accepted.counts().imported, 0);
  accepted.loading.resolve({ numPages: 2 });
  await flush();
  assert.deepEqual(accepted.counts(), { destroyed: 1, opened: 1, imported: 1 });
});

test('restricted or unverified copying still allows PDF reading without creating a text excerpt', async () => {
  for (const copyAllowed of [false, new Error('Could not read permissions')]) {
    const h = setup({ copyAllowed });
    h.start(); await flush(); h.loading.resolve({ numPages: 1 }); await flush();
    assert.equal(h.excerptReads(), 0);
    assert.deepEqual(h.savedExcerpts, ['']);
    assert.deepEqual(h.counts(), { destroyed: 1, opened: 1, imported: 1 });
  }
});
