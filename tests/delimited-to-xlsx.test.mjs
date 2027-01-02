import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import JSZip from 'jszip';
import ts from 'typescript';

const moduleUrl = (name, imports = {}) => {
  let source = readFileSync(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8');
  for (const [specifier, url] of Object.entries(imports)) {
    source = source.replaceAll("'" + specifier + "'", JSON.stringify(url));
  }
  return 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText).toString('base64');
};
const delimited = moduleUrl('delimited-to-markdown', { './table-file-limits': moduleUrl('table-file-limits') });
const { insertClipboardPlainText } = await import(moduleUrl('clipboard-spreadsheet', { './delimited-to-markdown': delimited }));
const xlsx = moduleUrl('markdown-table-to-xlsx', {
  jszip: import.meta.resolve('jszip'), marked: import.meta.resolve('marked'),
  './markdown-xlsx-limits': moduleUrl('markdown-xlsx-limits'),
});
const { delimitedToXlsx, resolvePastedXlsxDelimiter } = await import(moduleUrl('delimited-to-xlsx', {
  './delimited-to-markdown': delimited, './markdown-table-to-xlsx': xlsx,
}));
const xml = async bytes => (await JSZip.loadAsync(bytes, { checkCRC32: true })).file('xl/worksheets/sheet1.xml').async('string');

test('CSV text round-trips leading zeros, whitespace, blank cells, and formula-looking values without a formula', async () => {
  const out = await delimitedToXlsx('\uFEFF코드,메모,값,끝\r\n00123," 첫\r\n둘\t셋 ",=2+2,\r\n00,"<tag> _x0041_","""quoted""",\r\n', 'csv');
  assert.deepEqual(out.rows, [
    ['코드', '메모', '값', '끝'], ['00123', ' 첫\r\n둘\t셋 ', '=2+2', ''], ['00', '<tag> _x0041_', '"quoted"', ''],
  ]);
  const body = await xml(out.bytes);
  assert.match(body, /<dimension ref="A1:D3"\/>/);
  assert.match(body, /<c r="A2" t="inlineStr"><is><t xml:space="preserve">00123<\/t>/);
  assert.match(body, / 첫&#13;\n둘\t셋 /);
  assert.match(body, /<c r="C2" t="inlineStr"><is><t xml:space="preserve">=2\+2<\/t>/);
  assert.match(body, /<c r="D2" t="inlineStr"><is><t xml:space="preserve"><\/t>/);
  assert.match(body, /&lt;tag&gt; _x005F_x0041_/);
  assert.doesNotMatch(body, /<f[\s>]|hyperlink|externalLink/);
});

test('support a single cell, semicolon decimals and TSV without inventing headers', async () => {
  const one = await delimitedToXlsx('00123\n', 'csv');
  assert.deepEqual(one.rows, [['00123']]);
  assert.match(await xml(one.bytes), /<dimension ref="A1:A1"\/>/);
  assert.deepEqual((await delimitedToXlsx('001;1,25;\n002;0;\n', 'semicolon')).rows, [['001', '1,25', ''], ['002', '0', '']]);
  assert.deepEqual((await delimitedToXlsx('001\t12"\t\n002\t"first\nsecond"\t\n', 'tsv')).rows,
    [['001', '12"', ''], ['002', 'first\nsecond', '']]);
});

test('reject ragged records and Excel character or cell limits without making a workbook', async () => {
  await assert.rejects(delimitedToXlsx('a,b\nc\n', 'csv'), { code: 'shape', record: 2 });
  await assert.rejects(delimitedToXlsx('a,b\n"c,d', 'csv'), { code: 'quote', record: 2 });
  await assert.rejects(delimitedToXlsx('x'.repeat(32768), 'csv'), { code: 'limit' });
  await assert.rejects(delimitedToXlsx('x\u0000', 'csv'), { code: 'control' });
  await assert.rejects(delimitedToXlsx('x\uD800', 'csv'), { code: 'characters' });
  await assert.rejects(delimitedToXlsx('x\n'.repeat(502), 'csv'), { code: 'records' });
});

test('copied cells preserve trailing blanks, quoted multiline text and leading zeros in an XLSX', async () => {
  const clipboard = '코드\t메모\t수식처럼 보이는 값\t끝\n00123\t"첫 줄\n둘째 줄"\t=2+2\t\n00\t"""인용"""\t+031\t';
  const out = await delimitedToXlsx(clipboard, 'tsv');
  assert.deepEqual(out.rows, [
    ['코드', '메모', '수식처럼 보이는 값', '끝'],
    ['00123', '첫 줄\n둘째 줄', '=2+2', ''],
    ['00', '"인용"', '+031', ''],
  ]);
  const body = await xml(out.bytes);
  assert.match(body, /<dimension ref="A1:D3"\/>/);
  assert.match(body, /<c r="C3" t="inlineStr"><is><t xml:space="preserve">\+031<\/t>/);
  assert.doesNotMatch(body, /<f[\s>]/);
});

test('clipboard auto detects a unique table without flattening CSV or losing zeros', async () => {
  for (const [text, expected, row] of [
    ['id,note,tail\r\n00123,"first, second",\r\n', 'csv', ['00123', 'first, second', '']],
    ['id;amount;tail\n00123;1,25;\n', 'semicolon', ['00123', '1,25', '']],
    ['id\tnote\ttail\n00123\t"first; second"\t\n', 'tsv', ['00123', 'first; second', '']],
  ]) {
    const format = resolvePastedXlsxDelimiter(text);
    assert.equal(format, expected);
    assert.deepEqual((await delimitedToXlsx(text, format)).rows.at(-1), row);
  }
  assert.equal(resolvePastedXlsxDelimiter('00123\n00456'), 'tsv');
});

test('clipboard auto asks for a manual choice rather than guessing ambiguous or quoted-only separators', () => {
  assert.equal(resolvePastedXlsxDelimiter('A,B;C\n00123,X;Y'), undefined);
  assert.equal(resolvePastedXlsxDelimiter('"first, last"'), undefined);
  assert.throws(() => resolvePastedXlsxDelimiter('A,B,C\n00123,X'), { code: 'shape', record: 2 });
  assert.throws(() => resolvePastedXlsxDelimiter('a\u0000,b;c'), { code: 'control' });
});

test('TXT file selection shares the guarded pasted-table delimiter rules without changing CSV or TSV', async () => {
  const { delimitedTableFileInput } = await import(moduleUrl('delimited-table-file', { './delimited-to-markdown': delimited }));
  for (const [filename, content, separator, cells] of [
    ['Comma.TXT', 'id,note,tail\r\n00123,"first, second",\r\n', 'csv', ['00123', 'first, second', '']],
    ['export.txt', 'id;amount;tail\n00123;1,25;\n', 'semicolon', ['00123', '1,25', '']],
    ['export.txt', 'id\tnote\ttail\n00123\t"first; second"\t\n', 'tsv', ['00123', 'first; second', '']],
    ['codes.txt', '00123\n00456\n', 'tsv', ['00456']],
  ]) {
    const input = delimitedTableFileInput(filename, content);
    assert.deepEqual(input, {text: content, delimiter: 'auto', preamble: false});
    assert.equal(resolvePastedXlsxDelimiter(input.text), separator);
    assert.deepEqual((await delimitedToXlsx(input.text, separator)).rows.at(-1), cells);
  }
  const ambiguous = delimitedTableFileInput('ambiguous.txt', 'A,B;C\n00123,X;Y');
  assert.equal(resolvePastedXlsxDelimiter(ambiguous.text), undefined);
  assert.equal(delimitedTableFileInput('export.txt', 'sep=;\nid;amount\n00123;7').preamble, false);
  assert.deepEqual(delimitedTableFileInput('export.CSV', 'sep=;\nid;amount\n00123;7'), {text: 'id;amount\n00123;7', delimiter: 'semicolon', preamble: true});
  assert.deepEqual(delimitedTableFileInput('talk.tsv', 'id\tcomment\n00123\tnote'), {text: 'id\tcomment\n00123\tnote', delimiter: 'tsv', preamble: false});
});

test('plain list mode saves one text cell per line without interpreting delimiters or quotes', async () => {
  const input = '\uFEFF00123\r\n"서울, 한국"\r\n\r\n=2+2\nA\tB;C\r 마지막 \n';
  const rows = [['00123'], ['"서울, 한국"'], [''], ['=2+2'], ['A\tB;C'], [' 마지막 ']];
  assert.throws(() => resolvePastedXlsxDelimiter('서울, 한국\n00123'), { code: 'shape', record: 2 });
  const output = await delimitedToXlsx(input, 'lines');
  assert.deepEqual(output.rows, rows);
  const body = await xml(output.bytes);
  assert.match(body, /<dimension ref="A1:A6"\/>/);
  assert.match(body, /r="A3" t="inlineStr"><is><t xml:space="preserve"><\/t>/);
  assert.match(body, /r="A4" t="inlineStr"><is><t xml:space="preserve">=2\+2<\/t>/);
  assert.doesNotMatch(body, /<f[\s>]/);
});

test('plain lists retain intentional trailing empty rows and respect the row, cell and character limits', async () => {
  assert.deepEqual((await delimitedToXlsx('x\n\n', 'lines')).rows, [['x'], ['']]);
  await assert.rejects(delimitedToXlsx('x\n'.repeat(502), 'lines'), { code: 'records' });
  await assert.rejects(delimitedToXlsx('x'.repeat(32768), 'lines'), { code: 'limit' });
  await assert.rejects(delimitedToXlsx('x\u0000', 'lines'), { code: 'control' });
});

test('an explicitly selected vertical bar preserves quoted bars, identifier zeros and empty cells in XLSX', async () => {
  const text = '코드|메모|끝\r\n00123|"red|blue"|\r\n00|=2+2|\r\n';
  const out = await delimitedToXlsx(text, 'pipe');
  assert.deepEqual(out.rows, [['코드','메모','끝'],['00123','red|blue',''],['00','=2+2','']]);
  const body = await xml(out.bytes);
  assert.match(body, /<dimension ref="A1:C3"\/>/);
  assert.match(body, /red\|blue/);
  assert.doesNotMatch(body, /<f[\s>]/);
  assert.deepEqual((await delimitedToXlsx('a|b\n1|2', 'lines')).rows, [['a|b'], ['1|2']]);
  await assert.rejects(delimitedToXlsx('a|b\nragged', 'pipe'), {code:'shape',record:2});
});

test('repeated spreadsheet paste uses visible textarea offsets and normalized caret', () => {
  const existing = 'Code\tName\n00123\tFirst';
  const replacement = insertClipboardPlainText(existing, 0, existing.length, 'Code\tName\r\n00999\tSecond');
  assert.deepEqual(replacement, { value: 'Code\tName\n00999\tSecond', caret: 'Code\tName\n00999\tSecond'.length });
  const start = existing.lastIndexOf('First');
  const insert = insertClipboardPlainText(existing, start, start, '한글\r둘\r\n');
  assert.deepEqual(insert, { value: 'Code\tName\n00123\t한글\n둘\nFirst', caret: start + 5 });
  assert.equal(insertClipboardPlainText(existing, 0, existing.length, ''), undefined);
  assert.equal(insertClipboardPlainText(existing, 0, 0, '한'.repeat(90000)), undefined);
});

test('both public CSV-to-Excel examples produce the exact three-row text workbook', async () => {
  const { delimitedXlsxExample } = await import(moduleUrl('delimited-xlsx-example'));
  for (const [locale, note, item] of [['ko','첫 줄\n둘째 줄','용지, A4'],['en','Line one\nLine two','Paper, A4']]) {
    const result = await delimitedToXlsx(delimitedXlsxExample[locale], 'csv');
    assert.equal(result.columns, 3);
    assert.equal(result.rows.length, 3);
    assert.deepEqual(result.rows[1], ['00123', item, '']);
    assert.equal(result.rows[2][0], '00456');
    assert.equal(result.rows[2][2], note);
    const body = await xml(result.bytes);
    assert.match(body, /<dimension ref="A1:C3"\/>/);
    assert.match(body, /<c r="A2" t="inlineStr"><is><t xml:space="preserve">00123<\/t>/);
    assert.match(body, /<c r="C2" t="inlineStr"><is><t xml:space="preserve"><\/t>/);
  }
});

test('CSV workbook download keeps short names and bounds Unicode names without splitting a code point', async () => {
  const { delimitedWorkbookFilename } = await import(moduleUrl('delimited-table-file', {'./delimited-to-markdown': delimited}));
  assert.equal(delimitedWorkbookFilename('monthly.report.CSV'), 'monthly.report.xlsx');
  assert.equal(delimitedWorkbookFilename('CONIN$.tsv'), '_CONIN$.xlsx');
  assert.equal(delimitedWorkbookFilename(' ....txt'), 'table.xlsx');
  assert.equal(delimitedWorkbookFilename('금액?.txt'), '금액_.xlsx');
  const korean = '가'.repeat(83) + 'xy.csv';
  assert.equal(Buffer.byteLength(korean), 255);
  assert.equal(delimitedWorkbookFilename(korean), '가'.repeat(78) + '.xlsx');
  const emoji = '월' + '📋'.repeat(62) + '.tsv';
  assert.equal(Buffer.byteLength(emoji), 255);
  assert.equal(delimitedWorkbookFilename(emoji), '월' + '📋'.repeat(58) + '.xlsx');
  assert.ok(Buffer.byteLength(delimitedWorkbookFilename(emoji)) <= 240);
});

test('Auto declines a rectangular pipe-only table instead of silently producing one Excel column', async () => {
  assert.equal(resolvePastedXlsxDelimiter('Code|Note|End\r\n00123|"red|blue"|\r\n00456|green|'), undefined);
  assert.equal(resolvePastedXlsxDelimiter('A|B\n00123|name'), undefined);
  assert.equal(resolvePastedXlsxDelimiter('A|B\nplain note'), 'tsv');
  assert.equal(resolvePastedXlsxDelimiter('single value | literal note'), 'tsv');
  assert.equal(resolvePastedXlsxDelimiter('00123\tA|B\n00456\tC|D'), 'tsv');
  assert.equal(resolvePastedXlsxDelimiter('code,note\n00123,A|B'), 'csv');
  assert.deepEqual((await delimitedToXlsx('A|B\n00123|name', 'lines')).rows, [['A|B'],['00123|name']]);
});

test('Markdown downloads use a portable local table filename, with generic fallback for pasted text', async () => {
  const { delimitedMarkdownFilename } = await import(moduleUrl('delimited-table-file', {'./delimited-to-markdown': delimited}));
  assert.equal(delimitedMarkdownFilename('monthly.report.CSV'), 'monthly.report.md');
  assert.equal(delimitedMarkdownFilename('매출.tsv'), '매출.md');
  assert.equal(delimitedMarkdownFilename('금액?.txt'), '금액_.md');
  assert.equal(delimitedMarkdownFilename('CONIN$.csv'), '_CONIN$.md');
  assert.equal(delimitedMarkdownFilename(''), 'table.md');
  assert.equal(delimitedMarkdownFilename('...txt'), 'table.md');
  const long = delimitedMarkdownFilename('월' + '📋'.repeat(70) + '.txt');
  assert.match(long, /^월(?:📋)+\.md$/u);
  assert.ok(Buffer.byteLength(long) <= 240);
});

test('only multiline CSV and TSV cells opt into XLSX word wrap, including CR-only fields', async () => {
  for (const [separator, format] of [[',', 'csv'], ['\t', 'tsv']]) {
    const source = [
      ['Code','Notes','Typed as text','Trailing'].join(separator),
      ['00123','"first\rsecond\r\nthird\nfourth"','=2+2',''].join(separator),
    ].join('\r\n');
    const {bytes, rows} = await delimitedToXlsx(source, format);
    assert.deepEqual(rows[1], ['00123','first\rsecond\r\nthird\nfourth','=2+2','']);
    const zip = await JSZip.loadAsync(bytes, {checkCRC32:true});
    const sheet = await zip.file('xl/worksheets/sheet1.xml').async('string');
    assert.match(sheet, /<c r="B2" s="1" t="inlineStr"><is><t xml:space="preserve">first&#13;second&#13;\nthird\nfourth<\/t>/);
    assert.match(sheet, /<c r="A2" t="inlineStr"><is><t xml:space="preserve">00123<\/t>/);
    assert.match(sheet, /<c r="D2" t="inlineStr"><is><t xml:space="preserve"><\/t>/);
    assert.equal((sheet.match(/ s="1"/g) ?? []).length, 1);
    assert.doesNotMatch(sheet, /<f[\s>]/);
    assert.match(await zip.file('xl/styles.xml').async('string'), /<alignment wrapText="1"\/>/);
    assert.match(await zip.file('xl/_rels/workbook.xml.rels').async('string'), /relationships\/styles" Target="styles\.xml"/);
    assert.match(await zip.file('[Content_Types].xml').async('string'), /PartName="\/xl\/styles\.xml"/);
  }
  const crOnly = await delimitedToXlsx('id,note\n00123,"first\rsecond"', 'csv');
  assert.match(await xml(crOnly.bytes), /<c r="B2" s="1" t="inlineStr">.*first&#13;second/);
  const flat = await delimitedToXlsx('one,\n00123,flat\n', 'csv');
  assert.equal((await JSZip.loadAsync(flat.bytes)).file('xl/styles.xml'), null);
});
