import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import { marked } from 'marked';
import ts from 'typescript';

function load(name) {
  const source = readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports });
  return exports;
}
const { taggedTablePlan, matchTaggedTables } = load('pdf-tagged-tables');
const { pdfPagesToMarkdownResult } = load('pdf-to-markdown');

const node = (role, children, fields = {}) => ({ role, children, ...fields });
const content = id => ({ type: 'content', id });
const cell = (kind, ...ids) => node(kind, [node('P', ids.map(id => node('Span', [content(id)])))]);
const header = () => node('TR', [cell('TH', 'm0'), cell('TH', 'm1')]);
const row = () => node('TR', [cell('TD', 'm2', 'm3'), cell('TD', 'm4')]);
const tree = (rows = [header(), row()]) => node('Root', [node('Document', [node('Table', rows)])]);
const text = (str, x = 0, y = 100) => ({ str, x, y, width: str.length * 4, fontSize: 10, hasEOL: false });
const tagged = (id, ...items) => [{ type: 'beginMarkedContentProps', id }, ...items, { type: 'endMarkedContent' }];
const source = () => [
  text('before', 0, 140),
  ...tagged('m0', text('이름')), ...tagged('m1', text('상태', 70)),
  ...tagged('m2', text('신규', 0, 80), text(' ', 8, 80)),
  ...tagged('m3', text('사용자', 8, 80)),
  ...tagged('m4', text(String.raw`C:\|완료 & <10`, 70, 80)),
  text('after', 0, 60),
];

test('renders only an explicit rectangular table at its original location', () => {
  const plan = taggedTablePlan(tree([node('THead', [header()]), node('TBody', [row()])]));
  const page = matchTaggedTables(plan, source());
  assert.equal(page.tables.length, 1);
  const result = pdfPagesToMarkdownResult([page, { items: [] }]);
  assert.equal(result.noTextPageCount, 1);
  assert.deepEqual(Array.from(result.firstNoTextPages), [2]);
  assert.match(result.markdown, /^before\n\n\| 이름 \| 상태 \|\n\| --- \| --- \|\n\| 신규 사용자 \| C:/);
  assert.match(result.markdown, /\n\nafter$/);
  const html = marked.parse(result.markdown).replaceAll('&#124;', '|');
  assert.ok(html.includes(String.raw`<td>C:\|완료 &amp; &lt;10</td>`));
  assert.equal(html.match(/<td>/g).length, 2);
});
test('nonsimple, duplicated or missing table tags require the unchanged text path', () => {
  assert.equal(taggedTablePlan(null), undefined);
  assert.equal(taggedTablePlan(tree([header(), node('TR', [cell('TD', 'm2')])])), undefined);
  assert.equal(taggedTablePlan(tree([header(), node('TR', [node('TD', [content('m2')], { colSpan: 2 }), cell('TD', 'm4')])])), undefined);
  assert.equal(taggedTablePlan(tree([header(), node('TR', [node('TD', [tree()]), cell('TD', 'm4')])])), undefined);
  assert.equal(taggedTablePlan(node('Root', [tree(), node('P', [content('m2')])])), undefined);
  assert.equal(taggedTablePlan(tree([node('TR', [cell('TD', 'm0'), cell('TD', 'm1')]), row()])), undefined);
});
test('out-of-order, missing, duplicate or interleaved visible text cannot be consumed', () => {
  const plan = taggedTablePlan(tree());
  const [first, ...rest] = source();
  const contaminated = [...rest];
  contaminated.splice(3, 0, text('unrelated'));
  assert.equal(matchTaggedTables(plan, [first, ...contaminated]), undefined);
  assert.equal(matchTaggedTables(plan, [...rest, ...tagged('m0', text('again'))]), undefined);
  assert.equal(matchTaggedTables(plan, rest.filter(x => x.str !== '사용자')), undefined);
  assert.equal(matchTaggedTables(plan, [...tagged('m4', text('wrong order')), ...rest.slice(0, -4)]), undefined);
  assert.equal(matchTaggedTables(plan, [{ type: 'endMarkedContent' }, ...rest]), undefined);
});
