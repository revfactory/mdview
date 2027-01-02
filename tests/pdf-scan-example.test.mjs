import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/pdf-scan-example.ts', import.meta.url), 'utf8');
const asset = readFileSync(new URL('../public/examples/mdview-ocr-sample.pdf', import.meta.url));
const js = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;

function api(fetch) {
  const exports = {};
  vm.runInNewContext(js, { exports, File, Error, fetch });
  return exports;
}

test('practice scan fetch uses only the fixed local URL without credentials or redirects', async () => {
  const controller = new AbortController();
  const a = api(async (url, opts) => {
    assert.equal(url, '/examples/mdview-ocr-sample.pdf');
    assert.equal(opts.signal, controller.signal);
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.redirect, 'error');
    return new Response(asset, { headers: { 'content-type': 'application/pdf; charset=binary' } });
  });
  const file = await a.loadScanExample(controller.signal);
  assert.equal(file.type, 'application/pdf');
  assert.equal(file.name, 'MDView-스캔-예제.pdf');
  assert(asset.length > 0 && asset.length <= 128 * 1024);
  assert.match(asset.subarray(0,8).toString(), /^%PDF/);
  assert.deepEqual(Buffer.from(await file.arrayBuffer()), asset);
});

test('practice preserves deliberate cancellation and classifies missing/invalid responses', async () => {
  const signal = new AbortController().signal;
  for (const response of [
    new Response('not found', { status: 404 }),
    new Response('wrong media type'),
    new Response(new Uint8Array(128 * 1024 + 1), { headers: { 'content-type': 'application/pdf' } }),
  ]) {
    const a = api(async () => response);
    await assert.rejects(a.loadScanExample(signal), a.ScanExampleError);
  }
  const cancelled = new AbortController();
  const a = api(async () => { cancelled.abort(); throw cancelled.signal.reason; });
  await assert.rejects(a.loadScanExample(cancelled.signal), {name:'AbortError'});
});
