import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import JSZip from 'jszip';
import ts from 'typescript';

const limits = ts.transpileModule(readFileSync(new URL('../src/lib/markdown-xlsx-limits.ts', import.meta.url), 'utf8'),
  { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const limitsUrl = 'data:text/javascript;base64,' + Buffer.from(limits).toString('base64');
const source = readFileSync(new URL('../src/lib/markdown-table-to-xlsx.ts', import.meta.url), 'utf8')
  .replace("'jszip'", JSON.stringify(import.meta.resolve('jszip')))
  .replace("'marked'", JSON.stringify(import.meta.resolve('marked')))
  .replaceAll("'./markdown-xlsx-limits'", JSON.stringify(limitsUrl));
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { parseMarkdownTable, markdownTableToXlsx, markdownTablesToXlsx, markdownPreviewSheetToXlsx, recoverMarkdownTableFence, canFillMarkdownTableTrailingCells } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

test('finds one GFM table in a UTF-8 Markdown document and reads display text', () => {
  const input = [
    '\ufeff# 보고서', '', '| **항목** | 코드 | 담당 |', '| ---- | :---: | ---: |',
    '| A\\|B &amp; C | 00123 | [민호](https://example.org) |',
    '| ![미리보기](sample.png) | &#x1f603; | &#38;#124; |', '', '다음 설명',
  ].join('\r\n');
  assert.deepEqual(parseMarkdownTable(input), [['항목', '코드', '담당'], ['A|B & C', '00123', '민호'], ['미리보기', '😃', '&#124;']]);
  assert.deepEqual(parseMarkdownTable('| 제목 |\n| --- |\n| 행 |'), [['제목'], ['행']]);
});

test('reports malformed, overflowing, and competing tables rather than dropping rows or columns', () => {
  const valid = 'A | B\n--- | ---\nx | y';
  const assertCode = (input, code) => assert.throws(() => parseMarkdownTable(input), { code });
  assertCode('', 'empty');
  assertCode('~~~md\n' + valid + '\n~~~', 'table');
  assertCode(valid + '\n\n' + valid, 'multiple');
  assertCode(valid + '\nx | y | z', 'width');
  assertCode(valid + '\n| x |', 'width');
  assertCode(valid + '\nnot a table row', 'width');
  assertCode(valid + '\n' + 'x | y\n'.repeat(500), 'rowCount');
  assertCode(valid + '\n' + 'x'.repeat(32768) + ' | y', 'limit');
  assertCode(valid + '\n' + '한'.repeat(90000), 'inputSize');
  assertCode(valid + '\n\u0000 | foo', 'characters');
  assertCode(valid + '\n&#xD800; | foo', 'characters');
});

test('writes a standard XLSX with text cells only and correctly escapes XML', async () => {
  const { bytes, rows, columns } = await markdownTableToXlsx('코드 | 표현 | 텍스트\n--- | --- | ---\n00123 | =2+2 | &lt;표&gt; `_x0041_`');
  assert.equal(columns, 3);
  assert.deepEqual(rows[1], ['00123', '=2+2', '<표> _x0041_']);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const xml = await zip.file('xl/worksheets/sheet1.xml').async('string');
  assert.match(xml, /<dimension ref="A1:C2"\/>/);
  assert.match(xml, /<c r="A2" t="inlineStr"><is><t xml:space="preserve">00123<\/t>/);
  assert.match(xml, /<c r="B2" t="inlineStr"><is><t xml:space="preserve">=2\+2<\/t>/);
  assert.match(xml, /&lt;표&gt; _x005F_x0041_/);
  assert.doesNotMatch(xml, /<f[\s>]|hyperlink|externalLink/);
  const structure = await zip.file('xl/_rels/workbook.xml.rels').async('string');
  assert.match(structure, /Target="worksheets\/sheet1\.xml"/);
});

test('packs top-level Markdown tables in source order, one independent worksheet each', async () => {
  const first = '| 코드 | 내용 |\n| --- | --- |\n| 00123 | A\\|B &amp; C |';
  const second = '| 동작 | 이름 | 빈칸 |\n| --- | --- | --- |\n| =2+2 | 민호 |  |';
  const fenced = '\x60\x60\x60md\n' + first + '\n\x60\x60\x60';
  const quoted = first.split('\n').map(line => '> ' + line).join('\n');
  const md = ['# 실적 보고서', first, fenced, quoted, '## 다음 부분', second].join('\n\n');
  const { bytes, sheets } = await markdownTablesToXlsx(md);
  assert.deepEqual(sheets, [
    { name: '표 1', rows: [['코드', '내용'], ['00123', 'A|B & C']], columns: 2 },
    { name: '표 2', rows: [['동작', '이름', '빈칸'], ['=2+2', '민호', '']], columns: 3 },
  ]);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  assert.equal(Object.keys(zip.files).filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).length, 2);
  const workbook = await zip.file('xl/workbook.xml').async('string');
  const rels = await zip.file('xl/_rels/workbook.xml.rels').async('string');
  const types = await zip.file('[Content_Types].xml').async('string');
  for (const i of [1, 2]) {
    assert.ok(workbook.includes('<sheet name="표 ' + i + '" sheetId="' + i + '" r:id="rId' + i + '"/>'));
    assert.match(rels, new RegExp('Id="rId' + i + '"[^>]+Target="worksheets/sheet' + i + '\\.xml"'));
    assert.ok(types.includes('PartName="/xl/worksheets/sheet' + i + '.xml"'));
  }
  const xml = await zip.file('xl/worksheets/sheet2.xml').async('string');
  assert.match(xml, /<dimension ref="A1:C2"\/>/);
  assert.match(xml, /r="A2" t="inlineStr"><is><t xml:space="preserve">=2\+2<\/t>/);
  assert.match(xml, /r="C2" t="inlineStr"><is><t xml:space="preserve"><\/t>/);
  assert.doesNotMatch(xml, /<f[\s>]|hyperlink|externalLink/);
});

test('the new entry point preserves the original workbook parts for one table', async () => {
  const input = '| 코드 |\n| --- |\n| 00123 |';
  const existing = await markdownTableToXlsx(input);
  const next = await markdownTablesToXlsx(input);
  assert.deepEqual(next.sheets, [{ name: 'Markdown', rows: existing.rows, columns: existing.columns }]);
  const [a, b] = await Promise.all([JSZip.loadAsync(existing.bytes), JSZip.loadAsync(next.bytes)]);
  assert.deepEqual(Object.keys(b.files), Object.keys(a.files));
  for (const name of Object.keys(a.files)) {
    if (!a.files[name].dir) assert.equal(await b.file(name).async('string'), await a.file(name).async('string'));
  }
});

test('a malformed later table fails the whole export and workbook limits remain bounded', async () => {
  const small = '| 코드 | 값 |\n| --- | --- |\n| 001 | 둘 |';
  const many = n => Array(n).fill(small).join('\n\n');
  await assert.rejects(markdownTablesToXlsx(small + '\n\n' + small + '\n| 한 칸만 |'), {code: 'width', tableIndex: 2});
  await assert.rejects(markdownTablesToXlsx(many(13)), {code: 'tableCount'});
  assert.equal((await markdownTablesToXlsx(many(12))).sheets.length, 12);
  const row = '| ' + Array(50).fill('x').join(' | ') + ' |';
  const delim = '| ' + Array(50).fill('---').join(' | ') + ' |';
  const big = n => [row, delim, ...Array(n).fill(row)].join('\n');
  const max = big(499) + '\n\n' + big(499);
  assert.equal((await markdownTablesToXlsx(max)).sheets.length, 2);
  await assert.rejects(markdownTablesToXlsx(big(500) + '\n\n' + big(499)), {code: 'cellCount'});
});

test('English workbook names change without coercing cell data or affecting Korean defaults', async () => {
  const input = '| Code | Expression |\n| --- | --- |\n| 00123 | =2+2 |\n\n| Date |\n| --- |\n| 12/04 |';
  const english = await markdownTablesToXlsx(input, 'en');
  const korean = await markdownTablesToXlsx(input);
  assert.deepEqual(english.sheets.map(s => s.name), ['Table 1', 'Table 2']);
  assert.deepEqual(korean.sheets.map(s => s.name), ['표 1', '표 2']);
  assert.deepEqual(english.sheets.map(s => s.rows), korean.sheets.map(s => s.rows));
  const zip = await JSZip.loadAsync(english.bytes, { checkCRC32: true });
  const book = await zip.file('xl/workbook.xml').async('string');
  assert.match(book, /name="Table 1"[\s\S]*name="Table 2"/);
  const first = await zip.file('xl/worksheets/sheet1.xml').async('string');
  assert.match(first, /t="inlineStr"[^>]*><is><t xml:space="preserve">00123/);
  assert.match(first, /t="inlineStr"[^>]*><is><t xml:space="preserve">=2\+2/);
  assert.doesNotMatch(first, /<f[> ]/);
});

test('offers recovery for one explicit Markdown fence without silently converting it', async () => {
  const qt = String.fromCharCode(96);
  const table = '| Code | Date |\n| --- | --- |\n| 00123 | 12/04 |';
  const inner = '# Notes\n\n' + table + '\n\n' + qt.repeat(3) + 'text\n' + table + '\n' + qt.repeat(3);
  const wrapped = '\uFEFF\r\n' + qt.repeat(4) + 'Markdown\r\n' + inner.replaceAll('\n', '\r\n') + '\r\n' + qt.repeat(5) + '\r\n';
  await assert.rejects(markdownTablesToXlsx(wrapped, 'en'), { code: 'table' });
  assert.equal(recoverMarkdownTableFence(wrapped), inner);
  assert.equal(recoverMarkdownTableFence('~~~md\n' + table + '\n~~~'), table);
  const output = await markdownTablesToXlsx(recoverMarkdownTableFence(wrapped), 'en');
  assert.deepEqual(output.sheets.map(x => x.rows), [[['Code', 'Date'], ['00123', '12/04']]]);
});

test('never unwraps prose, unrelated or unclosed code blocks, or oversized input', () => {
  const table = '| Code |\n| --- |\n| 00123 |';
  const wrapper = '~~~markdown\n' + table + '\n~~~';
  const invalid = [
    'intro\n\n' + wrapper, wrapper + '\n\nend', wrapper + '\n\n' + wrapper,
    '~~~python\n' + table + '\n~~~', '~~~\n' + table + '\n~~~',
    '~~~markdown title\n' + table + '\n~~~', '~~~markdown\n' + table,
    '~~~markdown\n' + table + '\n~~', '~~~markdown\nordinary text\n~~~',
    '    ~~~markdown\n' + table + '\n    ~~~',
    '~~~md\n' + '한'.repeat(90_000) + '\n~~~',
  ];
  for (const v of invalid) assert.equal(recoverMarkdownTableFence(v), undefined, v.slice(0, 90));
});

test('preserves explicit inline HTML line breaks without interpreting literal or other markup', () => {
  const input = [
    '| 첫째<br>둘째 | 코드 |',
    '| --- | --- |',
    '| A<BR />B<br/>C | `<br>` &lt;br&gt; \\<br> |',
    '| **한<br>글** | A<br class="unknown">B |',
    '| ![A<br>B](sample.png) | 00123 |',
  ].join('\n');
  assert.deepEqual(parseMarkdownTable(input), [
    ['첫째\n둘째', '코드'], ['A\nB\nC', '<br> <br> <br>'],
    ['한\n글', 'A<br class="unknown">B'], ['A<br>B', '00123'],
  ]);
});

test('wraps multiline Markdown cells in the workbook without changing types or neighboring cells', async () => {
  const text = '| Code | Steps | Blank |\n| --- | --- | --- |\n| 00123 | =2+2<br>한글 | |';
  const result = await markdownTablesToXlsx(text + '\n\n| Another |\n| --- |\n| no breaks |', 'en');
  const zip = await JSZip.loadAsync(result.bytes, { checkCRC32: true });
  const xml = await zip.file('xl/worksheets/sheet1.xml').async('string');
  const other = await zip.file('xl/worksheets/sheet2.xml').async('string');
  assert.match(xml, /<dimension ref="A1:C2"\/>/);
  assert.match(xml, /<c r="B2" s="1" t="inlineStr"><is><t xml:space="preserve">=2\+2\n한글<\/t>/);
  assert.match(xml, /<c r="A2" t="inlineStr"><is><t xml:space="preserve">00123<\/t>/);
  assert.match(xml, /<c r="C2" t="inlineStr"><is><t xml:space="preserve"><\/t>/);
  assert.doesNotMatch(xml + other, /<f[\s>]|hyperlink|externalLink/);
  assert.doesNotMatch(other, / s="1"/);
  assert.match(await zip.file('xl/styles.xml').async('string'), /<cellXfs count="2">.*<alignment wrapText="1"\/>/);
  assert.match(await zip.file('xl/_rels/workbook.xml.rels').async('string'), /relationships\/styles" Target="styles\.xml"/);
  assert.match(await zip.file('[Content_Types].xml').async('string'), /PartName="\/xl\/styles\.xml"/);
  const single = await markdownTableToXlsx(text.replace('<br>', ' '));
  assert.equal((await JSZip.loadAsync(single.bytes)).file('xl/styles.xml'), null);
});

test('selected preview worksheet keeps every original cell and omits all other sheets', async () => {
  const long = 'z'.repeat(130) + '-not-clipped';
  const {sheets} = await markdownTablesToXlsx([
    '| Private |', '| --- |', '| ONLY-FIRST-SHEET |', '',
    '| Code | Notes |', '| --- | --- |', '| 00120 | line 1<br>line 2 |', '| =2+2 | ' + long + ' |',
  ].join('\n'), 'en');
  // A caller's name is not used in XML; the original position stays visible.
  sheets[1].name = '"bad & name';
  const bytes = await markdownPreviewSheetToXlsx(sheets,1,'en');
  const z = await JSZip.loadAsync(bytes,{checkCRC32:true});
  assert.equal(z.file('xl/worksheets/sheet2.xml'),null);
  assert.match(await z.file('xl/workbook.xml').async('string'), /name="Table 2"/);
  const cell = await z.file('xl/worksheets/sheet1.xml').async('string');
  assert.match(cell,/00120/);
  assert.match(cell,/line 1\nline 2/);
  assert.match(cell,/-not-clipped/);
  assert.match(cell,/=2\+2/);
  assert.doesNotMatch(cell,/ONLY-FIRST-SHEET|<f[\s>]/);
  assert.ok(z.file('xl/styles.xml'));
  await assert.rejects(markdownPreviewSheetToXlsx(sheets,3,'en'),{code:'table'});
});

test('explicit trailing blank recovery keeps existing text and columns in the downloaded workbook', async () => {
  const source = '| 코드 | 값 | 비고 |\r\n| --- | --- | --- |\r\n| 00123 | =2+2 |\r\n| A\\|B |\r\n| X | | 끝 |';
  await assert.rejects(markdownTablesToXlsx(source), { code: 'width' });
  assert.equal(canFillMarkdownTableTrailingCells(source), true);
  const { bytes, sheets, paddedCells } = await markdownTablesToXlsx(source, 'ko', true);
  assert.equal(paddedCells, 3);
  assert.deepEqual(sheets[0].rows, [['코드', '값', '비고'], ['00123', '=2+2', ''], ['A|B', '', ''], ['X', '', '끝']]);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const xml = await zip.file('xl/worksheets/sheet1.xml').async('string');
  assert.match(xml, /r="C2" t="inlineStr"><is><t xml:space="preserve"><\/t>/);
  assert.match(xml, /r="C4" t="inlineStr"><is><t xml:space="preserve">끝<\/t>/);
  assert.doesNotMatch(xml, /<f[\s>]/);
});

test('trailing blank recovery never accepts prose, unbounded short rows or overflowing rows', async () => {
  const prefix = '| A | B | C |\n| --- | --- | --- |\n| 0123 |';
  const second = '| A | B |\n| --- | --- |\n| x | y |';
  for (const invalid of [prefix + '\nparagraph', prefix + '\nx | y',
    prefix + '\n| x | y | z | extra |', prefix + '\n\n' + second + '\n| 1 | 2 | 3 |']) {
    assert.equal(canFillMarkdownTableTrailingCells(invalid), false);
    await assert.rejects(markdownTablesToXlsx(invalid, 'en', true), { code: 'width' });
  }
  assert.equal(canFillMarkdownTableTrailingCells(second), false);
  assert.equal(canFillMarkdownTableTrailingCells(prefix + '\n\n' + second), true);
});
