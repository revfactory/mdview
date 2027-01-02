import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/pdf-range-example.ts', import.meta.url), 'utf8');
const pdf = readFileSync(new URL('../public/examples/pdf-selected-pages-sample.pdf', import.meta.url));
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const api = {};
new Function('exports', outputText)(api);

test('the private selected-page demo fetches only its explicit public PDF and uses page two', async () => {
  const signal = new AbortController().signal;
  const file = await api.loadPdfRangeSample(signal, async (path, init) => {
    assert.equal(path, '/examples/pdf-selected-pages-sample.pdf');
    assert.deepEqual(init, { signal, mode: 'same-origin', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
    return new Response(pdf);
  });
  assert.deepEqual(api.PDF_RANGE_SAMPLE, { start: 2, end: 2 });
  assert.equal(file.type, 'application/pdf');
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), pdf);
});

test('the PDF sample reader rejects unavailable, empty, oversized and already aborted reads', async () => {
  const controller = new AbortController();
  const { signal } = controller;
  for (const make of [() => new Response('', { status: 404 }), () => new Response(''), () => new Response(new Uint8Array(8193))]) {
    await assert.rejects(api.loadPdfRangeSample(signal, async () => make()));
  }
  controller.abort();
  await assert.rejects(api.loadPdfRangeSample(signal, async () => assert.fail('abort reached fetch')), { name: 'AbortError' });
});
