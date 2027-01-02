import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import JSZip from 'jszip';
import { marked } from 'marked';
import ts from 'typescript';

function moduleUrl(name, map = s => s) {
  const source = map(readFileSync(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8'));
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
}
const limits = moduleUrl('table-file-limits');
const tableLib = moduleUrl('delimited-to-markdown', s => s.replaceAll('./table-file-limits', limits));
const { openOds } = await import(moduleUrl('ods-to-markdown', s => s
  .replace('./docx-package', moduleUrl('docx-package')).replace('./delimited-to-markdown', tableLib)
  .replace('./table-file-limits', limits)));
const mime = 'application/vnd.oasis.opendocument.spreadsheet';
const uri = ns => 'urn:oasis:names:tc:opendocument:xmlns:' + ns + ':1.0';
const a = (ns, name) => uri(ns) + name;
function element(ns, localName, attrs, ...nodes) {
  const childNodes = nodes.map(n => typeof n === 'string' ? {nodeType: 3, nodeValue: n} : n);
  const children = childNodes.filter(n => n.nodeType === 1);
  return {
    nodeType: 1, namespaceURI: uri(ns), localName, children, childNodes,
    getAttributeNS(namespace, key) { return attrs[namespace + key] ?? null; },
    getElementsByTagNameNS(namespace, key) {
      return children.flatMap(c => [
        ...(c.namespaceURI === namespace && c.localName === key ? [c] : []),
        ...c.getElementsByTagNameNS(namespace, key),
      ]);
    },
  };
}
const o = (name, ...items) => element('office', name, {}, ...items);
const t = (name, attrs, ...items) => element('table', name, attrs, ...items);
const m = (name, attrs, ...items) => element('manifest', name, attrs, ...items);
const p = (...items) => element('text', 'p', {}, ...items);
const cell = (...items) => t('table-cell', {}, ...items);
const row = (...items) => t('table-row', {}, ...items);
const sheet = (name, styleName, ...items) => t('table', {[a('table','name')]:name, ...(styleName ? {[a('table','style-name')]:styleName} : {})}, ...items);
const manifest = m('manifest', {},
  m('file-entry', {[a('manifest','full-path')]: '/', [a('manifest','media-type')]: mime}),
  m('file-entry', {[a('manifest','full-path')]: 'content.xml'}));
function sheetStyle(name, display) {
  return element('style', 'style', {[a('style','name')]:name, [a('style','family')]:'table'},
    element('style','table-properties',{[a('table','display')]:display}));
}

async function open(sheets, styles = [], media = mime, mf = manifest, content = '<content/>', sidecar = '<styles/>') {
  const zip = new JSZip();
  zip.file('mimetype', media).file('content.xml', content)
    .file('styles.xml', sidecar).file('META-INF/manifest.xml', '<manifest/>');
  const roots = new Map([
    [content, o('document-content', o('body', o('spreadsheet', ...sheets)))],
    [sidecar, o('document-styles', o('styles', ...styles))],
    ['<manifest/>', mf],
  ]);
  const old = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString(xml) { return {documentElement: roots.get(xml), getElementsByTagNameNS: () => []}; }
  };
  try { return await openOds(await zip.generateAsync({type: 'arraybuffer', compression: 'DEFLATE'})); }
  finally { globalThis.DOMParser = old; }
}

test('ODS never lists hidden styles and exports chosen sheet with blanks, cached values and safe line breaks', async () => {
  const cached = {[a('table','formula')]: 'of:=SUM([.A1:.A3])', [a('office','value-type')]:'float',[a('office','value')]:'42'};
  const largeBlank = {[a('table','number-columns-repeated')]:'1024'};
  const data = sheet('Public', 'shown',
    row(cell(p('이름')), cell(p('비고')), cell(p('저장값'))),
    row(cell(p('0012')), cell(p('첫째 | 행', element('text','line-break',{}), '<tag>')), t('table-cell',cached,p('42')), t('table-cell',largeBlank)),
    t('table-row',{[a('table','number-rows-repeated')]:'2'}, cell()),
    row(cell(p('0090')),cell(),t('table-cell',cached)));
  const book = await open([sheet('UNLISTED', 'hidden', row(cell(p('NOEXPORT')))), data, sheet('Other','shown',row(cell(p('OTHER'))))],
    [sheetStyle('hidden','false'), sheetStyle('shown','true')]);
  assert.deepEqual(book.names,['Public','Other']);
  const result = book.convert(0,true,'ko');
  assert.match(result.markdown,/\| 0012 \| .*행<br>.*tag.* \| 42 \|/);
  assert.match(result.markdown,/(?:\|  \|  \|  \|\n){2}\| 0090 \|  \| 42 \|/);
  assert.doesNotMatch(result.markdown,/NOEXPORT|OTHER|SUM/);
  assert.doesNotMatch(marked.parse(result.markdown),/<tag>/);
  assert.equal(result.warnings,true);
  assert.throws(() => book.convert(1,true,'en'), /ODS_HEADER/);
  assert.match(book.convert(1,false,'en').markdown,/Column 1[\s\S]*OTHER/);
});

test('ODS refuses hidden or merged rows, external sheets, huge populated repeats, and mismatched MIME', async () => {
  const book = await open([
    sheet('Filtered',null,t('table-row',{[a('table','visibility')]:'filter'},cell(p('hide')))),
    sheet('Merged',null,row(t('table-cell',{[a('table','number-columns-spanned')]:'2'},p('merge')))),
    sheet('Linked',null,t('table-source',{}), row(cell(p('linked cached')))),
    sheet('Huge',null,t('table-row',{[a('table','number-rows-repeated')]:'70000'},cell(p('boom')))),
  ]);
  for (const i of [0,1,2]) assert.throws(() => book.convert(i,false,'en'), /ODS_COMPLEX/);
  assert.throws(() => book.convert(3,false,'en'), /ODS_LIMIT/);
  await assert.rejects(open([], [], 'application/vnd.oasis.opendocument.text'), /ODS_INVALID/);
});

test('ODS applies bounded workbook part and markup limits independently of archive size', async () => {
  const sheets = [sheet('Sample', null, row(cell(p('0012'))))];
  const larger = '<content>' + 'x'.repeat(3 * 1024 * 1024) + '</content>';
  assert.match((await open(sheets, [], mime, manifest, larger)).convert(0,false,'en').markdown, /0012/);
  const tooLarge = '<content>' + 'x'.repeat(6 * 1024 * 1024) + '</content>';
  await assert.rejects(open(sheets, [], mime, manifest, tooLarge), /ODS_WORKBOOK_LIMIT/);
  const tooManyElements = '<content>' + '<span/>'.repeat(180000) + '</content>';
  await assert.rejects(open(sheets, [], mime, manifest, tooManyElements), /ODS_WORKBOOK_LIMIT/);
  const sidecar = '<styles>' + 'x'.repeat(2 * 1024 * 1024) + '</styles>';
  await assert.rejects(open(sheets, [], mime, manifest, '<content/>', sidecar), /ODS_INVALID/);
});

test('ODS rendered preview is bounded, plain text and independent of the full export', async () => {
  const columns = Array.from({length:9}, (_,i) => cell(p('C' + i)));
  const value = '🧪'.repeat(185) + 'tail';
  const body = Array.from({length:12}, (_,r) => row(cell(p('0012')),
    cell(p('A|B', element('text','line-break',{}), '<b>셀</b>')), cell(p(value)),
    ...Array.from({length:6}, (_,c) => cell(p('R' + r + 'C' + c)))));
  const book = await open([sheet('Sheet', null, row(...columns), ...body)]);
  const result = book.convert(0,true,'ko');
  const preview = result.tablePreview;
  assert.deepEqual(preview.headers, Array.from({length:8}, (_,i) => 'C' + i));
  assert.equal(preview.totalColumns,9);
  assert.equal(preview.totalRows,12);
  assert.equal(preview.rows.length,10);
  assert.equal(preview.rows[0][0],'0012');
  assert.equal(preview.rows[0][1],'A|B\n<b>셀</b>');
  assert.equal(preview.rows[0][2],'🧪'.repeat(179)+'…');
  assert.equal(preview.clippedCells,true);
  assert.match(result.markdown,/tail/);
  assert.match(result.markdown,/R11C5/);
  assert.doesNotMatch(result.markdown,/<b>셀<\/b>/);
  assert.equal(book.convert(0,false,'en').tablePreview.headers[0],'Column 1');
  assert.equal(book.convert(0,false,'ko').tablePreview.headers[0],'열 1');
});

const {prepareOdsSheetBundle} = await import(moduleUrl('ods-sheet-bundle'));

test('ODS bundle preserves visible workbook order, disambiguates flat names and identifies skipped sheets', async () => {
  const rows = row(cell(p('title')));
  const book = await open([
    sheet('../Data',null,rows,row(cell(p('0012')))),
    sheet('Private','hidden',rows,row(cell(p('DO NOT EXPORT')))),
    sheet('One row',null,row(cell(p('0007')),cell(p('Only data')))),
    sheet('DATA',null,rows,row(cell(p('0042')))),
  ], [sheetStyle('hidden','false')]);
  const {entries,outcomes} = await prepareOdsSheetBundle(book,[2,1,0,2],true,'en');
  assert.deepEqual(entries.map(e => e.filename),['sheet-01-_Data.md', 'sheet-02-One row.md', 'sheet-03-DATA.md']);
  const decoder = new TextDecoder();
  assert.deepEqual(entries.map(e => decoder.decode(e.bytes)),[book.convert(0,true,'en').markdown,book.convert(1,false,'en').markdown,book.convert(2,true,'en').markdown]);
  assert.deepEqual(outcomes.map(r=>r.skipped ?? 'ok'),['ok','ok','ok']);
  assert.match(decoder.decode(entries[1].bytes), /Column 1.*Column 2[\s\S]*0007.*Only data/);
  assert.deepEqual(outcomes.map(r=>r.oneRowAsData),[undefined,true,undefined]);
  const noHeader = await prepareOdsSheetBundle(book,[0,1],false,'en');
  assert.deepEqual(noHeader.outcomes.map(r=>r.oneRowAsData),[undefined,undefined]);
  assert.doesNotMatch(JSON.stringify(outcomes),/Private/);
  await assert.rejects(prepareOdsSheetBundle(book,[0,3],false,'en'), /ODS_BUNDLE_SELECTION/);
  await assert.rejects(prepareOdsSheetBundle(book,[0,0],false,'en'), /ODS_BUNDLE_SELECTION/);
});

test('ODS bundle bounds aggregate UTF-8 bytes and does not turn abort into a partial ZIP', async () => {
  const names = Array.from({length:11}, (_, i) => 'Sheet ' + (i+1));
  const namesToIndices = names.map((_, i)=>i);
  const payload = '가'.repeat(252000);
  const book = { names, convert() { return {markdown:payload,warnings:false}; } };
  await assert.rejects(prepareOdsSheetBundle(book,namesToIndices,false,'ko'), /ODS_BUNDLE_SELECTION/);
  const result = await prepareOdsSheetBundle(book,[0,1,2,3],false,'ko');
  assert.equal(result.entries.length,2);
  assert.deepEqual(result.outcomes.map(r=>r.skipped ?? 'ok'),['ok','ok','limit','limit']);
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(prepareOdsSheetBundle(book,[0,1],false,'ko',controller.signal,async () => {
    if (++calls === 2) controller.abort();
  }),/AbortError/);
});

const { odsWorkbookToMarkdown } = await import(moduleUrl('ods-workbook-markdown'));
test('whole Calc workbook emits only visible sheet tables and separates unsupported sheets from blank sheets', async () => {
  const book = await open([
    sheet('Public [literal]',null,row(cell(p('Code')),cell(p('Memo'))),row(cell(p('00123')),cell(p('A',element('text','line-break',{}),'B')))),
    sheet('HIDDEN NAME','hidden',row(cell(p('HIDDEN VALUE')))),
    sheet('Blank',null,row(cell())),
    sheet('One',null,row(cell(p('0099')))),
    sheet('Unsupported',null,row(t('table-cell',{[a('table','number-columns-spanned')]:'2'},p('MERGED CONTENT')))),
  ], [sheetStyle('hidden','false')]);
  const output = await odsWorkbookToMarkdown(book, new AbortController().signal, 'en');
  assert.deepEqual([output.converted, output.singleRow, output.empty, output.unsupported, output.warned], [2,1,1,1,0]);
  assert.match(output.markdown, /## Public &#91;literal&#93;[\s\S]*\| 00123 \| A<br>B \|[\s\S]*## One[\s\S]*Column 1[\s\S]*0099/);
  assert.doesNotMatch(output.markdown, /HIDDEN|MERGED CONTENT|## Unsupported|## Blank/);
});

test('whole Calc workbook accounts UTF-8 byte size, refuses silent truncation and honors cancellation between sheets', async () => {
  const c = new AbortController();
  let calls = 0;
  const book = { names: ['A', 'B', 'C', 'D'], convert() { calls++; return { markdown: '한'.repeat(90_000), warnings: false }; } };
  await assert.rejects(odsWorkbookToMarkdown(book, c.signal, 'ko'), /ODS_WORKBOOK_LIMIT/);
  assert.equal(calls, 4);
  calls = 0;
  let visits = 0;
  await assert.rejects(odsWorkbookToMarkdown(book, c.signal, 'ko', async () => { if (++visits === 2) c.abort(); }), { name: 'AbortError' });
  assert.equal(calls, 1);
  await assert.rejects(odsWorkbookToMarkdown({ names: Array(11).fill('A'), convert() { assert.fail('should not convert'); } }, new AbortController().signal, 'en'), /ODS_WORKBOOK_LIMIT/);
});

test('ODS exports only the specified rectangle and maps repeated row and cell offsets without expansion', async () => {
  const filled = t('table-row',{[a('table','number-rows-repeated')]:'70000'},
    t('table-cell',{[a('table','number-columns-repeated')]:'200'}, p('0092')),cell(p('RIGHT_OUTSIDE')));
  const book = await open([sheet('Data',null,row(cell(p('TOP_OUTSIDE'))),filled)]);
  assert.throws(() => book.convert(0,false,'en'), /ODS_LIMIT/);
  const result = book.convert(0,false,'en',undefined,' $F$5100 : $G$5102 ');
  assert.equal(result.range,'F5100:G5102');
  assert.equal(result.tablePreview.totalRows,3);
  assert.equal(result.tablePreview.totalColumns,2);
  assert.deepEqual(result.tablePreview.rows,[['0092','0092'],['0092','0092'],['0092','0092']]);
  assert.doesNotMatch(result.markdown,/TOP_OUTSIDE|RIGHT_OUTSIDE/);
  assert.throws(() => book.convert(0,false,'en',undefined,'G3:F1'), /ODS_RANGE/);
  assert.throws(() => book.convert(0,false,'en',undefined,'A1:AZ501'), /ODS_RANGE/);
  assert.throws(() => book.convert(0,false,'en',undefined,'Other.A1'), /ODS_RANGE/);
  assert.throws(() => book.convert(0,false,'en',undefined,'A90000'), /ODS_EMPTY/);
});

test('ODS rectangle preserves leading/trailing blanks and never relaxes hidden or marked sheet guards', async () => {
  const hiddenRow = t('table-row',{[a('table','visibility')]:'collapse'},cell(p('PRIVATE')));
  const book = await open([
    sheet('Visible',null,row(cell(p('Left')),cell(p('Heading'))),row(cell(),cell(p('00123')))),
    sheet('Filtered',null,row(cell(p('Public'))),hiddenRow),
  ]);
  const result=book.convert(0,true,'en',undefined,'B1:C3');
  assert.deepEqual(result.tablePreview.headers,['Heading','']);
  assert.deepEqual(result.tablePreview.rows,[['00123',''],['','']]);
  assert.throws(() => book.convert(1,false,'en',undefined,'A1'), /ODS_COMPLEX/);
});
