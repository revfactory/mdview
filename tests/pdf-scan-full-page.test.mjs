import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function load(file, modules = {}, document) {
  const source = readFileSync(new URL('../src/lib/'+file+'.ts', import.meta.url), 'utf8');
  const js = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  const exports={};
  vm.runInNewContext(js,{exports,document,Uint8Array,require(name) {
    if (!Object.hasOwn(modules,name)) throw new Error(name);
    return modules[name];
  }});
  return exports;
}
const pdfFile=load('pdf-file');
const scanOutput=load('pdf-scan-output');
class ScanWorkerError extends Error {}
const file=new File(['%PDF-1.7 synthetic'],'local.pdf',{type:'application/pdf'});
function harness(input, controller = new AbortController()) {
  let rendered=[], canceled=[], cleaned=[], closed=0, destroyed=0, seen=[];
  const document={createElement(){
    return {width:0,height:0,toBlob(cb){cb(new Blob(['page raster']));}};
  }};
  const pdfjs={
    async openPdfDocument() {
      return {promise:Promise.resolve({
        numPages: input.length,
        async getPage(n){
          const item=input[n-1];
          return {n, rotate:0, getViewport:({scale})=>({width:600*scale,height:800*scale}),
            render(){rendered.push(n);return {promise:item.renderFail?Promise.reject(Error('render failed')):Promise.resolve(),cancel(){canceled.push(n);}};},
            cleanup(){cleaned.push(n);}};
        },
      }),destroy(){destroyed++;}};
    },
    async readPageText({n}) {
      const row=input[n-1];
      if(row.readFail) throw new Error('broken text layer');
      return {items:[{str:row.original??'',hasEOL:true}]};
    },
  };
  const {scanPdf,probeScanPdfPageCount}=load('pdf-scan',{'./pdf-file':pdfFile,'./pdf-scan-output':scanOutput,'./pdfjs':pdfjs,'./local-ocr-worker':{
    ScanWorkerError,
    ocrClient() {
      return { async recognize(blob) {
        const n=rendered.at(-1), row=input[n-1]; assert.equal(await blob.text(),'page raster');
        seen.push(n);
        if(row.abort) controller.abort(row.abort);
        if(row.workerFail) throw new ScanWorkerError();
        return {text:row.ocr??'',confidence:row.confidence??95};
      },close(){closed++;}};
    },
  }},document);
  return {
    count:()=>probeScanPdfPageCount(file,controller.signal),
    run:(mode,progress=()=>{},retry)=>scanPdf(file,{signal:controller.signal,mode,range:{start:1,end:input.length},rotation:0,progress,retry}),
    counts:()=>({rendered,canceled,cleaned,closed,destroyed,seen}),
  };
}

test('automatic PDF recognition is unchanged, image-only does not concatenate textual layer', async () => {
  const rows=[{original:'Footer',ocr:'Image body Footer'},{ocr:'Pure scan'}];
  const normal=harness(rows);
  const first = await normal.run();
  assert.equal(first.totalPages, rows.length);
  assert.deepEqual(Array.from(first.pages,p=>[p.state,p.text]),[['original','Footer'],['recognized','Pure scan']]);
  const force=harness(rows);
  assert.deepEqual(Array.from((await force.run('all-image')).pages,p=>[p.state,p.text]),[['recognized','Image body Footer'],['recognized','Pure scan']]);
  assert.deepEqual(force.counts(),{rendered:[1,2],canceled:[],cleaned:[1,2],closed:1,destroyed:1,seen:[1,2]});
});

test('whole-page OCR flags low confidence, preserves safe fallback only, and continues on an unreadable text layer', async () => {
  const a=harness([
    {original:'Native heading',ocr:'Low OCR',confidence:66}, {original:'Kept after empty'}, {original:'Kept after render failure',renderFail:true},
    {readFail:true,ocr:'Recovered without text layer'}, {},
  ]);
  const { pages }=await a.run('all-image');
  assert.deepEqual(Array.from(pages,r=>[r.state,r.text]),[
    ['low-confidence','Low OCR'],['original-fallback','Kept after empty'],['original-fallback','Kept after render failure'],
    ['recognized','Recovered without text layer'],['empty',undefined],
  ]);
  assert.match(scanOutput.scanMarkdown(pages),/OCR 미완료 · 원본 텍스트만/);
});

test('worker startup failure keeps only clearly marked original text and avoids more OCR on subsequent pages', async () => {
  const a=harness([{original:'Page1 footer',workerFail:true},{},{original:'Page3 heading'}]);
  assert.deepEqual(Array.from((await a.run('all-image')).pages,r=>[r.state,r.text]),[
    ['original-fallback','Page1 footer'],['failed',undefined],['original-fallback','Page3 heading'],
  ]);
  assert.deepEqual(a.counts(),{rendered:[1],canceled:[],cleaned:[1,2,3],closed:1,destroyed:1,seen:[1]});
  await assert.rejects(harness([{workerFail:true}]).run('all-image'),ScanWorkerError);
});

test('a canceled forced conversion rejects, never publishes fallback, and closes its resources', async () => {
  const why=new Error('Canceled'), a=harness([{original:'Never returned',abort:why}]);
  await assert.rejects(a.run('all-image'),e=>e===why);
  assert.deepEqual(a.counts(),{rendered:[1],canceled:[],cleaned:[1],closed:1,destroyed:1,seen:[1]});
});

test('sparse retry opens one bounded PDF and parses and recognizes only ordered requested pages', async () => {
  const h=harness([{ocr:'Keep 1'},{ocr:'Recover 2'},{ocr:'Keep 3'},{ocr:'Recover 4'},{ocr:'Keep 5'}]);
  const stages=[];
  const res=await h.run('all-image',(n,step)=>stages.push([n,step]),{numbers:[2,4],totalPages:5});
  assert.equal(res.totalPages,5);
  assert.deepEqual(Array.from(res.pages,p=>p.number),[2,4]);
  assert.deepEqual(stages,[[2,'read'],[2,'ocr'],[4,'read'],[4,'ocr']]);
  assert.deepEqual(h.counts(),{rendered:[2,4],canceled:[],cleaned:[2,4],closed:1,destroyed:1,seen:[2,4]});
});

test('sparse retry rejects empty, unordered, duplicate, out-of-range or different-source request without reading pages', async () => {
  for(const retry of [{numbers:[],totalPages:5},{numbers:[3,2],totalPages:5},{numbers:[3,3],totalPages:5},
    {numbers:[6],totalPages:5},{numbers:[1],totalPages:6},{numbers:[1],totalPages:2001}]){
    const h=harness([{}, {}, {}, {}, {}]);
    await assert.rejects(h.run('auto',()=>assert.fail('untrusted page read'),retry));
    assert.deepEqual(h.counts().cleaned,[]);
  }
});

test('scanned PDF page count does not read, render or OCR pages and releases the PDF', async () => {
  const h=harness([{readFail:true},{ocr:'Do not recognize'}]);
  assert.equal(await h.count(),2);
  assert.deepEqual(h.counts(),{rendered:[],canceled:[],cleaned:[],closed:0,destroyed:1,seen:[]});
  const oversized=harness(Array(2001));
  await assert.rejects(oversized.count(),/2,000/);
  assert.equal(oversized.counts().destroyed,1);
});

test('cancelled PDF page count does not open the PDF or run OCR', async () => {
  const c=new AbortController();
  const h=harness([{original:'Untouched'}],c);
  c.abort(Error('cancel count'));
  await assert.rejects(h.count(),/cancel count/);
  assert.deepEqual(h.counts(),{rendered:[],canceled:[],cleaned:[],closed:0,destroyed:0,seen:[]});
});
