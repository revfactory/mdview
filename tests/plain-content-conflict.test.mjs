import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import Dexie from 'dexie';
import { indexedDB, IDBKeyRange } from 'fake-indexeddb';
import ts from 'typescript';

const source = readFileSync(new URL('../src/db/documents.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;

const original = { content: 'original', htmlContent: '<p>original</p>' };
async function withPair(testCase) {
  const name = 'plain-cas-' + crypto.randomUUID();
  function connect() {
    const db = new Dexie(name, { indexedDB, IDBKeyRange });
    db.version(1).stores({ documents: 'id' });
    const exports = {};
    vm.runInNewContext(js, {
      exports, Date, require: name => name === '@/db' ? { db } : name === 'dexie' ? Dexie :
        name === '@/lib/utils' ? { calculateWordCount: text => text.split(' ').length, extractExcerpt: text => text } : {},
    });
    return { db, save: exports.updatePlainContentIfUnchanged };
  }
  const a = connect(), b = connect();
  try {
    await a.db.documents.add({ id: 'doc', title: 'initial', ...original });
    await b.db.open();
    await testCase(a, b);
  } finally {
    b.db.close();
    await a.db.delete();
  }
}

test('two independently connected tabs cannot acknowledge competing saves of one baseline', () => withPair(async (a, b) => {
  const outcomes = await Promise.allSettled([
    a.save('doc', original, 'A', '<p>A</p>'),
    b.save('doc', original, 'B', '<p>B</p>'),
  ]);
  const winner = outcomes.findIndex(x => x.status === 'fulfilled');
  assert.ok(winner >= 0);
  assert.equal(outcomes[1 - winner].status, 'rejected');
  assert.equal(outcomes[1 - winner].reason.name, 'PlainContentConflict');
  const stored = await a.db.documents.get('doc');
  assert.equal(stored.content, winner === 0 ? 'A' : 'B');
  assert.equal(stored.htmlContent, '<p>' + stored.content + '</p>');
}));

test('a metadata update is preserved and does not interfere with a body update', () => withPair(async (a, b) => {
  await b.db.documents.update('doc', { title: 'Renamed elsewhere', isFavorite: true });
  await a.save('doc', original, 'new text', '');
  await a.save('doc', { content: 'new text', htmlContent: '' }, 'new text', '<p>new text</p>');
  const { content, htmlContent, title, isFavorite } = await b.db.documents.get('doc');
  assert.deepEqual({ content, htmlContent, title, isFavorite }, { content: 'new text', htmlContent: '<p>new text</p>', title: 'Renamed elsewhere', isFavorite: true });
}));

test('same Markdown with a newer derived HTML snapshot is preserved, as are non-plain and deleted documents', () => withPair(async (a, b) => {
  await b.db.documents.update('doc', { htmlContent: '<p>new HTML snapshot</p>' });
  await assert.rejects(a.save('doc', original, 'stale', ''), { name: 'PlainContentConflict' });
  assert.equal((await b.db.documents.get('doc')).htmlContent, '<p>new HTML snapshot</p>');
  const latest = { ...original, htmlContent: '<p>new HTML snapshot</p>' };
  for (const changes of [{ isChunked: true }, { isChunked: false, kind: 'pdf' }]) {
    await b.db.documents.update('doc', changes);
    await assert.rejects(a.save('doc', latest, 'stale', ''), { name: 'PlainContentConflict' });
    assert.equal((await b.db.documents.get('doc')).content, original.content);
  }
  await b.db.documents.delete('doc');
  await assert.rejects(a.save('doc', latest, 'stale', ''), { name: 'PlainContentConflict' });
  assert.equal(await b.db.documents.get('doc'), undefined);
}));
