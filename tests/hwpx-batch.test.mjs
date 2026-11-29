import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

function moduleUrl(name, rewrite = source => source) {
  const source = rewrite(readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8'));
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;
}
const { convertHwpxBatch, checkHwpxBatch, HWPX_BATCH_MAX_FILE_BYTES, HWPX_BATCH_MAX_OUTPUT_BYTES } =
  await import(moduleUrl('hwpx-batch', js => js.replace("'./hwp-batch'", JSON.stringify(moduleUrl('hwp-batch')))));
const file = (name, contents) => new File([contents], name);
const output = () => new ArrayBuffer(41);

test('reverse batch preserves inputs, Korean UTF-8 with BOM, file order and independent errors', async () => {
  const progress = [], calls = [];
  const inputs = [
    file('회의록.md', '\uFEFF# 제목\n\n| 종류 | 건수 |'),
    file('손상.md', Uint8Array.of(0xff)), file('빈.md', '\n\t '), file('다른.pdf', 'text'),
    file('원본.md', 'control\x03'), file('고장.md', 'reject'), file('큰.md', 'a'.repeat(HWPX_BATCH_MAX_FILE_BYTES + 1)),
    file('회의록'.normalize('NFD') + '.MARKDOWN', '마지막'),
  ];
  let active = 0;
  const items = await convertHwpxBatch(inputs, async text => {
    assert.equal(++active, 1);
    await new Promise(resolve => setImmediate(resolve));
    active--;
    calls.push(text);
    if (text === 'reject') throw new Error('private details');
    return output();
  }, { onProgress: (done, total) => progress.push([done, total]) });
  assert.deepEqual(items.map(item => item.outputName ?? item.error), [
    '회의록.hwpx','encoding','empty','format','encoding','unreadable','size','회의록 (2).hwpx',
  ]);
  assert.deepEqual(calls, ['# 제목\n\n| 종류 | 건수 |','reject','마지막']);
  assert.deepEqual(progress, Array.from({ length: 8 }, (_, i) => [i + 1, 8]));
  assert.doesNotMatch(JSON.stringify(items), /private details/);
});

test('rejects an oversized selection before reading and preserves successes under output cap', async () => {
  assert.equal(checkHwpxBatch(Array(11).fill({size: 1})), 'count');
  let reads = 0;
  const huge = {name: 'large.md', size: 1024 * 1024 + 1, arrayBuffer: async () => { reads++; }};
  await assert.rejects(convertHwpxBatch([huge], async () => output()), /total-size/);
  assert.equal(reads, 0);
  const items = await convertHwpxBatch(['1', '2', '3'].map(n => file(`${n}.md`, n)), async text =>
    new ArrayBuffer(text === '1' ? HWPX_BATCH_MAX_OUTPUT_BYTES - 41 : text === '2' ? 42 : 41));
  assert.deepEqual(items.map(item => item.outputName ?? item.error), ['1.hwpx','output-limit','3.hwpx']);
});

test('canceling never returns a partial ZIP result or runs later files', async () => {
  const controller = new AbortController();
  const calls = [];
  await assert.rejects(convertHwpxBatch([file('a.md', 'a'), file('b.md', 'b')], async (text, signal) => {
    assert.equal(signal, controller.signal);
    calls.push(text);
    controller.abort();
    return output();
  }, { signal: controller.signal }), { name: 'AbortError' });
  assert.deepEqual(calls, ['a']);
});
