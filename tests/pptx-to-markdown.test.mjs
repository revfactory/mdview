import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { marked } from 'marked';
import ts from 'typescript';

const base = 'http://schemas.openxmlformats.org';
const ns = {
  p: base + '/presentationml/2006/main', a: base + '/drawingml/2006/main',
  r: base + '/officeDocument/2006/relationships',
  rel: base + '/package/2006/relationships', t: base + '/package/2006/content-types',
};
const types = 'application/vnd.openxmlformats-officedocument.presentationml.';
const el = (key, children = [], attrs = {}, textContent = '') => {
  const [prefix, localName] = key.split(':');
  return {
    localName, children, textContent, namespaceURI: ns[prefix],
    getAttribute: k => Object.hasOwn(attrs, k) ? attrs[k] : null,
    hasAttribute: k => Object.hasOwn(attrs, k),
    getAttributeNS: (uri, k) => uri === ns.r ? attrs['r:' + k] ?? null : null,
    getElementsByTagNameNS: (uri, name) => children.flatMap(c => [
      ...((uri === '*' || uri === c.namespaceURI) && c.localName === name ? [c] : []), ...c.getElementsByTagNameNS(uri, name),
    ]),
  };
};
const text = s => el('a:p', [el('a:r', [el('a:t', [], {}, s)])]);
const shape = (value, { title = false, hidden = false } = {}) => el('p:sp', [
  el('p:nvSpPr', [el('p:cNvPr', [], hidden ? { hidden: '1' } : {}), el('p:nvPr', title ? [el('p:ph', [], { type: 'title' })] : [])]),
  el('p:txBody', [text(value)]),
]);
const table = (values, { firstRow, gridWidth = values[0].length, attrs = {}, hidden = false, uri = 'http://schemas.openxmlformats.org/drawingml/2006/table' } = {}) => el('p:graphicFrame', [
  el('p:nvGraphicFramePr', [el('p:cNvPr', [], hidden ? { hidden: 'true' } : {})]),
  el('a:graphic', [el('a:graphicData', [
    el('a:tbl', [
      el('a:tblPr', [], firstRow === undefined ? {} : { firstRow }),
      el('a:tblGrid', Array.from({length:gridWidth}, () => el('a:gridCol'))),
      ...values.map((row, y) => el('a:tr', row.map((value, x) => el('a:tc', [
        el('a:txBody', (Array.isArray(value) ? value : [value]).map(text)),
      ], attrs[y + ',' + x] ?? {})))),
    ]),
  ], { uri })]),
]);
const slide = (list, attr = {}) => el('p:sld', [el('p:cSld', [el('p:spTree', list)])], attr);
function parts(slides, order = slides.map((_, i) => i)) {
  return {
    '[Content_Types].xml': el('t:Types', [
      el('t:Override', [], { PartName: '/ppt/presentation.xml', ContentType: types + 'presentation.main+xml' }),
      ...slides.map((_, i) => el('t:Override', [], { PartName: '/ppt/slides/slide' + (i+1) + '.xml', ContentType: types + 'slide+xml' })),
    ]),
    '_rels/.rels': el('rel:Relationships', [el('rel:Relationship', [], { Type: ns.r + '/officeDocument', Target: 'ppt/presentation.xml' })]),
    'ppt/_rels/presentation.xml.rels': el('rel:Relationships', slides.map((_, i) => el('rel:Relationship', [], {
      Id: 'rId' + (i+1), Type: ns.r + '/slide', Target: 'slides/slide' + (i+1) + '.xml',
    }))),
    'ppt/presentation.xml': el('p:presentation', [el('p:sldIdLst', order.map(i => el('p:sldId', [], { 'r:id': 'rId' + (i+1) })))]),
    ...Object.fromEntries(slides.map((s, i) => ['ppt/slides/slide' + (i+1) + '.xml', s])),
  };
}

let partsByPath = {};
const src = readFileSync(new URL('../src/lib/pptx-to-markdown.ts', import.meta.url), 'utf8').replace(
  "import { DOCX_MAX_BYTES, openBoundedOfficeArchive } from './docx-package';",
  'const DOCX_MAX_BYTES = 16 * 1024 * 1024; const openBoundedOfficeArchive = (...args) => globalThis.__testPptxArchive(...args);',
);
const rangeSource = readFileSync(new URL('../src/lib/pptx-slide-range.ts', import.meta.url), 'utf8');
const moduleUrl = content => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(content, {
  compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},
}).outputText).toString('base64');
const rangeModule = moduleUrl(rangeSource);
const { pptxToMarkdown } = await import(moduleUrl(src.replace("'./pptx-slide-range'", JSON.stringify(rangeModule))));
const f = new File(['stub'], 'synthetic.pptx');
async function convert(archive, signal, locale, range, read = () => {}) {
  partsByPath = archive;
  globalThis.__testPptxArchive = (_, allow) => ({
    hasPart: item => Object.hasOwn(partsByPath, item),
    readXml: async (item, _, abort) => {
      abort?.throwIfAborted();
      assert.ok(allow(item) && partsByPath[item], item);
      read(item);
      return item;
    },
  });
  const oldParser = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString(key) { return { documentElement:partsByPath[key], doctype:null, getElementsByTagNameNS:()=>[] }; }
  };
  try { return await pptxToMarkdown(f, signal, locale, range); }
  finally { globalThis.DOMParser=oldParser; delete globalThis.__testPptxArchive; }
}

test('reads original presentation order, keeping source numbering while hiding slides and shapes', async () => {
  const archive = parts([
    slide([shape('첫째', { title: true }), shape('00123'), shape('PRIVATE_SHAPE', { hidden:true })]),
    slide([shape('PRIVATE_SLIDE')], { show: '0' }),
    slide([]),
    slide([shape('다른 제목', { title:true }), shape('나중 본문')]),
  ], [3,1,2,0]);
  const out = await convert(archive);
  assert.deepEqual(out, {markdown:'## 슬라이드 1 · 다른 제목\n\n나중 본문\n\n## 슬라이드 4 · 첫째\n\n00123\n',count:2,hidden:1,withoutText:1,tables:0,skippedTables:0});
});

test('exported shapes cannot turn text into raw HTML, links, math or images', async () => {
  const out = await convert(parts([slide([shape('https://demo.invalid ![alt](http://demo.invalid) <img src=x> $x$', { title:true }), shape('1) plain\n---\n  **text**')])]));
  const h = marked.parse(out.markdown);
  assert.match(h, /^<h2>/); assert.doesNotMatch(h, /<a\s|<img\s|<ol>|<hr>|<strong>/);
  assert.match(out.markdown, /&#36;x&#36;/);
});

test('rejects external slide relationships, macros, empty decks, and cancellation without output', async () => {
  const external = parts([slide([shape('보존')])]);
  external['ppt/_rels/presentation.xml.rels'] = el('rel:Relationships', [
    el('rel:Relationship', [], { Id:'rId1', Type:ns.r+'/slide', TargetMode:'External', Target:'https://example.invalid/slide.xml' }),
  ]);
  await assert.rejects(convert(external), {message:'PPTX_INVALID'});
  await assert.rejects(convert({...parts([slide([])]),'ppt/vbaproject.bin':true}), {message:'PPTX_TYPE'});
  await assert.rejects(convert(parts([slide([])])), {message:'PPTX_EMPTY'});
  await assert.rejects(convert(parts([slide([])]),AbortSignal.abort()), {name:'AbortError'});
  await assert.rejects(convert(parts(Array.from({length:101},()=>slide([])))), {message:'PPTX_RANGE_REQUIRED'});
});

test('preserves DrawingML row/column order, literals and leading zeros, without requiring a text box', async () => {
  const out = await convert(parts([slide([
    table([['항목','값'], ['A | B', '00123'], [['줄 1','줄 2'], '<img> **text**']], {firstRow:'true'}),
  ])]));
  assert.equal(out.count,1);
  assert.equal(out.tables,1);
  assert.equal(out.skippedTables,0);
  assert.match(out.markdown,/^## 슬라이드 1\n\n\| 항목 \| 값 \|/);
  const html = marked.parse(out.markdown);
  assert.match(html,/<th>항목<\/th>/);
  assert.match(html,/<td>A \| B<\/td>/);
  assert.match(html,/<td>00123<\/td>/);
  assert.match(html,/<td>줄 1 줄 2<\/td>/);
  assert.doesNotMatch(html,/<img|<strong>/);
});

test('adds neutral header only when needed and preserves blank cells and the original first row', async () => {
  const implicit = table([['00123',''], ['','끝']]);
  const single = table([['한 줄']], {firstRow:'1'});
  const emptyHeader = table([['',''],['내용','값']], {firstRow:'1'});
  const out = await convert(parts([slide([implicit, single, emptyHeader])]));
  assert.equal(out.tables,3);
  assert.match(out.markdown,/\| 열 1 \| 열 2 \|\n\| --- \| --- \|\n\| 00123 \|  \|\n\|  \| 끝 \|/);
  assert.match(out.markdown,/\| 열 1 \|\n\| --- \|\n\| 한 줄 \|/);
  assert.match(out.markdown,/\| --- \| --- \|\n\|  \|  \|\n\| 내용 \| 값 \|/);
});

test('skips merged, ragged, oversized, empty and misplaced tables without mixing cells or exposing hidden content', async () => {
  const out = await convert(parts([slide([
    shape('유지'),
    table([['MERGED'] ], {attrs:{'0,0':{gridSpan:'2'}}}),
    table([['CONTINUED'] ], {attrs:{'0,0':{vMerge:'1'}}}),
    table([['RAGGED']], {gridWidth:2}),
    table([Array.from({length:21}, () => 'LARGE')]),
    table([['']]),
    table([['PRIVATE_FRAME']], {hidden:true}),
    table([['WRONG_URI']], {uri:'https://example.invalid/not-a-table'}),
    table([['이 표는 보임']], {attrs:{'0,0':{hMerge:'false',rowSpan:'1'}}}),
  ]),slide([table([['PRIVATE_SLIDE']])],{show:'false'})]));
  assert.equal(out.tables,1);
  assert.equal(out.skippedTables,6);
  assert.equal(out.hidden,1);
  assert.match(out.markdown,/유지[\s\S]*이 표는 보임/);
  assert.doesNotMatch(out.markdown,/MERGED|CONTINUED|RAGGED|LARGE|PRIVATE|WRONG_URI/);
  await assert.rejects(convert(parts([slide([table([['X']], {attrs:{'0,0':{hMerge:'true'}}})])])), {message:'PPTX_TABLES_UNSUPPORTED'});
});

test('counts unsupported visible slide visuals without reading image payloads or counting hidden items', async()=>{
  const picture = hidden=>el('p:pic',[el('p:nvPicPr',[el('p:cNvPr',[],{hidden})])]);
  const graphics = el('p:graphicFrame',[el('p:nvGraphicFramePr',[el('p:cNvPr')]),
    el('a:graphic',[el('a:graphicData',[],{uri:'https://example.invalid/chart'})])]);
  const out = await convert(parts([
    slide([shape('읽히는 제목',{title:true}), picture('0'), picture('1'), graphics]),
    slide([picture('0')],{show:'0'}),
  ]));
  assert.equal(out.omittedVisuals,2);
  assert.equal(out.hidden,1);
  assert.match(out.markdown,/읽히는 제목/);
  assert.doesNotMatch(out.markdown,/example\.invalid|picture/);
});

test('English localizes generated headings without translating slide text or cell data', async () => {
  const out = await convert(parts([
    slide([shape('원래 제목', {title:true}), table([['00123', ''], ['', '끝']])]),
    slide([shape('HIDDEN')], {show:'0'}),
    slide([shape('Next')]),
  ]), undefined, 'en');
  assert.equal(out.hidden, 1);
  assert.match(out.markdown, /^## Slide 1 · 원래 제목\n\n\| Column 1 \| Column 2 \|/);
  assert.match(out.markdown, /\| 00123 \|  \|\n\|  \| 끝 \|/);
  assert.match(out.markdown, /## Slide 3\n\nNext/);
  assert.doesNotMatch(out.markdown, /HIDDEN|슬라이드|열 1/);
});

test('selects only the requested original slides in a long deck and keeps hidden exclusions local to that range', async () => {
  const slides = Array.from({ length: 121 }, (_, i) => slide([shape('Content ' + (i + 1))], i === 100 ? { show: '0' } : {}));
  const archive = parts(slides);
  const read = [];
  await assert.rejects(convert(archive), { message: 'PPTX_RANGE_REQUIRED' });
  const result = await convert(archive, undefined, 'en', { start: 100, end: 102 }, name => read.push(name));
  assert.deepEqual(read.filter(n => n.startsWith('ppt/slides/')), [100,101,102].map(n => 'ppt/slides/slide' + n + '.xml'));
  assert.deepEqual(result.range, { start: 100, end: 102 });
  assert.equal(result.hidden, 1);
  assert.deepEqual(result.markdown.split('\n').filter(x => x.startsWith('## ')), ['## Slide 100', '## Slide 102']);
  assert.doesNotMatch(result.markdown, /Content 99|Content 101|Content 103/);
  await assert.rejects(convert(archive, undefined, 'en', { start: 1, end: 101 }), { message: 'PPTX_RANGE_INVALID' });
  await assert.rejects(convert(archive, undefined, 'en', { start: 119, end: 123 }), { message: 'PPTX_RANGE_OUTSIDE' });
  await assert.rejects(convert(parts(Array.from({length:501}, () => slide([shape('x')]))), undefined, 'en', { start: 1, end: 1 }), { message: 'PPTX_LIMIT' });
});

test('validates typed range bounds and makes an empty last slide select only one', async () => {
  const { parsePptxRange } = await import(rangeModule);
  assert.deepEqual(parsePptxRange(' 102 ', ''), {start:102,end:102});
  assert.deepEqual(parsePptxRange('401', '500'), {start:401,end:500});
  for (const [a,b] of [['',''], ['0','2'], ['1.2','3'], ['2','1'], ['400','500'], ['501','501']])
    assert.throws(() => parsePptxRange(a,b), {message:'PPTX_RANGE_INVALID'});
});
