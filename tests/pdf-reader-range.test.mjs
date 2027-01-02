import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import ts from 'typescript';
const require=createRequire(import.meta.url);
function load(name, dependencies={}) {
  const source=readFileSync(new URL('../src/lib/'+name+'.ts',import.meta.url),'utf8');
  const {outputText}=ts.transpileModule(source,{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}});
  const exports={};
  new Function('exports','require',outputText)(exports,id=>dependencies[id]??require(id));
  return exports;
}
const limits=load('pdf-direct',{'./pdf-file':load('pdf-file')});
const {validatePdfReaderRange:range}=load('pdf-reader-range',{'./pdf-direct':limits});

test('reader validates a concrete inclusive range up to the shared PDF cap',()=>{
  const n=limits.PDF_DIRECT_MAX_PAGES;
  assert.deepEqual(range('4',String(n+3),203),{range:{start:4,end:n+3}});
  assert.deepEqual(range(' 003 ','3',3),{range:{start:3,end:3}});
  assert.match(range('1',String(n+1),203).error,/최대 200페이지/);
});

test('reader rejects swapped, missing, unsafe, or out-of-PDF bounds rather than clamping',()=>{
  for(const pair of [['2','1'],['','3'],['0','2'],['1','4'],['1e0','3'],['1.1','3'],['+1','3'],['1','90071992547409930']]){
    assert.match(range(...pair,3).error,/1~3/);
  }
});

test('reader checks copy permission before opening any full or range conversion', () => {
  const viewer = readFileSync(new URL('../src/components/features/pdf/pdf-viewer.tsx', import.meta.url), 'utf8');
  const conversion = viewer.split('const handleConvert =')[1].split('useEffect(')[0];
  assert.match(conversion, /await pdfAllowsTextCopy\(pdf\).catch\(\(\) => false\);\s*if \(controller.signal.aborted\) return;\s*if \(!canCopy\) \{[\s\S]*?return;\s*\}\s*const result = await extractPdfMarkdownResult/);
  assert.match(viewer, /void handleConvert\(result.range\)/);
  assert.match(viewer, /void handleConvert\(\{ start: 1, end: pdf.numPages \}\)/);
});
