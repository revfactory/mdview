import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const path = new URL('../src/app/(ko)/page.tsx', import.meta.url);
const contents = readFileSync(path, 'utf8');
const source = ts.createSourceFile(path.pathname, contents, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let callback;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(source) === 'handleDuplicateDocument') {
    assert(ts.isCallExpression(node.initializer));
    callback = node.initializer.arguments[0];
  }
  ts.forEachChild(node, visit);
}
visit(source);
assert(callback);
const code = ts.transpileModule(`exports.duplicate = ${callback.getText(source)}`, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const deferred = () => Promise.withResolvers();

function harness({ id = 'original', active = 'original', kind = 'markdown', flushPage = async () => true,
  pageSave = async () => {}, sourceSave = async () => {}, pdfSave = async () => 'copy',
  plainSave = async () => 'copy', chunked = kind === 'markdown' } = {}) {
  let activeDocumentId = active;
  const selectionRequest = { current: 0 };
  const exports = {};
  const events = [];
  const pageSaveControls = { current: { documentId: id, flushPage } };
  vm.runInNewContext(code, {
    exports,
    copying: { current: new Set() },
    pageSaveControls,
    useEditorStore: { getState: () => ({ activeDocumentId }) },
    plainInteraction: { current: 0 },
    selectionRequest,
    capturePlainVisualSave: () => {},
    require: name => {
      if (name === '@/db/files') return { getStoredFile: async () => ({ name: 'local.pdf', blob: new Blob(['fixture']) }) };
      assert.equal(name, '@/db');
      return { db: { documents: { get: async () => ({ kind, title: 'original', tags: [], isChunked: chunked }) } } };
    },
    duplicateSavedPages: async id => events.push(['copy', id]),
    createPdfDocument: pdfSave,
    duplicatePlainDocument: plainSave,
    awaitDocumentSaves: async () => {},
    awaitPageSaves: pageSave,
    awaitPaginatedSource: sourceSave,
    useToastStore: { getState: () => ({ actions: { addToast: (_, type) => events.push(['toast', type]) } }) },
    analytics: { documentDuplicate: () => events.push(['analytics']) },
    console: { error: (...args) => events.push(['unexpected error', ...args]) },
    actions: { setActiveDocument: id => { activeDocumentId = id; events.push(['select', id]); } },
  });
  return { duplicate: exports.duplicate, pageSaveControls, events, requestSelection: () => ++selectionRequest.current, select: id => {
    selectionRequest.current++;
    activeDocumentId = id;
  } };
}

test('uses the clicked page owner, waits for observed input and both saved queues before copying', async () => {
  const page = deferred(), source = deferred(), called = deferred();
  let observed = false;
  const a = harness({
    flushPage: async () => { assert(observed); return true; },
    pageSave: id => { assert.equal(id, 'original'); return page.promise; },
    sourceSave: id => { assert.equal(id, 'original'); called.resolve(); return source.promise; },
  });
  queueMicrotask(() => { observed = true; });
  const copying = a.duplicate('original');
  a.select('elsewhere');
  a.pageSaveControls.current = { documentId: 'elsewhere', flushPage: () => assert.fail('wrong page owner') };
  await called.promise;
  page.resolve();
  await Promise.resolve();
  assert.deepEqual(a.events, []);
  source.resolve();
  await copying;
  assert.deepEqual(a.events, [['copy', 'original'], ['toast', 'success'], ['analytics']]);
});

test('a different editor is never flushed; a queued source error means no copy', async () => {
  const a = harness({
    id: 'other',
    flushPage: () => assert.fail('wrong page owner'),
    sourceSave: async () => { throw new Error('source save conflict'); },
  });
  await a.duplicate('original');
  assert.deepEqual(a.events, [['toast', 'error']]);
});

test('failed active page flush means no stale copy or success event', async () => {
  const a = harness({ flushPage: async () => false });
  await a.duplicate('original');
  assert.deepEqual(a.events, [['toast', 'error']]);
});


test('copying a background PDF never switches away from the current editor', async () => {
  const a = harness({ active: 'draft', kind: 'pdf' });
  await a.duplicate('original');
  assert.deepEqual(a.events, [['toast', 'success'], ['analytics']]);
});

test('copying the still-active read-only PDF opens its completed copy', async () => {
  const a = harness({ kind: 'pdf' });
  await a.duplicate('original');
  assert.deepEqual(a.events, [['select', 'copy'], ['analytics']]);
});

test('a newer navigation wins even if selection returns to the original PDF while its copy is being saved', async () => {
  const begun = deferred(), write = deferred();
  const a = harness({ kind: 'pdf', pdfSave: () => { begun.resolve(); return write.promise; } });
  const copying = a.duplicate('original');
  await begun.promise;
  a.select('draft');
  a.select('original');
  write.resolve('copy');
  await copying;
  assert.deepEqual(a.events, [['toast', 'success'], ['analytics']]);
});

test('plain Markdown duplicate leaves a later pending navigation in control even before it changes the active ID', async () => {
  const begun = deferred(), write = deferred();
  const a = harness({ chunked: false, plainSave: () => { begun.resolve(); return write.promise; } });
  const copying = a.duplicate('original');
  await begun.promise;
  a.requestSelection();
  write.resolve('copy');
  await copying;
  assert.deepEqual(a.events, [['toast', 'success'], ['analytics']]);
});

test('plain Markdown duplicate does not take over after navigating away and back', async () => {
  const begun = deferred(), write = deferred();
  const a = harness({ chunked: false, plainSave: () => { begun.resolve(); return write.promise; } });
  const copying = a.duplicate('original');
  await begun.promise;
  a.select('other');
  a.select('original');
  write.resolve('copy');
  await copying;
  assert.deepEqual(a.events, [['toast', 'success'], ['analytics']]);
});

test('plain Markdown duplicate still opens its copy when no later navigation is requested', async () => {
  const a = harness({ chunked: false });
  await a.duplicate('original');
  assert.deepEqual(a.events, [['select', 'copy'], ['analytics']]);
});
