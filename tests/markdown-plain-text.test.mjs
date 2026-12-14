import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

function moduleUrl(name, modules) {
  let source = readFileSync(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8');
  for (const [old, replacement] of Object.entries(modules ?? {})) source = source.replaceAll("'" + old + "'", JSON.stringify(replacement));
  const {outputText} = ts.transpileModule(source, {compilerOptions: {module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}});
  return 'data:text/javascript;base64,' + Buffer.from(outputText).toString('base64');
}
const input = moduleUrl('markdown-print-input');
const parser = moduleUrl('markdown-print', {'marked':import.meta.resolve('marked'),'./markdown-print-input':input});
const {markdownToPlainText} = await import(moduleUrl('markdown-plain-text', {'./markdown-print':parser,'./markdown-print-input':input}));

test('plain text keeps headings, nested lists, code, ordered numbering and tab-delimited empty cells', () => {
  const md = '# 보고\n\n**중요** &amp; `00123`\n\n3. Item\n   - [x] 완료\n4. Next\n\n| ID | 상태 | 끝 |\n| --- | --- | --- |\n| 00123 | red\\|blue | |\n\n```js\n  keep();\n```';
  const result = markdownToPlainText(md);
  assert.deepEqual(result, {text:'보고\n\n중요 & 00123\n\n3. Item\n  - ☑ 완료\n4. Next\n\nID\t상태\t끝\n00123\tred|blue\t\n\n  keep();\n',hasFallback:false});
});
test('plain text strips destinations, keeps image alternatives and leaves literal HTML inert', () => {
  const result = markdownToPlainText('[label](https://example.com/a) ![caption](https://example.com/img.png)\n\n<b>literal</b>');
  assert.equal(result.hasFallback,true);
  assert.match(result.text,/^label caption\n\n<b>literal<\/b>/);
  assert.doesNotMatch(result.text,/https:/);
});
test('empty, controls and byte limit stop without a result', () => {
  assert.deepEqual(markdownToPlainText('---'),{error:'empty'});
  assert.deepEqual(markdownToPlainText('a\0b'),{error:'invalid'});
  assert.deepEqual(markdownToPlainText('한'.repeat(90000)),{error:'limit'});
});

test('default keeps the body of a labeled Markdown fence literal, including formatting markers', () => {
  const inner = '# 보고\n\n**중요**\n\n| ID | 값 |\n| --- | --- |\n| 00123 | 4 |\n\n```js\nx**2\n```';
  const fenced = '````markdown\n' + inner + '\n````';
  assert.deepEqual(markdownToPlainText(fenced), {text:inner+'\n',hasFallback:false});
  assert.deepEqual(markdownToPlainText(inner), {text:'보고\n\n중요\n\nID\t값\n00123\t4\n\nx**2\n',hasFallback:false});
});


test('web addresses are opt-in, retain source queries without duplicating visible URLs, and stay plain text', () => {
  const md = [
    '[공식 문서][docs]', '[http](http://example.com/a)', '<https://example.com/visible>',
    '![caption](https://example.com/image.png)', '[relative](../private)', '[email](mailto:someone@example.com)',
    '[credentials](https://user:password@example.com/page)', '[bad](https:///ambiguous)',
    '[unsafe](javascript:alert)', '\n[docs]: https://example.com/path?a=1&amp;b=2',
  ].join('\n\n');
  const before = markdownToPlainText(md);
  assert.ok(before.text);
  const withLinks = markdownToPlainText(md, true);
  assert.ok(withLinks.text.includes('공식 문서 (https://example.com/path?a=1&b=2)'));
  assert.ok(withLinks.text.includes('http (http://example.com/a)'));
  assert.equal(withLinks.text.split('https://example.com/visible').length - 1, 1);
  assert.doesNotMatch(withLinks.text, /image\.png|\.\.\/private|mailto:|user:password|ambiguous|javascript:/);
  assert.ok(!before.text.includes('https://example.com/path'));
});

test('repeated web references cannot expand output without a bound', () => {
  const target = 'https://example.com/' + 'x'.repeat(1950);
  const source = ('[doc][ref] ').repeat(220) + '\n\n[ref]: ' + target;
  assert.ok(markdownToPlainText(source).text);
  assert.deepEqual(markdownToPlainText(source, true), {error:'limit'});
});
