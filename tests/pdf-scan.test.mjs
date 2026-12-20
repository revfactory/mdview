import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import { Marked } from 'marked';

const api = {};
const code = readFileSync(new URL('../src/lib/pdf-scan-output.ts', import.meta.url), 'utf8');
vm.runInNewContext(ts.transpileModule(code, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText, { exports: api });

test('OCR only accepts at most five consecutive original pages and caps source count', () => {
  for (const [start, end] of [[1,1], [1,5], [1996,2000]]) assert(api.validScanRange({start,end}));
  for (const [start, end] of [[0,1], [1,6], [1999,2001], [3,2], [1.1,5], [Infinity,Infinity]]) assert(!api.validScanRange({start,end}));
});

test('direct PDF OCR handoff keeps the original first page and stays within scan limits', () => {
  const pair = range => range && [range.start, range.end];
  assert.deepEqual(pair(api.ocrHandoffRange()), [1,1]);
  assert.deepEqual(pair(api.ocrHandoffRange({start:2,end:2})), [2,2]);
  assert.deepEqual(pair(api.ocrHandoffRange({start:25,end:90})), [25,29]);
  assert.deepEqual(pair(api.ocrHandoffRange({start:1999,end:2003})), [1999,2000]);
  for (const [start,end] of [[2001,2002],[0,5],[1,Infinity],[1,NaN],[2.2,9],[8,2]]) {
    assert.equal(api.ocrHandoffRange({start,end}),null);
  }
});

test('mixed PDF OCR starts at the first gap without including selectable pages', () => {
  const pair = range => range && [range.start, range.end];
  assert.deepEqual(pair(api.ocrMissingTextRange([2])), [2,2]);
  assert.deepEqual(pair(api.ocrMissingTextRange([2,3,5,6])), [2,3]);
  assert.deepEqual(pair(api.ocrMissingTextRange([8,9,10,11,12,13])), [8,12]);
  assert.deepEqual(pair(api.ocrMissingTextRange([1999,2000,2001])), [1999,2000]);
  assert.equal(api.ocrMissingTextRange([]), undefined);
  assert.equal(api.ocrMissingTextRange([0,2]), undefined);
});

test('next OCR range is consecutive, clipped to the real PDF count, and never extends a finished or invalid range', () => {
  const pair = range => range && [range.start, range.end];
  assert.deepEqual(pair(api.nextScanRange({start:1,end:5},7)), [6,7]);
  assert.deepEqual(pair(api.nextScanRange({start:12,end:12},40)), [13,17]);
  assert.deepEqual(pair(api.nextScanRange({start:1994,end:1998},2000)), [1999,2000]);
  for (const [start,end,total] of [[1,1,1],[6,7,7],[1,6,8],[1,5,4],[1,5,2001],[1,1,2.1]]) {
    assert.equal(api.nextScanRange({start,end},total),null);
  }
  assert.equal(api.scanRangeLabel({start:6,end:7}),'6~7페이지');
  assert.equal(api.scanRangeLabel({start:1,end:1}),'1페이지');
});

test('OCR raster has a strict edge and pixel cap, including pathological page dimensions', () => {
  for (const [w,h] of [[620,350],[5000,2000],[180,3000],[2000,2000]]) {
    const scale = api.scanRasterScale(w,h);
    assert(scale > 0 && scale <= 2);
    const width = Math.floor(w*scale), height = Math.floor(h*scale);
    assert(width > 0 && height > 0 && width <= 2600 && height <= 2600 && width * height <= 4e6);
  }
  for (const [w,h] of [[0,90],[20,-10],[Infinity,10],[NaN,10],[1e30,1]]) assert.equal(api.scanRasterScale(w,h),null);
});

test('recognized text is literal and labels retain original page numbers and missing pages', () => {
  const md=api.scanMarkdown([
    {number:9,state:'recognized',text:'<img src="https://example.invalid/a.png">\n\n# Fake\n```\n![Track](https://example.invalid/b.png)'},
    {number:10,state:'empty'},
    {number:11,state:'failed'},
    {number:12,state:'low-confidence',text:'금요일 00123'},
    {number:13,state:'original',text:'Existing PDF text'},
  ]);
  const parsed = new Marked().lexer(md);
  assert.equal(parsed.filter(t=>t.type==='heading').length,5);
  assert(!parsed.some(t=>['html','link','image'].includes(t.type)));
  const ocr=parsed.find(t=>t.type==='code');
  assert.match(ocr.text,/<img src=/);
  assert.match(ocr.text,/\n\n# Fake/);
  assert.match(md,/원본 10페이지 \(인식할 글자 없음\)/);
  assert.match(md,/원본 11페이지 \(페이지 처리 실패\)/);
  assert.match(md,/원본 12페이지 \(OCR · 정확도 확인 필요\)/);
  assert.match(md,/00123/);
  assert.match(md,/원본 13페이지 \(PDF 텍스트\)/);
});

test('retry merges only exact requested original pages and never replaces already useful text with a weaker result', () => {
  const good={number:1,state:'recognized',text:'Retain page 1'};
  const fallback={number:2,state:'original-fallback',text:'Native text retained'};
  const empty={number:3,state:'empty'};
  const p=[good,fallback,empty];
  const r={start:1,end:3};
  const weak={number:2,state:'low-confidence',text:'Weak'};
  assert.equal(api.recoverScanPages(p,[weak,{number:3,state:'failed'}],r),p);
  assert.equal(api.recoverScanPages(p,[{...weak,number:1},empty],r),null);
  assert.equal(api.recoverScanPages(p,[empty,weak],r),null);
  assert.equal(api.recoverScanPages(p,[weak],r),null);
  assert.equal(api.recoverScanPages([fallback,good,empty],[weak,empty],r),null);
  const improved={number:3,state:'recognized',text:'Recovered 3'};
  const merged=api.recoverScanPages(p,[weak,improved],r);
  assert.equal(merged[0],good);
  assert.equal(merged[1],fallback);
  assert.equal(merged[2],improved);
  const ready={number:2,state:'recognized',text:'Recovered 2'};
  assert.equal(api.recoverScanPages(merged,[ready],r)[1],ready);
  assert.equal(api.recoverScanPages(p,[weak,{...improved,text:'   '}],r),p);
});

test('OCR history keeps the newest contiguous suffix within both limits', () => {
  const part = (n, bytes = 12) => ({ range: { start: n, end: n }, bytes });
  const prior = Array.from({ length: 9 }, (_, index) => part(index + 1));
  const ranges = api.retainPriorScanRanges(prior, part(10));
  assert.equal(ranges.kept.length, 9);
  assert.equal(ranges.kept[0], prior[1]);
  assert.equal(ranges.dropped[0], prior[0]);
  assert.equal(prior.length, 9);
  const max = api.SCAN_HISTORY_BYTES;
  const byteLimited = api.retainPriorScanRanges([part(1), part(2, max)], part(3, max - 1));
  assert.equal(byteLimited.kept.length, 1);
  assert.equal(byteLimited.kept[0].range.start, 3);
  assert.equal(byteLimited.dropped.length, 2);
  assert.equal(api.retainPriorScanRanges(prior, part(10, max + 1)).kept.length, 0);
});

test('OCR combined output requires ordered adjacent complete ranges and counts separating bytes', () => {
  const part = (start, end, bytes = 12) => ({ range: { start, end }, bytes });
  const range = api.combinedScanRange([part(1,1), part(2,6)], part(7,8));
  assert.equal(range.start, 1);
  assert.equal(range.end, 8);
  assert.equal(api.combinedScanRange([], part(1,1)), null);
  assert.equal(api.combinedScanRange([part(1,1), part(3,4)], part(5,5)), null);
  assert.equal(api.combinedScanRange([part(1,3), part(3,4)], part(5,5)), null);
  assert.equal(api.combinedScanRange([part(3,4)], part(1,2)), null);
  assert.equal(api.combinedScanRange([part(1,6)], part(7,7)), null);
  const max = api.SCAN_HISTORY_BYTES;
  assert.equal(api.combinedScanRange([part(1,1,max-2)], part(2,2,1)).end, 2);
  assert.equal(api.combinedScanRange([part(1,1,max-1)], part(2,2,1)), null);
});

test('English scan output localizes labels but preserves the original text and page number', () => {
  const md = api.scanMarkdown([
    { number: 2, state: 'original-fallback', text: '한글 00123' },
    { number: 3, state: 'empty' },
  ], 'en');
  assert.equal(md, '## Page 2 (OCR incomplete · selectable PDF text only)\n\n    한글 00123\n\n## Page 3 (No text recognized)\n');
  assert.equal(api.scanRangeLabel({ start: 2, end: 3 }, 'en'), 'pages 2–3');
});

test('scan TXT keeps original page labels, multiline recognized text and status without adding Markdown fences', () => {
  const pages = [
    {number: 4,state:'recognized',text:'첫 줄 00123\r\n둘째 줄'},
    {number: 5,state:'failed'},
    {number: 6,state:'low-confidence',text:'review\rme\u0000'},
    {number: 7,state:'original-fallback',text:'Existing text'},
  ];
  const expectedKo = '원본 4페이지 (OCR)\n\n첫 줄 00123\n둘째 줄\n\n원본 5페이지 (페이지 처리 실패)\n\n원본 6페이지 (OCR · 정확도 확인 필요)\n\nreview\nme\n\n원본 7페이지 (OCR 미완료 · 원본 텍스트만)\n\nExisting text\n';
  assert.equal(api.scanPlainText(pages), expectedKo);
  const en = api.scanPlainText(pages, 'en');
  assert.match(en, /^Page 4 \(OCR\)\n\n첫 줄 00123\n둘째 줄\n/);
  assert.match(en, /Page 5 \(Page could not be processed\)/);
  assert.match(en, /Page 6 \(OCR · check accuracy\)/);
  assert.match(en, /Page 7 \(OCR incomplete · selectable PDF text only\)/);
  assert.doesNotMatch(en, /^## |^ {4}/m);
});
