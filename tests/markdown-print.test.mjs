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
  vm.runInNewContext(code, { exports, TextEncoder, TextDecoder, require: name => modules[name] });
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


const { readMarkdownPrintFile } = load('markdown-print-file', {
  './markdown-print-input': contract, './text-import-encoding': load('text-import-encoding'),
});
const bytes = data => Uint8Array.from(data).buffer;

test('viewer and print input decode UTF-8 and BOM-marked UTF-16 without changing text or zeros', () => {
  const source = '# 회의록🙂\r\n\r\n| 코드 | 값 |\r\n| --- | --- |\r\n| 00123 | 완료 |';
  const le = Buffer.from(source, 'utf16le');
  const utf8 = Buffer.from(source, 'utf8');
  for (const file of [
    utf8, Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), utf8]),
    Buffer.concat([Buffer.from([0xff, 0xfe]), le]),
    Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(le).swap16()]),
  ]) {
    const result = readMarkdownPrintFile(bytes(file));
    assert.equal(result.text, source);
    assert(flatten(prepareMarkdownPrint(result.text).nodes).includes('00123'));
  }
});

test('viewer and print reject malformed or ambiguous files and cap both source and decoded size', () => {
  for (const hex of ['fffe4b', 'feffd800', '410042', 'fffe000041000000', '0000feff00000041', 'bec8b3e7']) {
    assert.equal(readMarkdownPrintFile(bytes(Buffer.from(hex, 'hex'))).error, 'encoding', hex);
  }
  for (const hex of ['', 'efbbbf', 'fffe2000', 'feff0020']) {
    assert.equal(readMarkdownPrintFile(bytes(Buffer.from(hex, 'hex'))).error, 'empty', hex);
  }
  const max = contract.PRINT_INPUT_MAX;
  assert.equal(readMarkdownPrintFile(bytes(Buffer.alloc(max, 65))).text.length, max);
  assert.equal(readMarkdownPrintFile(bytes(Buffer.alloc(max + 1, 65))).error, 'limit');
  const utf16 = s => bytes(Buffer.concat([Buffer.from([255, 254]), Buffer.from(s, 'utf16le')]));
  assert.equal(readMarkdownPrintFile(utf16('한'.repeat(Math.floor(max / 3)) + 'x')).text.length, Math.floor(max / 3) + 1);
  assert.equal(readMarkdownPrintFile(utf16('한'.repeat(Math.floor(max / 3)) + 'xx')).error, 'limit');
});

test('GFM alignment stays on every table header and body cell without altering values', () => {
  const result = prepareMarkdownPrint([
    '| 코드 | 상태 | 금액 | 메모 |',
    '| :--- | :---: | ---: | --- |',
    '| 00123 | 확인 | 1800 | |',
    '| 00004 | | 2 | 앞뒤 |',
  ].join('\n'));
  assert.equal(result.hasFallback, false);
  const table = result.nodes[0];
  assert.equal(table.tag, 'table');
  const rows = table.children.flatMap(group => group.children);
  const expected = ['left', 'center', 'right', undefined];
  for (const row of rows) assert.equal(JSON.stringify(row.children.map(c => c.align)), JSON.stringify(expected));
  assert.equal(rows[1].children[0].children[0], '00123');
  assert.equal(rows[1].children[3].children.length, 0);
});

const { markdownPreviewHtml } = load('markdown-preview-html');

test('standalone HTML keeps supported formatting, language, Unicode and the complete preview', () => {
  const input = '# 기획 &amp; 회의\n\n3. **첫 줄**\n\n| 코드 | 상태 |\n| --: | :--: |\n| 00123 | 보류 |\n\n```text\n9 < 10 & A\n```\n\n마지막 문장';
  const result = prepareMarkdownPrint(input);
  const html = markdownPreviewHtml(result.nodes, 'ko', buildViewerOutline(result.nodes).entries[0].label);
  assert.match(html, /^<!doctype html>\s*<html lang="ko">/);
  assert.match(html, /<meta charset="utf-8">/);
  assert.match(html, /<title>기획 &amp; 회의<\/title>/);
  assert.match(html, /<h1>기획 &amp; 회의<\/h1>/);
  assert.match(html, /<ol start="3">/);
  assert.match(html, /<strong>첫 줄<\/strong>/);
  assert.match(html, /<td data-align="right">00123<\/td><td data-align="center">보류<\/td>/);
  assert.match(html, /<pre><code>9 &lt; 10 &amp; A<\/code><\/pre>/);
  assert.match(html, /<p>마지막 문장<\/p><\/main>/);
});

test('standalone HTML is self-contained and emits the inert preview rather than source HTML', () => {
  const input = '# Planning\n\n[Notes](https://example.invalid/notes) ![Floor plan](https://example.invalid/img.png)\n\n<section>Memo</section>';
  const result = prepareMarkdownPrint(input);
  const html = markdownPreviewHtml(result.nodes, 'en', 'Plans <draft>');
  assert.match(html, /<html lang="en">/);
  assert.match(html, /Content-Security-Policy[^>]+default-src 'none'/);
  assert.match(html, /<title>Plans &lt;draft&gt;<\/title>/);
  assert.match(html, /<span>Notes<\/span>/);
  assert.match(html, /\[Image: Floor plan\]/);
  assert.match(html, /&lt;section&gt;Memo&lt;\/section&gt;/);
  assert.doesNotMatch(html, /https?:|\b(?:href|src)=|<(?:a|img|script|link|section)\b|url\(/i);
});

test('HTML language is explicit and changes only metadata and generated image labels', () => {
  const result = prepareMarkdownPrint('# 월간 계획\n\n![표지](https://example.invalid/cover.png)\n\n| 코드 | 상태 |\n| --- | --- |\n| 00123 | 완료 |');
  const ko = markdownPreviewHtml(result.nodes, 'ko', '월간 계획');
  const en = markdownPreviewHtml(result.nodes, 'en', '월간 계획');
  assert.match(ko, /<html lang="ko">/);
  assert.match(en, /<html lang="en">/);
  assert.match(ko, /\[이미지: 표지\]/);
  assert.match(en, /\[Image: 표지\]/);
  assert.equal(ko.replace('lang="ko"', 'lang="en"').replace('[이미지: ', '[Image: '), en);
});

test('HTML download names retain the local source stem with safe fallback and length limits', () => {
  const { markdownExportFilename } = load('docx-input');
  assert.equal(markdownExportFilename('회의 요약 00123.MARKDOWN', 'html'), '회의 요약 00123.html');
  assert.equal(markdownExportFilename('Notes.v2.txt', 'html'), 'Notes.v2.html');
  assert.equal(markdownExportFilename('CON.md', 'html'), '_CON.html');
  assert.equal(markdownExportFilename('bad:name.md', 'html'), 'bad_name.html');
  assert.equal(markdownExportFilename('.md', 'html'), 'MDView.html');
  assert.equal(markdownExportFilename(undefined, 'html'), 'MDView.html');
  assert.equal(markdownExportFilename('한'.repeat(80) + '.md', 'html'), '한'.repeat(60) + '.html');
});

test('offers explicit CP949 recovery for unmarked non-UTF-8 Markdown and keeps rejection bounds', () => {
  const korean = bytes(Buffer.concat([Buffer.from('# 00123 '), Buffer.from('bec8b3e7', 'hex')]));
  const first = readMarkdownPrintFile(korean);
  assert.equal(first.error, 'encoding');
  assert.equal(first.canTryLegacy, true);
  assert.equal(readMarkdownPrintFile(korean, 'euc-kr').text, '# 00123 안녕');
  for (const hex of ['fffe4b', 'efbbbfff', '0000feff00000041', 'bec800b3e7', 'bec8b3e71b', 'ff']) {
    assert.equal(readMarkdownPrintFile(bytes(Buffer.from(hex, 'hex')), 'euc-kr').error, 'encoding', hex);
  }
  const max = contract.PRINT_INPUT_MAX;
  const expanded = bytes(Buffer.concat(Array.from({length: Math.floor(max / 3) + 1}, () => Buffer.from('bec8', 'hex'))));
  assert.equal(readMarkdownPrintFile(expanded, 'euc-kr').error, 'limit');
});

test('table previews and standalone HTML preserve exact attribute-free line breaks inside cells', () => {
  const result = prepareMarkdownPrint([
    '| 첫째<br>둘째 | 코드 |',
    '| :---: | --- |',
    '| **A<BR />B<br/>C** | `<br>` &lt;br&gt; \\<br> |',
  ].join('\n'));
  assert.equal(result.hasFallback, false);
  const table = result.nodes[0];
  const head = table.children[0].children[0];
  const data = table.children[1].children[0];
  assert.equal(head.children.length, 2);
  assert.equal(data.children.length, 2);
  assert.equal(head.children[0].align, 'center');
  assert.deepEqual(Array.from(flatten(data.children[0].children)), ['strong', 'A', 'br', 'B', 'br', 'C']);
  const html = markdownPreviewHtml(result.nodes, 'ko');
  assert.match(html, /<th data-align="center">첫째<br>둘째<\/th>/);
  assert.match(html, /<td data-align="center"><strong>A<br>B<br>C<\/strong><\/td>/);
  assert.match(html, /<td><code>&lt;br&gt;<\/code> &lt;br&gt; &lt;br&gt;<\/td>/);
});

test('other HTML, attributes, image labels and out-of-table tags still follow inert fallback', () => {
  const result = prepareMarkdownPrint([
    'Outside A<br>B', '', '<br>', '',
    '| Text |', '| --- |',
    '| A<br class="unknown">B |', '| ![Label<br>Text](https://example.invalid/a.png) |',
    '| A<em>B</em> |',
  ].join('\n'));
  assert.equal(result.hasFallback, true);
  assert(!flatten(result.nodes).includes('br'));
  const html = markdownPreviewHtml(result.nodes, 'en');
  assert.match(html, /Outside A&lt;br&gt;B/);
  assert.match(html, /<p>&lt;br&gt;\s*<\/p>/);
  assert.match(html, /A&lt;br class=&quot;unknown&quot;&gt;B/);
  assert.match(html, /Label&lt;br&gt;Text/);
  assert.match(html, /A&lt;em&gt;B&lt;\/em&gt;/);
  assert.doesNotMatch(html, /https?:|<(?:br|img|em)\b/);
});

test('Hancom reading accepts only explicit inert extractor tables and keeps real spans and row associations', () => {
  const raw = [
    'Overview', '', '<table>', '  <tr><td rowspan="2">Group</td><td colspan="2">Plan</td></tr>',
    '  <tr><td>HWPX &lt;note&gt;</td><td>First<br>Second</td></tr>',
    '  <tr><td>2</td><td>Pledge</td><td>Scanned PDF</td></tr>', '</table>', '', 'Final paragraph.',
  ].join('\n');
  const normal = prepareMarkdownPrint(raw);
  assert.equal(normal.hasFallback, true);
  assert(!flatten(normal.nodes).includes('table'));
  const allowed = prepareMarkdownPrint(raw, true);
  const table = allowed.nodes.find(n => n.tag === 'table');
  const rows = table.children[0].children;
  assert.equal(rows[0].children[0].rowSpan, 2);
  assert.equal(rows[0].children[1].colSpan, 2);
  assert.deepEqual(Array.from(flatten(rows[1].children)), ['td', 'HWPX <note>', 'td', 'First', 'br', 'Second']);
  assert.deepEqual(Array.from(flatten(rows[2].children)), ['td', '2', 'td', 'Pledge', 'td', 'Scanned PDF']);
  assert.equal(allowed.nodes.at(-1).children[0], 'Final paragraph.');
});

test('Hancom reading rejects unsupported table markup, bounds and unresolved spans outright', () => {
  const tpl = body => '<table>\n' + body + '\n</table>\n';
  for (const source of [
    'No tables', tpl('<tr><td colspan="21">Too wide</td></tr>'),
    tpl('<tr><td rowspan="2">Missing row</td></tr>'),
    tpl('<tr><td>1</td><td rowspan="2">2</td></tr>\n<tr><td colspan="2">Overlaps</td></tr>'),
    tpl('<tr><td>1' + '</td></tr>\n'.repeat(502)),
    tpl('<tr><td class="unexpected">Literal</td></tr>'),
    tpl('<tr><td><table><tr><td>Unsupported nested HTML</td></tr></table></td></tr>'),
    '<table class="unknown">\n<tr><td>Not generated</td></tr>\n</table>\n',
  ]) assert.equal(prepareMarkdownPrint(source, true).error, 'invalid', source.slice(0, 120));
  assert.equal(prepareMarkdownPrint(tpl('<tr><td>' + '한'.repeat(90_000) + '</td></tr>'), true).error, 'limit');
});


test('explicit Windows-1252 restores Western Markdown for preview and offline HTML without overriding BOM', () => {
  const raw = bytes(Buffer.concat([Buffer.from('# Caf'), Buffer.from([0xe9]), Buffer.from('\r\n\r\n- 00123 '), Buffer.from([0x80, 0x20, 0x93, 0x41, 0x94])]));
  assert.deepEqual({...readMarkdownPrintFile(raw)}, { error: 'encoding', canTryLegacy: true });
  const chosen = readMarkdownPrintFile(raw, 'windows-1252');
  assert.equal(chosen.text, '# Café\r\n\r\n- 00123 € “A”');
  const rendered = markdownPreviewHtml(prepareMarkdownPrint(chosen.text).nodes, 'en');
  assert.match(rendered, /<h1>Café<\/h1>/);
  assert.match(rendered, /00123 € “A”/u);
  for (const hex of ['fffe4b', 'efbbbfff', '0000feff00000041', 'e900', 'e91b', 'e981']) {
    assert.equal(readMarkdownPrintFile(bytes(Buffer.from(hex, 'hex')), 'windows-1252').error, 'encoding', hex);
  }
  assert.equal(readMarkdownPrintFile(bytes(Buffer.from('# Café')), 'windows-1252').text, '# Café');
  const expanded = bytes(Buffer.alloc(Math.floor(contract.PRINT_INPUT_MAX / 3) + 1, 0x80));
  assert.equal(readMarkdownPrintFile(expanded, 'windows-1252').error, 'limit');
});

test('numbered lists starting above one stay outside GFM tables without a blank separator', () => {
  const source = '| 품목 | 코드 |\n| --- | --- |\n| Café | 00123 |\n3. 초안 검토\n4. 발행 준비\n';
  const result = prepareMarkdownPrint(source);
  assert.deepEqual(Array.from(result.nodes, n => n.tag), ['table', 'ol']);
  const html = markdownPreviewHtml(result.nodes, 'ko');
  assert.match(html, /<td>00123<\/td><\/tr><\/tbody><\/table><\/div><ol start="3"><li><p>초안 검토<\/p><\/li><li><p>발행 준비<\/p><\/li><\/ol>/u);
});

test('copyable preview HTML is a safe body fragment, not a page or raw markup', () => {
  const result = prepareMarkdownPrint([
    '# 회의 · Café', '',
    'Read [Notes](https://example.invalid/notes) and ![Chart](https://example.invalid/chart.png).', '',
    '| Code | Status |', '| --- | --- |', '| 00123 | A & B |', '',
    '`<span>literal</span>`',
  ].join('\n'));
  assert.equal(result.error, undefined);
  const { markdownPreviewHtmlFragment } = load('markdown-preview-html');
  const fragment = markdownPreviewHtmlFragment(result.nodes, 'en');
  assert.match(fragment, /<h1>회의 · Café<\/h1>/);
  assert.match(fragment, /<table>[\s\S]*<td>00123<\/td>[\s\S]*A &amp; B/);
  assert.match(fragment, /\[Image: Chart\]/);
  assert.match(fragment, /<code>&lt;span&gt;literal&lt;\/span&gt;<\/code>/);
  assert.doesNotMatch(fragment, /<!doctype|<(?:html|head|body|main|style|script|img|a)\b|https?:|table-scroll/i);
  const standalone = markdownPreviewHtml(result.nodes, 'en');
  assert.match(standalone, /<!doctype html>/);
  assert.match(standalone, /<div class="table-scroll"><table>/);
});

test('viewer keeps all cells of bounded 21–50-column Markdown tables without widening the print parser', () => {
  const table = (width, count = 1) => {
    const row = make => '| ' + Array.from({ length: width }, (_, i) => make(i + 1)).join(' | ') + ' |';
    return [row(i => 'Column ' + i), row(() => '---'), ...Array.from({length: count}, () =>
      row(i => i === width ? '끝 00050' : i === 1 ? 'café' : '00001'))].join('\n');
  };
  for (const width of [21, 50]) {
    const input = table(width);
    assert.equal(prepareMarkdownPrint(input).error, 'limit');
    const result = prepareMarkdownPrint(input, false, false, true);
    const [head, body] = result.nodes[0].children;
    assert.equal(head.children[0].children.length, width);
    assert.equal(body.children[0].children.length, width);
    assert.equal(body.children[0].children.at(-1).children[0], '끝 00050');
  }
  assert.equal(prepareMarkdownPrint(table(51), false, false, true).error, 'limit');
  assert.equal(prepareMarkdownPrint(table(50, 151), false, false, true).error, 'limit');
});
