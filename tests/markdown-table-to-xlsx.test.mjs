import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import JSZip from 'jszip';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/markdown-table-to-xlsx.ts', import.meta.url), 'utf8')
  .replace("'jszip'", JSON.stringify(import.meta.resolve('jszip')))
  .replace("'marked'", JSON.stringify(import.meta.resolve('marked')));
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { parseMarkdownTable, markdownTableToXlsx } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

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
  assertCode(valid + '\n' + 'x | y\n'.repeat(500), 'limit');
  assertCode(valid + '\n' + 'x'.repeat(32768) + ' | y', 'limit');
  assertCode(valid + '\n' + '한'.repeat(90000), 'limit');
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
