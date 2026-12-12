import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import JSZip from 'jszip';
import ts from 'typescript';

const src = readFileSync(new URL('../src/lib/docx-package.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { readDocxParts, DOCX_MAX_BYTES, openBoundedOfficeArchive } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

const parts = {
  '[Content_Types].xml': '<Types/>',
  '_rels/.rels': '<Relationships/>',
  'word/document.xml': '<document>한글</document>',
};
async function archive(changes = {}, opts = {}) {
  const zip = new JSZip();
  for (const [name, value] of Object.entries({ ...parts, ...changes })) {
    if (value !== null) zip.file(name, value, { createFolders: false });
  }
  return zip.generateAsync({ type: 'arraybuffer', ...opts });
}

test('reads only the fixed OOXML parts in stored, deflated and streamed ZIPs', async () => {
  for (const opts of [{}, { compression: 'DEFLATE' }, { compression: 'DEFLATE', streamFiles: true }]) {
    const zip = await archive({ 'word/media/unread.xml': '<!DOCTYPE ignored>' }, opts);
    assert.deepEqual(await readDocxParts(zip), {
      contentTypesXml: parts['[Content_Types].xml'], relationshipsXml: parts['_rels/.rels'], documentXml: parts['word/document.xml'],
    });
  }
});

test('rejects partial, ambiguous and unsupported packages and active XML declarations', async () => {
  const good = await archive();
  for (const zip of [
    good.slice(0, -1),
    await archive({ '_rels/.rels': null }),
    await archive({ 'WORD/DOCUMENT.XML': '<ignored/>' }),
    await archive({ 'word/vbaProject.bin': 'ignored' }),
    await archive({ 'word/document.xml': '<!DOCTYPE document><document/>' }),
    await archive({ 'word/document.xml': new Uint8Array([255]) }),
  ]) await assert.rejects(readDocxParts(zip));
});

test('rejects checksum mismatch, size limits, and a canceled job', async () => {
  const good = await archive();
  const replaced = Buffer.from(good).indexOf('<document>');
  new Uint8Array(good)[replaced] = 63;
  await assert.rejects(readDocxParts(good));
  await assert.rejects(readDocxParts(new ArrayBuffer(DOCX_MAX_BYTES + 1)));
  await assert.rejects(readDocxParts(await archive({ 'word/document.xml': '한'.repeat(750000) }, { compression: 'DEFLATE' })));
  const controller = new AbortController();
  controller.abort();
  await assert.rejects(readDocxParts(await archive(), controller.signal), { name: 'AbortError' });
});

test('bounded Office reader exposes only selected parts, reports presence and enforces XML limits', async () => {
  const zip = await archive({
    'xl/workbook.xml': '<workbook/>',
    'xl/worksheets/sheet7.xml': '<worksheet>한글</worksheet>',
    'xl/worksheets/sheet8.xml': '<!DOCTYPE worksheet><worksheet/>',
    'xl/vbaProject.bin': 'not inflated',
  }, { compression: 'DEFLATE', streamFiles: true });
  const restricted = openBoundedOfficeArchive(zip,
    name => /^xl\/(?:workbook\.xml|worksheets\/sheet[78]\.xml)$/.test(name));
  assert.equal(restricted.hasPart('xl/vbaproject.bin'), true);
  assert.equal(await restricted.readXml('xl/workbook.xml', 64), '<workbook/>');
  assert.equal(await restricted.readXml('xl/worksheets/sheet7.xml', 64), '<worksheet>한글</worksheet>');
  await assert.rejects(restricted.readXml('xl/worksheets/sheet7.xml', 12));
  await assert.rejects(restricted.readXml('xl/worksheets/sheet8.xml', 64));
  await assert.rejects(restricted.readXml('xl/vbaProject.bin', 64));
  const job = new AbortController();
  job.abort();
  await assert.rejects(restricted.readXml('xl/worksheets/sheet7.xml', 64, job.signal), { name: 'AbortError' });
});

test('list XML is fixed, bounded and optional even if unavailable or invalid', async () => {
  const rels = 'word/_rels/document.xml.rels';
  const numbering = 'word/numbering.xml';
  const opts = {compression: 'DEFLATE'};
  const good = await archive({[rels]: '<Relationships/>', [numbering]: '<numbering/>'}, opts);
  assert.equal((await readDocxParts(good)).listParts, undefined);
  assert.deepEqual((await readDocxParts(good, undefined, true)).listParts, {
    documentRelationshipsXml: '<Relationships/>', numberingXml: '<numbering/>',
  });
  for (const value of [null, 'x'.repeat(256 * 1024 + 1), new Uint8Array([0xff])]) {
    const zip = await archive({[rels]: '<Relationships/>', [numbering]: value}, opts);
    const result = await readDocxParts(zip, undefined, true);
    assert.equal(result.listParts, undefined);
    assert.equal(result.documentXml, parts['word/document.xml']);
  }
});

test('only referenced fixed note parts are read, and invalid optional notes do not block body', async () => {
  const part = 'word/footnotes.xml';
  const end = 'word/endnotes.xml';
  const doc = '<w:document><w:footnoteReference w:id="1"/></w:document>';
  const input = {'word/document.xml': doc, 'word/_rels/document.xml.rels': '<Relationships/>',
    [part]: '<footnotes/>', [end]: '<!DOCTYPE ignored>'};
  const zip = await archive(input, {compression: 'DEFLATE'});
  assert.equal((await readDocxParts(zip, undefined, true)).noteParts, undefined);
  assert.deepEqual((await readDocxParts(zip, undefined, false, true)).noteParts, {
    documentRelationshipsXml: '<Relationships/>', footnotesXml: '<footnotes/>', endnotesXml: undefined,
  });
  for (const value of [null, 'x'.repeat(256 * 1024 + 1), '<!DOCTYPE notes><footnotes/>']) {
    const output = await readDocxParts(await archive({...input, [part]: value}), undefined, false, true);
    assert.equal(output.documentXml, doc);
    assert.equal(output.noteParts, undefined);
  }
});
