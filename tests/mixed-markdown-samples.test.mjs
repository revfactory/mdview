import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import JSZip from 'jszip';

const source = readFileSync(new URL('../src/lib/mixed-markdown-samples.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { loadMixedMarkdownSamples, loadHancomWordSample, loadHancomViewerSample, loadHancomMarkdownBatchSample } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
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

test('English mixed demo fetches English content from its fixed fixtures, not renamed Korean files', async () => {
  const englishPaths = ['/examples/mdview-atlas-meeting-en.hwpx', '/examples/pdf-selected-pages-sample.pdf'];
  const englishInputs = englishPaths.map(path => readFileSync(new URL('../public' + path, import.meta.url)));
  const seen = [];
  const files = await loadMixedMarkdownSamples(new AbortController().signal, async (path, opts) => {
    seen.push(path);
    assert.equal(opts.mode, 'same-origin');
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.body, undefined);
    return new Response(englishInputs[seen.length - 1]);
  }, 'en');
  assert.deepEqual(seen, englishPaths);
  assert.deepEqual(files.map(file => file.name), ['sample-hancom.hwpx', 'sample-text.pdf']);
  for (let i = 0; i < files.length; i++) {
    assert.deepEqual(Buffer.from(await files[i].arrayBuffer()), englishInputs[i]);
    assert.notDeepEqual(englishInputs[i], inputs[i]);
  }
  const zip = await JSZip.loadAsync(englishInputs[0]);
  const source = await zip.file('Contents/section0.xml').async('string');
  assert.match(source, /Project Atlas: weekly notes/);
  assert.match(source, /Prepare the draft/);
  assert.match(source, /Friday/);
  assert.doesNotMatch(source, /주간 회의록/);
});


test('Hancom Word example fetches only the fixed HWPX, with the same bounds and privacy guards', async () => {
  const path = '/examples/mdview-atlas-meeting-en.hwpx';
  const original = readFileSync(new URL('../public' + path, import.meta.url));
  const calls = [];
  const signal = new AbortController().signal;
  const result = await loadHancomWordSample(signal, async (asset, opts) => {
    calls.push(asset);
    assert.equal(opts.signal, signal);
    assert.equal(opts.mode, 'same-origin');
    assert.equal(opts.credentials, 'omit');
    assert.equal(opts.redirect, 'error');
    assert.equal(opts.referrerPolicy, 'no-referrer');
    assert.equal(opts.body, undefined);
    return new Response(original);
  });
  assert.deepEqual(calls, [path]);
  assert.equal(result.length, 1);
  assert.equal(result[0].name, 'sample-hancom.hwpx');
  assert.deepEqual(Buffer.from(await result[0].arrayBuffer()), original);
  await assert.rejects(loadHancomWordSample(signal, async () => new Response(new Uint8Array(original.length + 1))), /Unexpected example file size/);
});

test('Hancom viewer sample selects one language-specific file and shares bounded no-credential loading', async () => {
  for (const [locale, path, name] of [
    ['ko', '/examples/mdview-meeting-sample.hwpx', '예제-한글.hwpx'],
    ['en', '/examples/mdview-atlas-meeting-en.hwpx', 'sample-hancom.hwpx'],
  ]) {
    const original = readFileSync(new URL('../public' + path, import.meta.url));
    const calls = [];
    const signal = new AbortController().signal;
    const example = await loadHancomViewerSample(signal, locale, async (requestPath, opts) => {
      calls.push(requestPath);
      assert.equal(opts.signal, signal);
      assert.equal(opts.credentials, 'omit');
      assert.equal(opts.mode, 'same-origin');
      assert.equal(opts.method, undefined);
      assert.equal(opts.body, undefined);
      return new Response(original);
    });
    assert.deepEqual(calls, [path]);
    assert.equal(example.name, name);
    assert.deepEqual(Buffer.from(await example.arrayBuffer()), original);
  }
});

test('dedicated HWPX Markdown batch sample reads exactly two distinct public HWPX assets', async () => {
  const ko = '/examples/mdview-meeting-sample.hwpx';
  const en = '/examples/mdview-atlas-meeting-en.hwpx';
  for (const [locale, expected] of [['ko', [ko, en]], ['en', [en, ko]]]) {
    const controller = new AbortController(), seen = [];
    const files = await loadHancomMarkdownBatchSample(controller.signal, locale, async (path, options) => {
      seen.push(path);
      assert.equal(options.signal, controller.signal);
      assert.equal(options.mode, 'same-origin');
      assert.equal(options.credentials, 'omit');
      assert.equal(options.redirect, 'error');
      assert.equal(options.body, undefined);
      return new Response(readFileSync(new URL('../public'+path, import.meta.url)));
    });
    assert.deepEqual(seen, expected);
    assert.equal(new Set(files.map(file => file.name)).size, 2);
    assert.ok(files.every(file => /[.]hwpx$/.test(file.name)));
    assert.notDeepEqual(Buffer.from(await files[0].arrayBuffer()), Buffer.from(await files[1].arrayBuffer()));
  }
});
