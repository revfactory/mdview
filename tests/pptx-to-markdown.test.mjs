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
const js = ts.transpileModule(src, {compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const { pptxToMarkdown } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const f = new File(['stub'], 'synthetic.pptx');
async function convert(archive, signal) {
  partsByPath = archive;
  globalThis.__testPptxArchive = (_, allow) => ({
    hasPart: item => Object.hasOwn(partsByPath, item),
    readXml: async (item, _, abort) => {
      abort?.throwIfAborted();
      assert.ok(allow(item) && partsByPath[item], item);
      return item;
    },
  });
  const oldParser = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString(key) { return { documentElement:partsByPath[key], doctype:null, getElementsByTagNameNS:()=>[] }; }
  };
  try { return await pptxToMarkdown(f, signal); }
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
  assert.deepEqual(out, {markdown:'## 슬라이드 1 · 다른 제목\n\n나중 본문\n\n## 슬라이드 4 · 첫째\n\n00123\n',count:2,hidden:1,withoutText:1,skippedTables:0});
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
  await assert.rejects(convert(parts(Array.from({length:101},()=>slide([])))), {message:'PPTX_LIMIT'});
});
