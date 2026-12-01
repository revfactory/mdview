import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { Marked } from 'marked';
import ts from 'typescript';

// This test substitutes the bounded package reader and DOM for deterministic
// tree fixtures. Browser QA separately opens real .docx ZIPs with DOMParser.
const Word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const Types = 'http://schemas.openxmlformats.org/package/2006/content-types';
const Rels = 'http://schemas.openxmlformats.org/package/2006/relationships';
const Office = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument';
const Main = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const el = (localName, children = [], textContent = '', attrs = {}, namespaceURI = Word) => ({
  localName, children, textContent, namespaceURI, getAttribute: key => attrs[key] ?? null,
  getAttributeNS: (ns, key) => ns === Word ? attrs[key] ?? null : null,
});
const types = el('Types', [el('Override', [], '', {PartName: '/word/document.xml', ContentType: Main}, Types)], '', {}, Types);
const rels = el('Relationships', [el('Relationship', [], '', {Type: Office, Target: 'word/document.xml'}, Rels)], '', {}, Rels);
const p = text => el('p', [el('r', [el('t', [], text)])]);
const c = (text, props = []) => el('tc', [el('tcPr', props), p(text)]);
const row = (cells, header) => el('tr', [...(header ? [el('trPr', [el('tblHeader')])] : []), ...cells]);
const source = readFileSync(new URL('../src/lib/docx-to-markdown.ts', import.meta.url), 'utf8').replace(
  "import { DOCX_MAX_BYTES, readDocxParts } from './docx-package';",
  "const DOCX_MAX_BYTES = 16 * 1024 * 1024; const readDocxParts = async () => ({ contentTypesXml: 'types', relationshipsXml: 'rels', documentXml: 'body' });",
);
const script = ts.transpileModule(source, {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext}}).outputText;
const { docxToMarkdown } = await import('data:text/javascript;base64,' + Buffer.from(script).toString('base64'));
async function convert(t, before, after) {
  const root = el('document', [el('body', [...(before ? [p(before)] : []), el('tbl', t), ...(after ? [p(after)] : [])])]);
  const previous = globalThis.DOMParser;
  globalThis.DOMParser = class {
    parseFromString(which) {
      return { documentElement: ({types, rels, body: root})[which], doctype: null, getElementsByTagNameNS: () => [] };
    }
  };
  try { return await docxToMarkdown(new ArrayBuffer(0)); }
  finally { globalThis.DOMParser = previous; }
}
const onlyTable = (md) => new Marked({gfm: true}).lexer(md).find(x => x.type === 'table');

test('simple unmarked Word table preserves every data row underneath synthetic headings', async () => {
  const result = await convert([
    row([c('00123'), c('김|유리')]),
    row([c(''), c('A&B')]),
  ], '앞', '뒤');
  assert.deepEqual(result, {
    markdown: '앞\n\n| 열 1 | 열 2 |\n| --- | --- |\n| 00123 | 김\\|유리 |\n|  | A&amp;B |\n\n뒤\n',
    omitted: [], addedTableHeaders: true,
  });
  const table = onlyTable(result.markdown);
  assert.deepEqual(table.rows.map(r => r.map(cell => cell.text)), [['00123', '김|유리'], ['', 'A&amp;B']]);
});

test('explicit Word header is preserved without generating labels', async () => {
  const result = await convert([row([c('번호')], true), row([c('00004')])]);
  assert.equal(result.addedTableHeaders, false);
  assert.deepEqual(result.omitted, []);
  assert.deepEqual(onlyTable(result.markdown).header.map(cell => cell.text), ['번호']);
  assert.deepEqual(onlyTable(result.markdown).rows[0].map(cell => cell.text), ['00004']);
});

test('merged, multi-header and single-row tables keep existing plain-text fallback', async () => {
  for (const [rows, expected] of [
    [[row([c('제목', [el('gridSpan')])]), row([c('본문')])], '제목\n\n본문\n'],
    [[row([c('제목')], true), row([c('둘째')], true)], '제목\n\n둘째\n'],
    [[row([c('단일')])], '단일\n'],
  ]) {
    const result = await convert(rows);
    assert.deepEqual(result, {markdown: expected, omitted: ['table'], addedTableHeaders: false});
    assert.equal(onlyTable(result.markdown), undefined);
  }
});
