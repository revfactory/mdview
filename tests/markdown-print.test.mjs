import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
import vm from 'node:vm';
import { Marked } from 'marked';

function load(name, modules = {}) {
  const source = readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8');
  const code = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const exports = {};
  vm.runInNewContext(code, { exports, TextEncoder, require: name => modules[name] });
  return exports;
}
const contract = load('markdown-print-input');
const { prepareMarkdownPrint } = load('markdown-print', { marked: { Marked }, './markdown-print-input': contract });
const flatten = (nodes) => nodes.flatMap(n => typeof n === 'string' ? [n] : [n.tag, ...flatten(n.children)]);

test('preserves headings, inline formatting, list structure, code, and GFM table cells', () => {
  const input = '# 한글 &amp; A\n\n3. **굴림**\n4. _항목_\n\n> 인용\n\n| 번호 | 합계 |\n| --- | --- |\n| 00123 | 48 |\n\n```text\nA\tB\n```';
  const result = prepareMarkdownPrint(input);
  assert.equal(result.hasFallback, false);
  assert.equal(result.nodes.find(x => x.tag === 'ol')?.start, 3);
  const text = flatten(result.nodes);
  for (const expected of ['h1', '한글 & A', 'strong', '굴림', 'em', 'blockquote', 'table', 'thead', '00123', '48', 'pre', 'A\tB'])
    assert(text.includes(expected), expected);
});
test('raw HTML, image and links are neutral text and produce no tag attributes from user input', () => {
  const result = prepareMarkdownPrint('# 안전한 문서\n\n![설명](https://example.invalid/image.png) [참고](https://example.invalid/page)\n\n<section>메모</section>\n\n&lt;공개&gt;');
  assert.equal(result.hasFallback, true);
  const flat = flatten(result.nodes);
  for (const expected of ['imagePlaceholder', '설명', '참고', '<section>메모</section>', '<공개>']) assert(flat.some(v => v.trim() === expected), expected);
  const json = JSON.stringify(result.nodes);
  assert(!json.includes('example.invalid'));
  assert(!json.includes('"href":'));
  assert(!json.includes('"src":'));
});
test('image placeholders retain only alt text and defer the locale label to the view', () => {
  const result = prepareMarkdownPrint('![Alt &amp; text](https://example.invalid/a.png) ![](https://example.invalid/b.png)');
  const items = result.nodes[0].children.filter(n => n.tag === 'imagePlaceholder');
  assert.equal(JSON.stringify(items), '[{"tag":"imagePlaceholder","children":["Alt & text"]},{"tag":"imagePlaceholder","children":[]}]');
});
test('rejects empty, oversized UTF-8 and too-wide tables rather than clipping output', () => {
  assert.equal(prepareMarkdownPrint('\uFEFF  \n').error, 'empty');
  assert.equal(prepareMarkdownPrint('한'.repeat(90_000)).error, 'limit');
  const row = content => '|' + Array.from({ length: 21 }, () => content).join('|') + '|';
  assert.equal(prepareMarkdownPrint([row('열'), row('---'), row('값')].join('\n')).error, 'limit');
});
test('leaves long ordinary documents complete, including the final paragraph', () => {
  const body = Array.from({ length: 500 }, (_, i) => `문단 ${i} 마지막 내용`).join('\n\n');
  const result = prepareMarkdownPrint(body);
  assert.equal(result.nodes.length, 500);
  assert.equal(flatten(result.nodes).at(-1), '문단 499 마지막 내용');
});

test('explicit tagged wrapper removal formats headings and tables without reinterpreting nested code', () => {
  const { docxMarkdownFence } = load('docx-input');
  const body = '# Planning\n\n| Code | Qty |\n| --- | --- |\n| 00123 | 5 |\n\n' + '```text\nOne literal line\n```\n';
  const input = '````MaRkDoWn\n' + body + '````\n';
  const inner = docxMarkdownFence(input);
  assert.equal(inner, body);
  const formatted = flatten(prepareMarkdownPrint(inner).nodes);
  assert(formatted.includes('h1') && formatted.includes('table') && formatted.includes('00123'));
  assert(formatted.includes('pre') && formatted.includes('One literal line'));
  const literal = flatten(prepareMarkdownPrint(input).nodes);
  assert(!literal.includes('h1') && !literal.includes('table'));
  assert(literal.some(x => typeof x === 'string' && x.includes('# Planning') && x.includes('| 00123 | 5 |')));
  for (const notWhole of [input + 'More', input.replace('MaRkDoWn', 'text'), input.replace('MaRkDoWn', '')]) {
    assert.equal(docxMarkdownFence(notWhole), undefined);
  }
});

const { buildViewerOutline, VIEWER_OUTLINE_MAX } = load('markdown-viewer-outline');

test('viewer outline follows preview order, including inline and duplicate headings, without putting text in IDs', () => {
  const parsed = prepareMarkdownPrint('# **Planning**\n\n> ## Nested \x60code\x60\n\n## Planning\n\n\x60\x60\x60md\n# Fake heading\n\x60\x60\x60');
  const { entries, ids, limited } = buildViewerOutline(parsed.nodes);
  assert.equal(JSON.stringify(entries), JSON.stringify([
    { id: 'md-view-heading-1', label: 'Planning', level: 1 },
    { id: 'md-view-heading-2', label: 'Nested code', level: 2 },
    { id: 'md-view-heading-3', label: 'Planning', level: 2 },
  ]));
  assert.equal(ids.get(parsed.nodes[2]), 'md-view-heading-3');
  assert.equal(limited, false);
});

test('viewer outline caps navigation rather than truncating the document preview', () => {
  const parsed = prepareMarkdownPrint(Array.from({ length: VIEWER_OUTLINE_MAX + 1 }, (_, i) =>
    '### ' + (i === 0 ? '😀'.repeat(140) : 'Section ' + (i + 1))).join('\n\n'));
  const { entries, ids, limited } = buildViewerOutline(parsed.nodes);
  assert.equal(limited, true);
  assert.equal(entries.length, VIEWER_OUTLINE_MAX);
  assert.equal(ids.has(parsed.nodes.at(-1)), false);
  assert.equal(parsed.nodes.at(-1).children[0], 'Section 81');
  assert.match(entries[0].label, /^(?:😀)+…$/u);
});
