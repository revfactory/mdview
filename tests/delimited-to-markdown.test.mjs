import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { marked } from 'marked';
import ts from 'typescript';

const limits = readFileSync(new URL('../src/lib/table-file-limits.ts', import.meta.url), 'utf8');
const limitsJs = ts.transpileModule(limits, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const limitsUrl = 'data:text/javascript;base64,' + Buffer.from(limitsJs).toString('base64');
const src = readFileSync(new URL('../src/lib/delimited-to-markdown.ts', import.meta.url), 'utf8')
  .replaceAll('./table-file-limits', limitsUrl);
const js = ts.transpileModule(src, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { delimitedToMarkdown, detectCsvDelimiter, detectPastedDelimiter, readCsvFileTable, pipeCsvRecoveryColumns, TABLE_MAX_BYTES } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

test('CSV BOM and CRLF, quoting, Korean, trailing empties and signed values keep record structure', () => {
  const r = delimitedToMarkdown('\uFEFF지역,내용,금액,비고\r\n"부산, A","문자 ""인용""",0,\r\n제주,완료,-5,\r\n', 'csv', true);
  assert.equal(r.markdown, '| 지역 | 내용 | 금액 | 비고 |\n| --- | --- | --- | --- |\n| 부산, A | 문자 "인용" | 0 |  |\n| 제주 | 완료 | -5 |  |\n');
  assert.equal(r.normalizedWhitespaceCells, 0);
});

test('TSV treats in-cell quotes as text and never drops the first data row', () => {
  // A spreadsheet safely doubles a leading collection of quotes.
  const d = delimitedToMarkdown('드릴\t12" 규격\n노트\t""""', 'tsv', false);
  assert.equal(d.syntheticHeaders, true);
  assert.match(d.markdown, /^\| 열 1 \| 열 2 \|/);
  assert.match(d.markdown, /\| 드릴 \| 12" 규격 \|[\s\S]*\| 노트 \| " \|/);
});

test('quoted newlines or tabs become explicit spaces and are counted per cell', () => {
  const r = delimitedToMarkdown('A,B\n" 첫\r\n둘\t셋 ",값', 'csv', true);
  assert.equal(r.normalizedWhitespaceCells, 1);
  assert.match(r.markdown, /&#32;첫 둘 셋&#32;/);
});

test('Markdown punctuation remains inert literal content and pipes do not split cells', () => {
  const r = delimitedToMarkdown('A\tB\n**a|b**\\c\t<literal> www.example.test https://example.test x@example.test\n&#124;\t&copy;', 'tsv', true);
  const h = marked.parse(r.markdown, { gfm: true });
  assert.match(h, /<table>/);
  assert.doesNotMatch(h, /<(?:a|strong|literal)\b/i);
  const text = html => html.replace(/&#(\d+);|&(amp|lt|gt|quot);/g, (_, dec, name) => dec
    ? String.fromCodePoint(Number(dec)) : { amp: '&', lt: '<', gt: '>', quot: '"' }[name]);
  const rows = [...h.matchAll(/<tbody>([\s\S]*?)<\/tbody>/g)];
  assert.equal(rows.length, 1);
  assert.deepEqual([...rows[0][1].matchAll(/<tr>([\s\S]*?)<\/tr>/g)].map(([, row]) => {
    const cells = [...row.matchAll(/<td>([^<]*)<\/td>/g)];
    return cells.map(([, cell]) => text(cell));
  }), [['**a|b**\\c', '<literal> www.example.test https://example.test x@example.test'], ['&#124;', '&copy;']]);
});

test('wrong row width, malformed data and resource limits fail without guessing the shape', () => {
  const err = (input, format, head, code, record) => {
    assert.throws(() => delimitedToMarkdown(input, format, head), e => e.code === code && (record === undefined || e.record === record));
  };
  err('A,B\n1\n', 'csv', true, 'shape', 2);
  err('A,B\n"1"junk,2', 'csv', true, 'quote', 2);
  err('A,B\n"1,2', 'csv', true, 'quote', 2);
  err('A,B\n1"', 'csv', true, 'quote', 2);
  err('A,B\n', 'csv', true, 'records');
  err('A,B\n1,2', 'tsv', true, 'columns', 1);
  err('A,B\n\u0000,3', 'csv', true, 'control');
  err('가'.repeat(Math.ceil(TABLE_MAX_BYTES/3)+1), 'csv', true, 'size');
  err('x,y\n'.repeat(502), 'csv', true, 'records');
  err(Array.from({length:51},()=> '열').join(','), 'csv', false, 'columns', 1);
});

test('Excel-style tab-delimited TXT and legacy Korean CSV preserve zero and blank cells', async () => {
  const source = readFileSync(new URL('../src/lib/text-import-encoding.ts', import.meta.url), 'utf8');
  const decoderJs = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  const { decodeImportedText } = await import('data:text/javascript;base64,' + Buffer.from(decoderJs).toString('base64'));
  const original = Buffer.from('항목\t값\r\n한글\t0\r\n제주\t\r\n', 'utf16le');
  const legacy = Uint8Array.from(Buffer.from('c7d7b8f12cb0aa0d0ac7d1b1db2c300d0ac1a6c1d62c0d0a', 'hex')).buffer;
  assert.equal(decodeImportedText(legacy).kind, 'needs-encoding');
  for (const [bytes, format, retry, cell] of [
    [Buffer.concat([Buffer.from([0xff, 0xfe]), original]), 'tsv', false, '한글'],
    [Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(original).swap16()]), 'tsv', false, '한글'],
    [new Uint8Array(legacy), 'csv', true, '한글'],
  ]) {
    const decoded = decodeImportedText(Uint8Array.from(bytes).buffer, retry);
    assert.equal(decoded.kind, 'decoded');
    assert.equal(delimitedToMarkdown(decoded.text, format, true).markdown,
      '| 항목 | 값 |\n| --- | --- |\n| ' + cell + ' | 0 |\n| 제주 |  |\n');
  }
});

test('only the workbook path opts into conversion of one-column tables', () => {
  const single = '"상품 코드"\n"00123"\n""\n"00045"';
  assert.throws(() => delimitedToMarkdown(single, 'csv', true), { code: 'columns' });
  const { markdown } = delimitedToMarkdown(single, 'csv', true, { allowSingleColumn: true });
  assert.equal(markdown, '| 상품 코드 |\n| --- |\n| 00123 |\n|  |\n| 00045 |\n');
  assert.equal(delimitedToMarkdown('"보고서"', 'csv', false, { allowSingleColumn: true }).markdown,
    '| 열 1 |\n| --- |\n| 보고서 |\n');
});

test('semicolon CSV preserves leading zeros, decimal commas, quotes, and literal Markdown', () => {
  const file = '\uFEFF코드;상품;금액;비고\r\n00123;"한글; 품목 ""A""";1,25;"첫 줄\r\n둘째 | 줄"\r\n00456;다른 상품;42,00;\r\n';
  assert.equal(detectCsvDelimiter(file), 'semicolon');
  const parsed = delimitedToMarkdown(file, 'semicolon', true);
  assert.equal(parsed.markdown, '| 코드 | 상품 | 금액 | 비고 |\n| --- | --- | --- | --- |\n| 00123 | 한글; 품목 "A" | 1,25 | 첫 줄 둘째 &#124; 줄 |\n| 00456 | 다른 상품 | 42,00 |  |\n');
  assert.equal(parsed.normalizedWhitespaceCells, 1);
  assert.throws(() => delimitedToMarkdown('A;B\n1"2;3', 'semicolon', true), { code: 'quote', record: 2 });
  assert.throws(() => delimitedToMarkdown('A;B\n1;2;3', 'semicolon', true), { code: 'shape', record: 2 });
});

test('CSV detection defaults to comma for valid, ambiguous, malformed, oversized and one-record inputs', () => {
  for (const value of ['A,B\n1,2', 'A,B;C\n1,2;3', 'A;B\n1;2;3', 'Header;Value', '"a;b"\n"c;d"', 'A;B\n1;\u00002', 'A;B\n' + '가'.repeat(TABLE_MAX_BYTES)]) {
    assert.equal(detectCsvDelimiter(value), 'csv', value.slice(0, 100));
  }
  assert.equal(detectCsvDelimiter('A;B\n1;2'), 'semicolon');
  assert.equal(detectCsvDelimiter('Titel;Preis\nTest;1,20'), 'semicolon');
  assert.equal(delimitedToMarkdown('A;B', 'semicolon', false).markdown, '| 열 1 | 열 2 |\n| --- | --- |\n| A | B |\n');
});

test('pasted tables distinguish TSV, CSV, and semicolon CSV without changing values', () => {
  for (const [raw, delimiter, payload] of [
    ['코드\t금액\n00123\t1,200\n00007\t3,100', 'tsv', '| 00123 | 1,200 |'],
    ['코드,비고\n00123,"서울; 출장"\n00007,제주', 'csv', '| 00123 | 서울; 출장 |'],
    ['코드;지역;금액\n00123;"서울, 서울역";1,200\n00007;제주;900', 'semicolon', '| 00123 | 서울, 서울역 | 1,200 |'],
  ]) {
    assert.equal(detectPastedDelimiter(raw, true), delimiter);
    assert.ok(delimitedToMarkdown(raw, delimiter, true).markdown.includes(payload));
  }
});

test('pasted tables require manual selection when two separators make a valid table', () => {
  const raw = 'a,b;c\n00123,d;e';
  assert.equal(detectPastedDelimiter(raw, true), 'ambiguous');
  assert.notEqual(delimitedToMarkdown(raw, 'csv', true).markdown, delimitedToMarkdown(raw, 'semicolon', true).markdown);
  assert.equal(detectPastedDelimiter('one value\nanother value', true), 'unknown');
  assert.throws(() => detectPastedDelimiter('a'.repeat(TABLE_MAX_BYTES + 1), true), { code: 'size' });
  assert.equal(detectPastedDelimiter('column\tvalue\nragged', true), 'tsv');
  assert.throws(() => delimitedToMarkdown('column\tvalue\nragged', 'tsv', true), { code: 'shape' });
});

test('explicit plain-text lines make one column without guessing punctuation or losing blank rows', () => {
  const plain = '\uFEFFCode\r\n00123\r\n\r\n"4, 5; 6"\r\nA|B\r\n';
  const r = delimitedToMarkdown(plain, 'lines', true, { headerLanguage: 'en' });
  assert.equal(r.markdown, '| Code |\n| --- |\n| 00123 |\n|  |\n| "4, 5; 6" |\n| A&#124;B |\n');
  assert.match(marked.parse(r.markdown, { gfm: true }), /<table>/);
  assert.equal(r.syntheticHeaders, false);
  assert.equal(delimitedToMarkdown('00123\r乙', 'lines', false, { headerLanguage: 'en' }).markdown,
    '| Column 1 |\n| --- |\n| 00123 |\n| 乙 |\n');
  assert.equal(delimitedToMarkdown('00123', 'lines', false).markdown, '| 열 1 |\n| --- |\n| 00123 |\n');
  assert.throws(() => delimitedToMarkdown('00123', 'lines', true), {code:'records'});
  assert.throws(() => delimitedToMarkdown('Code\n00123', 'csv', true), {code:'columns'});
});

test('plain-text mode preserves the table converter size and row fences', () => {
  const list = 'a\n'.repeat(501);
  assert.equal(delimitedToMarkdown(list, 'lines', true).markdown.split('\n').length, 503);
  assert.throws(() => delimitedToMarkdown(list+'a\n', 'lines', true), {code:'records'});
  assert.throws(() => delimitedToMarkdown('a'.repeat(TABLE_MAX_BYTES + 1), 'lines', false), {code:'size'});
  assert.throws(() => delimitedToMarkdown('a\0\nb', 'lines', false), {code:'control'});
  assert.throws(() => delimitedToMarkdown('\n\r\n', 'lines', false), {code:'empty'});
});

test('CSV files with a validated sep= directive keep the real headers and cell text', () => {
  for (const [directive, delimiter, text, row] of [
    ['\uFEFFsep=;\r\n', 'semicolon', '코드;금액;비고\r\n00123;1,25;""\r\n', '| 00123 | 1,25 |  |'],
    ['SEP=,\n', 'csv', 'Code,Name,Amount\n00004,"Seoul, KR",0\n', '| 00004 | Seoul, KR | 0 |'],
    ['sep=;\r', 'semicolon', 'A,B;C\rD,E;F', '| D,E | F |'],
  ]) {
    const file = readCsvFileTable(directive + text);
    assert.deepEqual(file, { text, delimiter, hasPreamble: true });
    assert.ok(delimitedToMarkdown(file.text, file.delimiter, true).markdown.includes(row));
    assert.doesNotMatch(delimitedToMarkdown(file.text, file.delimiter, true).markdown, /sep=/i);
  }
  const single = readCsvFileTable('sep=;\n00123;1,25');
  assert.equal(delimitedToMarkdown(single.text, single.delimiter, false).markdown,
    '| 열 1 | 열 2 |\n| --- | --- |\n| 00123 | 1,25 |\n');
});

test('unrecognized or unvalidated CSV preambles are not stripped', () => {
  for (const raw of [
    'sep=;\n', 'sep=;\nonly one column', 'sep=;\nA;B\n1;2;3', 'sep=,\nA;B\n1;2',
    '"sep=;"\nA;B\n1;2', ' sep=;\nA;B\n1;2', 'sep=|\nA|B\n1|2', 'A;B\nsep=;\n1;2',
    'sep=;\nA;B\n1;\u0000', 'sep=;\nA;B\n' + '한;글\n'.repeat(TABLE_MAX_BYTES),
  ]) {
    const file = readCsvFileTable(raw);
    assert.equal(file.hasPreamble, false);
    assert.equal(file.text, raw);
  }
});

test('explicit one-column CSV preserves quoted commas, escaped quotes, and leading zeros', () => {
  const single = '\uFEFFDescription\r\n"Seoul, ""office""\r\nnight"\r\n00123\r\n""\r\n';
  assert.throws(() => delimitedToMarkdown(single, 'csv', true), { code: 'columns' });
  const result = delimitedToMarkdown(single, 'csv', true, { allowSingleColumn: true, headerLanguage: 'en' });
  assert.equal(result.markdown, '| Description |\n| --- |\n| Seoul, "office" night |\n| 00123 |\n|  |\n');
  assert.equal(result.normalizedWhitespaceCells, 1);
  assert.doesNotMatch(delimitedToMarkdown(single, 'lines', true).markdown, /Seoul, "office" night/);
  assert.throws(() => delimitedToMarkdown('A\n"broken', 'csv', true, { allowSingleColumn: true }), { code: 'quote' });
  assert.throws(() => delimitedToMarkdown('A\n1,2', 'csv', true, { allowSingleColumn: true }), { code: 'shape' });
});

test('opt-in spreadsheet cell breaks preserve CRLF, CR and LF without activating literal markup', () => {
  const csv = '"설명\n제목",코드\r\n" 첫\r\n\r둘\n셋\t넷 <br> &lt;img&gt; | ",0012';
  const kept = delimitedToMarkdown(csv, 'csv', true, { preserveCellLineBreaks: true });
  assert.equal(kept.normalizedWhitespaceCells, 1);
  assert.equal(kept.markdown, '| 설명<br>제목 | 코드 |\n| --- | --- |\n| &#32;첫<br><br>둘<br>셋 넷 &#60;br&#62; &#38;lt;img&#38;gt; &#124;&#32; | 0012 |\n');
  const html = marked.parse(kept.markdown);
  assert.equal((html.match(/<br>/g) ?? []).length, 4);
  assert.doesNotMatch(html, /<img\b/);
  assert.equal(delimitedToMarkdown(csv, 'csv', true).normalizedWhitespaceCells, 2);
  assert.doesNotMatch(delimitedToMarkdown(csv, 'csv', true).markdown, /<br>/);
});

test('manually selected vertical bars split fields but keep quoted bars in their cells', () => {
  const out = delimitedToMarkdown('코드|메모|끝\n00123|"red|blue"|\n00|=2+2|\n', 'pipe', true);
  assert.equal(out.markdown, '| 코드 | 메모 | 끝 |\n| --- | --- | --- |\n| 00123 | red&#124;blue |  |\n| 00 | =2+2 |  |\n');
  assert.equal(detectPastedDelimiter('name|id\nA|00123', true), 'unknown');
  assert.match(delimitedToMarkdown('a|b\n1|2','lines',false).markdown, /a&#124;b/);
});

test('pipe recovery is opt-in for invalid comma CSV with a rectangular alternative', () => {
  const legacy = new TextDecoder('windows-1252').decode(Buffer.from(
    '636f64657c6c6162656c7c756e69740d0a30313031323130307c436166e92c206d6f756c757c7069e86365730d0a30303132333030307c4372e86d6520802c20667261ee6368657c0d0a', 'hex',
  ));
  assert.equal(readCsvFileTable(legacy).delimiter, 'csv');
  assert.throws(() => delimitedToMarkdown(legacy, 'csv', true), { code: 'shape' });
  assert.equal(pipeCsvRecoveryColumns(legacy), 3);
  assert.match(delimitedToMarkdown(legacy, 'pipe', true).markdown, /00123000 .* Crème €, fraîche \|  \|/);
  for (const source of ['a|b\nc|d', 'a,b|c\nd,e|f', 'sep=,\na|b\nc,d|e', 'a|b\nc,d|e|f', 'a|b\tx\nc,d|e\ty', 'a|b\nc|d\x00']) {
    assert.equal(pipeCsvRecoveryColumns(source), undefined, source);
  }
});

test('single-record fallback leaves every selected cell as data under numbered headers', () => {
  const output = delimitedToMarkdown('00123,,"one; two"\r\n', 'csv', true, {
    headerLanguage: 'en', keepOnlyRowAsData: true, includeTablePreview: true,
  });
  assert.equal(output.markdown, '| Column 1 | Column 2 | Column 3 |\n| --- | --- | --- |\n| 00123 |  | one; two |\n');
  assert.equal(output.keptOnlyRowAsData, true);
  assert.deepEqual(output.tablePreview.rows, [['00123', '', 'one; two']]);
  assert.equal(output.tablePreview.totalRows, 1);
  const tsv = delimitedToMarkdown('"팀, A"\t00124', 'tsv', true, { keepOnlyRowAsData: true });
  assert.match(tsv.markdown, /열 1 \| 열 2[^]*팀, A \| 00124/);
  const list = delimitedToMarkdown('00017', 'lines', true, { keepOnlyRowAsData: true });
  assert.equal(list.markdown, '| 열 1 |\n| --- |\n| 00017 |\n');
});

test('single-record fallback is scoped, retains explicit multi-row headers and delimiter ambiguity', () => {
  const setting = { keepOnlyRowAsData: true };
  const regular = delimitedToMarkdown('ID,Team\n00123,B', 'csv', true, setting);
  assert.equal(regular.markdown, '| ID | Team |\n| --- | --- |\n| 00123 | B |\n');
  assert.equal(regular.keptOnlyRowAsData, undefined);
  assert.equal(delimitedToMarkdown('00123,X', 'csv', false, setting).keptOnlyRowAsData, undefined);
  assert.throws(() => delimitedToMarkdown('00123', 'csv', true, setting), { code: 'columns' });
  assert.throws(() => delimitedToMarkdown('00123,X\nB', 'csv', true, setting), { code: 'shape' });
  assert.equal(detectPastedDelimiter('"팀, A"\t00124', false), 'tsv');
  assert.equal(detectPastedDelimiter('A,B;C', false), 'ambiguous');
});
