import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import JSZip from 'jszip';
import ts from 'typescript';

function moduleUrl(name, map = source => source) {
  const code = map(readFileSync(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8'));
  const js = ts.transpileModule(code, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
}
const limits = moduleUrl('table-file-limits');
const table = moduleUrl('delimited-to-markdown', source => source.replaceAll('./table-file-limits', limits));
const { openXlsxWorkbook } = await import(moduleUrl('xlsx-to-markdown', source => source
  .replace('./docx-package', moduleUrl('docx-package'))
  .replace('./delimited-to-markdown', table)
  .replaceAll('./table-file-limits', limits)));

const spreadsheet = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main';
const office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const relationships = 'http://schemas.openxmlformats.org/package/2006/relationships';
const types = 'http://schemas.openxmlformats.org/package/2006/content-types';
function element(namespaceURI, localName, attrs, ...children) {
  return { namespaceURI, localName, children, getAttribute: key => attrs[key] ?? null,
    hasAttribute: key => Object.hasOwn(attrs, key), getAttributeNS: (ns, key) => attrs[ns + key] ?? null };
}
const x = (name, attrs = {}, ...children) => element(spreadsheet, name, attrs, ...children);
const xmlValue = text => ({ ...x('v'), textContent: text });
function calc(ref, style, value, type = '') {
  // The extraction path may detect <f>, but must not read its expression.
  const f = { ...x('f'), get textContent() { throw new Error('Unexpected formula evaluation'); } };
  return x('c', { r: ref, s: style, t: type }, f, ...(value === undefined ? [] : [xmlValue(value)]));
}
const relation = (id, name, target) => element(relationships, 'Relationship', { Id: id, Type: office + '/' + name, Target: target });
const override = (part, kind) => element(types, 'Override', { PartName: '/' + part,
  ContentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.' + kind + '+xml' });
test('Excel display options apply to stored numeric formula values without touching the expression or missing data', async () => {
  const path = 'xl/worksheets/sheet1.xml', stylePath = 'xl/styles.xml';
  const codes = x('row', {r:'2'}, calc('A2','1','123'), calc('B2','2','39448','n'), calc('C2','1','18','str'),
    calc('D2','1','1','b'), calc('E2','1',undefined), calc('F2','2','39448.5'),
    x('c',{r:'G2',s:'1'},xmlValue('19')));
  const parts = [
    ['[Content_Types].xml', element(types,'Types',{},override('xl/workbook.xml','sheet.main'),override(path,'worksheet'),override(stylePath,'styles'))],
    ['_rels/.rels', element(relationships,'Relationships',{},relation('rId1','officeDocument','xl/workbook.xml'))],
    ['xl/workbook.xml',x('workbook',{},x('sheets',{},x('sheet',{name:'Report',[office+'id']:'rId1'})))],
    ['xl/_rels/workbook.xml.rels',element(relationships,'Relationships',{},relation('rId1','worksheet','worksheets/sheet1.xml'),relation('rId2','styles','styles.xml'))],
    [stylePath,x('styleSheet',{},x('numFmts',{},x('numFmt',{numFmtId:'164',formatCode:'00000'}),x('numFmt',{numFmtId:'165',formatCode:'yyyy-mm-dd'})),
      x('cellXfs',{},x('xf',{numFmtId:'0'}),x('xf',{numFmtId:'164'}),x('xf',{numFmtId:'165'})))],
    [path,x('worksheet',{},x('sheetData',{},codes))],
  ];
  const zip = new JSZip(), roots = new Map();
  for (const [part, root] of parts) {
    const marker = '<test' + roots.size + '/>';
    roots.set(marker, root); zip.file(part, marker);
  }
  const previous = globalThis.DOMParser;
  globalThis.DOMParser = class { parseFromString(xml) { return { documentElement: roots.get(xml), getElementsByTagNameNS: () => [] }; } };
  try {
    const book = await openXlsxWorkbook(await zip.generateAsync({type:'arraybuffer',compression:'DEFLATE'}));
    const raw = await book.load(0);
    assert.equal(raw.csv, '"123","39448","18","TRUE","","39448.5","19"');
    assert.equal(raw.missingFormulas,1);
    const padded = await book.load(0,undefined,true);
    assert.equal(padded.csv, '"00123","39448","18","TRUE","","39448.5","00019"');
    assert.equal(padded.zeroPadded,2);
    const dates = await book.load(0,undefined,false,'A2:G2',true);
    assert.equal(dates.csv, '"123","2008-01-01","18","TRUE","","39448.5","19"');
    assert.equal(dates.calendarDates,1);
    assert.equal(dates.missingFormulas,1);
  } finally { globalThis.DOMParser = previous; }
});
