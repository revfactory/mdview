import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import JSZip from 'jszip';
import { marked } from 'marked';
import ts from 'typescript';

function moduleUrl(name, map = s => s) {
  const source = map(readFileSync(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8'));
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
}
const { odtToMarkdown, convertOdtFile, ODT_MIME } = await import(moduleUrl('odt-to-markdown', s => s.replace('./docx-package', moduleUrl('docx-package'))));
const uri = ns => 'urn:oasis:names:tc:opendocument:xmlns:' + ns + ':1.0';
const literal = value => ({ nodeType: 3, nodeValue: value });
function element(ns, localName, attrs = {}, ...childNodes) {
  const children = childNodes.filter(n => n.nodeType === 1);
  return {
    nodeType: 1, namespaceURI: uri(ns), localName, children, childNodes,
    getAttributeNS(namespace, key) { return attrs[namespace + key] ?? null; },
    getElementsByTagNameNS(namespace, key) {
      return children.flatMap(c => [
        ...(c.namespaceURI === namespace && c.localName === key ? [c] : []),
        ...c.getElementsByTagNameNS(namespace, key),
      ]);
    },
  };
}
const o = (name, ...children) => element('office', name, {}, ...children);
const t = (name, attrs, ...children) => element('text', name, attrs, ...children);
const m = (name, attrs, ...children) => element('manifest', name, attrs, ...children);
const p = (...children) => t('p', {}, ...children.map(c => typeof c === 'string' ? literal(c) : c));
const item = (...children) => t('list-item', {}, ...children);
const list = (name, ...children) => t('list', {[uri('text') + 'style-name']: name}, ...children);
const style = (name, kind) => t('list-style', {[uri('style') + 'name']: name},
  t('list-level-style-' + kind, {[uri('text') + 'level']: '1', [uri('text') + 'bullet-char']: '•'}));
const makeManifest = (mime, encrypted) => m('manifest', {},
  m('file-entry', {[uri('manifest') + 'full-path']: '/', [uri('manifest') + 'media-type']: mime}),
  m('file-entry', {[uri('manifest') + 'full-path']: 'content.xml'}, ...(encrypted ? [m('encryption-data', {})] : [])));

async function run(blocks, local = [], shared = [], { mime = ODT_MIME, rootMime = mime, encrypted = false, name } = {}) {
  const zip = new JSZip();
  zip.file('mimetype', mime).file('content.xml', '<content/>')
    .file('styles.xml', '<styles/>').file('META-INF/manifest.xml', '<manifest/>');
  const roots = new Map([
    ['<content/>', o('document-content', o('automatic-styles', ...local), o('body', o('text', ...blocks)))],
    ['<styles/>', o('document-styles', o('styles', ...shared))],
    ['<manifest/>', makeManifest(rootMime, encrypted)],
  ]);
  const old = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString(xml) { return {documentElement: roots.get(xml), getElementsByTagNameNS: () => []}; }
  };
  try {
    const buffer = await zip.generateAsync({type: 'arraybuffer'});
    return await (name ? convertOdtFile(new File([buffer], name)) : odtToMarkdown(buffer));
  }
  finally { globalThis.DOMParser = old; }
}

test('ODT simple bullets use a real Markdown list and indent breaks without activating input markup', async () => {
  const {markdown, warnings} = await run([list('bullets',
    item(p('첫째 [x]', t('line-break', {}), '이어지는 줄 | <img>')),
    item(p('둘째 001')), item(p('   '))), p('이후 본문')], [], [style('bullets', 'bullet')]);
  assert.deepEqual(warnings, []);
  assert.equal(markdown, '- 첫째 &#91;x&#93;  \n  이어지는 줄 &#124; &#60;img&#62;\n- 둘째 001\n\n이후 본문\n');
  const html = marked.parse(markdown, {gfm: true});
  assert.equal((html.match(/<li>/g) ?? []).length, 2);
  assert.match(html, /<br>/);
  assert.doesNotMatch(html, /<img|type="checkbox"/);
});

test('ODT ambiguous styles, nested, continued and numbered lists retain text without invented markers', async () => {
  const {markdown, warnings} = await run([
    list('conflict', item(p('conflict'))),
    list('numerals', item(p('number'))),
    list('missing', item(p('unknown'))),
    t('list', {[uri('text') + 'style-name']: 'bullets', [uri('text') + 'continue-list']: 'prior'}, item(p('continued'))),
    list('bullets', item(p('parent'), list('bullets', item(p('child'))))),
    list('bullets', item(p('first paragraph'), p('second paragraph'))),
    list('bullets', item(p('visible')), item(t('p', {[uri('text') + 'display']: 'none'}, literal('SECRET')))),
  ], [style('conflict', 'bullet'), style('numerals', 'number'), style('bullets', 'bullet')],
  [style('conflict', 'number'), style('bullets', 'bullet')]);
  assert.deepEqual(warnings, ['list', 'hidden']);
  assert.equal(markdown, 'conflict\n\nnumber\n\nunknown\n\ncontinued\n\nparent\n\nchild\n\nfirst paragraph\n\nsecond paragraph\n\n- visible\n');
});

const decimal = (name, attrs = {}) => t('list-style', {[uri('style') + 'name']: name},
  t('list-level-style-number', {
    [uri('text') + 'level']: '1', [uri('style') + 'num-format']: '1',
    [uri('style') + 'num-suffix']: '.', ...attrs,
  }));

test('ODT preserves simple decimal list order, continuation indentation, and adjacent restarts', async () => {
  const entries = Array.from({length: 9}, (_, i) => item(p('항목 ' + (i + 1))));
  entries.push(item(p('코드 00123 [x]', t('line-break', {}), '설명 | 줄')));
  const { markdown, warnings } = await run([
    list('steps', ...entries), list('steps', item(p('다른 절차'))), p('본문'),
  ], [decimal('steps')], [decimal('steps', {[uri('text') + 'start-value']: '1'})]);
  assert.deepEqual(warnings, []);
  assert.match(markdown, /^1\. 항목 1/m);
  assert.match(markdown, /10\. 코드 00123 &#91;x&#93;  \n {4}설명 &#124; 줄/);
  assert.match(markdown, /\n\n1\) 다른 절차\n\n본문\n$/);
  const html = marked.parse(markdown, {gfm: true});
  assert.equal((html.match(/<ol>/g) ?? []).length, 2);
  assert.equal((html.match(/<li>/g) ?? []).length, 11);
  assert.match(html, /<br>/);
});

test('ODT retains explicit first numbers for bounded standalone decimal lists', async () => {
  const tx = key => uri('text') + key;
  const { markdown, warnings } = await run([
    p('먼저 설명'),
    list('start', item(p('일곱 번째')), item(p('여덟 번째', t('line-break', {}), '설명'))),
    list('start', t('list-item', {[tx('start-value')]: '12'}, p('열두 번째')), item(p('열세 번째'))),
  ], [decimal('start', {[tx('start-value')]: '7'})]);
  assert.deepEqual(warnings, []);
  assert.equal(markdown, '먼저 설명\n\n7. 일곱 번째\n8. 여덟 번째  \n   설명\n\n12) 열두 번째\n13) 열세 번째\n');
  const html = marked.parse(markdown, {gfm: true});
  assert.match(html, /<ol start="7">/);
  assert.match(html, /<ol start="12">/);
  assert.equal((html.match(/<li>/g) ?? []).length, 4);
});

test('ODT numbering with restarts inside a list, continuations, nondecimal labels or empty items stays plain', async () => {
  const tx = key => uri('text') + key;
  const st = key => uri('style') + key;
  const { markdown, warnings } = await run([
    t('list', {[tx('style-name')]: 'steps', [tx('continue-numbering')]: 'true'}, item(p('이어지는 번호'))),
    list('steps', item(p('재시작 앞')), t('list-item', {[tx('start-value')]: '5'}, p('개별 시작값'))),
    list('steps', item(p('빈 줄 앞')), item(p(' ')), item(p('빈 줄 뒤'))),
    list('steps', item(p('보이는 항목')), item(t('p', {[tx('display')]: 'none'}, literal('숨김')))),
    list('steps', item(p('부모'), list('steps', item(p('자식'))))),
    list('roman', item(p('로마 숫자'))),
    list('overflow', item(p('상한 첫 항목')), item(p('상한 다음 항목'))),
    list('ambiguous', item(p('서로 다른 시작값'))),
    list('prefix', item(p('접두사'))),
    list('conflict', item(p('다른 정의'))),
  ], [decimal('steps'), decimal('roman', {[st('num-format')]: 'I'}), decimal('overflow', {[tx('start-value')]: '999999999'}),
    decimal('ambiguous', {[tx('start-value')]: '7'}),
    decimal('prefix', {[st('num-prefix')]: 'Step '}), decimal('conflict')],
    [style('conflict', 'bullet'), decimal('ambiguous', {[tx('start-value')]: '8'})]);
  assert.deepEqual(warnings.sort(), ['hidden', 'list']);
  assert.equal(markdown, '이어지는 번호\n\n재시작 앞\n\n개별 시작값\n\n빈 줄 앞\n\n빈 줄 뒤\n\n보이는 항목\n\n부모\n\n자식\n\n로마 숫자\n\n상한 첫 항목\n\n상한 다음 항목\n\n서로 다른 시작값\n\n접두사\n\n다른 정의\n');
});


test('ODT diagnoses a matching Writer/Web subtype without converting it or accepting conflicting declarations', async () => {
  const mime = ODT_MIME + '-web';
  await assert.rejects(run([p('not converted')], [], [], { mime }), { message: 'ODT_WRITER_WEB' });
  await assert.rejects(run([p('not converted')], [], [], { mime, rootMime: ODT_MIME }), { message: 'ODT_INVALID' });
  await assert.rejects(run([p('not converted')], [], [], { rootMime: mime }), { message: 'ODT_INVALID' });
  await assert.rejects(run([p('not converted')], [], [], { mime, encrypted: true }), { message: 'ODT_ENCRYPTED' });
  await assert.rejects(run([p('not converted')], [], [], { mime: ODT_MIME + '-template' }), { message: 'ODT_INVALID' });
});

test('a native .oth filename enables diagnosis only, never Markdown conversion', async () => {
  const mime = ODT_MIME + '-web', name = 'example.OTH';
  await assert.rejects(run([p('not converted')], [], [], { name, mime }), { message: 'ODT_WRITER_WEB' });
  await assert.rejects(run([p('not converted')], [], [], { name }), { message: 'ODT_INVALID' });
  await assert.rejects(run([p('not converted')], [], [], { name, mime, rootMime: ODT_MIME }), { message: 'ODT_INVALID' });
  await assert.rejects(run([p('not converted')], [], [], { name, mime, encrypted: true }), { message: 'ODT_ENCRYPTED' });
  await assert.rejects(run([p('not converted')], [], [], { name: 'another.ott', mime }), { message: 'ODT_TYPE' });
  assert.equal((await run([p('ordinary Writer')], [], [], { name: 'regular.odt' })).markdown, 'ordinary Writer\n');
});
