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
  const labels = ['공식 문서', 'http', 'https://example.com/visible', 'caption', 'relative', 'email', 'credentials', 'bad', 'unsafe'];
  assert.deepEqual(markdownToPlainText(md), { text: labels.join('\n\n') + '\n', hasFallback: true });
  assert.deepEqual(markdownToPlainText(md, true), {
    text: ['공식 문서 (https://example.com/path?a=1&b=2)', 'http (http://example.com/a)', ...labels.slice(2)].join('\n\n') + '\n',
    hasFallback: true,
  });
});

test('repeated web references cannot expand output without a bound', () => {
  const target = 'https://example.com/' + 'x'.repeat(1950);
  const source = ('[doc][ref] ').repeat(220) + '\n\n[ref]: ' + target;
  assert.ok(markdownToPlainText(source).text);
  assert.deepEqual(markdownToPlainText(source, true), {error:'limit'});
});

test('list items keep quote paragraph breaks and tab-separated nested tables, including empty final cells', () => {
  const source = [
    '- Summary', '',
    '  > 첫 문단', '  >', '  > Second paragraph', '',
    '  | Code | Note |', '  | --- | --- |', '  | 0007 | |', '',
    '- Next',
  ].join('\n');
  assert.deepEqual(markdownToPlainText(source), {
    text: '- Summary\n  첫 문단\n\n  Second paragraph\n  Code\tNote\n  0007\t\n- Next\n',
    hasFallback: false,
  });
});

test('wide GFM tables retain every column through 50 cells, including an empty final cell', async () => {
  const { prepareMarkdownPrint } = await import(parser);
  const makeTable = width => {
    const headers = Array.from({ length: width }, (_, i) => 'Field ' + (i + 1));
    const cells = Array.from({ length: width }, (_, i) => i === width - 1 ? '' : String(i + 1).padStart(5, '0'));
    const row = values => '| ' + values.join(' | ') + ' |';
    return { source: [row(headers), row(headers.map(() => '---')), row(cells)].join('\n'), headers, cells };
  };
  for (const width of [20, 21, 50]) {
    const { source, headers, cells } = makeTable(width);
    assert.deepEqual(markdownToPlainText(source), {
      text: headers.join('\t') + '\n' + cells.join('\t') + '\n',
      hasFallback: false,
    }, `plain text with ${width} columns`);
    if (width > 20) assert.deepEqual(prepareMarkdownPrint(source), { error: 'limit' });
  }
  assert.deepEqual(markdownToPlainText(makeTable(51).source), { error: 'limit' });
  const { source } = makeTable(50);
  const [header, divider, row] = source.split('\n');
  assert.deepEqual(markdownToPlainText([header, divider, ...Array(501).fill(row)].join('\n')), { error: 'limit' });
});

const {docxBodyWithoutFrontMatter, docxMarkdownFence} = await import(moduleUrl('docx-input'));
test('TXT can omit leading properties while keeping tabular body values and later thematic breaks', () => {
  const body = '# 보고\n\n| Code | Empty |\n| --- | --- |\n| 00123 | |\n\n---\n\n후속';
  const source = '---\nowner: test-only\ntags: [draft]\n---\n' + body;
  assert.equal(docxBodyWithoutFrontMatter(source), body);
  assert.match(markdownToPlainText(source).text, /owner: test-only/);
  const expected = '보고\n\nCode\tEmpty\n00123\t\n\n후속\n';
  assert.equal(markdownToPlainText(docxBodyWithoutFrontMatter(source)).text, expected);
  const fence = '\x60\x60\x60markdown\n' + source + '\n\x60\x60\x60';
  assert.equal(docxBodyWithoutFrontMatter(fence), undefined);
  assert.equal(markdownToPlainText(docxBodyWithoutFrontMatter(docxMarkdownFence(fence))).text, expected);
});

test('a regular separator or an unclosed header is never offered as removable properties', () => {
  for (const source of ['---\n\n# Heading\n\nBody', '---\nkey: value\n\n# Body', '# Heading\n\n---\nkey: value\n---']) {
    assert.equal(docxBodyWithoutFrontMatter(source), undefined);
  }
});
