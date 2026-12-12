import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/pdf-to-markdown.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { pdfPagesToMarkdownResult, pdfCoverageNotice, pdfPagesToMarkdown, escapeMarkdownInline, escapeMarkdownBlockStart } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

/** 한 줄에 조각 하나씩 놓는 합성 페이지. y는 위에서 아래로 줄어든다. */
function page(lines, { top = 800, lineGap = 14 } = {}) {
  let y = top;
  const items = [];
  for (const line of lines) {
    if (line === null) { y -= lineGap; continue; } // 빈 줄 = 문단 간격
    const { text, size = 10, x = 72 } = typeof line === 'string' ? { text: line } : line;
    items.push({ str: text, x, y, width: text.length * size * 0.5, fontSize: size, hasEOL: true });
    y -= typeof line === 'object' && line.gap ? line.gap : lineGap;
  }
  return { items };
}

test('joins wrapped lines into one paragraph and splits paragraphs on wider gaps', () => {
  const md = pdfPagesToMarkdown([page(['첫 문단의 첫 줄', '첫 문단의 둘째 줄', null, '둘째 문단'])]);
  assert.equal(md, '첫 문단의 첫 줄 첫 문단의 둘째 줄\n\n둘째 문단');
});

test('larger short lines become headings relative to the dominant body size', () => {
  const md = pdfPagesToMarkdown([page([
    { text: '보고서 제목', size: 20, gap: 30 },
    { text: '1. 개요', size: 14, gap: 20 },
    '본문이 가장 많은 글자를 차지합니다. 본문이 가장 많은 글자를 차지합니다.',
    '본문 둘째 줄입니다.',
  ])]);
  assert.equal(md, '# 보고서 제목\n\n## 1. 개요\n\n본문이 가장 많은 글자를 차지합니다. 본문이 가장 많은 글자를 차지합니다. 본문 둘째 줄입니다.');
});

test('bullet glyphs become a tight Markdown list and continuation lines stay in the item', () => {
  const md = pdfPagesToMarkdown([page(['• 첫 항목', '이어지는 줄', '● 둘째 항목', 'ㆍ셋째 항목', null, '목록 뒤 문단'])]);
  assert.equal(md, '- 첫 항목 이어지는 줄\n- 둘째 항목\n- 셋째 항목\n\n목록 뒤 문단');
});

test('items on the same baseline form one line with spaces only across real gaps', () => {
  const items = [
    { str: 'Hello', x: 72, y: 700, width: 25, fontSize: 10, hasEOL: false },
    { str: 'world', x: 100, y: 700, width: 25, fontSize: 10, hasEOL: false },
    { str: '!', x: 125, y: 700, width: 3, fontSize: 10, hasEOL: true },
  ];
  assert.equal(pdfPagesToMarkdown([{ items }]), 'Hello world!');
});

test('preserves numeric IDs, totals and ratios at page boundaries', () => {
  const md = pdfPagesToMarkdown([
    page(['2751', '접수 번호는 위에, 집계 결과는 아래에 있습니다.', '48']),
    page(['달성 비율', '1 / 2']),
  ]);
  assert.equal(md, '2751 접수 번호는 위에, 집계 결과는 아래에 있습니다. 48\n\n달성 비율 1 / 2');
});

test('keeps a page containing only a numeric value', () => {
  assert.equal(pdfPagesToMarkdown([page(['7092'])]), '7092');
});

test('keeps apparent page markers because they cannot be distinguished from source content', () => {
  const md = pdfPagesToMarkdown([page(['- 1 -', '본문', 'Page 1 of 2'])]);
  assert.equal(md, '- 1 - 본문 Page 1 of 2');
});

test('rejoins English words hyphenated across lines', () => {
  assert.equal(pdfPagesToMarkdown([page(['An inter-', 'national standard'])]), 'An international standard');
});

test('preserves a hyphen in a compound already containing a hyphen before the line break', () => {
  assert.equal(pdfPagesToMarkdown([page(['Keep the end-to-', 'end reference in the exported document.'])]),
    'Keep the end-to-end reference in the exported document.');
  assert.equal(pdfPagesToMarkdown([page(['• Use the state-of-the-', 'art process.', '• Compare the inter-', 'national results.'])]),
    '- Use the state-of-the-art process.\n- Compare the international results.');
});

test('escapes source text so it is not reinterpreted as Markdown, math or HTML', () => {
  // 각 줄이 문단 첫머리가 되도록 페이지를 나눈다.
  const md = pdfPagesToMarkdown([
    '# 해시로 시작',
    '2024. 11. 13. 기준',
    '가격은 $5 와 $10 이고 *별표* 와 <b>태그</b> 그리고 [링크](x) snake_case',
    '> 인용처럼 보이는 줄',
  ].map((line) => page([line])));
  assert.equal(md, [
    '\\# 해시로 시작',
    '2024\\. 11. 13. 기준',
    '가격은 \\$5 와 \\$10 이고 \\*별표\\* 와 \\<b\\>태그\\</b\\> 그리고 \\[링크\\](x) snake\\_case',
    '\\> 인용처럼 보이는 줄',
  ].join('\n\n'));
});

test('escape helpers only touch syntax characters', () => {
  assert.equal(escapeMarkdownInline('일반 문장 123.'), '일반 문장 123.');
  assert.equal(escapeMarkdownBlockStart('- 대시'), '\\- 대시');
  assert.equal(escapeMarkdownBlockStart('+ 더하기'), '\\+ 더하기');
  assert.equal(escapeMarkdownBlockStart('3) 항목'), '3\\) 항목');
  assert.equal(escapeMarkdownBlockStart('#해시태그'), '#해시태그');
});

test('scanned or empty pages produce an empty string', () => {
  assert.equal(pdfPagesToMarkdown([]), '');
  assert.equal(pdfPagesToMarkdown([{ items: [] }, { items: [{ str: '  ', x: 0, y: 0, width: 0, fontSize: 10, hasEOL: true }] }]), '');
});

test('pages are separated by a blank line', () => {
  assert.equal(pdfPagesToMarkdown([page(['1쪽 내용']), page(['2쪽 내용'])]), '1쪽 내용\n\n2쪽 내용');
});

test('entity-looking PDF text remains literal through the Markdown renderer', async () => {
  const { marked } = await import('marked');
  for (const text of ['&lt;b&gt;문자&lt;/b&gt;', '&#65;', '&#x41;', '&amp;', 'A & B']) {
    const md = pdfPagesToMarkdown([page([text])]);
    const escapedHtml = text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
    assert.equal(marked.parse(md), `<p>${escapedHtml}</p>\n`);
  }
});


test('records only one-based pages with no rendered text without altering Markdown or numeric lines', () => {
  const pages = [page(['FIRST']), page([]), page(['  ']), page(['2']), page(['LAST'])];
  const result = pdfPagesToMarkdownResult(pages);
  assert.deepEqual(result.firstNoTextPages, [2, 3]);
  assert.equal(result.noTextPageCount, 2);
  assert.equal(result.markdown, 'FIRST\n\n2\n\nLAST');
  assert.equal(result.markdown, pdfPagesToMarkdown(pages));
  assert.match(pdfCoverageNotice(result), /2, 3페이지에서 추출된 텍스트가 없습니다/);
});

test('counts all skipped pages while bounding the visible examples and leaves all-text output unmarked', () => {
  const blank = pdfPagesToMarkdownResult(Array.from({ length: 12 }, () => page([])));
  assert.equal(blank.markdown, '');
  assert.deepEqual(blank.firstNoTextPages, [1, 2, 3, 4, 5, 6]);
  assert.equal(blank.noTextPageCount, 12);
  assert.match(pdfCoverageNotice(blank), /외 6개 페이지/);
  assert.equal(pdfCoverageNotice(pdfPagesToMarkdownResult([page(['1']), page(['2'])])), undefined);
});

test('selected range reports source page numbers, not relative positions', () => {
  const result = pdfPagesToMarkdownResult([page([]), page(['선택 본문']), page([])], 17);
  assert.equal(result.markdown, '선택 본문');
  assert.deepEqual(result.firstNoTextPages, [17, 19]);
  assert.match(pdfCoverageNotice(result), /17, 19페이지/);
});

const columns = () => {
  const span = { str: 'A full-width heading for both columns', x: 175, y: 740, width: 270, fontSize: 18, hasEOL: true };
  const pair = Array.from({ length: 5 }, (_, j) => [
    { str: `LEFT${j + 1} Body phrase in left column`, x: 50, y: 690 - j * 14, width: 190, fontSize: 10, hasEOL: true },
    { str: `RIGHT${j + 1} Different body phrase on right`, x: 335, y: 690 - j * 14, width: 210, fontSize: 10, hasEOL: true },
  ]).flat();
  const footer = { str: 'Ref 00123', x: 115, y: 57, width: 55, fontSize: 9, hasEOL: true };
  return { items: [span, ...pair, footer], columnCenter: 306 };
};

test('explicit two-column recovery reads all left lines before right, keeping title and footer exactly once', () => {
  const p = columns();
  const original = pdfPagesToMarkdownResult([p]);
  assert.ok(original.markdown.indexOf('RIGHT1') < original.markdown.indexOf('LEFT2'));
  const recovered = pdfPagesToMarkdownResult([p], 1, true);
  assert.equal(recovered.twoColumnPages, 1);
  assert.equal(recovered.reviewedColumnPages, 1);
  const source = recovered.markdown;
  assert.ok(source.indexOf('left column') < source.indexOf('RIGHT1'));
  assert.ok(source.indexOf('LEFT5') < source.indexOf('RIGHT1'));
  assert.ok(source.indexOf('RIGHT5') < source.indexOf('Ref 00123'));
  assert.match(source, /^# A full-width heading/);
  assert.deepEqual(source.match(/(?:LEFT|RIGHT)\d/g), ['LEFT1','LEFT2','LEFT3','LEFT4','LEFT5','RIGHT1','RIGHT2','RIGHT3','RIGHT4','RIGHT5']);
  assert.equal(source.match(/00123/g).length, 1);
  assert.deepEqual(pdfPagesToMarkdownResult([p]), original);
});
test('ambiguous, sparse or tagged-table pages keep default extraction, including digit-only content', () => {
  const p = columns();
  const wideInside = { str: 'crossing text', x: 276, y: 662, width: 70, fontSize: 10, hasEOL: true };
  const ambiguous = { ...p, items: p.items.toSpliced(6, 0, wideInside) };
  const shortTable = { ...p, items: p.items.map(i => ({ ...i, str: i.str.split(' ')[0] })) };
  const tableCell = str => ({ str, x: 50, y: 675, width: 40, fontSize: 10, hasEOL: true });
  const table = { ...p, tables: [{ start: 0, end: 0, rows: [[[tableCell('ID')]],[[tableCell('00123')]]] }] };
  for (const candidate of [ambiguous, { ...p, columnCenter: undefined }, shortTable, table]) {
    const original = pdfPagesToMarkdownResult([candidate]);
    const output = pdfPagesToMarkdownResult([candidate], 1, true);
    assert.equal(output.twoColumnPages, 0);
    assert.equal(output.reviewedColumnPages, 1);
    assert.equal(output.markdown, original.markdown);
  }
  const mixed = pdfPagesToMarkdownResult([p, page(['42']), { items: [] }], 8, true);
  assert.equal(mixed.twoColumnPages, 1);
  assert.equal(mixed.reviewedColumnPages, 2);
  assert.deepEqual(mixed.firstNoTextPages, [10]);
  assert.ok(mixed.markdown.endsWith('42'));
});

test('opt-in PDF page headings keep the original range positions and skip empty pages', () => {
  const pages = [page(['Second sheet']), page([]), page(['Fourth sheet'])];
  const baseline = pdfPagesToMarkdownResult(pages, 2);
  assert.equal(baseline.markdown, 'Second sheet\n\nFourth sheet');
  const ko = pdfPagesToMarkdownResult(pages, 2, false, 'ko');
  assert.equal(ko.markdown, '## PDF 2페이지\n\nSecond sheet\n\n## PDF 4페이지\n\nFourth sheet');
  const en = pdfPagesToMarkdownResult(pages, 2, false, 'en');
  assert.equal(en.markdown, '## PDF page 2\n\nSecond sheet\n\n## PDF page 4\n\nFourth sheet');
  assert.deepEqual(en.firstNoTextPages, [3]);
  assert.equal(en.noTextPageCount, 1);
  assert.match(pdfCoverageNotice(en, 'en'), /page 3/);
  assert.equal(pdfPagesToMarkdownResult([page([])], 7, false, 'en').markdown, '');
});
