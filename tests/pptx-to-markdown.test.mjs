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
const shape = (value, { title = false, hidden = false, placeholder } = {}) => el('p:sp', [
  el('p:nvSpPr', [el('p:cNvPr', [], hidden ? { hidden: '1' } : {}), el('p:nvPr', title || placeholder ? [el('p:ph', [], { type: placeholder ?? 'title' })] : [])]),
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
async function convert(archive, signal, locale, range, read = () => {}, notes = false) {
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
  try { return await pptxToMarkdown(f, signal, locale, range, notes); }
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
    table([['항목','값'], ['A | B', '00123'], [['줄 1','줄 2'], '<img> <br> **text**']], {firstRow:'true'}),
  ])]));
  assert.equal(out.count,1);
  assert.equal(out.tables,1);
  assert.equal(out.skippedTables,0);
  assert.match(out.markdown,/^## 슬라이드 1\n\n\| 항목 \| 값 \|/);
  const html = marked.parse(out.markdown);
  assert.match(html,/<th>항목<\/th>/);
  assert.match(html,/<td>A \| B<\/td>/);
  assert.match(html,/<td>00123<\/td>/);
  assert.match(html,/<td>줄 1<br>줄 2<\/td>/);
  assert.match(html,/<td>&lt;img&gt; &lt;br&gt; \*\*text\*\*<\/td>/);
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
  assert.deepEqual(out.omittedVisualSlides,[1]);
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

test('PowerPoint Markdown download names retain scope and notes under a portable byte budget', async () => {
  const { pptxMarkdownOutputName } = await import(rangeModule);
  const short = '팀 발표.PPTX';
  assert.equal(pptxMarkdownOutputName(short, {}), '팀 발표.md');
  assert.equal(pptxMarkdownOutputName(short, { range: {start:3,end:3} }), '팀 발표-s3.md');
  assert.equal(pptxMarkdownOutputName(short, { range: {start:3,end:7}, notesIncluded:1 }), '팀 발표-s3-7-with-notes.md');
  assert.equal(pptxMarkdownOutputName('CON.발표.pptx', {}), '_CON.발표.md');
  assert.equal(pptxMarkdownOutputName('... .pptx', {}), 'slides.md');
  const name = pptxMarkdownOutputName('가나다'.repeat(27)+'가.PPTX', { selectedSlides:[1,3], notesIncluded:2 });
  assert.match(name, /^[가나다]+-selected-slides-with-notes\.md$/);
  assert.ok(Buffer.byteLength(name) <= 240);
  const emoji = pptxMarkdownOutputName('📊'.repeat(90)+'.pptx', {notesIncluded:1});
  assert.match(emoji, /^(?:📊)+-with-notes\.md$/u);
  assert.ok(Buffer.byteLength(emoji) <= 240);
});

function attachNotes(archive, slideNumber, notesNumber, shapes, { owner = slideNumber, targetMode } = {}) {
  const relationship = (type, target, other = {}) => el('rel:Relationship', [], { Type: ns.r + '/' + type, Target: target, ...other });
  const links = (...items) => el('rel:Relationships', items);
  const notesPath = 'ppt/notesSlides/notesSlide' + notesNumber + '.xml';
  archive['[Content_Types].xml'].children.push(el('t:Override', [], { PartName: '/' + notesPath, ContentType: types + 'notesSlide+xml' }));
  archive['ppt/slides/_rels/slide' + slideNumber + '.xml.rels'] = links(
    relationship('notesSlide', '../notesSlides/notesSlide' + notesNumber + '.xml', targetMode ? { TargetMode:targetMode } : {}));
  archive['ppt/notesSlides/_rels/notesSlide' + notesNumber + '.xml.rels'] = links(relationship('slide', '../slides/slide' + owner + '.xml'));
  archive[notesPath] = el('p:notes', [el('p:cSld', [el('p:spTree', shapes)])]);
}
const noteShape = value => shape(value, {placeholder:'body'});

test('speaker notes are never opened by default; opt-in reads only the visible selected slide through its relationship', async () => {
  const a = parts([slide([shape('Unselected visible')]),slide([shape('Hidden slide')],{show:'0'}),slide([])]);
  attachNotes(a, 1, 8, [noteShape('Unselected note')]);
  attachNotes(a, 2, 4, [noteShape('Hidden note')]);
  attachNotes(a, 3, 9, [
    noteShape('00123 발표자 <img> https://demo.invalid'),
    shape('Ignore footer', {placeholder:'ftr'}),
    shape('Ignore shape'),
    shape('Ignore hidden', {placeholder:'body', hidden:true}),
  ]);
  let read = [];
  const without = await convert(a, undefined, 'en', undefined, p => read.push(p));
  assert.equal(without.notesIncluded, undefined);
  assert.ok(!read.some(p => /_rels\/slide|notesSlides/.test(p)));
  read = [];
  const out = await convert(a, undefined, 'en', {start:2,end:3}, p => read.push(p), true);
  assert.equal(out.hidden,1);
  assert.equal(out.count,1);
  assert.equal(out.notesIncluded,1);
  assert.equal(out.notesSkipped,0);
  assert.match(out.markdown,/^## Slide 3\n\n### Speaker notes\n\n00123 발표자/);
  assert.doesNotMatch(out.markdown,/Ignore|Unselected|Hidden/);
  assert.doesNotMatch(marked.parse(out.markdown),/<a\s|<img/);
  assert.deepEqual(read.filter(p => /_rels\/slide|notesSlides/.test(p)),[
    'ppt/slides/_rels/slide3.xml.rels', 'ppt/notesSlides/_rels/notesSlide9.xml.rels', 'ppt/notesSlides/notesSlide9.xml',
  ]);
});

test('mismatched or external speaker-note relationships keep the valid body and never read the note', async () => {
  const a = parts([slide([shape('보존할 본문')]),slide([shape('두 번째')]),slide([shape('빈 노트')])]);
  attachNotes(a, 1, 5, [noteShape('Wrong owner')], {owner:2});
  attachNotes(a, 2, 7, [noteShape('External note')], {targetMode:'External'});
  attachNotes(a, 3, 2, [noteShape('')]);
  const read = [];
  const out = await convert(a, undefined, 'ko', undefined, p => read.push(p), true);
  assert.equal(out.notesIncluded,0);
  assert.equal(out.notesSkipped,2);
  assert.match(out.markdown,/보존할 본문/);
  assert.doesNotMatch(out.markdown,/Wrong owner|External note|발표자 노트/);
  assert.ok(!read.some(p=>/\/notesSlide[57]\.xml$/.test(p)));
});

test('keeps explicit character bullets and shape-level sublists without inventing bullets for text', async () => {
  const dot = el('a:buChar', [], { char: '•' });
  const no = el('a:buNone');
  const ar = el('a:buAutoNum', [], { type: 'arabicPeriod', startAt: '7' });
  const para = (textValue, level = '0', ...markers) => el('a:p', [
    el('a:pPr', markers, { lvl: level }),
    el('a:r', [el('a:t', [], {}, textValue)]),
  ]);
  const box = shape('replace');
  box.children[1] = el('p:txBody', [
    el('a:lstStyle', [
      el('a:lvl1pPr', [dot]), el('a:lvl2pPr', [dot]),
    ]),
    para('항목 00123'), para('세부 항목 | A', '1'),
    para('항목 00002', '0', dot),
    para('일반 문장', '0', no), para('번호 텍스트', '0', ar),
    para('<img> **그대로**', '3', dot), para('같은 수준', '3', dot),
  ]);
  const out = await convert(parts([slide([box])]), undefined, 'en');
  assert.equal(out.markdown,
    '## Slide 1\n\n- 항목 00123\n  - 세부 항목 &#124; A\n- 항목 00002\n\n일반 문장\n\n번호 텍스트\n\n- &#60;img&#62; &#42;&#42;그대로&#42;&#42;\n- 같은 수준\n');
  const html = marked.parse(out.markdown);
  assert.match(html, /<li>항목 00123<ul>\s*<li>세부 항목 \| A<\/li>/);
  assert.match(html, /<p>일반 문장<\/p>/);
  assert.doesNotMatch(html, /<img|<strong>|<ol>|<pre>/);
});

test('reports visual omissions once per selected visible slide in presentation order, even if the slide has no text', async () => {
  const picture = el('p:pic',[el('p:nvPicPr',[el('p:cNvPr')])]);
  const pictureBackground = el('p:sld', [el('p:cSld', [
    el('p:bg',[el('p:bgPr',[el('a:blipFill')])]), el('p:spTree',[picture,picture]),
  ])]);
  const archive = parts([
    pictureBackground,
    slide([shape('exported')]),
    slide([picture]),
    slide([picture], {show:'false'}),
    slide([picture]),
  ], [2,1,3,0,4]);
  const out = await convert(archive, undefined, 'en', {start:2,end:4});
  assert.deepEqual(out.omittedVisualSlides,[4]);
  assert.equal(out.omittedVisuals,3);
  assert.equal(out.hidden,1);
  assert.equal(out.withoutText,1);
  assert.equal(out.markdown,'## Slide 2\n\nexported\n');
  const textOnly = await convert(archive, undefined, 'en', {start:2,end:2});
  assert.equal(textOnly.omittedVisualSlides,undefined);
});

test('chosen slide numbers can be non-contiguous and only read those parts in source order', async () => {
  const archive = parts([slide([shape('FIRST-PRIVATE')]), slide([shape('SECOND 00123')]),
    slide([shape('THIRD-PRIVATE')]), slide([shape('HIDDEN-PRIVATE')], { show: '0' }), slide([shape('FIFTH')])]);
  const read = [];
  const out = await convert(archive, undefined, 'en', { slides: [5, 2, 4, 2] }, item => read.push(item));
  assert.deepEqual(out.selectedSlides, [2, 4, 5]);
  assert.equal(out.hidden, 1);
  assert.equal(out.markdown, '## Slide 2\n\nSECOND 00123\n\n## Slide 5\n\nFIFTH\n');
  assert.deepEqual(read.filter(p => /^ppt\/slides\//.test(p)), [2, 4, 5].map(n => 'ppt/slides/slide' + n + '.xml'));
  await assert.rejects(convert(archive, undefined, 'en', { slides: [2, 6] }), { message: 'PPTX_RANGE_OUTSIDE' });
  await assert.rejects(convert(archive, undefined, 'en', { slides: [NaN] }), { message: 'PPTX_RANGE_INVALID' });
  const longDeck = parts(Array.from({length: 102}, (_, i) => slide([shape('Page ' + (i + 1))])));
  const longOut = await convert(longDeck, undefined, 'en', { slides: [102, 2] });
  assert.deepEqual(longOut.selectedSlides, [2, 102]);
  assert.match(longOut.markdown, /## Slide 102/);
});

test('slide number lists merge overlaps, keep source order and reject bad or oversized selections', async () => {
  const { parsePptxSlideList } = await import(rangeModule);
  assert.deepEqual(parsePptxSlideList('7, 2, 5 – 7, 2').slides, [2, 5, 6, 7]);
  assert.deepEqual(parsePptxSlideList(' 5 ').slides, [5]);
  assert.equal(parsePptxSlideList('1-100, 25-40').slides.length, 100);
  for (const request of ['', '7-2', '0,5', '1,501', '1-100, 400', '1,', '2e1', '2.5', '2;5', '7,'.repeat(450)]) {
    assert.throws(() => parsePptxSlideList(request), { message: 'PPTX_RANGE_INVALID' }, request);
  }
});

test('preserves PowerPoint line breaks in paragraphs, nested list items and selected notes', async () => {
  const r = value => el('a:r', [el('a:t', [], {}, value)]);
  const p = (...nodes) => el('a:p', nodes);
  const br = el('a:br');
  const dot = el('a:buChar', [], { char: '•' });
  const box = shape('replace');
  box.children[1] = el('p:txBody', [
    p(r('First 00123'), br, r('Plain <img>')),
    p(el('a:pPr', [dot]), r('Parent')),
    p(el('a:pPr', [dot], { lvl: '1' }), r('Child'), br, r('Child continuation')),
    p(r('Next paragraph')),
  ]);
  const notes = noteShape('replace');
  notes.children[1] = el('p:txBody', [p(r('Note first'), br, r('Note second'))]);
  const a = parts([slide([shape('Title\nSubtitle', { title: true }), box,
    table([[['Cell first\nCell second'], 'Value']], {firstRow:'false'}),
  ])]);
  attachNotes(a, 1, 1, [notes]);
  const out = await convert(a, undefined, 'en', undefined, undefined, true);
  const html = marked.parse(out.markdown);
  assert.match(html, /<h2>Slide 1 · Title Subtitle<\/h2>/);
  assert.match(html, /<p>First 00123<br>Plain &lt;img&gt;<\/p>/);
  assert.match(html, /<li>Parent<ul>\s*<li>Child<br>Child continuation<\/li>/);
  assert.match(html, /<p>Next paragraph<\/p>/);
  assert.match(html, /<td>Cell first<br>Cell second<\/td>/);
  assert.match(html, /<p>Note first<br>Note second<\/p>/);
  assert.doesNotMatch(html, /<img/);
  assert.doesNotMatch((await convert(a)).markdown, /Note first/);
});

const autoNumPara = (value, {startAt, level, type = 'arabicPeriod', nextLine, extra = []} = {}) =>
  el('a:p', [
    el('a:pPr', [el('a:buAutoNum', [], {type, ...(startAt === undefined ? {} : {startAt})}), ...extra], level === undefined ? {} : {lvl: level}),
    ...text(value).children,
    ...(nextLine ? [el('a:br'), ...text(nextLine).children] : []),
  ]);
const numberBox = (paragraphs, {placeholder, style} = {}) => {
  const result = shape('', {placeholder});
  result.children[1] = el('p:txBody', [...(style ? [style] : []), ...paragraphs]);
  return result;
};
test('preserves explicit simple decimal PowerPoint lists and keeps adjacent text boxes separate', async () => {
  const data = parts([slide([
    numberBox([autoNumPara('단계 00123', {startAt:'9', nextLine:'확인'}), autoNumPara('다음 단계')]),
    numberBox([autoNumPara('별도 단계'), autoNumPara('다시 확인', {level:'0'})]),
    numberBox([autoNumPara('세 번째 시작', {startAt:'4'}), autoNumPara('끝')]),
  ])]);
  const {markdown} = await convert(data, undefined, 'en');
  assert.equal(markdown, '## Slide 1\n\n9. 단계 00123\\\n   확인\n10. 다음 단계\n\n1) 별도 단계\n2) 다시 확인\n\n4. 세 번째 시작\n5. 끝\n');
  const lists = marked.lexer(markdown).filter(entry => entry.type === 'list');
  assert.deepEqual(lists.map(list => [list.start, list.items.length]), [[9,2], [1,2], [4,2]]);
  assert.match(marked.parse(markdown), /단계 00123<br>확인/);
});

test('preserves text without inventing numbers for mixed, inherited, restarted or nested PowerPoint lists', async () => {
  const ordinary = autoNumPara('보존');
  const data = parts([slide([
    numberBox([autoNumPara('중첩', {level:'1'}), ordinary]),
    numberBox([autoNumPara('로마 숫자', {type:'romanUcPeriod'}), ordinary]),
    numberBox([autoNumPara('알 수 없는 시작', {startAt:'32768'}), ordinary]),
    numberBox([autoNumPara('첫째', {startAt:'3'}), autoNumPara('중간 재시작', {startAt:'1'})]),
    numberBox([autoNumPara('모호한 마커', {extra:[el('a:buNone')]}), ordinary]),
    numberBox([autoNumPara('자리 표시자'), ordinary], {placeholder:'body'}),
    numberBox([autoNumPara('상속 스타일'), ordinary], {style:el('a:lstStyle', [el('a:lvl1pPr', [el('a:buAutoNum', [], {type:'arabicPeriod', startAt:'5'})])])}),
    numberBox([autoNumPara('시작'), text('일반 문장')]),
  ])]);
  const {markdown} = await convert(data);
  assert.doesNotMatch(markdown, /^\d+[.)] /m);
  for (const line of ['중첩','로마 숫자','알 수 없는 시작','중간 재시작','모호한 마커','자리 표시자','상속 스타일','일반 문장']) assert.ok(markdown.includes(line));
});

test('flattens a verified merged table once, maintaining positions without reading covered cells', async () => {
  const merged = table([
    ['항목 | A', 'COVERED_1', '00123'],
    ['COVERED_2', 'COVERED_3', '결과'],
    ['다음', '빈칸 전', ''],
  ], {firstRow: '1', attrs: {
    '0,0': {gridSpan: '2',rowSpan: '2'},
    '0,1': {rowSpan: '2',hMerge: '1'},
    '1,0': {gridSpan: '2',vMerge: 'true'},
    '1,1': {hMerge: 'true',vMerge: '1'},
  }});
  for (const [locale, header] of [['ko', '열'], ['en', 'Column']]) {
    const out = await convert(parts([slide([merged])]), undefined, locale);
    assert.equal(out.tables, 1);
    assert.equal(out.flattenedTables, 1);
    assert.equal(out.skippedTables, 0);
    const grid = marked.lexer(out.markdown).find(node => node.type === 'table');
    assert.deepEqual(grid.header.map(c => c.text), [1,2,3].map(n => header + ' ' + n));
    assert.deepEqual(grid.rows.map(row => row.map(c => c.text)),
      [['항목 &#124; A', '', '00123'], ['', '', '결과'], ['다음', '빈칸 전', '']]);
    assert.doesNotMatch(out.markdown, /COVERED_/);
  }
});

test('skips inconsistent merged geometry without exposing orphan and overlap cell text', async () => {
  const examples = [
    { '0,0': {gridSpan: '2'} },
    { '0,0': {gridSpan: '2'}, '0,1': {vMerge: '1'} },
    { '0,0': {gridSpan: '3'}, '0,1': {hMerge: '1'} },
    { '0,0': {gridSpan: '2'}, '0,1': {hMerge: '1', rowSpan: '2'} },
    { '0,0': {rowSpan: '2'}, '0,1': {rowSpan: '0'}, '1,0': {vMerge: '1'} },
    { '0,0': {rowSpan: '2'}, '1,0': {vMerge: '1',gridSpan: '2'} },
    { '0,0': {hMerge: 'unexpected'} },
    { '0,1': {rowSpan: '2'}, '1,0': {gridSpan: '2'}, '1,1': {hMerge: '1',vMerge: '1'} },
  ];
  for (const attrs of examples) {
    const bad = table([['BAD1', 'BAD2'], ['BAD3', 'BAD4']], {attrs});
    const result = await convert(parts([slide([shape('Keep'), bad])]));
    assert.equal(result.tables, 0);
    assert.equal(result.skippedTables, 1);
    assert.equal(result.markdown, '## 슬라이드 1\n\nKeep\n');
  }
});

test('preserves right-parenthesis decimal numbering without merging independent boxes', async () => {
  const paren = (value, options = {}) => autoNumPara(value, {type:'arabicParenR', ...options});
  const deck = parts([slide([
    numberBox([paren('단계 00123', {startAt:'12', nextLine:'계속'}), paren('둘째')]),
    numberBox([paren('Independent', {startAt:'5'}), paren('Next')]),
    numberBox([autoNumPara('Period', {startAt:'8'}), autoNumPara('Final')]),
    numberBox([paren('혼합 시작', {startAt:'3'}), autoNumPara('혼합 끝')]),
  ])]);
  for (const locale of ['ko', 'en']) {
    const {markdown} = await convert(deck, undefined, locale);
    assert.match(markdown, /12\) 단계 00123\\\n {4}계속\n13\) 둘째/);
    const lists = marked.lexer(markdown).filter(entry => entry.type === 'list');
    assert.deepEqual(lists.map(list => [list.start, list.items.length]), [[12,2], [5,2], [8,2]]);
    assert.match(markdown, /\n혼합 시작\n\n혼합 끝\n/);
  }
});
