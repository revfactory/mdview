import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/analytics.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText;

const entryModule = { exports: {} };
const entrySource = readFileSync(new URL('../src/lib/entry-actions.ts', import.meta.url), 'utf8');
vm.runInNewContext(ts.transpileModule(entrySource, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
}).outputText, entryModule);

function load(window) {
  const context = { exports: {}, require(path) {
    assert.equal(path, './entry-actions');
    return entryModule.exports;
  } };
  if (window !== undefined) context.window = window;
  vm.runInNewContext(compiled, context);
  return context.exports;
}

function invokeAll(analytics) {
  for (const [name, track] of Object.entries(analytics)) {
    if (name === 'startAction') track('new', 'home');
    else if (name === 'homeOcrToolOpen') track('image');
    else if (name === 'officeMarkdownCopied' || name === 'convertedBatchSavedToEditor') track('docx');
    else if (name === 'hwpWordReady' || name === 'hwpWordDownload') track('hwpx');
    else track('test');
  }
}

test('analytics is optional during SSR, before load, and when disabled', () => {
  for (const window of [undefined, {}, { gtag: null }, { gtag: false }, { gtag: 'blocked' }]) {
    assert.doesNotThrow(() => invokeAll(load(window).analytics));
  }
});

test('throwing analytics never interrupts any product event', () => {
  let calls = 0;
  const { analytics } = load({ gtag() { calls++; throw new Error('analytics unavailable'); } });
  assert.doesNotThrow(() => invokeAll(analytics));
  assert.equal(calls, Object.keys(analytics).length);
});

test('an inaccessible analytics property cannot break a product operation', () => {
  const window = {};
  Object.defineProperty(window, 'gtag', { get() { throw new Error('blocked property'); } });
  assert.doesNotThrow(() => invokeAll(load(window).analytics));
});

test('normal event payload and receiver remain unchanged', () => {
  const calls = [];
  const window = { gtag(...args) { assert.equal(this, window); calls.push(args); } };
  const { trackEvent, analytics } = load(window);
  trackEvent({ action: 'save', category: 'test', label: 'fixed', value: 3 });
  analytics.startAction('new', 'home');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['event', 'save', { event_category: 'test', event_label: 'fixed', value: 3 }],
    ['event', 'editor_start', { entry_action: 'new', entry_source: 'home' }],
  ]);
});

test('PDF completion preserves existing event names and only accepts fixed entry sources', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  analytics.importPdf('pdf-to-markdown');
  analytics.convertPdf('pdf-to-markdown');
  analytics.convertPdf();
  analytics.convertPdf('private-filename.pdf');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['event', 'import', { event_category: 'file', event_label: 'pdf', entry_source: 'pdf-to-markdown' }],
    ['event', 'convert', { event_category: 'file', event_label: 'pdf', entry_source: 'pdf-to-markdown' }],
    ['event', 'convert', { event_category: 'file', event_label: 'pdf' }],
    ['event', 'convert', { event_category: 'file', event_label: 'pdf' }],
  ]);
});

test('a failed event is not retried and later tracking can recover', () => {
  let failures = 0;
  const window = { gtag() { failures++; throw new Error('temporary'); } };
  const { analytics } = load(window);
  assert.doesNotThrow(() => analytics.documentCreate());
  assert.equal(failures, 1);
  const calls = [];
  window.gtag = (...args) => calls.push(args);
  analytics.documentOpen();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][1], 'open');
});

const sidebar = readFileSync(new URL('../src/components/layout/sidebar.tsx', import.meta.url), 'utf8');
const parsed = ts.createSourceFile('sidebar.tsx', sidebar, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
let createCallback;
function visit(node) {
  if (ts.isVariableDeclaration(node) && node.name.getText(parsed) === 'handleFolderCreate') {
    createCallback = node.initializer.arguments[0].getText(parsed);
  }
  ts.forEachChild(node, visit);
}
visit(parsed);
assert.ok(createCallback, 'use the real folder-create callback');
function folderCallback(createFolder, analytics) {
  const code = ts.transpileModule(`const run = ${createCallback};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2020 },
  }).outputText;
  return vm.runInNewContext(`${code}\nrun`, { createFolder, analytics });
}

test('real folder-create callback resolves after committed write even if tracking fails', async () => {
  const writes = [];
  const { analytics } = load({ gtag() { throw new Error('tracking failure'); } });
  const run = folderCallback(async (folder) => { writes.push(folder.name); }, analytics);
  await assert.doesNotReject(run('새 폴더'));
  assert.deepEqual(writes, ['새 폴더']);
});

test('real storage failure still rejects and does not emit a success event', async () => {
  let events = 0;
  const { analytics } = load({ gtag() { events++; } });
  const failure = new Error('storage unavailable');
  const run = folderCallback(async () => { throw failure; }, analytics);
  await assert.rejects(run('새 폴더'), (error) => error === failure);
  assert.equal(events, 0);
});

test('successful Markdown paste uses only known entry sources', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  analytics.pasteMarkdown();
  analytics.pasteMarkdown('markdown-editor');
  analytics.pasteMarkdown('# private draft');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['event', 'markdown_paste_complete', { entry_source: 'home' }],
    ['event', 'markdown_paste_complete', { entry_source: 'markdown-editor' }],
    ['event', 'markdown_paste_complete', { entry_source: 'direct' }],
  ]);
});

test('HWP/HWPX and Markdown import completion retain the existing event and reject arbitrary source text', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  analytics.importHwp('hwp-to-markdown');
  analytics.importHwp('private-draft.hwpx');
  analytics.importMarkdown('markdown-to-hwpx');
  analytics.importMarkdown();
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['event', 'import', { event_category: 'file', event_label: 'hwp', entry_source: 'hwp-to-markdown' }],
    ['event', 'import', { event_category: 'file', event_label: 'hwp' }],
    ['event', 'import', { event_category: 'file', event_label: 'markdown', entry_source: 'markdown-to-hwpx' }],
    ['event', 'import', { event_category: 'file', event_label: 'markdown' }],
  ]);
});

test('ready HWP batch ZIP is a separate fixed aggregate event, without file data or download claims', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  analytics.hwpBatchZipReady('ignored private filename');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [['event', 'hwp_batch_zip_ready', {}]]);
});

test('DOCX result readiness and saved edit copy are distinct and carry no document data', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  analytics.docxMarkdownReady('ignored file name');
  analytics.docxResultSaved('ignored content and ID');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['event', 'docx_markdown_ready', {}],
    ['event', 'docx_markdown_saved_to_editor', {}],
  ]);
});

test('PDF direct conversion ready and editor save are separate fixed events', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  analytics.pdfMarkdownReady(true);
  analytics.pdfResultSaved('ignored private document');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['event', 'pdf_markdown_ready', { coverage: 'partial' }],
    ['event', 'pdf_markdown_saved_to_editor', {}],
  ]);
});

test('Excel workbook readiness is fixed and does not include filenames, sheet names or cells', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  analytics.xlsxMarkdownReady('private workbook.xlsx', '이름', 'cell');
  analytics.xlsxResultSaved('private workbook.xlsx', 'document ID');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['event', 'xlsx_markdown_ready', {}], ['event', 'xlsx_markdown_saved_to_editor', {}],
  ]);
});

test('delimited table readiness and explicit editor save are separate content-free events', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  analytics.tableMarkdownReady('internal TSV');
  analytics.tableResultSaved('private filename', 'private text', 'document ID');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['event', 'table_markdown_ready', {}], ['event', 'table_markdown_saved_to_editor', {}],
  ]);
});

test('HWP source bundle download click does not include document data', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  analytics.hwpBatchBundleDownload('private filename', 'private HWP data');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [['event', 'hwp_batch_bundle_download_click', {}]]);
});

test('home OCR navigation logs only fixed choices, never a URL or completion', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  analytics.homeOcrToolOpen('image');
  analytics.homeOcrToolOpen('scanned_pdf');
  analytics.homeOcrToolOpen('private-file.pdf');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['event', 'home_ocr_tool_open', { format: 'image' }],
    ['event', 'home_ocr_tool_open', { format: 'scanned_pdf' }],
  ]);
});

test('PowerPoint readiness and explicit editor save include no filename or slide text', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  analytics.pptxMarkdownReady('private deck.pptx', 'private slide');
  analytics.pptxResultSaved('private ID');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['event', 'pptx_markdown_ready', {}], ['event', 'pptx_markdown_saved_to_editor', {}],
  ]);
});

test('HWP Word telemetry counts only fixed output types, never file data', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  analytics.hwpWordReady('hwp', 'private name');
  analytics.hwpWordReady('파일.hwpx');
  analytics.hwpWordDownload('hwpx', 'private name');
  analytics.hwpWordDownload('파일.hwp');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['event', 'hwp_docx_ready', { format: 'hwp' }],
    ['event', 'hwp_docx_download_click', { format: 'hwpx' }],
  ]);
});

test('Office clipboard completion accepts only fixed formats and never sends content', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  for (const format of ['docx', 'pptx', 'xlsx', 'private filename.docx', undefined]) {
    analytics.officeMarkdownCopied(format, 'private content');
  }
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), ['docx', 'pptx', 'xlsx'].map(format =>
    ['event', 'office_markdown_copy_complete', { format }]));
});

test('committed Markdown batch records a separate event with only an allowlisted source', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(args); } });
  analytics.markdownBatchImportComplete('markdown-batch-import');
  analytics.markdownBatchImportComplete('private-title.md');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['event', 'markdown_batch_import_complete', { entry_source: 'markdown-batch-import' }],
    ['event', 'markdown_batch_import_complete', { entry_source: 'direct' }],
  ]);
});

test('PDF Markdown batch uses separate parameter-free ZIP ready and download events', () => {
  const calls = [];
  const { analytics } = load({ gtag(...params) { calls.push(params); } });
  analytics.pdfMarkdownBatchReady('private.pdf');
  analytics.pdfMarkdownBatchDownload('private.pdf');
  assert.deepEqual(JSON.parse(JSON.stringify(calls)), [
    ['event', 'pdf_markdown_batch_zip_ready', {}], ['event', 'pdf_markdown_batch_zip_download_click', {}],
  ]);
});

test('converted batch editor save reports only the fixed PDF, Word or mixed source', () => {
  const calls = [];
  const { analytics } = load({ gtag(...args) { calls.push(JSON.stringify(args)); } });
  analytics.convertedBatchSavedToEditor('pdf');
  analytics.convertedBatchSavedToEditor('docx');
  analytics.convertedBatchSavedToEditor('mixed');
  analytics.convertedBatchSavedToEditor('private-file.docx');
  assert.deepEqual(calls.map(x => JSON.parse(x)), [
    ['event', 'converted_markdown_batch_saved_to_editor', { source: 'pdf' }],
    ['event', 'converted_markdown_batch_saved_to_editor', { source: 'docx' }],
    ['event', 'converted_markdown_batch_saved_to_editor', { source: 'mixed' }],
  ]);
});
