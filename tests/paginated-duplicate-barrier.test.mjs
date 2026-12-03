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

function harness({ id = 'original', flushPage = async () => true, pageSave = async () => {}, sourceSave = async () => {} } = {}) {
  let activeDocumentId = 'original';
  const exports = {};
  const events = [];
  const pageSaveControls = { current: { documentId: id, flushPage } };
  vm.runInNewContext(code, {
    exports,
    copying: { current: new Set() },
    pageSaveControls,
    useEditorStore: { getState: () => ({ activeDocumentId }) },
    plainInteraction: { current: 0 },
    capturePlainVisualSave: () => {},
    require: name => {
      assert.equal(name, '@/db');
      return { db: { documents: { get: async () => ({ kind: 'markdown', isChunked: true }) } } };
    },
    duplicateSavedPages: async id => events.push(['copy', id]),
    awaitPageSaves: pageSave,
    awaitPaginatedSource: sourceSave,
    useToastStore: { getState: () => ({ actions: { addToast: (_, type) => events.push(['toast', type]) } }) },
    analytics: { documentDuplicate: () => events.push(['analytics']) },
    console: { error: (...args) => events.push(['unexpected error', ...args]) },
    actions: { setActiveDocument: id => { activeDocumentId = id; events.push(['select', id]); } },
  });
  return { duplicate: exports.duplicate, pageSaveControls, events, select: id => { activeDocumentId = id; } };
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
