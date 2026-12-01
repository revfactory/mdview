import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(file, imports={}) {
  const source = readFileSync(new URL('../src/lib/' + file + '.ts', import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true } });
  const exported = {};
  new Function('exports', 'require', outputText)(exported, id => imports[id] ?? require(id));
  return exported;
}
const hwp = load('hwp-batch');
const local = load('hwp-word-batch', {'./hwp-batch':hwp,'./docx-input':load('docx-input')});
const { convertWordHwpxBatch } = load('word-hwpx-batch', {'./hwp-batch':hwp,'./docx-package':load('docx-package'),'./hwp-word-batch':local});
const file = (name, size=123) => ({name,size});
const ready = (bytes=3, warn=false) => ({kind:'hwpx',bytes:new ArrayBuffer(bytes),hasFormattingLimits:warn});
const init = (opts={}) => ({signal:new AbortController().signal,convert:async()=>ready(),...opts});

test('DOCX batch output names are portable and collisions never overwrite a native or recovery result', async () => {
  const names=['회의록.docx','회의록'.normalize('NFD')+'.DOCX','COM¹.docx','broken.docx','notes.docx','Notes.DOCX','old.doc'];
  const phases=[];
  const items=await convertWordHwpxBatch(names.map(n=>file(n)),init({
    onProgress:(i,total)=>phases.push([i,total]),
    async convert(value) {
      if (value.name==='broken.docx') throw Error('private message');
      if (value.name.toLowerCase()==='notes.docx') return {kind:'markdown',markdown:'읽어낸 본문',reason:'unsupported'};
      return ready(23,value.name==='COM¹.docx');
    },
  }));
  assert.deepEqual(items.map(x=>x.file),names);
  assert.deepEqual(items.map(x=>x.output?.name ?? x.error),['회의록.hwpx','회의록 (2).hwpx','_COM¹.hwpx','unreadable','notes.md','Notes (2).md','format']);
  assert.equal(items[2].output.warning,true);
  assert.equal(new TextDecoder().decode(items[4].output.bytes),'읽어낸 본문');
  assert.deepEqual(phases,Array.from({length:8},(_,i)=>[i,7]));
  assert.doesNotMatch(JSON.stringify(items),/private message/);
  const zip=await local.zipHwpWordBatch(items,new AbortController().signal);
  const parsed=await require('jszip').loadAsync(await zip.arrayBuffer());
  assert.deepEqual(Object.keys(parsed.files),['회의록.hwpx','회의록 (2).hwpx','_COM¹.hwpx','notes.md','Notes (2).md']);
});

test('DOCX batch bounds selection, per-file and aggregate bytes, and continues after an independent failure', async () => {
  const mb=1024*1024;
  const opts=init({convert:async()=>{throw Error('should not convert');}});
  await assert.rejects(convertWordHwpxBatch(Array(11).fill(file('big.docx')),opts),{code:'count'});
  await assert.rejects(convertWordHwpxBatch([file('big.docx',50*mb+1)],opts),{code:'total-size'});
  const out=await convertWordHwpxBatch([file('big.docx',16*mb+1),file('a.docx'),file('b.docx'),file('c.docx'),file('d.docx'),file('e.docx')],init({
    convert:async f=>{
      if(f.name==='a.docx')throw Error('DOCX_EMPTY');
      if(f.name==='b.docx')throw Error('DOCX_SIZE');
      if(f.name==='c.docx')return ready(16*mb-1);
      return ready(f.name==='d.docx'?2:1);
    },
  }));
  assert.deepEqual(out.map(o=>o.error ?? o.output.bytes.length),['size','empty','limit',16*mb-1,'output-limit',1]);
});

test('cancellation is propagated to the active conversion and never starts the next file', async () => {
  const c=new AbortController();
  let runs=0;
  await assert.rejects(convertWordHwpxBatch([file('a.docx'),file('b.docx')],init({
    signal:c.signal,convert:async (_f,signal)=>{assert.equal(signal,c.signal);runs++;c.abort();return ready();},
  })),{name:'AbortError'});
  assert.equal(runs,1);
});
