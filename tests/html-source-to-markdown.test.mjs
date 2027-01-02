import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { marked } from 'marked';
import domino from '@mixmark-io/domino';
import ts from 'typescript';

const options = { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } };
const moduleURL = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, options).outputText).toString('base64');
const decoder = moduleURL(readFileSync(new URL('../src/lib/text-import-encoding.ts', import.meta.url), 'utf8'));
const fileModuleUrl = moduleURL(readFileSync(new URL('../src/lib/html-source-file.ts', import.meta.url), 'utf8').replace('./text-import-encoding', decoder));
const { HTML_SOURCE_MAX_BYTES } = await import(fileModuleUrl);
const body = readFileSync(new URL('../src/lib/html-source-to-markdown.ts', import.meta.url), 'utf8')
  .replace("'turndown'", JSON.stringify(import.meta.resolve('turndown')))
  .replace("'./html-source-file'", JSON.stringify(fileModuleUrl));
const compiled = ts.transpileModule(body, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { htmlSourceToMarkdown: convert } = await import('data:text/javascript;base64,' + Buffer.from(compiled).toString('base64'));
const doc = () => domino.createDocument('');
test('keeps readable formatting without keeping original targets, form values or images', () => {
  const d = doc();
  const baseline = d.documentElement.outerHTML;
  const { markdown } = convert('<title>Page title</title><main><h1>회의록</h1><p>Hi <strong>팀</strong> <a href="https://example.invalid/resource">reference</a> &lt;tag&gt;.</p><ol start="4"><li>첫째</li><li>둘째</li></ol><div hidden>Hidden navigation</div><img src="https://example.invalid/image" alt="photo"><form><textarea>Not content</textarea></form><p><del>draft</del></p></main>', d);
  assert.match(markdown, /# 회의록\n\nHi \*\*팀\*\* reference &lt;tag&gt;\./);
  assert.match(markdown, /4\. +첫째\n5\. +둘째/);
  assert.match(markdown, /~~draft~~/);
  assert.doesNotMatch(markdown, /example\.invalid|Not content|photo|Hidden navigation|Page title/);
  assert.equal(d.documentElement.outerHTML, baseline);
});
test('keeps simple table cells and inserts a new header instead of taking the first row', () => {
  const { markdown, addedTableHeaders, simplifiedTable } = convert('<table><caption>보고서</caption><tr><td>00123</td><td>A | B</td></tr><tr><td></td><td>완료</td></tr></table>', doc());
  assert.equal(addedTableHeaders, true);
  assert.equal(simplifiedTable, false);
  const t = marked.lexer(markdown).find(x => x.type === 'table');
  assert.deepEqual(t.rows.map(r=>r.map(c=>c.text)), [['00123','A | B'],['','완료']]);
  assert.match(markdown, /^보고서/);
});
test('keeps complex tables as text and rejects input with no text or outside resource bounds', () => {
  const { markdown, simplifiedTable } = convert('<table><tr><td colspan="2">Total</td></tr><tr><td>한글</td><td>42</td></tr></table>', doc());
  assert.equal(simplifiedTable,true);
  assert.match(markdown, /Total\n\n한글 \| 42/);
  assert.throws(() => convert('<img src="https://example.invalid/a">', doc()), /HTML_SOURCE_EMPTY/);
  assert.throws(() => convert('가'.repeat(HTML_SOURCE_MAX_BYTES / 2), doc()), /HTML_SOURCE_LIMIT/);
  assert.throws(() => convert('<div>'.repeat(60) + 'deep' + '</div>'.repeat(60), doc()), /HTML_SOURCE_LIMIT/);
});

test('ordered HTML lists retain explicit resets and descending numbers as visible labels', () => {
  const source = '<ol reversed><li>Third</li><li value="7"><strong>Jump</strong><ul><li>detail</li></ul></li><li>After jump</li></ol>' +
    '<ol start="8"><li>Eight</li><li value="12">Twelve</li><li>Thirteen</li></ol>' +
    '<ol start="-2"><li>Negative</li><li>Next</li></ol><ol start="4"><li value="4">Ordinary</li></ol>';
  const { markdown, keptListNumbers } = convert(source, doc());
  assert.equal(keptListNumbers, true);
  const rendered = marked.parse(markdown);
  for (const label of ['3. Third','7. <strong>Jump</strong>','6. After jump','8. Eight','12. Twelve','13. Thirteen','-2. Negative','-1. Next']) {
    assert.ok(rendered.includes(label), label + '\n' + rendered);
  }
  assert.match(rendered, /<ul>\s*<li>detail<\/li>/);
  assert.match(rendered, /<ol start="4">\s*<li>Ordinary<\/li>/);
  assert.doesNotMatch(markdown, /data-mdview|reversed|value="/);
});

test('label fallback keeps paragraph and empty-item boundaries without interpreting attributes as markup', () => {
  const { markdown } = convert('<ol reversed start="5"><li><p>paragraph</p><p>more</p></li><li></li>' +
    '<li value="invalid"><a href="https://example.invalid/file">label</a></li></ol>', doc());
  const rendered = marked.parse(markdown);
  assert.match(rendered, /5\. paragraph/);
  assert.match(rendered, /more/);
  assert.match(rendered, /4\./);
  assert.match(rendered, /3\. label/);
  assert.doesNotMatch(markdown, /invalid|https:|data-mdview/);
});

test('keeps a rectangular HTML table when each cell wraps its text in one paragraph', () => {
  const source = '<table><caption>안건 café</caption><thead><tr><th><p>번호</p></th><th><p>Notes</p></th></tr></thead>' +
    '<tbody><tr><td>\n <p>00123</p> \n</td><td><p><strong>A | B</strong> 완료</p></td></tr>' +
    '<tr><td></td><td><p></p></td></tr></tbody></table>';
  const { markdown, simplifiedTable, addedTableHeaders } = convert(source, doc());
  assert.equal(simplifiedTable, false);
  assert.equal(addedTableHeaders, false);
  const table = marked.lexer(markdown).find(x => x.type === 'table');
  assert.deepEqual(table.header.map(c => c.text), ['번호', 'Notes']);
  assert.deepEqual(table.rows.map(row => row.map(c => c.text)), [['00123', 'A | B 완료'], ['', '']]);
  assert.match(markdown, /^안건 café/);
});

test('still reports flattening for multiple blocks, mixed text, explicit line breaks, and nested tables', () => {
  for (const cell of [
    '<p>First</p><p>Second</p>', 'First<p>Second</p>', '<p>First<br>Second</p>',
    '<p>First</p><table><tr><td>Second</td></tr></table>',
    'First<ul><li>Second</li></ul>',
  ]) {
    const r = convert('<table><tr><td>' + cell + '</td><td>00123</td></tr></table>', doc());
    assert.equal(r.simplifiedTable, true, cell);
    assert.match(r.markdown, /First Second 00123/, cell);
    assert.equal(marked.lexer(r.markdown).some(x => x.type === 'table'), false);
  }
});
