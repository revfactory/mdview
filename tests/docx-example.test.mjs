import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/docx-example.ts', import.meta.url), 'utf8');
const docx = readFileSync(new URL('../public/examples/word-to-markdown-sample.docx', import.meta.url));
const { outputText } = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } });
const api = {};
new Function('exports', outputText)(api);

test('the Word demo reads only the public fixture and preserves its bytes', async () => {
  const signal = new AbortController().signal;
  const file = await api.loadDocxSample(signal, async (path, init) => {
    assert.equal(path, '/examples/word-to-markdown-sample.docx');
    assert.deepEqual(init, { signal, mode: 'same-origin', credentials: 'omit', redirect: 'error', referrerPolicy: 'no-referrer' });
    return new Response(docx);
  });
  assert.equal(file.type, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), docx);
});

test('the Word sample reader rejects unavailable, empty, oversized and already aborted reads', async () => {
  const controller = new AbortController();
  const { signal } = controller;
  for (const make of [() => new Response('', { status: 404 }), () => new Response(''), () => new Response(new Uint8Array(65537))]) {
    await assert.rejects(api.loadDocxSample(signal, async () => make()));
  }
  controller.abort();
  await assert.rejects(api.loadDocxSample(signal, async () => assert.fail('abort reached fetch')), { name: 'AbortError' });
});
