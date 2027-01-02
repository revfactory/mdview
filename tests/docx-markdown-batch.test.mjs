import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(name, imports = {}) {
  const source = readFileSync(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } });
  const exported = {};
  new Function('exports', 'require', outputText)(exported, id => imports[id] ?? require(id));
  return exported;
}
const mb = 1024 * 1024;
const names = load('hwp-batch');
const shared = load('hwp-word-batch', { './hwp-batch': names, './docx-input': load('docx-input') });
const { convertDocxMarkdownBatch: convert } = load('docx-markdown-batch', {
  './hwp-batch': names, './hwp-word-batch': shared, './docx-package': { DOCX_MAX_BYTES: 16 * mb },
});
const file = (name, size = 123) => ({ name, size });
const markdown = '제목 🐚\n\n| 열 1 | 열 2 |\n| --- | --- |\n| 0007 | A\\|B |\n';
const result = (omitted = [], addedTableHeaders = false, text = markdown) => ({ markdown: text, omitted, addedTableHeaders });
const signal = () => new AbortController().signal;

test('Word Markdown batch makes distinct flat output, accurately labels omissions and keeps successful siblings', async () => {
  const inputs = ['A.docx','a.DOCX','../merged.docx','bad.docx','empty.docx','old.doc','BIG.docx','notes.docx'];
  const progress = [];
  const activeSignal = signal();
  const items = await convert(inputs.map(n => file(n, n === 'BIG.docx' ? 16 * mb + 1 : 100)), {
    signal: activeSignal, onProgress: (...a) => progress.push(a),
    async read(f) {
      if (f.name === 'bad.docx') throw Error('synthetic private content');
      if (f.name === 'empty.docx') throw Error('DOCX_EMPTY');
      if (f.name.includes('merged')) return result(['table','revision']);
      if (f.name === 'notes.docx') return result(['objects','format']);
      return result(['format'], true);
    },
  });
  assert.deepEqual(items.map(x => x.file), inputs);
  assert.deepEqual(items.map(x => [x.output?.name, x.output?.warning ?? x.error]), [
    ['A.md', false], ['a (2).md', false], ['_merged-partial.md', true],
    [undefined, 'unreadable'], [undefined, 'empty'], [undefined, 'format'],
    [undefined, 'size'], ['notes-partial.md', true],
  ]);
  assert.match(items[0].output.advisory, /열 이름/);
  assert.match(items[2].output.coverage, /표의 구조.*변경 내용/);
  assert.match(items[7].output.coverage, /본문 요소/);
  assert.doesNotMatch(JSON.stringify(items), /synthetic private content/);
  assert.deepEqual(progress, Array.from({ length: inputs.length + 1 }, (_, i) => [i, inputs.length]));
  const archive = await shared.zipHwpWordBatch(items, activeSignal);
  const zip = await require('jszip').loadAsync(await archive.arrayBuffer(), { checkCRC32: true });
  assert.deepEqual(Object.keys(zip.files), ['A.md','a (2).md','_merged-partial.md','notes-partial.md']);
  for (const name of Object.keys(zip.files)) assert.equal(await zip.file(name).async('string'), markdown);
});

test('Word Markdown batch applies input limits and exact multibyte output budget', async () => {
  const opts = { signal: signal(), read: async f => result([], false, f.name === 'small.docx' ? '가' : '한'.repeat(900_000)) };
  await assert.rejects(convert(Array(11).fill(file('each.docx')), opts), { code: 'count' });
  await assert.rejects(convert(Array(4).fill(file('each.docx',16 * mb)), opts), { code: 'total-size' });
  const items = await convert([...Array.from({length: 7}, (_, i) => file(i + '.docx')), file('small.docx')], opts);
  assert.deepEqual(items.map(x => x.error ?? x.output.bytes.byteLength), [...Array(6).fill(2_700_000), 'output-limit', 3]);
});

test('Word Markdown batch observes cancellation before advancing or returning any output', async () => {
  const controller = new AbortController();
  let opened = 0;
  await assert.rejects(convert([file('A.docx'), file('B.docx')], {
    signal: controller.signal,
    async read(_, activeSignal) {
      opened++;
      assert.equal(activeSignal, controller.signal);
      controller.abort();
      return result();
    },
  }), { name: 'AbortError' });
  assert.equal(opened, 1);
});

test('English Word batch translates extraction notes without changing output names, flags, or bytes', async () => {
  const files = [file('plain.docx'), file('partial.docx')];
  const options = { signal: signal(), read: async f => result(f.name === 'plain.docx' ? ['format'] : ['table', 'objects', 'revision'], true) };
  const [ko, en] = await Promise.all([convert(files, options), convert(files, { ...options, locale: 'en' })]);
  const payload = items => items.map(({ output: { name, warning, bytes } }) => ({ name, warning, bytes }));
  assert.deepEqual(payload(en), payload(ko));
  assert.match(en[0].output.advisory, /link destinations.*Column labels/);
  assert.match(en[1].output.coverage, /table structure.*images or footnotes.*Tracked changes/);
  assert.match(ko[1].output.coverage, /표의 구조.*변경 내용/);
});
