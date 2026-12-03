import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/mixed-markdown-samples.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { loadMixedMarkdownSamples } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const paths = ['/examples/mdview-meeting-sample.hwpx','/examples/pdf-to-markdown-sample.pdf'];
const inputs = paths.map(p=>readFileSync(new URL('../public'+p,import.meta.url)));

test('mixed demo fetches only fixed first-party assets after request, preserving source bytes',async()=>{
  const signal = new AbortController().signal, calls=[];
  const files = await loadMixedMarkdownSamples(signal,async (path,opts)=>{
    const i=calls.length;calls.push(path);
    assert.equal(opts.signal,signal);
    assert.equal(opts.mode,'same-origin');
    assert.equal(opts.redirect,'error');assert.equal(opts.credentials,'omit');assert.equal(opts.referrerPolicy,'no-referrer');
    assert.equal(opts.body,undefined);
    return new Response(inputs[i]);
  });
  assert.deepEqual(calls,paths);
  assert.deepEqual(files.map(x=>x.name),['예제-한글.hwpx','예제-PDF.pdf']);
  for(let i=0;i<files.length;i++) assert.deepEqual(Buffer.from(await files[i].arrayBuffer()),inputs[i]);
});

test('wrong-sized or missing examples fail before returning or requesting later examples', async()=>{
  for(const body of [new Uint8Array(10), new Uint8Array(inputs[0].length+1),null]){
    let count=0;
    await assert.rejects(loadMixedMarkdownSamples(new AbortController().signal,async()=>{
      count++;return new Response(body,{status:body?200:404});
    }),/Unexpected example file size|Example file not available/);
    assert.equal(count,1);
  }
});

test('sample request cancellation never advances to the second example',async()=>{
  const c=new AbortController();let count=0;
  await assert.rejects(loadMixedMarkdownSamples(c.signal,async()=>{
    count++;c.abort();
    return new Response(inputs[0]);
  }),{name:'AbortError'});
  assert.equal(count,1);
});

test('localized demo names do not change the downloaded fixture bytes', async () => {
  const seen = [];
  const files = await loadMixedMarkdownSamples(new AbortController().signal, async path => {
    seen.push(path);
    return new Response(inputs[seen.length - 1]);
  }, 'en');
  assert.deepEqual(seen, paths);
  assert.deepEqual(files.map(file => file.name), ['sample-hancom.hwpx', 'sample-text.pdf']);
  for (let i = 0; i < files.length; i++) assert.deepEqual(Buffer.from(await files[i].arrayBuffer()), inputs[i]);
});
