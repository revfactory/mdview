import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import ts from 'typescript';
import { marked } from 'marked';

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

const docxMarkdown = load('docx-markdown-batch', {
  './hwp-batch': hwp, './hwp-word-batch': local, './docx-package': { DOCX_MAX_BYTES: 16 * 1024 * 1024 },
});
const { convertMixedMarkdownBatch } = load('mixed-markdown-batch', {
  './hwp-batch': hwp, './hwp-word-batch': local, './docx-markdown-batch': docxMarkdown,
  './pdf-document-batch': { convertPdfDocumentBatch },
  './docx-package': { DOCX_MAX_BYTES: 16 * 1024 * 1024 },
  './xlsx-to-markdown': { XLSX_FILE_LIMIT: 8 * 1024 * 1024 },
  './html-source-file': load('html-source-file', { './text-import-encoding': load('text-import-encoding') }),
  './mixed-markdown-source': load('mixed-markdown-source'),
  './source-bundle-text': load('source-bundle-text'),
  './delimited-to-markdown': load('delimited-to-markdown', { './table-file-limits': load('table-file-limits') }),
  './text-import-encoding': load('text-import-encoding'),
});
const wordData = (markdown, omitted = []) => ({ markdown, omitted, addedTableHeaders: false });

test('mixed PDF and DOCX route uses one ordered queue, one collision namespace and individual recovery', async () => {
  const files = ['shared.pdf','SHARED.DOCX','mixed.pdf','mixed.docx','blank.pdf','bad.docx','legacy.doc'];
  const run = new AbortController(), seen = [], progress = [];
  const rows = await convertMixedMarkdownBatch(files.map(n => file(n)), {
    signal: run.signal, onProgress: (n, total) => progress.push([n, total]),
    async readPdf(f) { seen.push(f.name); return data(f.name === 'blank.pdf' ? '' : 'PDF 0003', f.name === 'mixed.pdf' ? 1 : 0); },
    async readDocx(f) {
      seen.push(f.name);
      if (f.name === 'bad.docx') throw Error('private raw content');
      return wordData('Word 🐚 0007', f.name === 'mixed.docx' ? ['table'] : []);
    },
  });
  assert.deepEqual(seen, files.slice(0, -1));
  assert.deepEqual(progress, Array.from({ length: files.length + 1 }, (_, i) => [i, files.length]));
  assert.deepEqual(rows.map(r => [r.file, r.output?.name, r.error ?? r.output.warning]), [
    ['shared.pdf','shared.md',false], ['SHARED.DOCX','SHARED (2).md',false],
    ['mixed.pdf','mixed-partial.md',true], ['mixed.docx','mixed-partial (2).md',true],
    ['blank.pdf',undefined,'no-text'], ['bad.docx',undefined,'unreadable'], ['legacy.doc',undefined,'format'],
  ]);
  assert.match(rows[2].output.coverage, /2페이지/);
  assert.match(rows[3].output.coverage, /표의 구조/);
  assert.doesNotMatch(JSON.stringify(rows), /private raw/);
  const zip = await require('jszip').loadAsync(await (await local.zipHwpWordBatch(rows, run.signal)).arrayBuffer(), { checkCRC32: true });
  assert.deepEqual(Object.keys(zip.files), ['shared.md','SHARED (2).md','mixed-partial.md','mixed-partial (2).md']);
  assert.equal(await zip.file('shared.md').async('string'), 'PDF 0003');
  assert.equal(await zip.file('SHARED (2).md').async('string'), 'Word 🐚 0007');
});

test('mixed Markdown enforces shared count, input and multibyte output budgets; cancellation does not advance', async () => {
  const mb = 1024 * 1024;
  const run = new AbortController();
  const korean = '한'.repeat(2_000_000);
  const deps = {
    signal: run.signal,
    readPdf: async () => data(korean),
    readDocx: async f => wordData(f.name === 'late.docx' ? 'ok' : korean),
  };
  await assert.rejects(convertMixedMarkdownBatch(Array(11).fill(file('x.docx')), deps), {code:'count'});
  await assert.rejects(convertMixedMarkdownBatch([file('a.pdf',25*mb),file('b.pdf',25*mb),file('c.docx',1)], deps), {code:'total-size'});
  const result = await convertMixedMarkdownBatch(['a.pdf','b.docx','c.pdf','late.docx'].map(n=>file(n)),deps);
  assert.deepEqual(result.map(r=>r.error??r.output.bytes.byteLength),[6_000_000,6_000_000,'output-limit',2]);
  let advanced = false;
  await assert.rejects(convertMixedMarkdownBatch([file('a.pdf'),file('b.docx')],{
    ...deps, readPdf: async () => { run.abort(); return data('discard'); }, readDocx: async () => { advanced = true; return wordData('no'); },
  }),{name:'AbortError'});
  assert.equal(advanced,false);
});

test('mixed Markdown preserves HWP and HWPX, labels known losses and does not leak parser diagnostics', async () => {
  const run = new AbortController();
  const names = ['same.pdf','same.hwp','same.DOCX','same.HWPX','photo.hwpx','photo.hwp','broken.hwp','big.hwpx'];
  const calls = [];
  const rows = await convertMixedMarkdownBatch(names.map(n=>file(n,n==='big.hwpx' ? 20*1024*1024 + 1 : 123)), {
    signal: run.signal,
    readPdf: async f => { calls.push(f.name); return data('PDF 0012'); },
    readDocx: async f => { calls.push(f.name); return wordData('Word 0034'); },
    async readHwp(f, signal) {
      calls.push(f.name); assert.equal(signal,run.signal);
      if(f.name==='broken.hwp')throw Error('private failure');
      return { content: '한글 ' + f.name, warnings: f.name==='photo.hwp' ? ['private warning'] : [],
        hasNestedTables: f.name==='photo.hwp', omittedPictures: f.name==='photo.hwpx' };
    },
  });
  assert.deepEqual(calls,names.slice(0,-1));
  assert.deepEqual(rows.map(r=>r.error??r.output.name),
    ['same.md','same (2).md','same (3).md','same (4).md','photo-partial.md','photo-partial (2).md','unreadable','size']);
  assert.deepEqual(rows.filter(r=>r.output).map(r=>r.output.warning), [false,false,false,false,true,true]);
  assert.match(rows[4].output.coverage,/그림 제외/);
  assert.match(rows[5].output.coverage,/중첩 표.*내용 확인/);
  assert.doesNotMatch(JSON.stringify(rows),/private/);
  const zip = await require('jszip').loadAsync(await (await local.zipHwpWordBatch(rows,run.signal)).arrayBuffer(),{ checkCRC32:true });
  assert.deepEqual(Object.keys(zip.files),rows.slice(0,6).map(r=>r.output.name));
  assert.equal(await zip.file('same (2).md').async('string'),'한글 same.hwp');
  assert.equal(await zip.file('same (4).md').async('string'),'한글 same.HWPX');
});

test('mixed Hancom parsing accounts exact UTF-8 bytes and cancellation never starts the next format',async()=>{
  const c=new AbortController(), text='한'.repeat(2_100_000), seen=[];
  const opts={signal:c.signal,readPdf:async()=>data('tail'),readDocx:async()=>wordData('unused'),
    readHwp:async f=>{seen.push(f.name);return {content:text,warnings:[],hasNestedTables:false};}};
  const rows=await convertMixedMarkdownBatch(['a.hwp','b.hwpx','c.hwp','tail.pdf'].map(n=>file(n)),opts);
  assert.deepEqual(rows.map(r=>r.error??r.output.bytes.byteLength),[6_300_000,6_300_000,'output-limit',4]);
  await assert.rejects(convertMixedMarkdownBatch([file('a.hwpx'),file('tail.pdf')],{
    ...opts,readHwp:async()=>{c.abort();return {content:'discard',warnings:[],hasNestedTables:false};},
    readPdf:async()=>{assert.fail('unexpected read');},
  }),{name:'AbortError'});
});

test('mixed PowerPoint keeps order, shared names and partial separation, without private diagnostics', async () => {
  const names = ['deck.pdf','DECK.PPTX','photo.pptx','broken.pptx','empty.pptx','large.pptx','macro.pptm'];
  const signal = new AbortController().signal;
  const seen = [];
  const rows = await convertMixedMarkdownBatch(names.map(n=>file(n,n==='large.pptx'?16*1024*1024+1:100)), {
    signal, readPdf:async()=>data('PDF 0012'),
    async readPptx(f,s) {
      seen.push(f.name);assert.equal(s,signal);
      if(f.name==='broken.pptx') throw Error('private diagnostic');
      if(f.name==='empty.pptx') throw Error('PPTX_EMPTY');
      return {markdown:'## 슬라이드 1\n\nPPTX 00123\n',count:1,hidden:1,withoutText:0,tables:0,skippedTables:0,
        ...(f.name==='photo.pptx'?{omittedVisuals:1}:{})};
    },
  });
  assert.deepEqual(seen,names.slice(1,5));
  assert.deepEqual(rows.map(r=>r.error??r.output.name),['deck.md','DECK (2).md','photo-partial.md','unreadable','empty','size','format']);
  assert.deepEqual(rows.slice(0,3).map(r=>r.output.warning),[false,false,true]);
  assert.match(rows[1].output.advisory,/발표자 노트.*숨긴 슬라이드 1장/);
  assert.match(rows[2].output.coverage,/시각 요소 제외/);
  assert.doesNotMatch(JSON.stringify(rows),/private diagnostic/);
  const zip = await require('jszip').loadAsync(await (await local.zipHwpWordBatch(rows,signal)).arrayBuffer(),{checkCRC32:true});
  assert.equal(await zip.file('DECK (2).md').async('string'),'## 슬라이드 1\n\nPPTX 00123\n');
});

test('mixed PPTX cancellation stops later formats', async()=>{
  const c=new AbortController();
  await assert.rejects(convertMixedMarkdownBatch([file('slides.pptx'),file('doc.pdf')],{
    signal:c.signal,readPptx:async()=>{c.abort();throw Error('discard');},
    readPdf:async()=>assert.fail('must not read later file'),
  }),{name:'AbortError'});
});

test('mixed Excel uses the shared collision and ZIP namespace and keeps known spreadsheet losses out of completed results', async () => {
  const names = ['shared.pdf','SHARED.XLSX','visual.xlsx','hidden.xlsx','too-many.xlsx','empty.xlsx','large.xlsx','legacy.xls'];
  const seen = [], signal = new AbortController().signal;
  const rows = await convertMixedMarkdownBatch(names.map(n => file(n, n === 'large.xlsx' ? 8 * 1024 * 1024 + 1 : 123)), {
    signal,
    readPdf: async () => data('PDF 0042'),
    async readXlsx(f, s) {
      assert.equal(s, signal);
      seen.push(f.name);
      if (f.name === 'hidden.xlsx') throw Error('XLSX_SHEET', { cause: Error('XLSX_HIDDEN') });
      if (f.name === 'too-many.xlsx') throw Error('XLSX_WORKBOOK_LIMIT');
      if (f.name === 'empty.xlsx') throw Error('XLSX_EMPTY');
      const changed = f.name === 'visual.xlsx' ? 1 : 0;
      return { markdown: '## 재고\n\n| 코드 |\n| --- |\n| 00123 |\n', converted: 2, empty: 1,
        missingFormulas: changed, merged: !!changed, omittedVisuals: changed, normalizedWhitespaceCells: changed };
    },
  });
  assert.deepEqual(seen, names.slice(1, 6));
  assert.deepEqual(rows.map(r => r.error ?? r.output.name), [
    'shared.md','SHARED (2).md','visual-partial.md','unreadable','limit','empty','size','format',
  ]);
  assert.deepEqual(rows.filter(r => r.output).map(r => r.output.warning), [false, false, true]);
  assert.match(rows[1].output.advisory, /워크시트 2개.*숨긴 시트.*빈 시트 1개/);
  assert.match(rows[2].output.coverage, /수식 1개.*셀 병합.*줄바꿈.*시각 요소/);
  const zip = await require('jszip').loadAsync(await (await local.zipHwpWordBatch(rows, signal)).arrayBuffer(), { checkCRC32: true });
  assert.deepEqual(Object.keys(zip.files), ['shared.md','SHARED (2).md','visual-partial.md']);
  assert.match(await zip.file('SHARED (2).md').async('string'), /00123/);
});

test('mixed Excel cancellation stops the queue without opening a later document', async () => {
  const controller = new AbortController();
  await assert.rejects(convertMixedMarkdownBatch([file('x.xlsx'), file('next.pdf')], {
    signal: controller.signal,
    readXlsx: async () => { controller.abort(); throw Error('discard'); },
    readPdf: async () => assert.fail('later input must not start'),
  }), { name: 'AbortError' });
});


test('existing UTF-8 Markdown remains byte-exact in individual results and ZIP, with shared collision naming', async () => {
  const bytes = new TextEncoder().encode('\ufeff# 한국어 00123\r\n\r\n```md\r\n~~~\r\n[one]: https://example.invalid/');
  const original = new File([bytes], 'Notes.MARKDOWN');
  const items = await convertMixedMarkdownBatch([original, file('notes.pdf')], {
    signal: new AbortController().signal,
    readMarkdown: f => f.arrayBuffer(),
    readPdf: async () => data('PDF control'),
  });
  assert.deepEqual(items.map(x=>x.output?.name), ['Notes.md','notes (2).md']);
  assert.deepEqual(items[0].output.bytes, bytes);
  const archive = await local.zipHwpWordBatch(items, new AbortController().signal);
  const zip = await require('jszip').loadAsync(await archive.arrayBuffer());
  assert.deepEqual(await zip.file('Notes.md').async('uint8array'), bytes);
  const bundle = load('local-markdown-bundle', { './source-bundle-text': load('source-bundle-text') });
  const combined = bundle.makeLocalMarkdownBundle(items, true, 'en');
  assert.equal(combined.kind, 'ready');
  assert.ok(combined.text.includes(new TextDecoder('utf-8', { ignoreBOM: true }).decode(bytes)));
  const { Marked } = await import('marked');
  const tokens = new Marked().lexer(combined.text);
  assert.deepEqual(tokens.filter(x=>x.type==='code').map(x=>x.text.split('\n')[0]), ['Original file: Notes.MARKDOWN','Original file: notes.pdf']);
  assert.equal(Object.keys(tokens.links).length,0);
});

test('existing Markdown read is bounded and rejects non-UTF-8, binary controls and blank input without stopping the queue', async () => {
  const inputs = [
    new File([new Uint8Array([0xff,0xfe,0x65,0x00])], 'utf16.md'),
    new File(['binary\0'], 'nul.md'),
    new File(['\ufeff \r\n\t'], 'blank.md'),
    file('oversized.md', 1024 * 1024 + 1),
    new File(['OK'], 'later.MD'),
  ];
  let reads=0;
  const signal = new AbortController().signal;
  const items = await convertMixedMarkdownBatch(inputs, {
    signal, readMarkdown(f) { reads++; return f.arrayBuffer(); },
  });
  assert.deepEqual(items.map(x=>x.error??x.output.name), ['unreadable','unreadable','empty','size','later.md']);
  assert.equal(reads,4);
  const controller = new AbortController();
  await assert.rejects(convertMixedMarkdownBatch([inputs[4], inputs[4]], {
    signal: controller.signal, async readMarkdown(f) { controller.abort(); return f.arrayBuffer(); },
  }), {name:'AbortError'});
});

test('mixed CSV and TSV keep all rows and leading zeros and isolate partial, malformed and oversized files', async () => {
  const enc = value => new TextEncoder().encode(value).buffer;
  const toFile = (name, bytes) => ({ name, size: bytes.byteLength, bytes });
  const inputs = [
    toFile('report.csv', enc('sep=;\r\nID;금액\r\n00123;1,25\r\n00003;\r\n')),
    toFile('REPORT.pdf', enc('dummy')),
    toFile('one.TSV', Uint8Array.from(Buffer.concat([Buffer.from([255, 254]), Buffer.from('0042\t한글', 'utf16le')])).buffer),
    toFile('lines.csv', enc('ID,Text\r\n0006,"one\r\ntwo"\r\n')),
    toFile('broken.csv', enc('ID,Amount\r\n42\r\n')),
    toFile('ambiguous.csv', enc('id,n;part\n001,0;one\n')),
    toFile('legacy.tsv', Uint8Array.of(255, 255).buffer),
    toFile('large.tsv', new ArrayBuffer(256 * 1024 + 1)),
  ];
  const reads = [];
  const result = await convertMixedMarkdownBatch(inputs, {
    locale: 'en', signal: new AbortController().signal,
    readTable: async f => { reads.push(f.name); return f.bytes; },
    readPdf: async () => data('PDF stays'),
  });
  assert.deepEqual(result.map(row => row.output?.name ?? row.error),
    ['report.md', 'REPORT (2).md', 'one.md', 'lines-partial.md', 'unreadable', 'unreadable', 'unreadable', 'size']);
  assert.ok(!reads.includes('large.tsv'));
  const content = i => new TextDecoder().decode(result[i].output.bytes);
  assert.match(content(0), /\| ID \| 금액 \|[\s\S]*\| 00123 \| 1,25 \|\n\| 00003 \|  \|/);
  assert.match(content(2), /\| Column 1 \| Column 2 \|[\s\S]*\| 0042 \| 한글 \|/);
  assert.equal(result[2].output.warning, false);
  assert.match(content(3), /\| 0006 \| one two \|/);
  assert.equal(result[3].output.warning, true);
  assert.match(result[3].output.coverage, /became spaces/);
});

test('cancelling a mixed table read cannot start a later document', async () => {
  const abort = new AbortController();
  let advanced = false;
  await assert.rejects(convertMixedMarkdownBatch([file('small.csv'), file('later.pdf')], {
    signal: abort.signal,
    readTable: async () => { abort.abort(); return new ArrayBuffer(123); },
    readPdf: async () => { advanced = true; return data(); },
  }), { name: 'AbortError' });
  assert.equal(advanced, false);
});

test('mixed Writer ODT files share ordered ZIP names and keep partial results separate', async () => {
  const sources = load('mixed-markdown-source');
  assert(sources.isMixedMarkdownConvertible('회의.ODT'));
  assert(sources.MIXED_MARKDOWN_ACCEPT.split(',').includes('.odt'));
  assert(sources.MIXED_MARKDOWN_ACCEPT.split(',').includes('.oth'));
  assert(sources.isMixedMarkdownConvertible('Writer-Web.OTH'));
  assert(!sources.isMixedMarkdownConvertible('template.ott'));
  assert(sources.isMixedMarkdownConvertible('workbook.ods'));
  const files = ['report.odt', 'REPORT.docx', 'partial.ODT', 'encrypted.odt', 'large.odt', 'limit.odt', 'writer-web.oth', 'tail.pdf'];
  const signal = new AbortController().signal;
  const seen = [];
  const result = await convertMixedMarkdownBatch(files.map(n => file(n, n === 'large.odt' ? 16 * 1024 * 1024 + 1 : 100)), {
    locale: 'en', signal, readPdf: async () => data('Text PDF'),
    readDocx: async () => wordData('Word body'),
    readOdt: async (f, s) => {
      assert.equal(s, signal);
      seen.push(f.name);
      if (f.name === 'encrypted.odt') throw Error('ODT_ENCRYPTED');
      if (f.name === 'limit.odt') throw Error('ODT_SIZE');
      if (f.name === 'writer-web.oth') throw Error('ODT_WRITER_WEB');
      return { markdown: '# Writer title\n\n- 회의 내용\n', warnings: f.name === 'partial.ODT' ? ['list'] : [],
        synthesizedTableHeaders: f.name === 'report.odt' };
    },
  });
  assert.deepEqual(seen, ['report.odt', 'partial.ODT', 'encrypted.odt', 'limit.odt', 'writer-web.oth']);
  assert.deepEqual(result.map(row => row.output?.name ?? row.error),
    ['report.md', 'REPORT (2).md', 'partial-partial.md', 'unreadable', 'size', 'limit', 'odt-writer-web', 'tail.md']);
  assert.match(result[0].output.advisory, /rows stay as data/);
  assert.equal(result[2].output.warning, true);
  assert.match(result[2].output.coverage, /original ODT/);
  const archive = await local.zipHwpWordBatch(result, signal);
  const zip = await require('jszip').loadAsync(await archive.arrayBuffer(), { checkCRC32: true });
  assert.deepEqual(Object.keys(zip.files), ['report.md', 'REPORT (2).md', 'partial-partial.md', 'tail.md']);
  assert.equal(await zip.file('report.md').async('string'), '# Writer title\n\n- 회의 내용\n');
});

test('cancelling a mixed ODT parser aborts before the next file', async () => {
  const abort = new AbortController();
  let advanced = false;
  await assert.rejects(convertMixedMarkdownBatch([file('memo.odt'), file('later.pdf')], {
    signal: abort.signal,
    readOdt: async () => {
      abort.abort();
      return { markdown: 'must not produce output', warnings: [], synthesizedTableHeaders: false };
    },
    readPdf: async () => { advanced = true; return data(); },
  }), { name: 'AbortError' });
  assert.equal(advanced, false);
});

test('mixed English diagnostics distinguish omitted content while keeping partial files downloadable', async () => {
  const signal = new AbortController().signal;
  const rows = await convertMixedMarkdownBatch(['slides.pptx', 'report.pdf', 'form.hwpx', 'numbers.xlsx'].map(n => file(n)), {
    signal, locale: 'en',
    readPptx: async () => ({ markdown: '## Slide 1\n\n00123', count: 1, hidden: 1, withoutText: 0,
      tables: 0, skippedTables: 1, omittedVisuals: 1 }),
    readPdf: async () => data('Page text', 1),
    readHwp: async () => ({ content: '# Form', warnings: ['private diagnostic'], hasNestedTables: true, omittedPictures: true }),
    readXlsx: async () => ({ markdown: '| 00123 |', converted: 1, empty: 1, singleRow: 1,
      missingFormulas: 1, merged: true, normalizedWhitespaceCells: 0 }),
  });
  assert.deepEqual(rows.map(r => r.output.name), ['slides-partial.md', 'report-partial.md', 'form-partial.md', 'numbers-partial.md']);
  assert.match(rows[0].output.coverage, /Tables skipped: 1.*visuals were omitted/);
  assert.match(rows[0].output.advisory, /Speaker notes are not included.*Hidden slides excluded: 1/);
  assert.match(rows[1].output.coverage, /No text found on page 2/);
  assert.match(rows[2].output.coverage, /Images were not included.*Nested tables may look different/);
  assert.match(rows[3].output.coverage, /Formulas without saved results: 1.*Merged-cell/);
  assert.match(rows[3].output.advisory, /Hidden sheets.*Empty sheets skipped: 1.*single-row sheets: 1/);
  assert.doesNotMatch(JSON.stringify(rows), /[가-힣]|private diagnostic/);
  const zip = await require('jszip').loadAsync(await (await local.zipHwpWordBatch(rows, signal)).arrayBuffer(), { checkCRC32: true });
  assert.equal(await zip.file('slides-partial.md').async('string'), '## Slide 1\n\n00123');
});

test('PDF batch distinguishes a known opening-password prompt from damaged inputs', async () => {
  const signal = new AbortController().signal;
  const rows = await convertPdfDocumentBatch(['open.pdf','locked.pdf','damaged.pdf'].map(n => file(n)), 'markdown', {
    signal, read: async input => {
      if (input.name === 'locked.pdf') throw Object.assign(Error('private parser message'), { name: 'PasswordException' });
      if (input.name === 'damaged.pdf') throw Object.assign(Error('private parser message'), { name: 'InvalidPDFException' });
      return data('Exact 00123');
    },
  });
  assert.deepEqual(rows.map(r => r.error ?? r.output.name), ['open.md','pdf-password','unreadable']);
  assert.doesNotMatch(JSON.stringify(rows), /private parser message/);
  const zip = await require('jszip').loadAsync(await (await local.zipHwpWordBatch(rows, signal)).arrayBuffer(), { checkCRC32: true });
  assert.deepEqual(Object.keys(zip.files), ['open.md']);
  assert.equal(await zip.file('open.md').async('string'), 'Exact 00123');
});

test('mixed ODS keeps workbook order, flags partial sheets, and preserves the rest of the ZIP', async () => {
  const names = ['calc.ods', 'other.ODS', 'failed.ods', 'tail.pdf'];
  const calls = [];
  const signal = new AbortController().signal;
  const rows = await convertMixedMarkdownBatch(names.map(n => file(n)), {
    signal, locale: 'en',
    readPdf: async f => { calls.push(f.name); return data('PDF 0042'); },
    readOds: async f => {
      calls.push(f.name);
      if (f.name === 'failed.ods') throw Error('ODS_COMPLEX');
      return { markdown: '## Sheet A\n\n| 00123 |\n', converted: 1, empty: 1, singleRow: 1, unsupported: f.name === 'other.ODS' ? 1 : 0, warned: 0 };
    },
  });
  assert.deepEqual(calls, names);
  assert.deepEqual(rows.map(r => r.error ?? r.output.name), ['calc.md','other-partial.md','unreadable','tail.md']);
  assert.match(rows[0].output.advisory,/Visible Calc worksheets converted: 1.*Empty sheets skipped: 1.*single-row sheets: 1/);
  assert.match(rows[1].output.coverage,/Unsupported sheets skipped: 1/);
  const zip = await require('jszip').loadAsync(await (await local.zipHwpWordBatch(rows, signal)).arrayBuffer(), { checkCRC32: true });
  assert.deepEqual(Object.keys(zip.files), ['calc.md','other-partial.md','tail.md']);
  assert.match(await zip.file('calc.md').async('string'), /00123/);
});


test('mixed batch treats TXT as inert text and keeps its original name in the shared ZIP naming scope', async () => {
  const text = '# 문자 그대로\r\n\n~~~\n````\n[링크](https://example.invalid/)\n<em>literal</em>\n00123';
  const bytes = new TextEncoder().encode(text).buffer;
  const wide = Uint8Array.from([255,254,65,0,10,0,66,0]).buffer;
  const bad = new Uint8Array([88,1,89]).buffer;
  const empty = new TextEncoder().encode('   ').buffer;
  const files = [file('meeting.txt', bytes.byteLength), file('Meeting.pdf'), file('Unicode.TXT',wide.byteLength),
    file('binary.txt',bad.byteLength),file('empty.txt',empty.byteLength),file('oversize.txt',256*1024+1)];
  const outputs = await convertMixedMarkdownBatch(files, {
    ...options(), locale: 'en', readPlainText: async f => {
      assert.notEqual(f.name, 'oversize.txt');
      return {'meeting.txt':bytes,'Unicode.TXT':wide,'binary.txt':bad,'empty.txt':empty}[f.name];
    },
    readPdf: async () => data('PDF text'),
  });
  assert.deepEqual(outputs.map(o=>o.output?.name??o.error),['meeting.md','Meeting (2).md','Unicode.md','unreadable','empty','size']);
  const result = new TextDecoder().decode(outputs[0].output.bytes);
  const tokens = marked.lexer(result).filter(x=>x.type!=='space');
  assert.equal(tokens.length,1);
  assert.equal(tokens[0].type,'code');
  assert.equal(tokens[0].text,text.replace(/\r\n/g,'\n'));
  assert.equal(marked.lexer(new TextDecoder().decode(outputs[2].output.bytes))[0].text,'A\nB');
  assert.match(outputs[0].output.advisory,/plain text/i);
  const bundle = load('local-markdown-bundle', { './source-bundle-text': load('source-bundle-text') }).makeLocalMarkdownBundle(outputs, true, 'en');
  assert.equal(bundle.kind,'ready');
  const blocks = marked.lexer(bundle.text).filter(token => token.type === 'code');
  assert.equal(blocks.length,3);
  assert.match(blocks[0].text,/Original file: meeting\.txt/);
  assert.ok(blocks[0].text.includes(text.replace(/\r\n/g,'\n')));
});

test('cancelled TXT read does not start later conversions', async () => {
  const controller = new AbortController();
  await assert.rejects(convertMixedMarkdownBatch([file('notes.txt', 1),file('next.pdf')], {
    ...options(), signal:controller.signal,
    readPlainText: async () => {controller.abort();return new Uint8Array([65]).buffer;},
    readPdf: async () => assert.fail('cancellation started a later file'),
  }), {name:'AbortError'});
});

test('mixed HTML and Markdown reserve names, reject invalid inputs, and keep successes', async () => {
  const read = [];
  const signal = new AbortController().signal;
  const rows = await convertMixedMarkdownBatch([
    file('report.HTM'), file('REPORT.md', 10), file('bad.html'),
    file('huge.html', 256 * 1024 + 1), file('table.html'), file('blank.html'),
  ], {
    signal, locale: 'en', readMarkdown: () => new TextEncoder().encode('Note 00123').buffer,
    readHtml: async f => {
      read.push(f.name);
      if (f.name === 'bad.html') throw new Error('HTML_FILE_ENCODING');
      if (f.name === 'blank.html') throw new Error('HTML_SOURCE_EMPTY');
      return { markdown: '# café 00123', simplifiedTable: f.name === 'table.html', addedTableHeaders: true };
    },
  });
  assert.deepEqual(read, ['report.HTM', 'bad.html', 'table.html', 'blank.html']);
  assert.deepEqual(rows.map(r => r.error ?? r.output.name),
    ['report.md', 'REPORT (2).md', 'unreadable', 'size', 'table-partial.md', 'empty']);
  assert.match(rows[0].output.advisory, /numbered headers/);
  assert.match(rows[4].output.coverage, /Complex tables/);
  const zip = await require('jszip').loadAsync(await (await local.zipHwpWordBatch(rows, signal)).arrayBuffer());
  assert.equal(await zip.file('report.md').async('string'), '# café 00123');
  assert.equal(await zip.file('REPORT (2).md').async('string'), 'Note 00123');
});

test('aborting a mixed HTML read does not run the next input', async () => {
  const controller = new AbortController();
  let reads = 0;
  await assert.rejects(convertMixedMarkdownBatch([file('a.htm'),file('b.html')], {
    signal: controller.signal,
    async readHtml() { reads++; controller.abort(); return { markdown:'will not return' }; },
  }), {name:'AbortError'});
  assert.equal(reads, 1);
});
