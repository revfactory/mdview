import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import JSZip from 'jszip';
import ts from 'typescript';

function load(name, rewrite = source => source) {
  const source = rewrite(readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8'));
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;
}
const inputUrl = load('docx-input');
const { DOCX_MAX_INPUT } = await import(inputUrl);
const { markdownToDocx } = await import(load('markdown-to-docx', source => source
  .replace("'./docx-input'", JSON.stringify(inputUrl))
  .replace("'./hwp-docx-table-grid'", JSON.stringify(load('hwp-docx-table-grid')))
  .replace("'jszip'", JSON.stringify(import.meta.resolve('jszip')))
  .replace("'marked'", JSON.stringify(import.meta.resolve('marked')))));

const { imageDocumentSource, scanDocumentSource, supportsScanOfficeExport } = await import(load('pdf-scan-document', source => source
  .replace("'./docx-input'", JSON.stringify(inputUrl))));

test('scanned text exports to Word as native normal paragraphs with page markers and inert literal characters', async () => {
  const sample=['00123 &amp; <img src="https://example.invalid/test">','user@example.invalid','-- Literal [x] # abc','https://example.invalid/a','#__& <입력>'];
  const src=scanDocumentSource([{number:7,state:'recognized',text:'  '+sample.join('\r\n')+'\n\n'}, {number:8,state:'original',text:'PDF 원문'}]);
  assert.equal(src.kind,'ready');
  const out=await markdownToDocx(src.markdown,{hwpTables:true});
  assert.equal(out.hasFallback,false);
  const z=await JSZip.loadAsync(out.bytes,{checkCRC32:true});
  const body=await z.file('word/document.xml').async('string');
  assert.doesNotMatch(body,/w:hyperlink|w:tbl|MDViewCode|<img/);
  assert.match(body,/Heading1.*원본 7페이지 \(OCR\).*00123 &amp;amp; &lt;img src="https:\/\/example\.invalid\/test"&gt;.*원본 8페이지 \(PDF 텍스트\).*PDF 원문/);
  assert.doesNotMatch(await z.file('word/_rels/document.xml.rels').async('string'),/example\.invalid|TargetMode/);
});

test('missing or unreviewed OCR pages cannot make a partial office file, and text budgets apply after encoding', () => {
  const good={number:1,state:'recognized',text:'Page one'};
  for(const item of [{state:'low-confidence',text:'Maybe'}, {state:'original-fallback',text:'Footer'}, {state:'failed'}, {state:'empty'}, {state:'original',text:'  '}]) {
    assert.equal(scanDocumentSource([good,{number:2,...item}]).kind,'review');
  }
  assert.equal(scanDocumentSource([]).kind,'review');
  assert.equal(scanDocumentSource([{...good,text:'&'.repeat(Math.floor(DOCX_MAX_INPUT/5)+1)}]).kind,'limit');
  assert.equal(scanDocumentSource([{...good,text:'한'.repeat(Math.floor(DOCX_MAX_INPUT/3)+1)}]).kind,'limit');
  assert.equal(scanDocumentSource([{...good,text:'x'.repeat(DOCX_MAX_INPUT+1)}]).kind,'limit');
});

test('the same-page scan recovery offers Word in English without changing Korean or standalone behavior', () => {
  assert.equal(supportsScanOfficeExport('en', true), true);
  assert.equal(supportsScanOfficeExport('ko', true), false);
  assert.equal(supportsScanOfficeExport('en', false), true);
  assert.equal(supportsScanOfficeExport('ko', false), true);
});

test('English OCR Word has English page markers, language, and literal recognized numbers', async () => {
  const src=scanDocumentSource([{number:3,state:'recognized',text:'Invoice 00123'}, {number:4,state:'original',text:'<draft>'}], 'en');
  assert.equal(src.kind,'ready');
  const out=await markdownToDocx(src.markdown,{hwpTables:true,proofingLocale:'en'});
  assert.equal(out.hasFallback,false);
  const z=await JSZip.loadAsync(out.bytes,{checkCRC32:true});
  const body=await z.file('word/document.xml').async('string');
  assert.match(body,/Heading1.*Page 3 \(OCR\).*Invoice 00123.*Page 4 \(PDF text\).*&lt;draft&gt;/);
  assert.match(await z.file('word/styles.xml').async('string'),/w:val="en-US"/);
  assert.equal(scanDocumentSource([{number:1,state:'original-fallback',text:'only a header'}], 'en').kind,'review');
});

test('image OCR Word output is literal editable text without PDF headings or external objects', async () => {
  const source = imageDocumentSource('Invoice 00123\r\n**draft** <img src="https://example.invalid">\n한글 검수', 70);
  assert.equal(source.kind, 'ready');
  const result = await markdownToDocx(source.markdown, { hwpTables: true, proofingLocale: 'en' });
  assert.equal(result.hasFallback, false);
  const zip = await JSZip.loadAsync(result.bytes, { checkCRC32: true });
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /Invoice 00123.*\*\*draft\*\* &lt;img src="https:\/\/example\.invalid"&gt;.*한글 검수/);
  assert.doesNotMatch(xml, /Heading1|w:hyperlink|w:tbl|w:drawing/);
  assert.doesNotMatch(await zip.file('word/_rels/document.xml.rels').async('string'), /example\.invalid|TargetMode="External"/);
  assert.match(await zip.file('word/styles.xml').async('string'), /en-US/);
  for (const confidence of [69.9, NaN, Infinity]) assert.equal(imageDocumentSource('Draft', confidence).kind, 'review');
  assert.equal(imageDocumentSource('   ', 97).kind, 'review');
  assert.equal(imageDocumentSource('&'.repeat(Math.floor(DOCX_MAX_INPUT / 5) + 1), 99).kind, 'limit');
  assert.equal(imageDocumentSource('한'.repeat(Math.floor(DOCX_MAX_INPUT / 3) + 1), 99).kind, 'limit');
});
