import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/pdf-hwpx-browser.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022}}).outputText;
const inputLimit = 256*1024;
const outputLimit = 8*1024*1024;
function build(generateBatchHwpx) {
  const exports = {};
  vm.runInNewContext(js, {exports, TextEncoder, require(id) {
    if (id === './hwpx-batch') return {HWPX_BATCH_MAX_FILE_BYTES: inputLimit, HWPX_BATCH_MAX_OUTPUT_BYTES: outputLimit};
    if (id === './hwpx-batch-browser') return {generateBatchHwpx};
    throw new Error(id);
  }});
  return exports.buildPdfHwpx;
}

test('PDF HWPX rejects over-budget UTF-8 before asking the worker and preserves exact bytes within the limit', async () => {
  const bytes = new ArrayBuffer(3);
  const calls = [];
  const signal = new AbortController().signal;
  const convert = build(async (...args) => { calls.push(args); return bytes; });
  assert.equal((await convert('한'.repeat(Math.floor(inputLimit/3)+1),signal)).kind,'limit');
  assert.equal((await convert('a'.repeat(inputLimit+1),signal)).kind,'limit');
  assert.equal(calls.length,0);
  const result=await convert('본문 & <각주>',signal);
  assert.equal(result.kind,'ready');
  assert.equal(result.bytes,bytes);
  assert.equal(result.hasFallback,false);
  assert.deepEqual(calls,[['본문 & <각주>',signal]]);
});

test('PDF HWPX does not expose empty, over-limit, or canceled output', async () => {
  const signal = new AbortController().signal;
  assert.equal((await build(async()=>new ArrayBuffer(0))('문서',signal)).kind,'failed');
  assert.equal((await build(async()=>new ArrayBuffer(outputLimit+1))('문서',signal)).kind,'limit');
  const c=new AbortController();
  const cause=new Error('canceled');
  await assert.rejects(build(async()=>{c.abort(cause);return new ArrayBuffer(3);})('문서',c.signal),e=>e===cause);
  let called=false;
  await assert.rejects(build(async()=>{called=true;})('문서',c.signal),e=>e===cause);
  assert.equal(called,false);
});

test('PDF conversion analytics use separate fixed events with no document parameters', () => {
  const src=readFileSync(new URL('../src/lib/analytics.ts',import.meta.url),'utf8');
  for(const key of ['pdf_hwpx_ready','pdf_hwpx_download_click','pdf_docx_ready','pdf_docx_download_click']) {
    assert.ok(src.includes("gtag('event', '"+key+"', {})"),key);
  }
});
