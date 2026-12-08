import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import Dexie from 'dexie';
import { indexedDB, IDBKeyRange } from 'fake-indexeddb';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, imports) {
  const source = readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true,
  } });
  const out = {};
  new Function('exports', 'require', outputText)(out, key => imports[key] ?? require(key));
  return out;
}
async function fixture(run) {
  class Db extends Dexie {
    constructor() { super('workspace-' + crypto.randomUUID(), { indexedDB, IDBKeyRange }); }
  }
  const { db } = load('src/db/index.ts', { dexie: Db });
  const chunks = load('src/db/chunks.ts', { './index': { db } });
  const selection = load('src/lib/workspace-export-selection.ts', {});
  const exp = load('src/db/workspace-export.ts', {
    './index': { db }, './chunks': chunks, '@/lib/workspace-export-selection': selection,
  });
  const zip = load('src/lib/workspace-export-zip.ts', {});
  try { await run(db, exp, zip); } finally { await db.delete(); }
}
const signal = () => new AbortController().signal;

test('workspace snapshot preserves stored text and original PDFs, with safe names and no writes', () => fixture(async (db, exp, zip) => {
  await db.documents.bulkAdd([
    { id: 'a', title: 'a.md', kind: 'markdown', content: '001 😀\r\n' },
    { id: 'b', title: 'A', content: 'second' },
    { id: 'c', title: 'COM¹', kind: 'markdown', isChunked: true, chunkCount: 2, content: 'old' },
    { id: 'd', title: '../보고서.pdf', kind: 'pdf' },
    { id: 'e', title: 'continuity', kind: 'markdown', isChunked: true, chunkCount: 2, content: 'one\n\ntwo' },
  ]);
  const pdf = new Blob(['%PDF-1.7\noriginal\n'], { type: 'application/pdf' });
  await db.files.add({ id: 'd', blob: pdf, size: pdf.size });
  await db.chunks.bulkAdd([
    { docId: 'c', chunkIndex: 1, markdown: 'edited second' }, { docId: 'c', chunkIndex: 0, markdown: 'first' },
    { docId: 'e', chunkIndex: 1, markdown: '\ntwo' }, { docId: 'e', chunkIndex: 0, markdown: 'one\n' },
  ]);
  const prior = await db.documents.toArray();
  const snap = await exp.readWorkspaceExport(signal());
  assert.deepEqual(snap.files.map(f => f.name), ['a.md','A (2).md','_COM¹.md','_보고서.pdf','continuity.md']);
  assert.deepEqual(snap.files.map(f => f.kind), ['markdown','markdown','markdown','pdf','markdown']);
  assert.equal(snap.files[2].data, 'first\nedited second');
  assert.equal(await snap.files[3].data.text(), await pdf.text());
  const packed = await zip.makeWorkspaceZip(snap, signal());
  const archive = await require('jszip').loadAsync(await packed.arrayBuffer(), { checkCRC32: true });
  assert.deepEqual(Object.keys(archive.files), [...snap.files.map(f => f.name), 'manifest.json']);
  assert.equal(await archive.file('a.md').async('string'), '001 😀\r\n');
  assert.equal(await archive.file('continuity.md').async('string'), 'one\n\ntwo');
  const manifest = JSON.parse(await archive.file('manifest.json').async('string'));
  assert.deepEqual(manifest.files.map(f => Object.keys(f)), Array(5).fill(['name','title','kind']));
  assert.equal(manifest.version, 1);
  assert.deepEqual(await db.documents.toArray(), prior);
  assert.equal(await db.chunks.count(), 4);
  assert.equal(await (await db.files.get('d')).blob.text(), await pdf.text());
}));

test('missing PDF bytes or wrong page order/cardinality rejects the complete archive', () => fixture(async (db, exp) => {
  await db.documents.add({ id: 'pdf', title: 'broken', kind: 'pdf' });
  await assert.rejects(exp.readWorkspaceExport(signal()), { code: 'incomplete' });
  await db.documents.delete('pdf');
  await db.documents.add({ id: 'cut', title: 'pages', isChunked: true, chunkCount: 2 });
  await db.chunks.bulkAdd([{ docId: 'cut', chunkIndex: 1, markdown: 'x' }, { docId: 'cut', chunkIndex: 1, markdown: 'y' }]);
  await assert.rejects(exp.readWorkspaceExport(signal()), { code: 'incomplete' });
  assert.equal(await db.chunks.count(), 2);
}));

test('empty, count, Unicode aggregate and abort are explicit', () => fixture(async (db, exp, zip) => {
  await assert.rejects(exp.readWorkspaceExport(signal()), { code: 'empty' });
  await db.documents.bulkAdd(Array.from({length: 51}, (_, i) => ({ id: String(i), title: 'doc', content: 'x' })));
  await assert.rejects(exp.readWorkspaceExport(signal()), { code: 'count' });
  await db.documents.clear();
  await db.documents.add({ id: 'large', title: 'big', content: '한'.repeat(Math.floor(exp.WORKSPACE_EXPORT_MAX_BYTES / 3) + 1) });
  await assert.rejects(exp.readWorkspaceExport(signal()), { code: 'size' });
  const stop = new AbortController();
  stop.abort();
  assert.throws(() => exp.readWorkspaceExport(stop.signal), {name:'AbortError'});
  await assert.rejects(zip.makeWorkspaceZip({ files: [], savedAt: '2026-12-02' }, stop.signal), {name:'AbortError'});
}));

test('selected ZIP exports only the chosen Markdown and original PDF from a workspace larger than 50', () => fixture(async (db, exp, zip) => {
  await db.documents.bulkAdd([
    ...Array.from({length: 51}, (_, i) => ({ id: 'skip-' + i, title: 'private ' + i, content: 'excluded-' + i })),
    { id: 'skip-broken', title: 'missing PDF body', kind: 'pdf' },
    { id: 'a', title: '보고서', kind: 'markdown', content: '00123\r\n보존 😀\n' },
    { id: 'b', title: '보고서', kind: 'pdf' },
  ]);
  const pdf = new Blob(['%PDF-1.7\nexact bytes\n']);
  await db.files.add({ id: 'b', blob: pdf, size: pdf.size });
  const prior = await db.documents.toArray();
  const snapshot = await exp.readWorkspaceExport(signal(), ['b', 'a']);
  const packed = await zip.makeWorkspaceZip(snapshot, signal());
  const archive = await require('jszip').loadAsync(await packed.arrayBuffer(), { checkCRC32: true });
  assert.deepEqual(Object.keys(archive.files), ['보고서.pdf', '보고서.md', 'manifest.json']);
  assert.equal(await archive.file('보고서.md').async('string'), '00123\r\n보존 😀\n');
  assert.equal(await archive.file('보고서.pdf').async('string'), await pdf.text());
  const manifest = JSON.parse(await archive.file('manifest.json').async('string'));
  assert.deepEqual(manifest.files.map(({name})=>name), ['보고서.pdf','보고서.md']);
  assert.deepEqual(await db.documents.toArray(), prior);
  await assert.rejects(exp.readWorkspaceExport(signal(), ['a', 'removed-in-another-tab']), {code:'incomplete'});
  await assert.rejects(exp.readWorkspaceExport(signal(), ['a', 'a']), {code:'incomplete'});
  await assert.rejects(exp.readWorkspaceExport(signal(), []), {code:'empty'});
  await assert.rejects(exp.readWorkspaceExport(signal(), Array.from({length:51}, (_,i)=>'skip-'+i)), {code:'count'});
}));

test('backup list searches by normalized title and paginates without modifying input order', () => {
  const {workspaceExportPage} = load('src/lib/workspace-export-selection.ts', {});
  const rows = Array.from({length: 52}, (_, i) => ({id: String(i), title: i === 51 ? '보고서 Alpha' : '일반 ' + i}));
  assert.deepEqual(workspaceExportPage(rows, '', 2), {items: rows.slice(50), pages: 3});
  assert.deepEqual(workspaceExportPage(rows, '  보고서 ALPHA  '.normalize('NFD'), 0), {items:[rows[51]], pages:1});
  assert.deepEqual(workspaceExportPage(rows, 'will not match', 0), {items:[], pages:0});
});
