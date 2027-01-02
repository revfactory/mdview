import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import Dexie from 'dexie';
import { indexedDB, IDBKeyRange } from 'fake-indexeddb';
import ts from 'typescript';

function load(file, dependencies = {}) {
  const source = readFileSync(new URL('../src/' + file, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } });
  const exports = {};
  vm.runInNewContext(outputText, { Date, exports, require(name) {
    if (!(name in dependencies)) throw new Error('Unexpected dependency ' + name);
    return dependencies[name];
  } });
  return exports;
}

async function withImport(run) {
  class TestDexie extends Dexie {
    constructor() { super('atomic-import-' + crypto.randomUUID(), { indexedDB, IDBKeyRange }); }
  }
  const { db } = load('db/index.ts', { dexie: TestDexie });
  const documents = load('db/documents.ts', {
    '@/db': { db }, dexie: Dexie, nanoid: { nanoid: () => crypto.randomUUID() },
    '@/lib/utils': { calculateWordCount: () => 1, extractExcerpt: () => 'excerpt' },
  });
  const chunks = load('db/chunks.ts', { './index': { db } });
  const { createImportedDocument } = load('lib/import-document.ts', {
    '@/db': { db }, '@/db/documents': documents, '@/db/chunks': chunks,
    '@/lib/chunk-document': load('lib/chunk-document.ts'),
    '@/lib/markdown': { markdownToHtmlAsync: async () => '<h1>small</h1>' },
  });
  const { saveMarkdownBatch } = load('db/markdown-batch-import.ts', {
    '@/db': { db }, '@/db/documents': documents, '@/db/chunks': chunks,
    '@/lib/chunk-document': load('lib/chunk-document.ts'),
    '@/lib/import-document': { IMPORT_CHUNK_THRESHOLD: 300_000 },
  });
  try {
    await db.open();
    await run({ db, createImportedDocument, saveMarkdownBatch, ...documents, ...chunks });
  } finally {
    await db.delete();
  }
}

const source = '# 한글 😀\r\n\r\n' + ('문단 내용 🐚\r\n\r\n'.repeat(30000));

test('large import stores source, folder, and every ordered page with matching metadata', () => withImport(async ({
  db, createImportedDocument, getAllChunksMarkdown,
}) => {
  const result = await createImportedDocument(source, 'large', { folderId: 'folder' });
  assert.ok(result.chunkCount > 2);
  const document = await db.documents.get(result.id);
  assert.equal(document.content, source);
  assert.equal(document.folderId, 'folder');
  assert.equal(document.isChunked, true);
  assert.equal(document.chunkCount, result.chunkCount);
  const pages = await db.chunks.where('docId').equals(result.id).sortBy('chunkIndex');
  assert.equal(pages.length, result.chunkCount);
  assert.ok(pages.every((page, i) => page.chunkIndex === i));
  assert.equal(await getAllChunksMarkdown(result.id), source);
}));

test('chunk transaction abort rolls back new document; previous content and PDF bytes survive retry', () => withImport(async ({
  db, createImportedDocument, saveChunks, getAllChunksMarkdown,
}) => {
  await db.documents.add({ id: 'prior', content: 'keep' });
  await saveChunks('prior', [{ index: 0, markdown: 'keep' }]);
  await db.files.add({ id: 'original-pdf', blob: new Blob(['original bytes']) });
  const beforeDocuments = await db.documents.toArray();
  const beforeChunks = await db.chunks.toArray();
  let aborted = false;
  function abortAfterSecondChunk(_key, object, trans) {
    if (object.chunkIndex !== 1) return;
    this.onsuccess = () => { aborted = true; trans.abort(); };
  }
  db.chunks.hook('creating', abortAfterSecondChunk);
  try {
    await assert.rejects(createImportedDocument(source, 'failed'));
  } finally {
    db.chunks.hook('creating').unsubscribe(abortAfterSecondChunk);
  }
  assert.equal(aborted, true);
  db.close();
  await db.open();
  assert.deepEqual(await db.documents.toArray(), beforeDocuments);
  assert.deepEqual(await db.chunks.toArray(), beforeChunks);
  assert.equal(await (await db.files.get('original-pdf')).blob.text(), 'original bytes');
  const retry = await createImportedDocument(source, 'retry');
  assert.equal(await db.documents.count(), 2);
  assert.equal(await getAllChunksMarkdown(retry.id), source);
}));

test('small import stays unpaginated and retains its rendered HTML', () => withImport(async ({
  db, createImportedDocument,
}) => {
  const result = await createImportedDocument('# small', 'small');
  const document = await db.documents.get(result.id);
  assert.equal(result.chunkCount, null);
  assert.equal(document.isChunked, undefined);
  assert.equal(document.chunkCount, undefined);
  assert.equal(document.htmlContent, '<h1>small</h1>');
  assert.equal(await db.chunks.count(), 0);
}));


test('rejection of the document write never leaves newly imported pages', () => withImport(async ({
  db, createImportedDocument,
}) => {
  const fail = () => { throw new Error('document write rejected'); };
  db.documents.hook('creating', fail);
  try {
    await assert.rejects(createImportedDocument(source, 'failed'), /document write rejected/);
  } finally {
    db.documents.hook('creating').unsubscribe(fail);
  }
  assert.equal(await db.documents.count(), 0);
  assert.equal(await db.chunks.count(), 0);
}));

test('PDF original write failure rolls back metadata and preserves earlier original bytes',()=>withImport(async h=>{
 const original=new Blob(['original-pdf-bytes'],{type:'application/pdf'});
 const id=await h.createPdfDocument({title:'original',file:original,fileName:'original.pdf',pageCount:2});
 const fail=()=>{throw new Error('PDF quota');};h.db.files.hook('creating',fail);
 await assert.rejects(h.createPdfDocument({title:'failed',file:new Blob(['new']),fileName:'new.pdf',pageCount:1}),/PDF quota/);
 h.db.files.hook('creating').unsubscribe(fail);
 assert.equal(await h.db.documents.count(),1);assert.equal(await h.db.files.count(),1);
 assert.equal((await h.db.documents.get(id)).kind,'pdf');
 assert.equal(await (await h.db.files.get(id)).blob.text(),'original-pdf-bytes');
 const retry=await h.createPdfDocument({title:'retry',file:new Blob(['retry-bytes']),fileName:'retry.pdf',pageCount:3});
 assert.equal((await h.db.documents.get(retry)).pageCount,3);
 assert.equal(await (await h.db.files.get(retry)).blob.text(),'retry-bytes');
}));

test('legacy pagination rolls back derived pages when the metadata update aborts, then retries exactly', () => withImport(async ({
  db, createDocument, paginateLegacyDocument, getAllChunksMarkdown,
}) => {
  const raw = '# 제목\n\n' + ('문단 유지\n\n'.repeat(45000));
  const pages = load('lib/chunk-document.ts').chunkDocument(raw);
  await createDocument({ id: 'legacy', content: raw, title: 'original' });
  await createDocument({ id: 'other', content: 'keep' });
  const before = await db.documents.toArray();
  let aborted = false;
  function abortUpdate(_changes, key, _object, trans) {
    if (key === 'legacy') this.onsuccess = () => { aborted = true; trans.abort(); };
  }
  db.documents.hook('updating', abortUpdate);
  try {
    await assert.rejects(paginateLegacyDocument('legacy', raw, pages));
  } finally {
    db.documents.hook('updating').unsubscribe(abortUpdate);
  }
  assert.ok(aborted);
  assert.equal(await db.chunks.count(), 0);
  assert.deepEqual(await db.documents.toArray(), before);
  assert.equal(await paginateLegacyDocument('legacy', raw, pages), true);
  assert.equal(await getAllChunksMarkdown('legacy'), raw);
  assert.equal((await db.documents.get('legacy')).chunkCount, pages.length);
  assert.equal((await db.documents.get('legacy')).title, 'original');
  assert.equal((await db.documents.get('other')).content, 'keep');
}));

test('legacy pagination ignores stale, missing and PDF records and never rewrites different saved pages', () => withImport(async ({
  db, paginateLegacyDocument, saveChunks, createDocument,
}) => {
  const pages = [{ index: 0, markdown: 'old raw' }];
  await createDocument({ id: 'legacy', content: 'new raw' });
  await db.documents.add({ id: 'pdf', kind: 'pdf', content: 'old raw' });
  for (const id of ['legacy', 'missing', 'pdf']) assert.equal(await paginateLegacyDocument(id, 'old raw', pages), false);
  assert.equal(await db.chunks.count(), 0);

  await saveChunks('legacy', [{ index: 0, markdown: 'saved in other tab' }]);
  const before = await db.chunks.toArray();
  assert.equal(await paginateLegacyDocument('legacy', 'new raw', [{ index: 0, markdown: 'new raw' }]), false);
  assert.deepEqual(await db.chunks.toArray(), before);
  assert.equal((await db.documents.get('legacy')).isChunked, undefined);
}));

test('legacy pagination adopts previously derived pages only when they exactly match the source', () => withImport(async ({
  db, paginateLegacyDocument, saveChunks, createDocument,
}) => {
  const pages = [{ index: 0, markdown: 'first\n\n' }, { index: 1, markdown: 'second' }];
  await createDocument({ id: 'legacy', content: 'first\n\nsecond' });
  await saveChunks('legacy', pages);
  const before = await db.chunks.toArray();
  assert.equal(await paginateLegacyDocument('legacy', 'first\n\nsecond', pages), true);
  assert.deepEqual(await db.chunks.toArray(), before);
  const doc = await db.documents.get('legacy');
  assert.equal(doc.isChunked, true);
  assert.equal(doc.chunkCount, 2);
  assert.equal(await paginateLegacyDocument('legacy', doc.content, pages), false);
}));

test('a paginated source replacement abort preserves the old metadata and pages, including after reopen', () => withImport(async ({
  db, createImportedDocument, replacePaginatedSource, getAllChunksMarkdown, getPaginatedSourceSnapshot,
}) => {
  const { id, chunkCount } = await createImportedDocument(source, 'paged');
  const changed = '# 전체 원문 변경';
  const expected = await getPaginatedSourceSnapshot(id);
  const before = await db.chunks.where('docId').equals(id).sortBy('chunkIndex');
  let aborted = false;
  function abortMetadata(changes, key, _old, tx) {
    if (key !== id || changes.content !== changed) return;
    this.onsuccess = () => { aborted = true; tx.abort(); };
  }
  db.documents.hook('updating', abortMetadata);
  try {
    await assert.rejects(replacePaginatedSource(id, changed, [{ index: 0, markdown: changed }], expected));
  } finally {
    db.documents.hook('updating').unsubscribe(abortMetadata);
  }
  assert.equal(aborted, true);
  db.close();
  await db.open();
  assert.equal((await db.documents.get(id)).chunkCount, chunkCount);
  assert.deepEqual(await db.chunks.where('docId').equals(id).sortBy('chunkIndex'), before);
  assert.equal(await getAllChunksMarkdown(id), source);
  await replacePaginatedSource(id, changed, [{ index: 0, markdown: changed }], expected);
  assert.equal((await db.documents.get(id)).content, changed);
  assert.equal((await db.documents.get(id)).chunkCount, 1);
  assert.equal(await getAllChunksMarkdown(id), changed);
}));

test('a delayed paginated source edit cannot reinsert chunks after document deletion', () => withImport(async ({
  db, createImportedDocument, deleteDocument, replacePaginatedSource, getPaginatedSourceSnapshot, PaginatedSourceConflict,
}) => {
  const { id } = await createImportedDocument(source, 'paged');
  const expected = await getPaginatedSourceSnapshot(id);
  // IndexedDB serializes these overlapping transactions in invocation order.
  const deleting = deleteDocument(id);
  const saving = replacePaginatedSource(id, 'late edit', [{ index: 0, markdown: 'late edit' }], expected);
  await Promise.all([deleting, assert.rejects(saving, PaginatedSourceConflict)]);
  assert.equal(await db.documents.get(id), undefined);
  assert.equal(await db.chunks.where('docId').equals(id).count(), 0);
}));

test('paginated source compare-and-swap refuses a stale second tab and returns a baseline for sequential saves', () => withImport(async ({
  db, createImportedDocument, getPaginatedSourceSnapshot, replacePaginatedSource, PaginatedSourceConflict,
}) => {
  const { id } = await createImportedDocument(source, 'two source tabs');
  const [first, second] = await Promise.all([getPaginatedSourceSnapshot(id), getPaginatedSourceSnapshot(id)]);
  const published = '# newer source\n';
  const saved = await replacePaginatedSource(id, published, [{ index: 0, markdown: published }], first);
  assert.equal((await db.documents.get(id)).content, published);
  await assert.rejects(replacePaginatedSource(id, 'stale input', [{index: 0, markdown: 'stale input'}], second), PaginatedSourceConflict);
  assert.deepEqual(await getPaginatedSourceSnapshot(id), saved);
  const next = await replacePaginatedSource(id, 'second edit', [{index: 0, markdown: 'second edit'}], saved);
  assert.equal(next.source, 'second edit');
  assert.equal(next.pages[0].markdown, 'second edit');
}));

test('paginated source detects a visual Markdown page edit even without parent metadata changes', () => withImport(async ({
  db, createImportedDocument, getPaginatedSourceSnapshot, updateChunk, replacePaginatedSource, PaginatedSourceConflict,
}) => {
  const { id } = await createImportedDocument(source, 'visual tab');
  const shown = await getPaginatedSourceSnapshot(id);
  await updateChunk(id, 0, 'newer page', '<p>newer page</p>');
  assert.equal((await db.documents.get(id)).content, shown.source);
  await assert.rejects(replacePaginatedSource(id, 'stale input', [{index: 0, markdown: 'stale input'}], shown), PaginatedSourceConflict);
  assert.equal((await getPaginatedSourceSnapshot(id)).pages[0].markdown, 'newer page');
}));

test('cache-only HTML population does not conflict with an unchanged Markdown baseline', () => withImport(async ({
  createImportedDocument, getPaginatedSourceSnapshot, updateChunk, replacePaginatedSource,
}) => {
  const { id } = await createImportedDocument(source, 'visual reader');
  const shown = await getPaginatedSourceSnapshot(id);
  await updateChunk(id, 0, shown.pages[0].markdown, '<p>cache only</p>');
  const saved = await replacePaginatedSource(id, 'new source', [{index: 0, markdown: 'new source'}], shown);
  assert.equal(saved.source, 'new source');
}));

test('batch appends duplicate names separately and preserves every large Markdown page', () => withImport(async ({
  db, saveMarkdownBatch, getAllChunksMarkdown,
}) => {
  await db.documents.add({ id: 'existing', title: 'same', content: 'do not replace' });
  const exact = '001 😀\r\n## Title\r\n';
  const ids = await saveMarkdownBatch([{ title: 'same', content: exact }, { title: 'same', content: source }]);
  assert.equal(ids.length, 2);
  assert.equal((await db.documents.get(ids[0])).content, exact);
  assert.equal((await db.documents.get(ids[1])).content, source);
  const all = await db.documents.toArray();
  assert.equal(all.length, 3);
  assert.equal(new Set(all.map(d => d.id)).size, 3);
  assert.ok(all.every(d => d.title === 'same'));
  assert.equal((await db.documents.get('existing')).content, 'do not replace');
  assert.equal(all.find(d => d.content === exact).htmlContent, '');
  const large = all.find(d => d.content === source);
  assert.equal(large.isChunked, true);
  assert.ok(large.chunkCount > 2);
  assert.equal(await getAllChunksMarkdown(large.id), source);
}));

test('late chunk write failure rolls back both new documents and their chunks, then allows retry', () => withImport(async ({
  db, saveMarkdownBatch, saveChunks,
}) => {
  await db.documents.add({ id: 'existing', content: 'keep' });
  await saveChunks('existing', [{ index: 0, markdown: 'keep' }]);
  const before = await db.chunks.toArray();
  let rejected = false;
  function fail(_key, item, transaction) {
    if (item.chunkIndex !== 1) return;
    this.onsuccess = () => { rejected = true; transaction.abort(); };
  }
  db.chunks.hook('creating', fail);
  const files = [{ title: 'first', content: 'first' }, { title: 'second', content: source }];
  try { await assert.rejects(saveMarkdownBatch(files)); } finally { db.chunks.hook('creating').unsubscribe(fail); }
  assert.equal(rejected, true);
  db.close();
  await db.open();
  assert.deepEqual(await db.documents.toArray(), [{ id: 'existing', content: 'keep' }]);
  assert.deepEqual(await db.chunks.toArray(), before);
  await saveMarkdownBatch(files);
  assert.equal(await db.documents.count(), 3);
}));

test('long paste is paginated and reconstructed exactly; an unsplittable page or oversized input writes nothing', () => withImport(async ({
  db, createImportedDocument, getAllChunksMarkdown,
}) => {
  await db.documents.add({ id: 'prior', content: 'unchanged' });
  assert.ok(source.length > 300_000 && source.length < 1_000_000);
  const pasted = await createImportedDocument(source, 'Pasted', { source: 'paste' });
  assert.ok(pasted.chunkCount > 2);
  assert.equal(await getAllChunksMarkdown(pasted.id), source);
  const before = await db.documents.toArray();
  const pages = await db.chunks.toArray();
  assert.ok(pages.every(page => page.markdown.length <= 300_000));
  const oversizedBlock = '\x60\x60\x60text\n' + 'x'.repeat(310_000) + '\n\x60\x60\x60';
  await assert.rejects(createImportedDocument(oversizedBlock, 'Reject', { source: 'paste' }), { name: 'PastedMarkdownLimitError', reason: 'page' });
  await assert.rejects(createImportedDocument('x'.repeat(1_000_001), 'Reject', { source: 'paste' }), { name: 'PastedMarkdownLimitError', reason: 'length' });
  assert.deepEqual(await db.documents.toArray(), before);
  assert.deepEqual(await db.chunks.toArray(), pages);
  // Existing file-import behavior is intentionally not tightened.
  const file = await createImportedDocument(oversizedBlock, 'From file');
  assert.equal(await getAllChunksMarkdown(file.id), oversizedBlock);
}));
