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
function setup({ pages = 2, result = output, error, afterOpen } = {}) {
  let open = 0, read = 0, destroy = 0;
  const api = load('pdf-direct', {
    './pdf-file': pdfFile,
    './pdfjs': {
      openPdfDocument: async () => {
        open++;
        afterOpen?.();
        return { promise: error ? Promise.reject(error) : Promise.resolve({ numPages: pages }), destroy: async () => { destroy++; } };
      },
      extractPdfMarkdownResult: async (_doc, { onProgress }) => {
        read++;
        onProgress(pages, pages);
        return result;
      },
    },
  });
  return { ...api, counts: () => [open, read, destroy] };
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
  await assert.rejects(cap.convertDirectPdf(good, opts()), /200페이지/);
  assert.deepEqual(cap.counts(), [1, 0, 1]);
  const scan = setup({ result: { ...output, markdown: '' } });
  await assert.rejects(scan.convertDirectPdf(good, opts()), /OCR/);
  assert.deepEqual(scan.counts(), [1, 1, 1]);
  const password = new Error('no');
  password.name = 'PasswordException';
  const protectedPdf = setup({ error: password });
  await assert.rejects(protectedPdf.convertDirectPdf(good, opts()), { name: 'PasswordException' });
  assert.match(protectedPdf.directPdfError(password), /암호/);
  assert.deepEqual(protectedPdf.counts(), [1, 0, 1]);
});
test('cancellation racing a late loader observes promise rejection and frees the task', async () => {
  const controller = new AbortController();
  const late = setup({ afterOpen: () => controller.abort(), error: new Error('late rejection') });
  await assert.rejects(late.convertDirectPdf(good, opts(controller)), { name: 'AbortError' });
  assert.deepEqual(late.counts(), [1, 0, 1]);
});
