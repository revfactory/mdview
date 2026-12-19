import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const read = name => readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const converter = read('src/app/(ko)/tools/image-to-text/converter.tsx');
const path = '/examples/mdview-image-ocr-sample.png';
const png = readFileSync(new URL('../public' + path, import.meta.url));
const exportsObject = {};
vm.runInNewContext(ts.transpileModule(read('src/lib/image-ocr-sample.ts'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: exportsObject, File, Error });

test('sample is a small bundled PNG opened by explicit same-origin request', async () => {
  assert.deepEqual([...png.subarray(0, 8)], [137,80,78,71,13,10,26,10]);
  assert.ok(png.length < 64 * 1024);
  const signal = new AbortController().signal;
  const file = await exportsObject.loadImageOcrSample(signal, async (url, options) => {
    assert.equal(url, path);
    assert.equal(options.signal, signal);
    assert.equal(options.mode, 'same-origin');
    assert.equal(options.redirect, 'error');
    assert.equal(options.credentials, 'omit');
    return new Response(png, { headers: { 'content-type': 'image/png' } });
  });
  assert.equal(file.name, 'mdview-image-ocr-sample.png');
  assert.equal(file.type, 'image/png');
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), png);
});

test('sample rejects missing, mislabeled, oversized, or canceled responses', async () => {
  const response = (bytes, type = 'image/png', status = 200) => new Response(bytes, { headers: { 'content-type': type }, status });
  const signal = new AbortController().signal;
  for (const bad of [response(png, 'image/png', 404), response(png, 'text/html'), response(new Uint8Array(65537)), response(new Uint8Array(0))]) {
    await assert.rejects(exportsObject.loadImageOcrSample(signal, async () => bad));
  }
  const controller = new AbortController();
  await assert.rejects(exportsObject.loadImageOcrSample(controller.signal, async () => {
    controller.abort();
    return response(png);
  }), { name: 'AbortError' });
});

test('sample selection supersedes clipboard and isolates successful demo from file analytics', () => {
  assert.match(converter, /function select\([^]*?endClipboardRead\(\);\n    endSampleLoad\(\);/);
  assert.match(converter, /if \(sampleJob\.current !== controller\) return;\n      if \(chooser\.current\)/);
  assert.match(converter, /if \(confident && source !== 'sample'\) analytics\.imageOcrReady\(source\)/);
  assert.match(converter, /result\.isSample &&/);
  assert.match(converter, /type="button"[^]*?onClick=\{\(\) => void chooseSample\(\)\}/);
});
