import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function load(name, modules = {}) {
  const code = readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8');
  const js = ts.transpileModule(code, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, Error, AbortController, DOMException, Uint8Array, require: module => modules[module] });
  return exports;
}
const pdfFile = load('pdf-file');
const good = new File(['%PDF-1.7 synthetic'], '검토.pdf', { type: 'application/pdf' });
const output = {markdown: '# 자료', noTextPageCount: 1, firstNoTextPages: [2]};
const opts = (controller = new AbortController(), onProgress = () => {}) => ({ signal: controller.signal, onProgress });
function setup({ pages = 2, result = output, error, afterOpen, allowCopy = true } = {}) {
  let open = 0, read = 0, destroy = 0;
  const ranges = [];
  const options = [];
  const extractOptions = [];
  const api = load('pdf-direct', {
    './pdf-file': pdfFile,
    './pdfjs': {
      openPdfDocument: async (_bytes, optionsArg) => {
        options.push(optionsArg);
        open++;
        afterOpen?.();
        return { promise: error ? Promise.reject(error) : Promise.resolve({ numPages: pages }), destroy: async () => { destroy++; } };
      },
      pdfAllowsTextCopy: async () => allowCopy,
      extractPdfMarkdownResult: async (_doc, { onProgress, range, pageHeadingLocale, twoColumns }) => {
        extractOptions.push({pageHeadingLocale, twoColumns});
        read++;
        ranges.push(range);
        const total = range ? range.end - range.start + 1 : pages;
        onProgress(total, total);
        return result;
      },
    },
  });
  return { ...api, ranges, options, extractOptions, counts: () => [open, read, destroy] };
}

test('rejects bad format and oversized files before task creation or whole-file read', async () => {
  const a = setup();
  const oversized = { name: '큼.pdf', size: a.PDF_DIRECT_MAX_BYTES+1 };
  await assert.rejects(a.convertDirectPdf(oversized, opts()), /25.0 MB/);
  const fake = new File(['not a PDF'], 'fake.pdf');
  await assert.rejects(a.convertDirectPdf(fake, opts()), /확장자만/);
  assert.deepEqual(a.counts(), [0, 0, 0]);
});
test('returns partial coverage intact, progresses, destroys once and keeps Korean names', async () => {
  const a = setup();
  const progress = [];
  assert.deepEqual(await a.convertDirectPdf(good, opts(undefined, (...args) => progress.push(args))), output);
  assert.deepEqual(progress, [[0, 2], [2, 2]]);
  assert.deepEqual(a.counts(), [1, 1, 1]);
  assert.equal(a.directPdfOutputName('검토'.normalize('NFD')+'.PDF'),'검토.md');
  assert.equal(a.directPdfOutputName('CON.extra.pdf'),'_CON.extra.md');
});
test('cleans up when pages exceed cap, text is missing or loaded PDF is password-protected', async () => {
  const cap = setup({ pages: 201 });
  await assert.rejects(cap.convertDirectPdf(good, opts()), error => {
    assert.match(error.message, /200페이지/);
    for (const locale of ['ko', 'en']) {
      const failure = cap.describeDirectPdfFailure(error, locale);
      assert.equal(failure.kind, 'needs-range');
      assert.equal(failure.pageCount, 201);
    }
    return true;
  });
  assert.deepEqual(cap.counts(), [1, 0, 1]);
  const scan = setup({ result: { ...output, markdown: '' } });
  await assert.rejects(scan.convertDirectPdf(good, opts()), error => {
    const failure = scan.describeDirectPdfFailure(error);
    assert.equal(failure.kind, 'no-text');
    assert.match(failure.message, /추출할 글자가 없습니다.*빈 페이지/);
    return true;
  });
  assert.equal(scan.describeDirectPdfFailure(new Error('추출할 글자가 없습니다')).kind, 'other');
  assert.deepEqual(scan.counts(), [1, 1, 1]);
  const password = new Error('no');
  password.name = 'PasswordException';
  const protectedPdf = setup({ error: password });
  await assert.rejects(protectedPdf.convertDirectPdf(good, opts()), { name: 'PasswordException' });
  assert.equal(protectedPdf.describeDirectPdfFailure(password).kind, 'password');
  assert.match(protectedPdf.describeDirectPdfFailure(password).message, /암호/);
  assert.deepEqual(protectedPdf.counts(), [1, 0, 1]);
  assert.match(protectedPdf.describeDirectPdfFailure(password, 'en', true).message, /did not open/);
});
test('cancellation racing a late loader observes promise rejection and frees the task', async () => {
  const controller = new AbortController();
  const late = setup({ afterOpen: () => controller.abort(), error: new Error('late rejection') });
  await assert.rejects(late.convertDirectPdf(good, opts(controller)), { name: 'AbortError' });
  assert.deepEqual(late.counts(), [1, 0, 1]);
});

test('allows a bounded range in a long PDF and names the requested pages', async () => {
  const a = setup({ pages: 600 });
  const progress = [];
  const range = { start: 201, end: 225 };
  assert.deepEqual(await a.convertDirectPdf(good, { ...opts(undefined, (...args) => progress.push(args)), range }), output);
  assert.deepEqual(a.ranges, [range]);
  assert.deepEqual(progress, [[0, 25], [25, 25]]);
  assert.equal(a.directPdfOutputName('검토.pdf', range), '검토-p201-225.md');
  assert.equal(a.directPdfOutputName('검토.pdf', { start: 201, end: 201 }), '검토-p201.md');
});

test('invalid, reversed, and oversized ranges do not open the PDF', async () => {
  const a = setup();
  for (const range of [{start: 0, end: 2}, {start: 1.5, end: 2}, {start: 2, end: 1}, {start: 1, end: Infinity}]) {
    await assert.rejects(a.convertDirectPdf(good, { ...opts(), range }), /정수/);
  }
  await assert.rejects(a.convertDirectPdf(good, { ...opts(), range: {start: 1, end: 201} }), /200페이지/);
  assert.deepEqual(a.counts(), [0, 0, 0]);
});

test('out-of-bounds page and original page cap are checked before extracting and release the task', async () => {
  const a = setup({ pages: 2 });
  await assert.rejects(a.convertDirectPdf(good, { ...opts(), range: {start: 2, end: 3} }), /2페이지/);
  assert.deepEqual(a.counts(), [1, 0, 1]);
  const large = setup({ pages: 2001 });
  await assert.rejects(large.convertDirectPdf(good, { ...opts(), range: {start: 1, end: 1} }), error => {
    assert.match(error.message, /2000페이지/);
    assert.equal(large.describeDirectPdfFailure(error).kind, 'other');
    return true;
  });
  assert.deepEqual(large.counts(), [1, 0, 1]);
});

test('PDF Word page range admits only 1-based decimal page numbers and caps each conversion', () => {
  const api = setup();
  const { parsePdfWordRange } = load('pdf-word-range', { './pdf-direct': api });
  assert.equal(JSON.stringify(parsePdfWordRange(' 0002 ', ' ')), '{"start":2,"end":2}');
  assert.equal(JSON.stringify(parsePdfWordRange('1801', '2000')), '{"start":1801,"end":2000}');
  for (const [a,b] of [['','2'],['0','1'],['2','1'],['1.0',''],['1e1',''],['-1',''],['+2',''],['1','2001'],['99999999999999999','']]) {
    assert.throws(() => parsePdfWordRange(a,b), /페이지 번호/);
  }
  assert.throws(() => parsePdfWordRange('1','201'), /200페이지/);
  assert.throws(() => parsePdfWordRange('1800','2000'), /200페이지/);
  assert.throws(() => parsePdfWordRange('4','2','en'), /ascending order/);
  assert.throws(() => parsePdfWordRange('1','201','en'), /no more than 200 pages/);
  assert.equal(JSON.stringify(parsePdfWordRange('201', '', 'en', 201)), '{"start":201,"end":201}');
  assert.throws(() => parsePdfWordRange('202', '', 'en', 201), /1 to 201/);
  assert.throws(() => parsePdfWordRange('1', '201', 'ko', 201), /200페이지/);
});

test('English input and extraction failures retain the same range boundaries', async () => {
  const a = setup({ pages: 2, result: { ...output, markdown: '' } });
  const en = { ...opts(), locale: 'en' };
  await assert.rejects(a.convertDirectPdf(new File([], 'empty.pdf'), en), /file is empty/i);
  await assert.rejects(a.convertDirectPdf(new File(['hello'], 'fake.txt'), en), /choose a pdf/i);
  await assert.rejects(a.convertDirectPdf(good, { ...en, range: { start: 2, end: 3 } }), /this pdf has 2 pages/i);
  await assert.rejects(a.convertDirectPdf(good, en), error => {
    const failure = a.describeDirectPdfFailure(error, 'en');
    assert.equal(failure.kind, 'no-text');
    assert.match(failure.message, /no text was found/i);
    return true;
  });
  assert.match(a.describeDirectPdfFailure(Object.assign(new Error(), { name: 'PasswordException' }), 'en').message, /password-protected/i);
  assert.equal(a.directPdfOutputName('.pdf', { start: 2, end: 2 }, 'en'), 'Untitled-p2.md');
  const { pdfCoverageNotice } = load('pdf-to-markdown');
  assert.match(pdfCoverageNotice(output, 'en'), /on page 2\./);
  assert.match(pdfCoverageNotice({ noTextPageCount: 4, firstNoTextPages: [2, 4] }, 'en'), /on pages 2, 4 and 2 more/);
});

test('checks PDF file metadata in both locales before replacing selection', () => {
  const { directPdfMetaError, PDF_DIRECT_MAX_BYTES } = setup();
  assert.equal(directPdfMetaError({ name: 'Report.PDF', size: PDF_DIRECT_MAX_BYTES }), null);
  assert.equal(directPdfMetaError({ name: 'report', type: 'application/pdf', size: 5 }, 'en'), null);
  assert.match(directPdfMetaError({ name: 'table.xlsx', size: 100 }, 'en'), /Choose a PDF file/);
  assert.match(directPdfMetaError({ name: 'empty.pdf', size: 0 }), /빈 파일/);
  assert.match(directPdfMetaError({ name: 'empty.pdf', size: 0 }, 'en'), /empty/);
  assert.match(directPdfMetaError({ name: 'large.pdf', size: PDF_DIRECT_MAX_BYTES + 1 }, 'en'), /25.0 MB/);
});

test('opening password goes only to PDF.js with the original range; copy restrictions stop extraction', async () => {
  const password = ' synthetic password ';
  const range = { start: 2, end: 2 };
  const options = { ...opts(), password, range, locale: 'en' };
  const allowed = setup();
  assert.deepEqual(await allowed.convertDirectPdf(good, options), output);
  assert.equal(allowed.options[0].password, password);
  assert.deepEqual(allowed.ranges, [range]);
  assert.deepEqual(allowed.counts(), [1, 1, 1]);
  const denied = setup({ allowCopy: false });
  await assert.rejects(denied.convertDirectPdf(good, options), /does not allow text copying/);
  assert.deepEqual(denied.counts(), [1, 0, 1]);
  const opensWithoutPrompt = setup({ allowCopy: false });
  await assert.rejects(opensWithoutPrompt.convertDirectPdf(good, {...opts(), locale: 'en'}), /does not allow text copying/);
  assert.deepEqual(opensWithoutPrompt.options, [undefined]);
  assert.deepEqual(opensWithoutPrompt.counts(), [1, 0, 1]);
});

test('unlocked image-only PDF does not advertise an OCR retry without its password', async () => {
  const scan = setup({ result: { ...output, markdown: '' } });
  await assert.rejects(scan.convertDirectPdf(good, { ...opts(), password: 'test' }), error => {
    const failure = scan.describeDirectPdfFailure(error);
    assert.equal(failure.kind, 'other');
    assert.match(failure.message, /OCR/);
    return true;
  });
  assert.deepEqual(scan.counts(), [1, 1, 1]);
});

test('direct PDF forwards page headings only when selected, along with the independent column option', async () => {
  const a = setup({ pages: 5 });
  const range = {start: 2, end: 4};
  await a.convertDirectPdf(good, { ...opts(), range, locale: 'en' });
  await a.convertDirectPdf(good, { ...opts(), range, locale: 'en', pageHeadings: true, twoColumns: true, password: 'synthetic' });
  assert.deepEqual(JSON.parse(JSON.stringify(a.extractOptions)), [{}, {pageHeadingLocale:'en', twoColumns:true}]);
  assert.deepEqual(a.ranges, [range, range]);
  assert.deepEqual(JSON.parse(JSON.stringify(a.options[1])), {password:'synthetic'});
  const restricted = setup({allowCopy:false});
  await assert.rejects(restricted.convertDirectPdf(good, { ...opts(), pageHeadings: true }), /텍스트 복사를 허용하지/);
  assert.equal(restricted.extractOptions.length,0);
});

test('large PDF handoff uses only the reader-supported type and size', () => {
  const a = setup();
  const first = a.PDF_DIRECT_MAX_BYTES + 1;
  const last = pdfFile.PDF_MAX_FILE_SIZE;
  for (const [name, size, type, expected] of [
    ['small.pdf', first - 1, '', false],
    ['large.PDF', first, '', true],
    ['large', first, 'application/pdf', true],
    ['large.pdf', last, '', true],
    ['too-large.pdf', last + 1, 'application/pdf', false],
    ['large.txt', first, 'text/plain', false],
  ]) assert.equal(a.canOpenLargerPdfInReader({ name, size, type }), expected, name);
});

test('reports the original page count without text extraction or progress, then frees the task', async () => {
  const a = setup({ pages: 475 });
  assert.equal(await a.probeDirectPdfPageCount(good, opts().signal, 'en'), 475);
  assert.deepEqual(a.counts(), [1, 0, 1]);
  assert.deepEqual(a.options, [undefined]);
  const locked = setup({ allowCopy: false });
  await assert.rejects(locked.probeDirectPdfPageCount(good, opts().signal, 'en'), /does not allow text copying/);
  assert.deepEqual(locked.counts(), [1, 0, 1]);
  const controller = new AbortController();
  const late = setup({ afterOpen: () => controller.abort(), error: new Error('late probe error') });
  await assert.rejects(late.probeDirectPdfPageCount(good, controller.signal, 'en'), { name: 'AbortError' });
  assert.deepEqual(late.counts(), [1, 0, 1]);
});
