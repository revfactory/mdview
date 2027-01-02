import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import { marked } from 'marked';
import ts from 'typescript';
import domino from '@mixmark-io/domino';

const require = createRequire(import.meta.url);
const load = (name, deps = {}, transform = x => x) => {
  const source = transform(readFileSync(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8'));
  const js = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true,
  } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, require: name => deps[name] ?? require(name) });
  return exports;
};
const markdown = load('markdown', {}, s => s.split('// Worker-based async API')[0].replace(/^import .* from '.\/marked-extensions';$/m, ''));
const { htmlToDownloadMarkdown } = load('markdown-download', {
  './markdown': markdown, './portable-editor-table': load('portable-editor-table'),
});
const table = (a = '분기 | 초안', b = '00042', c = '') =>
  '<table data-id="t" style="min-width: 50px;"><colgroup><col style="min-width: 25px;"><col style="min-width: 25px;"></colgroup><tbody>' +
  '<tr data-id="r"><th><p data-id="p">항목</p></th><th><p>코드</p></th></tr>' +
  '<tr><td><p>' + a + '</p></td><td><p>' + b + '</p></td></tr><tr><td><p>' + c + '</p></td><td><p>끝</p></td></tr></tbody></table>';

test('download uses pipe tables for default editor shapes without changing stored source output', () => {
  const html = '<h1>회의록</h1><p>위</p>' + table() + '<p>아래</p>';
  assert.match(markdown.htmlToMarkdown(html), /<table data-id="t"/);
  const result = htmlToDownloadMarkdown(html);
  assert.match(result, /^# 회의록\n\n위\n\n\| 항목 \| 코드 \|\n\| --- \| --- \|/);
  assert.match(result, /\| 분기 &#124; 초안 \| 00042 \|\n\|  \| 끝 \|\n\n아래$/);
  assert.doesNotMatch(result, /<table|data-id/);
  const after = domino.createWindow(marked.parse(result)).document;
  assert.deepEqual(Array.from(after.querySelectorAll('td')).map(x=>x.textContent), ['분기 | 초안','00042','','끝']);
  assert.match(markdown.htmlToMarkdown(html), /<table data-id="t"/);
});

test('keeps literal formatting characters and verifies repeated and mixed tables', () => {
  const text = 'A &amp; B &lt;태그&gt; **장식 아님** `문자` \\slash https://unit.invalid www.unit.invalid';
  const rich = table().replace('<td>', '<td class="kept">');
  const doc = htmlToDownloadMarkdown(table(text, '0') + rich + table('2', '-'));
  const html = marked.parse(doc);
  const after = domino.createWindow(html).document;
  const parsed = Array.from(after.querySelectorAll('table'));
  assert.equal(parsed.length, 3);
  assert.equal(parsed[0].querySelector('td').textContent, 'A & B <태그> **장식 아님** `문자` \\slash https://unit.invalid www.unit.invalid');
  assert.equal(parsed[0].querySelector('td').children.length, 0);
  assert.match(doc, /class="kept"/);
  assert.equal(parsed[2].querySelector('td').textContent,'2');
});

test('falls back without modifying widths, spans, rich cells, headers, spacing or user attributes', () => {
  const cases = [
    table().replace('min-width: 25px;', 'width: 140px;'),
    table().replace('<td>', '<td colspan="2">'),
    table().replace('<th>', '<th style="text-align: center;">'),
    table('<strong>강조</strong>'), table('처음</p><p>다음'), table('중요<br>내용'),
    table('한&nbsp;칸'), table().replace(/<\/?th>/g, x=>x.replace('th','td')),
    table().replace(' data-id="t"',''), table().replace('<tbody>', '<caption>설명</caption><tbody>'),
    table().replace('<tr><td><p>분기 | 초안</p></td><td><p>00042</p></td></tr>',''),
  ];
  for (const old of cases.slice(0,-1)) {
    assert.equal(htmlToDownloadMarkdown(old), markdown.htmlToMarkdown(old), old);
  }
  assert.match(htmlToDownloadMarkdown(cases.at(-1)), /\|  \| 끝 \|/);
});
