import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(file, require) {
  const source = readFileSync(new URL('../src/lib/' + file + '.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } });
  const loaded = { exports: {} };
  new Function('exports', 'require', outputText)(loaded.exports, require);
  return loaded.exports;
}
const docx = load('docx-input', require);
const hwp = load('hwp-batch', require);
const { convertHwpWordBatch, zipHwpWordBatch, HWP_WORD_BATCH_OUTPUT_MAX } = load('hwp-word-batch', path => ({
  './docx-input': docx, './hwp-batch': hwp,
})[path] || require(path));
const file = (name, size = 4) => ({ name, size });
const dependencies = overrides => ({
  signal: new AbortController().signal,
  parse: async () => ({ content: '본문', hasNestedTables: false, warnings: [] }),
  write: async () => ({ kind: 'ready', bytes: Uint8Array.of(80, 75).buffer, hasFallback: false }),
  ...overrides,
});

test('Word batch keeps input order, portable collision-free names, recovery, errors and warnings', async () => {
  const steps = [], calls = [];
  const inputs = ['회의록.hwp', '회의록'.normalize('NFD') + '.hwpx', 'COM¹.hwp', 'broken.hwp', 'nested.hwpx', 'other.pdf', 'empty.hwp'];
  const result = await convertHwpWordBatch(inputs.map(name => file(name)), dependencies({
    async parse(f) {
      calls.push('parse:' + f.name);
      if (f.name.startsWith('broken')) throw Error('do not surface parser details');
      return { content: f.name.startsWith('empty') ? ' ' : '읽은 본문', warnings: f.name.startsWith('COM') ? ['private warning'] : [], hasNestedTables: f.name.startsWith('nested') };
    },
    async write(value) {
      assert.equal(value, '읽은 본문');
      calls.push('write');
      return { kind: 'ready', bytes: Uint8Array.of(80,75,4).buffer, hasFallback: false };
    },
    onProgress: (i, total) => steps.push([i, total]),
  }));
  assert.deepEqual(result.map(row => row.file), inputs);
  assert.deepEqual(result.map(row => row.output?.name ?? row.error), ['회의록.docx', '회의록 (2).docx', '_COM¹.docx', 'unreadable', 'nested.md', 'format', 'empty']);
  assert.deepEqual(calls, ['parse:'+inputs[0], 'write','parse:'+inputs[1],'write','parse:COM¹.hwp','write','parse:broken.hwp','parse:nested.hwpx','parse:empty.hwp']);
  assert.deepEqual(steps, Array.from({ length: inputs.length + 1 }, (_, i) => [i, inputs.length]));
  assert.equal(result[2].output.warning, true);
  assert.doesNotMatch(JSON.stringify(result), /private|parser details/);
  assert.equal(new TextDecoder().decode(result[4].output.bytes), '읽은 본문');
  const zip = await zipHwpWordBatch(result, new AbortController().signal);
  const entries = await require('jszip').loadAsync(await zip.arrayBuffer());
  assert.deepEqual(Object.keys(entries.files), ['회의록.docx', '회의록 (2).docx', '_COM¹.docx', 'nested.md']);
  assert.deepEqual(await entries.file('_COM¹.docx').async('uint8array'), Uint8Array.of(80,75,4));
  assert.equal(await entries.file('nested.md').async('string'), '읽은 본문');
});

test('Word batch enforces selection, individual bytes and aggregate output with room for later files', async () => {
  let calls = 0;
  await assert.rejects(convertHwpWordBatch(Array(11).fill(file('x.hwp')), dependencies({ parse: async () => { calls++; } })), { code: 'count' });
  await assert.rejects(convertHwpWordBatch([file('a.hwp', 50*1024*1024), file('b.hwp')], dependencies({ parse: async () => { calls++; } })), { code: 'total-size' });
  assert.equal(calls, 0);
  const items = await convertHwpWordBatch(['huge','full','extra','small','late','bad'].map(x=>file(x+'.hwp')), dependencies({
    parse: async (f) => ({ content: f.name.startsWith('huge') ? '한'.repeat(90_000) : f.name, warnings: [], hasNestedTables:false }),
    write: async (s) => ({ kind:'ready', bytes: new ArrayBuffer(s.startsWith('full') ? HWP_WORD_BATCH_OUTPUT_MAX-4 : s.startsWith('extra') ? 5 : s.startsWith('bad') ? 0 : 4), hasFallback: false }),
  }));
  assert.deepEqual(items.map(row=>row.error ?? row.output.bytes.byteLength), ['limit', HWP_WORD_BATCH_OUTPUT_MAX-4, 'output-limit', 4, 'output-limit', 'failed']);
});

test('abort during a writer never returns partial results or starts another file', async () => {
  const c = new AbortController();
  let count = 0;
  await assert.rejects(convertHwpWordBatch([file('a.hwp'),file('b.hwpx')], dependencies({
    signal: c.signal,
    parse: async () => { count++; return { content: '본문', warnings: [], hasNestedTables:false }; },
    write: async (_content, signal) => {
      assert.equal(signal,c.signal); c.abort(); return { kind:'failed' };
    },
  })), { name: 'AbortError' });
  assert.equal(count, 1);
  await assert.rejects(zipHwpWordBatch([], c.signal), { name: 'AbortError' });
});

test('omitted HWP pictures are disclosed on Word output and Markdown recovery without changing bytes', async () => {
  const rows = await convertHwpWordBatch([file('a.hwpx'), file('b.hwp')], dependencies({
    parse: async f => ({ content: '그림 앞\n\n그림 뒤', hasNestedTables: f.name === 'b.hwp', warnings: [], omittedPictures: true }),
  }));
  assert.deepEqual(rows.map(row => row.output.kind), ['docx', 'markdown']);
  assert.ok(rows.every(row => row.output.warning && /그림은 옮기지 않았습니다/.test(row.output.coverage)));
  assert.deepEqual(rows[0].output.bytes, Uint8Array.of(80, 75));
  assert.equal(new TextDecoder().decode(rows[1].output.bytes), '그림 앞\n\n그림 뒤');
});

test('the Hancom batch entry point passes its page language to the Word writer for each input', async () => {
  const source = readFileSync(new URL('../src/components/growth/local-document-batch.tsx', import.meta.url), 'utf8');
  const ast = ts.createSourceFile('batch.tsx', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const run = ast.statements.find(item => ts.isFunctionDeclaration(item) && item.name?.text === 'runFiles');
  assert.ok(run);
  const { outputText } = ts.transpileModule('export ' + run.getText(ast), {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
  });
  const locals = {};
  const calls = [];
  const imports = {
    '@/lib/hwp-word-batch': { convertHwpWordBatch },
    '@/lib/hwp-batch-browser': { parseBatchHwpFile: async input => ({ content: input.name, hasNestedTables: false, warnings: [] }) },
    '@/lib/hwp-word-browser': { buildHwpWord: async (text, signal, locale) => {
      assert.equal(signal.aborted, false);
      calls.push([text, locale]);
      return { kind: 'ready', bytes: Uint8Array.of(80, 75, 1).buffer, hasFallback: false };
    } },
  };
  new Function('exports', 'require', outputText)(locals, id => {
    assert.ok(Object.hasOwn(imports, id), id);
    return imports[id];
  });
  for (const locale of ['en', 'ko']) {
    const rows = await locals.runFiles('hwp-word', [file('a.hwp'), file('b.hwpx')], new AbortController().signal, () => {}, locale);
    assert.deepEqual(rows.map(row => row.output.name), ['a.docx', 'b.docx']);
  }
  assert.deepEqual(calls, [['a.hwp', 'en'], ['b.hwpx', 'en'], ['a.hwp', 'ko'], ['b.hwpx', 'ko']]);
});
