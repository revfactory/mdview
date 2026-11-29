import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import Dexie from 'dexie';
import { indexedDB, IDBKeyRange } from 'fake-indexeddb';
import ts from 'typescript';

const code = readFileSync(new URL('../src/db/documents.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

async function usingDb(run) {
  const name = 'mdview-plain-copy-' + crypto.randomUUID();
  const db = new Dexie(name, { indexedDB, IDBKeyRange });
  db.version(1).stores({ documents: 'id' });
  const exports = {};
  vm.runInNewContext(js, {
    exports, Date, require: path => ({
      'dexie': Dexie, 'nanoid': { nanoid: () => crypto.randomUUID() }, '@/db': { db },
      '@/lib/utils': { extractExcerpt: text => text.slice(0, 30), calculateWordCount: text => text.split(' ').length },
    })[path],
  });
  const source = {
    id: 'source', title: '원본 Markdown', content: '# 원본\n\n[링크][ref]\n\n[ref]: https://example.invalid',
    htmlContent: '<h1>원본</h1>', tags: ['문서'], folderId: 'folder', isFavorite: true, isPinned: true,
  };
  try {
    await db.documents.add(source);
    await run({ db, source, duplicate: exports.duplicatePlainDocument });
  } finally { await db.delete(); }
}

test('copies the current plain Markdown and derived HTML byte-for-byte without rewriting the source', () => usingDb(async ({ db, source, duplicate }) => {
  const id = await duplicate(source.id);
  assert.notEqual(id, source.id);
  const copy = await db.documents.get(id);
  assert.equal(copy.title, source.title + ' (복사본)');
  for (const field of ['content', 'htmlContent', 'folderId', 'tags']) assert.deepEqual(copy[field], source[field]);
  assert.equal(copy.isFavorite, false);
  assert.equal(copy.isPinned, false);
  assert.deepEqual(await db.documents.get(source.id), source);
}));

test('revalidates source type inside the copy transaction and creates no stale or partial document', () => usingDb(async ({ db, source, duplicate }) => {
  for (const changes of [{ kind: 'pdf' }, { kind: 'markdown', isChunked: true }]) {
    await db.documents.update(source.id, changes);
    await assert.rejects(duplicate(source.id), /복제할 마크다운 문서/);
    assert.equal(await db.documents.count(), 1);
  }
  await db.documents.delete(source.id);
  await assert.rejects(duplicate(source.id), /복제할 마크다운 문서/);
  assert.equal(await db.documents.count(), 0);
}));
