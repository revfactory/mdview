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
const OfficeNamespace = Office.replace(/\/officeDocument$/, '');
const Main = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const el = (localName, children = [], textContent = '', attrs = {}, namespaceURI = Word) => ({
  localName, children, textContent, namespaceURI, getAttribute: key => attrs[key] ?? null,
  getAttributeNS: (ns, key) => ns === Word ? attrs[key] ?? null : ns === OfficeNamespace && key === 'id' ? attrs.linkId ?? null : null,
});
const types = el('Types', [el('Override', [], '', {PartName: '/word/document.xml', ContentType: Main}, Types)], '', {}, Types);
const rels = el('Relationships', [el('Relationship', [], '', {Type: Office, Target: 'word/document.xml'}, Rels)], '', {}, Rels);
const p = text => el('p', [el('r', [el('t', [], text)])]);
const c = (text, props = []) => el('tc', [el('tcPr', props), p(text)]);
const row = (cells, header) => el('tr', [...(header ? [el('trPr', [el('tblHeader')])] : []), ...cells]);
const numberingTypes = el('Types', [...types.children, el('Override', [], '', {
  PartName: '/word/numbering.xml',
  ContentType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml',
}, Types)], '', {}, Types);
const binding = (target = 'numbering.xml', targetMode = '') => el('Relationships', [el('Relationship', [], '', {
  Type: Office.replace(/officeDocument$/, 'numbering'), Target: target, TargetMode: targetMode,
}, Rels)], '', {}, Rels);
const wp = (name, val) => el(name, [], '', {val});
const numberedParagraph = (text, id = '1', level = '0') => el('p', [
  el('pPr', [el('numPr', [wp('ilvl', level), wp('numId', id)])]), ...p(text).children,
]);
function bulletDefinitions({format = 'bullet', marker = '•', levelExtras = [], numExtras = [], duplicates = false} = {}) {
  const abstract = el('abstractNum', [
    el('lvl', [wp('numFmt', format), wp('lvlText', marker), ...levelExtras], '', {ilvl: '0'}),
  ], '', {abstractNumId: '0'});
  const num = el('num', [wp('abstractNumId', '0'), ...numExtras], '', {numId: '1'});
  return el('numbering', [abstract, num, ...(duplicates ? [num] : [])]);
}
const source = readFileSync(new URL('../src/lib/docx-to-markdown.ts', import.meta.url), 'utf8').replace(
  "import { DOCX_MAX_BYTES, readDocxParts } from './docx-package';",
  "const DOCX_MAX_BYTES = 16 * 1024 * 1024; const readDocxParts = async (_buffer, _signal, includeNumbering, includeNotes, includeLinks) => ({ ...(includeLinks ? {linkRelationshipsXml: 'linkRels'} : {}), contentTypesXml: 'types', relationshipsXml: 'rels', documentXml: 'body', ...(includeNumbering && globalThis.mdviewTestListParts ? {listParts: {documentRelationshipsXml: 'listRelations', numberingXml: 'numbering'}} : {}), ...(includeNotes && globalThis.mdviewTestNoteParts ? {noteParts: {documentRelationshipsXml: 'noteRelations', footnotesXml: 'footnotes', endnotesXml: 'endnotes'}} : {}) });",
);
const script = ts.transpileModule(source, {compilerOptions: {target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext}}).outputText;
const { docxToMarkdown } = await import('data:text/javascript;base64,' + Buffer.from(script).toString('base64'));
async function convert(t, before, after, options) {
  return convertBody([...(before ? [p(before)] : []), el('tbl', t), ...(after ? [p(after)] : [])], options);
}
async function convertBody(blocks, options, listParts, notes) {
  const root = el('document', [el('body', blocks)]);
  const previous = globalThis.DOMParser;
  globalThis.mdviewTestListParts = !!listParts;
  globalThis.mdviewTestNoteParts = !!notes;
  globalThis.DOMParser = class {
    parseFromString(which) {
      return { documentElement: ({
        types: notes?.types ?? (listParts && listParts.mime !== false ? numberingTypes : types),
        rels, body: root, linkRels: notes?.linkRels, listRelations: listParts?.binding ?? binding(),
        numbering: listParts?.definitions ?? bulletDefinitions(),
        ...notes?.xml,
      })[which], doctype: null, getElementsByTagNameNS: () => [] };
    }
  };
  try { return await docxToMarkdown(new ArrayBuffer(0), undefined, options); }
  finally { globalThis.DOMParser = previous; delete globalThis.mdviewTestListParts; delete globalThis.mdviewTestNoteParts; }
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

test('English synthetic Word headers do not translate or strip original cells', async () => {
  const rows = [row([c('00123'), c('한글')]), row([c(''), c('Ready')])];
  const en = await convert(rows, 'Original', undefined, { headerLocale: 'en' });
  const ko = await convert(rows, 'Original');
  assert.equal(en.markdown, ko.markdown.replace('| 열 1 | 열 2 |', '| Column 1 | Column 2 |'));
  assert.deepEqual(onlyTable(en.markdown).rows.map(r => r.map(cell => cell.text)), [['00123', '한글'], ['', 'Ready']]);
  assert.equal(en.addedTableHeaders, true);
});

test('explicit Word header is preserved without generating labels', async () => {
  const result = await convert([row([c('번호')], true), row([c('00004')])]);
  assert.equal(result.addedTableHeaders, false);
  assert.deepEqual(result.omitted, []);
  assert.deepEqual(onlyTable(result.markdown).header.map(cell => cell.text), ['번호']);
  assert.deepEqual(onlyTable(result.markdown).rows[0].map(cell => cell.text), ['00004']);
});

test('one-row Word tables retain labels, blank cells and leading zeros in either locale', async () => {
  for (const [headerLocale, headers] of [['ko', ['열 1', '열 2', '열 3']], ['en', ['Column 1', 'Column 2', 'Column 3']]]) {
    const result = await convert([row([c('품번 | ID'), c(''), c('00123')])], 'Before', 'After', { headerLocale });
    const table = onlyTable(result.markdown);
    assert.deepEqual(table?.header.map(cell => cell.text), headers);
    assert.deepEqual(table.rows.map(cells => cells.map(cell => cell.text)), [['품번 | ID', '', '00123']]);
    assert.deepEqual(result.omitted, []);
    assert.equal(result.addedTableHeaders, true);
    assert.ok(result.markdown.startsWith('Before\n\n') && result.markdown.endsWith('\n\nAfter\n'));
  }
});

test('one-row Word header stays a header, but blank and merged rows are not synthesized', async () => {
  const header = await convert([row([c('Category'), c('번호')], true)]);
  assert.equal(header.addedTableHeaders, false);
  assert.deepEqual(header.omitted, []);
  assert.deepEqual(onlyTable(header.markdown)?.header.map(cell => cell.text), ['Category', '번호']);
  assert.deepEqual(onlyTable(header.markdown)?.rows, []);
  for (const cells of [[c(''), c('')], [c('Merged', [wp('gridSpan', '2')])]]) {
    const result = await convert([row(cells)], 'Before');
    assert.equal(onlyTable(result.markdown), undefined);
    assert.deepEqual(result.omitted, ['table']);
  }
});

test('strict Markdown batch can keep one-row grids without relaxing coverage warnings', async () => {
  const options = { strictContent: true, joinTableCellParagraphs: true, preserveSingleRowTables: true, headerLocale: 'en' };
  const data = await convert([row([c('00123'), c(''), c('A|B')])], 'Start', 'End', options);
  assert.deepEqual(data.omitted, []);
  assert.equal(data.addedTableHeaders, true);
  assert.deepEqual(onlyTable(data.markdown)?.rows[0].map(cell => cell.text), ['00123', '', 'A|B']);
  const header = await convert([row([c('Name')], true)], 'Start', undefined, options);
  assert.equal(header.addedTableHeaders, false);
  assert.deepEqual(onlyTable(header.markdown)?.header.map(cell => cell.text), ['Name']);
  const merged = await convert([row([c('Merged', [wp('gridSpan', '2')])])], 'Start', undefined, options);
  assert.deepEqual(merged.omitted, ['table']);
  assert.equal(onlyTable(merged.markdown), undefined);
  const warning = await convertBody([p('Start'), el('ins', [p('not extracted')]), el('altChunk'),
    el('tbl', [row([c('0007')])])], options);
  assert.deepEqual(warning.omitted, ['revision', 'objects']);
  assert.equal(onlyTable(warning.markdown)?.rows[0][0].text, '0007');
  assert.doesNotMatch(warning.markdown, /not extracted/);
  const strictDefault = await convert([row([c('0007')])], 'Start', undefined, { strictContent: true });
  assert.deepEqual(strictDefault.omitted, ['table']);
  assert.equal(onlyTable(strictDefault.markdown), undefined);
});

test('merged and multi-header tables keep existing plain-text fallback', async () => {
  for (const [rows, expected] of [
    [[row([c('제목', [el('gridSpan')])]), row([c('본문')])], '제목\n\n본문\n'],
    [[row([c('제목')], true), row([c('둘째')], true)], '제목\n\n둘째\n'],
  ]) {
    const result = await convert(rows);
    assert.deepEqual(result, {markdown: expected, omitted: ['table'], addedTableHeaders: false});
    assert.equal(onlyTable(result.markdown), undefined);
  }
});


test('a document-specific table formatter receives only actual rows and can preserve a one-cell table', async () => {
  const recorded = [];
  const options = { renderRectangularTable(rows, header) {
    recorded.push({ rows, header });
    return '<table>actual rows</table>';
  } };
  const result = await convert([row([c('0007'), c('김|유리')]), row([c(''), c('A&B')])], '앞', '뒤', options);
  assert.deepEqual(recorded[0], { rows: [['0007', '김\\|유리'], ['', 'A&amp;B']], header: false });
  assert.equal(result.addedTableHeaders, false);
  assert.deepEqual(result.omitted, []);
  assert.match(result.markdown, /^앞\n\n<table>actual rows<\/table>\n\n뒤/);
  const single = await convert([row([c('한 셀')])], '', '', options);
  assert.deepEqual(recorded[1], { rows: [['한 셀']], header: false });
  assert.deepEqual(single.omitted, []);
});

test('strict document conversion flags unknown content but not proofing and bookmark markers as objects', async () => {
  const visible = text => el('r', [el('t', [], text)]);
  const notes = el('p', [el('bookmarkStart'), visible('보존'), el('proofErr')]);
  const formula = el('p', [visible('식 있음'), el('oMath', [], '', {}, 'urn:synthetic-math')]);
  const rows = item => [row([el('tc', [item])]), row([c('둘째')])];
  assert.doesNotMatch((await convert(rows(notes), '', '', { strictContent: true })).omitted.join(','), /objects/);
  assert.match((await convert(rows(formula), '', '', { strictContent: true })).omitted.join(','), /objects/);
  assert.doesNotMatch((await convert(rows(formula), '', '')).omitted.join(','), /objects/);
});

test('only the HWPX target receives decoded native span declarations', async () => {
  let recorded;
  const start = [el('gridSpan', [], '', { val: '2' }), el('vMerge', [], '', { val: 'restart' })];
  const end = [el('gridSpan', [], '', { val: '2' }), el('vMerge')];
  const rows = [el('tblGrid', [el('gridCol'), el('gridCol'), el('gridCol')]),
    row([c('가로 세로 & <셀>', start), c('앞')]), row([c('', end), c('뒤')])];
  const options = {
    strictContent: true,
    renderRectangularTable() { throw Error('merged is not rectangular'); },
    renderSpannedTable(cells, header, columns) {
      recorded = { cells, header, columns };
      return '<table>native shape</table>';
    },
  };
  const result = await convert(rows, '', '', options);
  assert.deepEqual(recorded, { header: false, columns: 3, cells: [
    [{ text: '가로 세로 &amp; &lt;셀&gt;', columns: 2, vertical: 'restart' }, { text: '앞', columns: 1, vertical: 'none' }],
    [{ text: '', columns: 2, vertical: 'continue' }, { text: '뒤', columns: 1, vertical: 'none' }],
  ] });
  assert.deepEqual(result.omitted, []);
  assert.match(result.markdown, /native shape/);
  const ordinary = await convert(rows);
  assert.deepEqual(ordinary.omitted, ['table']);
  assert.doesNotMatch(ordinary.markdown, /native shape|<table/);
});

test('nonempty continuations including structural breaks and tracked cell merges fall back safely', async () => {
  const v = el('vMerge');
  const start = c('시작', [el('vMerge', [], '', { val: 'restart' })]);
  const tc = el('tc',[el('tcPr',[v]), el('p',[el('r',[el('br')])])]);
  const opts = { strictContent: true, renderSpannedTable: () => { throw Error('unsafe geometry accepted'); } };
  const result = await convert([row([start]),row([tc])], '', '', opts);
  assert.deepEqual(result.omitted, ['table']);
  assert.match(result.markdown, /시작/);
  const tracked = await convert([row([c('변경 표', [el('cellMerge')])]),row([c('원본')])], '', '', { strictContent: true });
  assert.ok(tracked.omitted.includes('revision'));
});

test('Word cells with several simple paragraphs stay in the original Markdown table', async () => {
  const cells = [
    row([c('ID'), c('메모')], true),
    row([c('00123'), el('tc', [p('첫 단락'), p(''), p('둘째 | 세부')])]),
    row([c('00004'), c('')]),
  ];
  const result = await convert(cells, '앞', '뒤');
  const table = onlyTable(result.markdown);
  assert.deepEqual(table.header.map(cell => cell.text), ['ID', '메모']);
  assert.deepEqual(table.rows.map(r => r.map(cell => cell.text)), [
    ['00123', '첫 단락 둘째 | 세부'],
    ['00004', ''],
  ]);
  assert.deepEqual(result.omitted, ['format']);
  assert.match(result.markdown, /^앞\n\n\| ID \| 메모 \|[\s\S]+\n\n뒤\n$/);
});

test('the strict Word to HWPX path retains its fallback for multi-paragraph cells', async () => {
  const result = await convert([
    row([c('ID'), c('메모')], true),
    row([c('00123'), el('tc', [p('첫 단락'), p('둘째 단락')])]),
  ], '', '', {
    strictContent: true,
    renderRectangularTable() { throw new Error('must not change strict conversion'); },
  });
  assert.equal(result.markdown, 'ID\n\n메모\n\n00123\n\n첫 단락 둘째 단락\n');
  assert.deepEqual(result.omitted, ['table']);
});

test('Markdown batches can preserve multi-paragraph cells without relaxing strict content coverage', async () => {
  const multi = el('tc', [p('첫 문단'), p('두 번째 | 셀')]);
  const note = el('p', [el('r', [el('t', [], '표 안의 글'), el('oMath', [], '', {}, 'urn:synthetic-math')])]);
  const exact = [row([c('ID'), c('Memo')], true), row([c('00123'), multi]), row([c('00004'), c('')])];
  const opts = { strictContent: true, joinTableCellParagraphs: true };
  const saved = await convert(exact, '', '', opts);
  assert.deepEqual(onlyTable(saved.markdown)?.rows.map(r => r.map(cell => cell.text)), [
    ['00123', '첫 문단 두 번째 | 셀'], ['00004', ''],
  ]);
  assert.deepEqual(saved.omitted, ['format']);
  const partial = await convert([exact[0], row([c('00234'), el('tc', [note, p('later')])])], '', '', opts);
  assert.ok(onlyTable(partial.markdown));
  assert.deepEqual(partial.omitted, ['objects', 'format']);
});

test('Word strike preserves combined and neighboring actual runs, but not disabled or hidden formatting', async () => {
  const props = (...p) => el('rPr', p);
  const value = t => el('t', [], t);
  const line = el('p', [
    el('r', [props(el('strike')), value('가격 00123 ')]),
    el('r', [props(el('dstrike'), el('b')), value('<old>|~~')]),
    el('r', [props(el('strike')), el('br'), value('변경됨')]),
    el('r', [props(el('strike', [], '', { val: '0' })), value(' 현재')]),
    el('r', [props(el('strike'), el('vanish')), value('숨김 글자')]),
  ]);
  const rows = [row([el('tc', [line])]), row([c('완료')])];
  const result = await convert(rows, '', '');
  const html = new Marked({ gfm: true }).parse(result.markdown);
  assert.match(html, /<del>가격 00123 <strong>&lt;old&gt;\|~~<\/strong><\/del> <del>변경됨<\/del> 현재/);
  assert.doesNotMatch(html, /숨김 글자|<old>/);
  const hwpx = await convert(rows, '', '', { preserveStrikethrough: false });
  assert.match(hwpx.markdown, /가격 00123/);
  assert.doesNotMatch(new Marked({ gfm: true }).parse(hwpx.markdown), /<del>/);
  assert.ok(hwpx.omitted.includes('format'));
});

test('empty Word content carries a revision hint without changing the empty error code', async () => {
  const inserted = el('ins', [el('r', [el('t', [], 'pending insertion')])]);
  const deleted = el('del', [el('r', [el('delText', [], 'pending deletion')])]);
  const tracked = el('p', [inserted, deleted]);
  const active = await convertBody([p('Keep 00123'), tracked]);
  assert.deepEqual(active, { markdown: 'Keep 00123\n', omitted: ['revision'], addedTableHeaders: false });
  await assert.rejects(convertBody([tracked]), { message: 'DOCX_EMPTY', hasOmittedRevisions: true });
  await assert.rejects(convertBody([p('  ')]), { message: 'DOCX_EMPTY', hasOmittedRevisions: false });
  const resolved = await convertBody([p('Keep 00123'), p('Accepted sentence')]);
  assert.deepEqual(resolved, { markdown: 'Keep 00123\n\nAccepted sentence\n', omitted: [], addedTableHeaders: false });
});

test('explicit flat Word bullets become one Markdown list with the original order and text', async () => {
  const result = await convertBody([
    p('Checklist'), numberedParagraph('00123 김유리'), numberedParagraph('00456 Ready'), p('Unchanged'),
  ], {strictContent: true}, {});
  assert.equal(result.markdown, 'Checklist\n\n- 00123 김유리\n- 00456 Ready\n\nUnchanged\n');
  assert.deepEqual(result.omitted, []);
  const list = new Marked({gfm: true}).lexer(result.markdown).find(t => t.type === 'list');
  assert.equal(list.ordered, false);
  assert.deepEqual(list.items.map(item => item.text), ['00123 김유리', '00456 Ready']);
});

test('style-only, nested, numbered, overridden or ambiguous lists never become flat bullets', async () => {
  const source = [numberedParagraph('First'), numberedParagraph('Second')];
  for (const [blocks, options, lists] of [
    [source, {}, undefined],
    [source, {preserveSimpleBullets: false}, {}],
    [source, {}, {mime: false}],
    [source, {}, {binding: binding('numbering.xml', 'External')}],
    [source, {}, {binding: binding('unexpected.xml')}],
    [source, {}, {definitions: bulletDefinitions({format: 'decimal', marker: '%1.'})}],
    [source, {}, {definitions: bulletDefinitions({levelExtras: [wp('lvlPicBulletId', '0')]})}],
    [source, {}, {definitions: bulletDefinitions({numExtras: [el('lvlOverride', [el('lvl')], '', {ilvl: '0'})]})}],
    [source, {}, {definitions: bulletDefinitions({duplicates: true})}],
    [[numberedParagraph('First'), numberedParagraph('Second', '1', '1')], {}, {}],
  ]) {
    const result = await convertBody(blocks, options, lists);
    assert.equal(result.markdown, 'First\n\nSecond\n');
    assert.deepEqual(result.omitted, ['format']);
  }
  const styleOnly = el('p', [el('pPr', [wp('pStyle', 'ListBullet')]), ...p('Plain text').children]);
  assert.equal((await convertBody([styleOnly], {}, {})).markdown, 'Plain text\n');
});

test('a simple Word decimal list retains its starting number and continuation indentation', async () => {
  const second = numberedParagraph('다음 단계');
  second.children[1].children.push(el('br'), el('t', [], 'continuation'));
  const definitions = bulletDefinitions({format: 'decimal', marker: '%1.', levelExtras: [wp('start', '9')]});
  for (const headerLocale of ['en', 'ko']) {
    const out = await convertBody([p('Before'), numberedParagraph('00123 첫 단계'), second, p('After')], {headerLocale}, {definitions});
    assert.equal(out.markdown, 'Before\n\n9. 00123 첫 단계\n10. 다음 단계  \n    continuation\n\nAfter\n');
    assert.deepEqual(out.omitted, []);
    const list = new Marked({gfm: true}).lexer(out.markdown).find(t => t.type === 'list');
    assert.equal(list.start, 9);
    assert.equal(list.items.length, 2);
  }
});

test('an explicit level-zero Word restart sets the start of a whole flat list in single and batch Markdown', async () => {
  const definitions = bulletDefinitions({format: 'decimal', marker: '%1.', levelExtras: [wp('start', '1')],
    numExtras: [el('lvlOverride', [wp('startOverride', '12')], '', {ilvl: '0'})]});
  for (const options of [{headerLocale: 'ko'}, {headerLocale: 'en', strictContent: true, preserveSimpleDecimalLists: true}]) {
    const out = await convertBody([numberedParagraph('00123 재개'), numberedParagraph('Second')], options, {definitions});
    assert.deepEqual(out, {markdown: '12. 00123 재개\n13. Second\n', omitted: [], addedTableHeaders: false});
    assert.equal(new Marked({gfm: true}).lexer(out.markdown)[0].start, 12);
  }
});

test('Word decimal lists using a closing parenthesis retain the delimiter and restart in Markdown', async () => {
  const definitions = bulletDefinitions({format: 'decimal', marker: '%1)', levelExtras: [wp('start', '1')],
    numExtras: [el('lvlOverride', [wp('startOverride', '9')], '', {ilvl: '0'})]});
  const second = numberedParagraph('다음');
  second.children[1].children.push(el('br'), el('t', [], 'continuation'));
  const blocks = [p('Before'), numberedParagraph('첫 00123'), second, p('After')];
  for (const options of [{headerLocale: 'ko'}, {headerLocale: 'en', strictContent: true, preserveSimpleDecimalLists: true}]) {
    const out = await convertBody(blocks, options, {definitions});
    assert.deepEqual(out, {
      markdown: 'Before\n\n9) 첫 00123\n10) 다음  \n    continuation\n\nAfter\n',
      omitted: [], addedTableHeaders: false,
    });
    const list = new Marked({gfm: true}).lexer(out.markdown).find(t => t.type === 'list');
    assert.equal(list.start, 9);
    assert.equal(list.items.length, 2);
  }
  const strict = await convertBody(blocks, {strictContent: true}, {definitions});
  assert.doesNotMatch(strict.markdown, /^9[).] /m);
  assert.ok(strict.omitted.includes('format'));
});

test('decimal numbering is never guessed for reused IDs, ambiguous overrides or the strict Office path', async () => {
  const list = [numberedParagraph('First'), numberedParagraph('Second')];
  const opts = {format: 'decimal', marker: '%1.', levelExtras: [wp('start', '9')]};
  for (const [blocks, options, definitions] of [
    [[list[0], p('Interlude'), list[1]], {}, bulletDefinitions(opts)],
    [[...list, el('sdt', [el('sdtContent', [numberedParagraph('Other')])])], {}, bulletDefinitions(opts)],
    [list, {strictContent: true}, bulletDefinitions(opts)],
    [list, {}, bulletDefinitions({...opts, marker: '(%1)'})],
    [list, {}, bulletDefinitions({...opts, levelExtras: [wp('start', '999999999')]})],
    [list, {}, bulletDefinitions({...opts, numExtras: [el('lvlOverride', [wp('startOverride', '2')], '', {ilvl: '1'})]})],
    [list, {}, bulletDefinitions({...opts, numExtras: [el('lvlOverride', [wp('startOverride', '2'), el('lvl')], '', {ilvl: '0'})]})],
    [list, {}, bulletDefinitions({...opts, numExtras: [el('lvlOverride', [wp('startOverride', '2')], '', {ilvl: '0'}), el('lvlOverride', [wp('startOverride', '3')], '', {ilvl: '0'})]})],
    [list, {}, bulletDefinitions({...opts, numExtras: [el('lvlOverride', [wp('startOverride', '999999999')], '', {ilvl: '0'})]})],
  ]) {
    const out = await convertBody(blocks, options, {definitions});
    assert.match(out.markdown, /First/);
    assert.match(out.markdown, /Second/);
    assert.doesNotMatch(out.markdown, /^\d+[.)] /m);
    assert.ok(out.omitted.includes('format'));
  }
});

test('batch Markdown opts into decimal markers without suppressing real omissions', async () => {
  const definitions = bulletDefinitions({format: 'decimal', marker: '%1.', levelExtras: [wp('start', '9')]});
  const nodes = [numberedParagraph('첫 단계'), numberedParagraph('Second')];
  const options = {strictContent: true, preserveSimpleDecimalLists: true, joinTableCellParagraphs: true};
  const clean = await convertBody(nodes, options, {definitions});
  assert.deepEqual(clean, {markdown: '9. 첫 단계\n10. Second\n', omitted: [], addedTableHeaders: false});
  const partial = await convertBody([...nodes, el('p', [el('r', [el('drawing')])])], options, {definitions});
  assert.equal(partial.markdown, clean.markdown);
  assert.deepEqual(partial.omitted, ['objects']);
  const office = await convertBody(nodes, {strictContent: true, preserveSimpleBullets: false}, {definitions});
  assert.equal(office.markdown, '첫 단계\n\nSecond\n');
  assert.deepEqual(office.omitted, ['format']);
});

const fieldMark = type => el('fldChar', [], '', { fldCharType: type });
const wordRun = (...parts) => el('r', parts);
const wordText = text => el('t', [], text);
const fieldInstruction = code => el('instrText', [], code);

test('Word field results stay readable without interpreting field codes or destinations', async () => {
  const crossReference = el('p', [
    wordRun(wordText('See '), fieldMark('begin'), fieldInstruction('REF hidden_anchor')),
    wordRun(wordText('non-result content')),
    wordRun(fieldMark('separate'), wordText('Appendix 00123')),
    wordRun(fieldMark('end'), wordText(' for details.')),
  ]);
  const simple = el('p', [wordRun(wordText('Updated: ')), el('fldSimple', [
    wordRun(wordText('2026-12-11')),
  ], '', { instr: 'DATE hidden_switch' })]);
  const markdown = 'See Appendix 00123 for details.\n\nUpdated: 2026-12-11\n';
  for (const strictContent of [false, true]) {
    const result = await convertBody([crossReference, simple], { strictContent });
    assert.equal(result.markdown, markdown);
    assert.deepEqual(result.omitted, [strictContent ? 'objects' : 'format']);
  }
});

test('nested Word field results only appear when all enclosing results are visible', async () => {
  const result = await convertBody([el('p', [
    wordRun(fieldMark('begin'), fieldInstruction('IF internal'), fieldMark('begin'), fieldInstruction('REF excluded'),
      fieldMark('separate'), wordText('hidden nested result'), fieldMark('end')),
    wordRun(fieldMark('separate'), wordText('Total '), fieldMark('begin'), fieldInstruction('REF sum'),
      fieldMark('separate'), wordText('00456'), fieldMark('end'), fieldMark('end')),
    wordRun(wordText(' remains.')),
  ]), el('p', [
    wordRun(fieldMark('begin'), fieldInstruction('no current result'), wordText('not visible'), fieldMark('end')),
    wordRun(wordText('After.')),
  ])]);
  assert.equal(result.markdown, 'Total 00456 remains.\n\nAfter.\n');
  assert.deepEqual(result.omitted, ['format']);
});

test('a Word table cell containing only a cached field result is not blank', async () => {
  const date = el('fldSimple', [wordRun(wordText('2026-12-11'))], '', { instr: 'DATE' });
  const result = await convert([
    row([c('ID'), c('Due date')], true),
    row([c('00123'), el('tc', [el('p', [date])])]),
  ], null, null, { headerLocale: 'en' });
  assert.match(result.markdown, /\| 00123 \| 2026-12-11 \|/);
  assert.deepEqual(result.omitted, ['format']);
});

test('Word plain text form values stay in reading order in body, inline, and ordinary table cells', async () => {
  const textBox = (children, extra = []) => el('sdt', [
    el('sdtPr', [wp('alias', 'Not document text'), el('text'), ...extra]),
    el('sdtContent', children),
  ]);
  const inline = textBox([...p('00123').children], [wp('showingPlcHdr', '0')]);
  const memo = textBox([p('메모 첫줄'), p('메모 둘째줄')]);
  const inCell = el('tc', [el('p', [textBox(p('김|유리').children)])]);
  const body = [
    el('p', [...p('Ref: ').children, inline, ...p(' / closed').children]), memo,
    el('tbl', [row([c('사람')], true), row([inCell])]), p('End'),
  ];
  const out = await convertBody(body, {headerLocale: 'en'});
  assert.equal(out.markdown, 'Ref: 00123 / closed\n\n메모 첫줄\n\n메모 둘째줄\n\n| 사람 |\n| --- |\n| 김\\|유리 |\n\nEnd\n');
  assert.deepEqual(out.omitted, ['format']);
  const strict = await convertBody(body, {strictContent: true});
  assert.doesNotMatch(strict.markdown, /00123|메모|김/);
  assert.ok(strict.omitted.includes('objects'));
});

test('Word placeholders, bound or nontext controls, foreign properties and nested controls stay excluded', async () => {
  const field = (properties, items = [p('DO NOT EMIT').children[0]]) => el('sdt', [
    el('sdtPr', properties), el('sdtContent', items),
  ]);
  const rejected = [
    field([el('text'), el('showingPlcHdr')]), field([el('text'), el('dataBinding')]),
    field([el('date')]), field([el('richText')]), field([el('text'), el('picture')]),
    field([el('text'), el('text')]), field([el('text', [], '', {}, 'urn:foreign')]),
    field([el('text')], [field([el('text')])]),
    field([el('text')], [el('r', [el('fldChar', [], '', {fldCharType:'begin'})])]),
  ];
  for (const control of rejected) {
    const out = await convertBody([el('p', [control, ...p('Visible ordinary text').children])]);
    assert.equal(out.markdown, 'Visible ordinary text\n');
    assert.deepEqual(out.omitted, ['format']);
  }
  await assert.rejects(convertBody([el('p', [rejected[0]])]), /DOCX_EMPTY/);
});

test('single DOCX Markdown keeps nested table text once in source order, without inventing table geometry', async () => {
  const inner = el('tbl', [
    row([c('00123 | 값'), el('tc', [p('첫째'), el('tbl', [row([c('깊은 값')])]), p('마지막')])]),
    row([c('00009'), c('')]),
  ]);
  const rows = [row([el('tc', [p('셀 앞'), inner, p('셀 뒤')]), c('같은 행')]), row([c('다음 행'), c('끝')])];
  const expected = '문서 앞\n\n셀 앞 00123 \\| 값 첫째 깊은 값 마지막 00009 셀 뒤\n\n같은 행\n\n다음 행\n\n끝\n\n문서 뒤\n';
  for (const headerLocale of ['ko', 'en']) {
    const result = await convert(rows, '문서 앞', '문서 뒤', {headerLocale});
    assert.deepEqual(result, {markdown: expected, omitted: ['table'], addedTableHeaders: false});
    assert.equal(onlyTable(result.markdown), undefined);
  }
  const strict = await convert(rows, '문서 앞', '문서 뒤', {strictContent: true, joinTableCellParagraphs: true});
  assert.doesNotMatch(strict.markdown, /00123|깊은 값/);
  assert.ok(strict.omitted.includes('objects'));
});

test('nested Word table fallback keeps only direct supported cell text', async () => {
  const hidden = el('p', [el('r', [el('rPr', [el('vanish')]), el('t', [], 'hidden run')])]);
  const inside = el('tbl', [row([
    c('표시 값', [wp('vMerge', 'restart')]),
    c('covered inner cell', [el('vMerge')]),
    el('tc', [hidden, el('del', [p('deleted text')]), el('altChunk', [p('linked document')]),
      el('tbl', [row([c('foreign table')])], '', {}, 'urn:not-word'), p('보존')]),
  ])]);
  const continued = el('tc', [el('tcPr', [el('vMerge')]), el('tbl', [row([c('covered outer cell')])]), p('')]);
  const result = await convert([row([el('tc', [inside, p('')]), continued])]);
  assert.equal(result.markdown, '표시 값 보존\n');
  assert.deepEqual(new Set(result.omitted), new Set(['format', 'revision', 'objects', 'table']));
});

const noteKinds = ['footnote', 'endnote'];
function noteFixture(foot, end, { mode = 'Internal', mime = true, target } = {}) {
  const relations = noteKinds.map(kind => el('Relationship', [], '', {
    Type: Office.replace(/officeDocument$/, kind + 's'),
    Target: kind === 'footnote' && target ? target : kind + 's.xml',
    TargetMode: mode,
  }, Rels));
  return {
    types: el('Types', [...types.children, ...noteKinds.map(kind => el('Override', [], '', {
      PartName: '/word/' + kind + 's.xml',
      ContentType: mime ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.' + kind + 's+xml' : 'text/xml',
    }, Types))], '', {}, Types),
    xml: { noteRelations: el('Relationships', relations, '', {}, Rels), footnotes: el('footnotes', foot), endnotes: el('endnotes', end) },
  };
}
const note = (kind, id, children, type = '') => el(kind, children, '', {id, type});
const ref = (kind, id, attrs = {}) => el('r', [el(kind + 'Reference', [], '', {id, ...attrs})]);

test('visible Word footnotes and endnotes retain body associations in encounter order, without orphan notes', async () => {
  const notes = noteFixture([
    note('footnote', '0', [el('p', [el('r', [el('separator')])])], 'separator'),
    note('footnote', '7', [p('연구 & 확인'), p('둘째 문단')]), note('footnote', '8', [p('unreferenced')]),
  ], [note('endnote', '7', [p('endnote text')])]);
  const body = [el('p', [...p('본문').children, ref('footnote', '7'), ...p(' 문장').children, ref('endnote', '7')]),
                el('p', [...p('다시').children, ref('footnote', '7')])];
  const ko = await convertBody(body, undefined, undefined, notes);
  const listing = '- 〔1〕 연구 &amp; 확인  \n  둘째 문단\n- 〔2〕 endnote text\n';
  assert.deepEqual(ko, {markdown: '본문〔1〕 문장〔2〕\n\n다시〔1〕\n\n## 각주와 미주\n\n' + listing, omitted: [], addedTableHeaders: false});
  assert.equal((await convertBody(body, {headerLocale: 'en'}, undefined, notes)).markdown,
    ko.markdown.replace('각주와 미주', 'Footnotes and endnotes'));
  const strict = await convertBody(body, {strictContent: true}, undefined, notes);
  assert.equal(strict.markdown, '본문 문장\n\n다시\n');
  assert.deepEqual(strict.omitted, ['objects']);
});

test('missing, duplicate, unsupported, or misbound note text never gains a Markdown marker', async () => {
  const body = [el('p', [...p('Keep body').children, ref('footnote', '9'), ref('footnote', '11', {customMarkFollows: '1'})])];
  const good = note('footnote', '9', [p('Not exposed')]);
  const custom = note('footnote', '11', [p('Not exposed')]);
  const hidden = note('footnote', '9', [el('p', [el('r', [el('rPr', [el('vanish')]), el('t', [], 'Not exposed')])])]);
  for (const notes of [noteFixture([], []), noteFixture([good, good], []), noteFixture([good], [], {mode: 'External'}),
    noteFixture([good], [], {mime: false}), noteFixture([good], [], {target: 'another.xml'}),
    noteFixture([hidden, custom], []), noteFixture([note('footnote', '9', [el('tbl'), p('Not exposed')])], [])]) {
    const result = await convertBody(body, undefined, undefined, notes);
    assert.deepEqual(result, {markdown: 'Keep body\n', omitted: ['objects'], addedTableHeaders: false});
  }
});

test('Word adjacent emphasis runs render without literal Markdown delimiters', async () => {
  const run = (text, ...format) => el('r', [el('rPr', format.map(f => el(f))), el('t', [], text)]);
  const paragraph = el('p', [
    run('품', 'b'), el('proofErr'), run('번 ', 'b'), run('A '), run('B', 'i', 'strike'),
    run('C', 'i', 'strike'), run(' 유지 '), run('D ', 'b', 'i'), run(' E', 'b', 'i'),
  ]);
  const result = await convertBody([paragraph]);
  assert.equal(result.markdown, '**품번** A ~~*BC*~~ 유지 ***D  E***\n');
  assert.equal(new Marked({gfm: true}).parse(result.markdown),
    '<p><strong>품번</strong> A <del><em>BC</em></del> 유지 <em><strong>D  E</strong></em></p>\n');
});

test('explicit Word hyphen characters survive in paragraphs and table cells', async () => {
  const r = (...parts) => el('r', parts);
  const t = text => el('t', [], text);
  const item = el('p', [r(t('품번 AB')), r(el('noBreakHyphen')), r(t('00123'))]);
  const cell = el('tc', [el('p', [r(t('inter'), el('softHyphen'), t('national'))])]);
  const result = await convertBody([item, el('tbl', [row([c('품목')], true), row([cell])])]);
  assert.equal(result.markdown, '품번 AB\u201100123\n\n| 품목 |\n| --- |\n| inter\u00adnational |\n');
  assert.deepEqual(result.omitted, []);
});

test('Word Markdown export can preserve native soft breaks and internal blank paragraphs in table cells', async () => {
  const multi = el('tc', [
    el('p', [el('r', [el('t', [], '첫째'), el('br'), el('t', [], '둘째 | 상세')])]),
    p(''), p('Literal <br> and <img>'),
  ]);
  const rows = [row([c('ID'), c('Memo')], true), row([c('00123'), multi]), row([c('00004'), c('')])];
  const ordinary = await convert(rows);
  assert.deepEqual(ordinary.omitted, ['format']);
  assert.doesNotMatch(ordinary.markdown, /<br>/);
  const kept = await convert(rows, 'Before', 'After', {preserveTableCellLineBreaks: true});
  const table = onlyTable(kept.markdown);
  assert.deepEqual(table.rows.map(cells => cells.map(cell => cell.text)), [
    ['00123', '첫째<br>둘째 | 상세<br><br>Literal &lt;br&gt; and &lt;img&gt;'], ['00004', ''],
  ]);
  assert.deepEqual(kept.omitted, []);
  assert.match(kept.markdown, /^Before\n\n\| ID \| Memo \|[\s\S]+\n\nAfter\n$/);
});

test('Word line-break option leaves merged-table text fallback and alternate renderers intact', async () => {
  const merged = el('tc', [el('tcPr', [wp('gridSpan', '2')]), p('A'), p(''), p('B')]);
  const result = await convert([row([merged])], '', '', {preserveTableCellLineBreaks: true});
  assert.deepEqual(result, {markdown: 'A B\n', addedTableHeaders: false, omitted: ['table']});
  const alternate = await convert([row([c('A')]), row([c('B')])], '', '', {
    preserveTableCellLineBreaks: true,
    renderRectangularTable: (rows) => JSON.stringify(rows),
  });
  assert.equal(alternate.markdown, '[["A"],["B"]]\n');
});

test('simple body HTTPS links survive only on opt-in and leave unsafe, hidden and ambiguous destinations inert', async () => {
  const relationship = (Id, Target, extra = {}) => el('Relationship', [], '', {
    Id, Target, Type: OfficeNamespace + '/hyperlink', TargetMode: 'External', ...extra,
  }, Rels);
  const hyperlink = (linkId, text, attributes = {}, runs) =>
    el('hyperlink', runs ?? p(text).children, '', {linkId, ...attributes});
  const body = el('p', [
    ...p('Open ').children, hyperlink('good', '자료 [원문]'),
    ...p(' then ').children, hyperlink('bad', 'local link'),
    ...p(' and ').children, hyperlink('dup', 'ambiguous'),
    ...p(' or ').children, hyperlink('cred', 'credential link'),
    ...p(' see ').children, hyperlink('good', 'internal anchor', {anchor:'section'}),
    hyperlink('good', '', {}, [el('r',[el('rPr',[el('vanish')]),el('t',[],'hidden')])]),
  ]);
  const linkRels = el('Relationships', [
    relationship('good', 'https://example.invalid/a(b)?x=1&y=2'),
    relationship('bad', 'file:///private/report.docx'),
    relationship('dup', 'https://example.invalid/first'), relationship('dup', 'https://example.invalid/second'),
    relationship('cred', 'https://user:pass@example.invalid/private'),
  ], '', {}, Rels);
  const normal = await convertBody([body], {}, undefined, {linkRels});
  assert.doesNotMatch(normal.markdown,/https:|hidden/);
  const kept = await convertBody([body], {keepBodyWebLinks:true}, undefined, {linkRels});
  const parser = new Marked({gfm:true});
  const tokens = parser.lexer(kept.markdown)[0].tokens;
  // The parser may split escaped bracket characters into separate leaf tokens.
  assert.deepEqual(tokens.filter(t=>t.type==='link').map(t=>[t.tokens.map(part=>part.text).join(''),t.href]), [
    ['자료 [원문]', 'https://example.invalid/a%28b%29?x=1&amp;y=2'],
  ]);
  assert.match(parser.parseInline(kept.markdown.trim()), /<a href="https:\/\/example\.invalid\/a%28b%29\?x=1&amp;y=2">자료 \[원문\]<\/a>/u);
  assert.doesNotMatch(kept.markdown,/file:\/|first|second|user:pass|hidden/);
  assert.match(kept.markdown,/local link.*ambiguous.*credential link.*internal anchor/);
  const strict = await convertBody([body], {keepBodyWebLinks:true,strictContent:true}, undefined, {linkRels});
  assert.doesNotMatch(strict.markdown,/https:/);
});
