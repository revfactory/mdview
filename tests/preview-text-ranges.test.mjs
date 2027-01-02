import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const src = readFileSync(new URL('../src/lib/preview-text-ranges.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(src, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 } }).outputText;
const { findPreviewTextRanges, PREVIEW_FIND_MAX_QUERY, PREVIEW_FIND_MAX_MATCHES } =
  await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

const text = (textContent) => ({ nodeType: 3, textContent });
const elt = (nodeName, ...childNodes) => ({ nodeType: 1, nodeName, childNodes });
function range() {
  return {
    setStart(node, offset) { this.start = [node.textContent, offset]; },
    setEnd(node, offset) { this.end = [node.textContent, offset]; },
  };
}
const root = (...nodes) => ({ ...elt('ARTICLE', ...nodes), ownerDocument: { createRange: range } });

test('search finds literal punctuation and case-insensitive Latin alongside exact Korean and leading zero', () => {
  const sentence = '검토 A.+ 00123 coDe';
  const dom = root(elt('P', text(sentence)));
  const hit = (q) => findPreviewTextRanges(dom, q).ranges;
  assert.equal(hit('A.+').length, 1);
  assert.equal(hit('A..').length, 0);
  assert.deepEqual(hit('  00123 code  ')[0].start, [sentence, 7]);
  assert.equal(hit('검토').length, 1);
  assert.equal(hit('[').length, 0);
  assert.equal(hit('a'.repeat(PREVIEW_FIND_MAX_QUERY + 1)).length, 0);
});

test('search spans inline nodes without matching across paragraphs, line breaks, or table cells', () => {
  const dom = root(elt('P', text('앞 점'), elt('STRONG', text('검 ID')), text(' 00123')),
    elt('P', text('hello'), elt('BR'), text('world')),
    elt('P', text('여기')),
    elt('TABLE', elt('TR', elt('TD', text('월')), elt('TD', text('요일')))));
  const hit = q => findPreviewTextRanges(dom, q).ranges;
  assert.deepEqual(hit('점검 ID 00')[0].start, ['앞 점', 2]);
  assert.deepEqual(hit('점검 ID 00')[0].end, [' 00123', 3]);
  assert.equal(hit('helloworld').length, 0);
  assert.equal(hit('world여기').length, 0);
  assert.equal(hit('월요일').length, 0);
});

test('search caps Ranges and reports whether later matches were omitted', () => {
  const hit = q => findPreviewTextRanges(root(elt('P', text(q))), '가');
  const full = hit('가'.repeat(PREVIEW_FIND_MAX_MATCHES));
  assert.equal(full.ranges.length, PREVIEW_FIND_MAX_MATCHES);
  assert.equal(full.limited, false);
  const capped = hit('가'.repeat(PREVIEW_FIND_MAX_MATCHES + 1));
  assert.equal(capped.ranges.length, PREVIEW_FIND_MAX_MATCHES);
  assert.equal(capped.limited, true);
});

test('canonical Korean and Latin search uses original UTF-16 ranges across inline nodes', () => {
  const leading = '😀 서류 '.normalize('NFD');
  const [left, right] = ['한'.normalize('NFD').slice(0, 1), '한'.normalize('NFD').slice(1) + '글 · Cafe\u0301 0017'];
  const other = '한글 · Café 0021';
  const dom = root(elt('P', text(leading + left), elt('STRONG', text(right))), elt('P', text(other)));
  for (const q of ['한글 · café', '한글 · café'.normalize('NFD')]) {
    const matched = findPreviewTextRanges(dom, q).ranges;
    assert.equal(matched.length, 2);
    assert.deepEqual(matched[0].start, [leading + left, leading.length]);
    assert.deepEqual(matched[0].end, [right, right.indexOf(' 0017')]);
    assert.deepEqual(matched[1].start, [other, 0]);
    assert.deepEqual(matched[1].end, [other, other.indexOf(' 0021')]);
  }
  assert.deepEqual(findPreviewTextRanges(dom, '0017').ranges[0].start, [right, right.indexOf('0017')]);
  assert.equal(findPreviewTextRanges(dom, 'Cafe').ranges.length, 0);
  assert.equal(findPreviewTextRanges(dom, '００１７').ranges.length, 0);
});
