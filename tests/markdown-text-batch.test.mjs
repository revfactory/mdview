import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

function moduleUrl(name, deps = {}) {
  let text = readFileSync(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8');
  for (const [specifier, uri] of Object.entries(deps)) text = text.replaceAll("'" + specifier + "'", JSON.stringify(uri));
  const js = ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
}
const { checkTextBatch, convertTextBatch, TEXT_BATCH_BYTES } = await import(moduleUrl('markdown-text-batch', {
  './hwp-batch': moduleUrl('hwp-batch'),
  './markdown-print-input': moduleUrl('markdown-print-input'),
  './markdown-print-file': moduleUrl('markdown-print-file', {
    './markdown-print-input': moduleUrl('markdown-print-input'),
    './text-import-encoding': moduleUrl('text-import-encoding'),
  }),
}));
const file = (name, data) => new File([data], name);
const ready = text => ({ text, hasFallback: false });
const signal = () => new AbortController().signal;

test('batch preflight rejects invalid sizes or count before the first read', async () => {
  assert.equal(checkTextBatch([]), 'count');
  assert.equal(checkTextBatch(Array(11).fill({ size: 1 })), 'count');
  assert.equal(checkTextBatch([{ size: NaN }]), 'total');
  let reads = 0;
  const huge = { name: 'x.md', size: TEXT_BATCH_BYTES + 1, arrayBuffer: async () => { reads++; } };
  await assert.rejects(convertTextBatch([huge], { signal: signal(), write: async () => ready('') }), /total/);
  assert.equal(reads, 0);
});

test('converts serially, separates failures, and keeps flat portable names', async () => {
  const files = [file('회의.md', '\uFEFF# 하나'), file('회의'.normalize('NFD') + '.MARKDOWN',
    Uint8Array.of(0xff, 0xfe, 0x41, 0x00)), file('data.md', Uint8Array.of(0xff)), file('other.pdf', 'oops'),
  file('CON.md', '# Three'), file('notes.md', ' '), file('fail.md', 'fail'), file('big.md', 'a'.repeat(262145))];
  const progress = [];
  let active = 0;
  const rows = await convertTextBatch(files, { signal: signal(), onProgress: (done, total) => progress.push([done, total]),
    write: async value => {
      assert.equal(++active, 1);
      await new Promise(r => setImmediate(r));
      active--;
      return value === 'fail' ? { error: 'limit' } : ready(value.replace(/^# /, '') + '\n');
    } });
  assert.deepEqual(rows.map(row => row.outputName ?? row.error),
    ['회의.txt', '회의 (2).txt', 'encoding', 'format', '_CON.txt', 'empty', 'limit', 'size']);
  assert.deepEqual(rows.filter(row => row.bytes).map(row => new TextDecoder().decode(row.bytes)), ['하나\n', 'A\n', 'Three\n']);
  assert.deepEqual(progress, Array.from({ length: 9 }, (_, i) => [i, 8]));
  assert.equal(await files[0].text(), '# 하나');
});

test('cancellation stops subsequent reads; unusable output does not consume remaining capacity', async () => {
  const list = [file('first.md', 'ok'), file('second.md', 'oversize'), file('third.markdown', 'later')];
  const rows = await convertTextBatch(list, { signal: signal(), write: async value =>
    ready(value === 'oversize' ? 'x'.repeat(2 * 1024 * 1024) : value) });
  assert.deepEqual(rows.map(row => row.outputName ?? row.error), ['first.txt', 'output', 'third.txt']);
  const controller = new AbortController(), attempts = [];
  await assert.rejects(convertTextBatch(list, { signal: controller.signal, write: async value => {
    attempts.push(value);
    controller.abort();
    return ready(value);
  } }), { name: 'AbortError' });
  assert.deepEqual(attempts, ['ok']);
});

test('retries only selected legacy files without guessing, even with duplicate names', async () => {
  const ko = file('notes.md', Uint8Array.of(0x23, 0x20, 0xc7, 0xd1, 0xb1, 0xdb));
  const en = file('notes.md', Uint8Array.of(0x23, 0x20, 0x43, 0x61, 0x66, 0xe9, 0x20, 0x80));
  const utf8 = file('utf8.md', '# 이미 정상');
  const badBom = file('invalid.md', Uint8Array.of(0xef, 0xbb, 0xbf, 0xff));
  const control = file('control.md', Uint8Array.of(0xe9, 0x7f));
  const run = (files, encodings) => convertTextBatch(files, {signal:signal(), encodings, write:async text=>ready(text.slice(2))});
  const initially = await run([ko,en,utf8,badBom,control]);
  assert.deepEqual(initially.map(r=>r.canTryLegacy??false), [true,true,false,false,true]);
  const justKorean = await run([ko,en], new Map([[0,'euc-kr']]));
  assert.equal(new TextDecoder().decode(justKorean[0].bytes), '한글');
  assert.equal(justKorean[1].error, 'encoding');
  const all = await run([ko,en,utf8,badBom,control], new Map([[0,'euc-kr'],[1,'windows-1252'],[2,'windows-1252'],[3,'windows-1252'],[4,'windows-1252']]));
  assert.deepEqual(all.map(r=>r.outputName??r.error), ['notes.txt','notes (2).txt','utf8.txt','encoding','encoding']);
  assert.deepEqual(all.slice(0,3).map(r=>new TextDecoder().decode(r.bytes)), ['한글','Café €','이미 정상']);
});
