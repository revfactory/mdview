import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import ts from 'typescript';

const hook = ts.transpileModule(
  readFileSync(new URL('../src/hooks/use-paginated-chunks.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText;

const queueSource = ts.transpileModule(
  readFileSync(new URL('../src/lib/document-save-queue.ts', import.meta.url), 'utf8'),
  { compilerOptions: { module: ts.ModuleKind.CommonJS } },
).outputText;
const queue = {};
vm.runInNewContext(queueSource, { exports: queue, require: () => ({ updateContent() {} }) });

async function fixture({ resume, missingPage } = {}) {
  const reads = [];
  const writes = [];
  const consumed = [];
  const exports = {};
  const modules = {
    react: {
      useState: value => [value, () => {}],
      useCallback: fn => fn,
      useRef: current => ({ current }),
      useEffect() {},
      useLayoutEffect: fn => fn(),
    },
    '@/db/chunks': {
      getChunk: async (...args) => {
        reads.push(args);
        if (args[1] === missingPage) return undefined;
        return { id: 100 + args[1], docId: args[0], chunkIndex: args[1], markdown: '# 다음 페이지\r\n', htmlContent: '<h1>다음 페이지</h1>' };
      },
      savePageVersion: async (expected, markdown, htmlContent) => {
        writes.push([expected.docId, expected.chunkIndex, markdown, htmlContent]);
        return { ...expected, markdown, htmlContent };
      },
      PaginatedSourceConflict: class extends Error {},
    },
    '@/lib/document-save-queue': queue,
    '@/stores/editor-store': { useEditorStore: { getState: () => ({ activeDocumentId: 'synthetic', actions: { setSaveStatus() {} } }) } },
    '@/lib/markdown': {
      htmlToMarkdown: html => html.replace(/^<p>|<\/p>$/g, ''),
    },
  };
  vm.runInNewContext(hook, { exports, setTimeout, clearTimeout, require: name => modules[name] });
  const result = exports.usePaginatedChunks('synthetic', 3, {
    saveControls: { current: null }, onPageRecovery() {},
    pageResume: { get: () => resume, used: (...args) => consumed.push(args) },
  });
  await new Promise(resolve => setImmediate(resolve));
  const initialReads = reads.splice(0);
  if (resume === undefined) assert.deepEqual(initialReads, [['synthetic', 0]]);
  return { ...result, reads, writes, initialReads, consumed };
}

test('read-only page navigation does not serialize or write the departed chunk', async () => {
  const h = await fixture();
  let serialized = false;
  h.editorRef.current = { getHTML() { serialized = true; return '<p>normalized</p>'; } };
  await h.handlePageChange(1);
  assert.equal(serialized, false);
  assert.deepEqual(h.reads, [['synthetic', 1]]);
  assert.deepEqual(h.writes, []);
});

test('a visual edit flushes before reading the next page even if debounce never fired', async () => {
  const h = await fixture();
  const editor = { getHTML: () => '<p>new text</p>' };
  h.editorRef.current = editor;
  h.markVisualEdit(editor);
  await h.handlePageChange(1);
  assert.deepEqual(h.writes, [['synthetic', 0, 'new text', '<p>new text</p>']]);
  assert.deepEqual(h.reads, [['synthetic', 1]]);
});

test('dirty state from another editor instance never causes the active page to be rewritten', async () => {
  const h = await fixture();
  h.markVisualEdit({ getHTML: () => '<p>another page</p>' });
  h.editorRef.current = { getHTML: () => '<p>read-only page</p>' };
  await h.handlePageChange(1);
  assert.deepEqual(h.writes, []);
});

test('restoring after a failed-page retry opens the saved page and consumes the marker without another write', async () => {
  const h = await fixture({ resume: 1 });
  assert.deepEqual(h.initialReads, [['synthetic', 1]]);
  assert.deepEqual(h.consumed, [['synthetic', 1]]);
  assert.deepEqual(h.writes, []);
});

test('a recovered page that no longer exists falls back to page one after read-only checks', async () => {
  const h = await fixture({ resume: 2, missingPage: 2 });
  assert.deepEqual(h.initialReads, [['synthetic', 2], ['synthetic', 0]]);
  assert.deepEqual(h.consumed, [['synthetic', 2]]);
  assert.deepEqual(h.writes, []);
});
