import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(file, imports={}, timer=setTimeout) {
  const source = readFileSync(new URL('../src/lib/' + file + '.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } });
  const exported = {};
  new Function('exports', 'require', 'setTimeout', outputText)(exported, id => imports[id] ?? require(id), timer);
  return exported;
}
const hwp = load('hwp-batch');
const local = load('hwp-word-batch', {'./hwp-batch':hwp,'./docx-input':load('docx-input')});
const pdfDirect = load('pdf-direct',{'./pdf-file':load('pdf-file')});
const imports={'./hwp-batch':hwp,'./hwp-word-batch':local,'./pdf-direct':pdfDirect,'./pdf-to-markdown':load('pdf-to-markdown')};
const {convertPdfDocumentBatch}=load('pdf-document-batch',imports);
const convertPdfHwpxBatch=(files, opts)=>convertPdfDocumentBatch(files, 'hwpx', opts);
const file=(name,size=123)=>({name,size});
const ready=(n=12,hasFallback=false)=>({kind:'ready',bytes:new ArrayBuffer(n),hasFallback});
const data=(markdown='본문',skips=0)=>({markdown,noTextPageCount:skips,firstNoTextPages:skips?[2]:[]});
const options=extra=>({signal:new AbortController().signal,read:async()=>data(),write:async()=>ready(),...extra});

test('PDF batch stays ordered, distinguishes mixed recovery, and writes flat unique ZIP paths', async()=>{
  const names=['A.pdf','a.PDF','COM¹.pdf','../mixed.pdf','bad.pdf','scan.pdf','limit.pdf','opaque.pdf','no.docx'];
  const writes=[], progress=[];
  const opts=options({
    onProgress:(d,t)=>progress.push([d,t]),
    async read(f){
      if(f.name==='bad.pdf')throw Error('private failure');
      if(f.name==='scan.pdf')return data('   ');
      return data(f.name,f.name.includes('mixed')?1:0);
    },
    async write(source){
      writes.push(source);
      if(source==='limit.pdf')return {kind:'limit'};
      if(source==='opaque.pdf')return ready(9,true);
      return ready();
    }
  });
  const items=await convertPdfHwpxBatch(names.map(x=>file(x)),opts);
  assert.deepEqual(items.map(i=>i.file),names);
  assert.deepEqual(items.map(i=>i.output?.name??i.error),['A.hwpx','a (2).hwpx','_COM¹.hwpx','_mixed-partial.md','unreadable','no-text','limit.md','opaque.md','format']);
  assert.equal(items[3].output.warning,true);
  assert.equal(new TextDecoder().decode(items[3].output.bytes),'../mixed.pdf');
  assert.deepEqual(writes,['A.pdf','a.PDF','COM¹.pdf','limit.pdf','opaque.pdf']);
  assert.deepEqual(progress,Array.from({length:10},(_,i)=>[i,9]));
  assert.doesNotMatch(JSON.stringify(items),/private failure/);
  const archive=await local.zipHwpWordBatch(items,opts.signal);
  const zip=await require('jszip').loadAsync(await archive.arrayBuffer());
  assert.deepEqual(Object.keys(zip.files),['A.hwpx','a (2).hwpx','_COM¹.hwpx','_mixed-partial.md','limit.md','opaque.md']);
});

test('PDF batch applies per-input, aggregate selection and exact total output byte limits',async()=>{
  const mb=1024*1024;
  await assert.rejects(convertPdfHwpxBatch(Array(11).fill(file('a.pdf')),options()),{code:'count'});
  await assert.rejects(convertPdfHwpxBatch([file('a.pdf',25*mb),file('b.pdf',25*mb+1)],options()),{code:'total-size'});
  const result=await convertPdfHwpxBatch([file('too-big.pdf',25*mb+1),file('one.pdf'),file('two.pdf'),file('three.pdf'),file('four.pdf')],options({
    read:async f=>data(f.name),
    write:async s=>ready(s==='one.pdf'?8*mb:s==='two.pdf'?8*mb-2:s==='three.pdf'?3:2),
  }));
  assert.deepEqual(result.map(x=>x.error??x.output.bytes.length),['size',8*mb,8*mb-2,'output-limit',2]);
});

test('PDF batch relays cancellation to active work and a per-file read deadline does not block subsequent files',async()=>{
  const controller=new AbortController();
  let opened=0;
  await assert.rejects(convertPdfHwpxBatch([file('a.pdf'),file('b.pdf')],options({signal:controller.signal,
    async read(_f,signal){opened++;controller.abort();assert.ok(signal.aborted);return data();}
  })),{name:'AbortError'});
  assert.equal(opened,1);
  const {convertPdfDocumentBatch:fast}=load('pdf-document-batch',imports,c=>setTimeout(c,0));
  const result=await fast([file('hang.pdf'),file('next.pdf')],'hwpx',options({
    async read(f,signal){
      if(f.name==='hang.pdf')await new Promise((_,rej)=>signal.addEventListener('abort',()=>rej(signal.reason),{once:true}));
      return data();
    }
  }));
  assert.deepEqual(result.map(n=>n.error??n.output.kind),['timeout','hwpx']);
});

test('Word ZIP contains editable-output names only for complete PDFs with a safe writer result', async()=>{
  const output=await convertPdfDocumentBatch(['plan.pdf','PLAN.pdf','scan-mix.pdf','writer-fallback.pdf','scan-empty.pdf'].map(x=>file(x)), 'docx', options({
    read: async input=>data(input.name==='scan-empty.pdf'?'':input.name, input.name==='scan-mix.pdf'?1:0),
    write: async source=>ready(12,source==='writer-fallback.pdf')
  }));
  assert.deepEqual(output.map(x=>[x.output?.name,x.output?.kind??x.error]), [
    ['plan.docx','docx'],['PLAN (2).docx','docx'],['scan-mix-partial.md','markdown'],['writer-fallback.md','markdown'],[undefined,'no-text']
  ]);
  const archive=await local.zipHwpWordBatch(output,new AbortController().signal);
  const zip=await require('jszip').loadAsync(await archive.arrayBuffer());
  assert.deepEqual(Object.keys(zip.files),['plan.docx','PLAN (2).docx','scan-mix-partial.md','writer-fallback.md']);
});

test('Markdown target packages exact UTF-8, distinct partial output and scan-only failure without a writer', async () => {
  const signal = new AbortController().signal;
  const original = '한글 🐚 0007\r\n\r\n| A | B |\r\n| --- | --- |\r\n| x | y |\r\n';
  const items = await convertPdfDocumentBatch(
    ['table.pdf', 'TABLE.PDF', '../mixed.pdf', 'empty.pdf'].map(n => file(n)), 'markdown', {
      signal,
      async read(input) {
        if (input.name === 'empty.pdf') return data('   ');
        return data(original, input.name.includes('mixed') ? 1 : 0);
      },
    });
  assert.deepEqual(items.map(x => [x.output?.name, x.output?.warning ?? x.error]), [
    ['table.md', false], ['TABLE (2).md', false], ['_mixed-partial.md', true], [undefined, 'no-text'],
  ]);
  assert.equal(items[0].output.coverage, undefined);
  assert.match(items[2].output.coverage, /2페이지에서 추출된 텍스트가 없습니다/);
  const archive = await local.zipHwpWordBatch(items, signal);
  const zip = await require('jszip').loadAsync(await archive.arrayBuffer(), { checkCRC32: true });
  assert.deepEqual(Object.keys(zip.files), ['table.md', 'TABLE (2).md', '_mixed-partial.md']);
  assert.equal(await zip.file('table.md').async('string'), original);
  assert.equal(await zip.file('_mixed-partial.md').async('string'), original);
});

test('Markdown budget uses real encoded bytes before packaging', async () => {
  const preferred = '한'.repeat(2_000_000);
  const files = ['one.pdf', 'two.pdf', 'three.pdf', 'next.pdf'].map(n => file(n));
  const items = await convertPdfDocumentBatch(files, 'markdown', {
    signal: new AbortController().signal,
    read: async f => data(f.name === 'next.pdf' ? 'ok' : preferred),
  });
  assert.deepEqual(items.map(x => x.error ?? x.output.bytes.length), [6_000_000, 6_000_000, 'output-limit', 2]);
});
