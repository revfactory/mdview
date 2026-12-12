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
const { odtToMarkdown, ODT_MIME } = await import(moduleUrl('odt-to-markdown', s => s.replace('./docx-package', moduleUrl('docx-package'))));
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
const manifest = m('manifest', {},
  m('file-entry', {[uri('manifest') + 'full-path']: '/', [uri('manifest') + 'media-type']: ODT_MIME}),
  m('file-entry', {[uri('manifest') + 'full-path']: 'content.xml'}));

async function run(blocks, local = [], shared = []) {
  const zip = new JSZip();
  zip.file('mimetype', ODT_MIME).file('content.xml', '<content/>')
    .file('styles.xml', '<styles/>').file('META-INF/manifest.xml', '<manifest/>');
  const roots = new Map([
    ['<content/>', o('document-content', o('automatic-styles', ...local), o('body', o('text', ...blocks)))],
    ['<styles/>', o('document-styles', o('styles', ...shared))],
    ['<manifest/>', manifest],
  ]);
  const old = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString(xml) { return {documentElement: roots.get(xml), getElementsByTagNameNS: () => []}; }
  };
  try { return await odtToMarkdown(await zip.generateAsync({type: 'arraybuffer'})); }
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
