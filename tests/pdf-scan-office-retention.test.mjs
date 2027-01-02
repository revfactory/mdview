import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const root = '../src/app/(ko)/tools/scanned-pdf-to-markdown/';
const sources = new Map(['converter', 'document-export'].map(name => {
  const source = readFileSync(new URL(root + name + '.tsx', import.meta.url), 'utf8');
  return [name, ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText];
}));

function renderModule(name, states, opener = {}) {
  const jsx = (type, props, key) => ({ type, props, key });
  const routes = { en: '/en/test', ko: '/test' };
  const modules = {
    react: { useEffect() {}, useLayoutEffect() {}, useRef: current => ({ current }), useState: initial => [states.length ? states.shift() : initial, () => {}] },
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' },
    'next/link': { default: 'a' },
    './document-export': { ScanDocumentExport: 'office-export' },
    '@/components/growth/copy-markdown-result': { CopyMarkdownResult: 'copy-result' },
    '@/lib/analytics': { analytics: {} },
    '@/hooks/use-open-converted-markdown': { useOpenConvertedMarkdown: () => ({
      opening: false, openError: '', locked: { current: false }, ...opener,
    }) },
    '@/lib/locale-paths': { localePaths: { scannedPdfToMarkdown: routes, pdfToMarkdown: routes } },
    '@/lib/pdf-scan-document': { supportsScanOfficeExport: (locale, inline) => locale === 'en' || !inline },
    '@/lib/pdf-scan-output': { nextScanRange: () => null, scanRangeLabel: () => '1', scanPageLabel: state => state, SCAN_MAX_SOURCE_PAGES: 2000, scanPageNeedsReview: page => page.state === 'empty' },
  };
  const exports = {};
  vm.runInNewContext(sources.get(name), { exports, require: id => modules[id] ?? {} });
  return exports;
}

function* all(node) {
  if (Array.isArray(node)) { for (const child of node) yield* all(child); }
  else if (node?.props) { yield node; yield* all(node.props.children); }
}

const pages = [{ number: 1, state: 'recognized', text: 'Local fixture' }];
const previous = { url: 'blob:previous', name: 'first-scan.md', pages, totalPages: 1, range: { start: 1, end: 1 }, isExample: false };
const formatNodes = (result, current, stage, props = { locale: 'en' }, officeResult = result) => {
  const states = [{ name: 'selected.pdf' }, '1', '', 0, 'auto', undefined, stage, '', '', result, current, officeResult];
  return [...all(renderModule('converter', states).ScanConverter(props))].filter(n => n.type === 'office-export');
};
const formatNode = (...args) => formatNodes(...args)[0];

test('previous Office export keeps its result key and filename after selection, rejection or cancellation', () => {
  for (const [current, stage] of [[true, ''], [true, 'busy'], [false, 'busy'], [false, '']]) {
    const node = formatNode(previous, current, stage);
    assert.equal(node?.key, 'blob:previous');
    assert.equal(node.props.markdownName, 'first-scan.md');
    assert.equal(node.props.pages, pages);
    assert.equal(node.props.scanPending, !!stage);
  }
  const newResult = formatNode({ ...previous, name: 'second-scan.md', url: 'blob:next' }, true, '');
  assert.equal(newResult.key, 'blob:next');
  assert.equal(newResult.props.markdownName, 'second-scan.md');
  assert.equal(formatNode({ ...previous, isExample: true }, false, ''), undefined);
});

test('a Korean PDF-to-HWPX handoff retains the same result during another scan', () => {
  const node = formatNode(previous, true, 'busy', {
    locale: 'ko', handoff: { file: { name: 'first.pdf' }, range: { start: 1, end: 1 } }, officeFormat: 'hwpx',
  });
  assert.equal(node?.key, 'blob:previous');
  assert.equal(node.props.requestedFormat, 'hwpx');
  assert.equal(node.props.scanPending, true);
});

test('busy scan preserves completed Word links, disables new Office work and retains review gate', () => {
  const pending = renderModule('document-export', [undefined, { docx: 'blob:previous-word' }]);
  const nodes = [...all(pending.ScanDocumentExport({ scanPending: true, pages, markdownName: 'first-scan.md' }))];
  assert.equal(nodes.find(n => n.type === 'a' && n.props.download === 'first-scan.docx')?.props.href, 'blob:previous-word');
  assert.equal(nodes.find(n => n.type === 'button')?.props.disabled, true);
  const review = renderModule('document-export', [undefined, { docx: 'blob:previous-word' }]);
  const reviewNodes = [...all(review.ScanDocumentExport({
    pages: [{ number: 1, state: 'low-confidence', text: 'Unreviewed' }], markdownName: 'review.md',
  }))];
  assert.equal(reviewNodes.some(n => n.type === 'a' || n.type === 'button'), false);
});

test('partial Markdown keeps its review gate and retains a distinct, unchanged earlier Office result', () => {
  const partial = { ...previous, url: 'blob:partial', name: 'second-p1-2-scan.md', needsReview: true,
    pages: [...pages, { number: 2, state: 'empty' }] };
  const [current, retained] = formatNodes(partial, true, '', { locale: 'en' }, previous);
  assert.equal(current?.key, 'blob:partial');
  assert.equal(current.props.pages, partial.pages);
  assert.equal(current.props.previousDownloadsOnly, undefined);
  assert.equal(retained?.key, 'blob:previous');
  assert.equal(retained.props.markdownName, 'first-scan.md');
  assert.equal(retained.props.previousDownloadsOnly, true);
  const [now] = formatNodes({ ...previous, url: 'blob:clean-next' }, true, '');
  assert.equal(now.key, 'blob:clean-next');
  assert.equal(now.props.previousDownloadsOnly, false);
});

test('previous-result group offers only already-created links, with their original names', () => {
  const hasOne = renderModule('document-export', [undefined, { docx: 'blob:previous-word' }]);
  const tree = hasOne.ScanDocumentExport({ previousDownloadsOnly: true, pages, markdownName: 'first-p1-scan.md', locale: 'en' });
  assert.equal(tree.props['aria-label'], 'Downloads from the previous scan');
  const nodes = [...all(tree)];
  assert.equal(nodes.find(n => n.type === 'bdi')?.props.children, 'first-p1-scan');
  assert.equal(nodes.find(n => n.type === 'a')?.props.download, 'first-p1-scan.docx');
  assert.equal(nodes.some(n => n.type === 'button'), false);
  assert.equal(renderModule('document-export', []).ScanDocumentExport({ previousDownloadsOnly: true, pages, markdownName: 'first.md' }), null);
});

test('only current, complete results in a supported scan flow can open in the editor', () => {
  const editNode = (result, current = true, props = { locale: 'ko' }, stage = '', opener = {}) => {
    const states = [{ name: 'source.pdf' }, '1', '', 0, 'auto', undefined, stage, '', '', result, current];
    return [...all(renderModule('converter', states, opener).ScanConverter(props))]
      .find(n => n.type === 'button' && n.props['aria-describedby'] === 'scan-edit-storage');
  };
  assert.equal(editNode(previous)?.props.disabled, false);
  assert.equal(editNode(previous, true, { locale: 'ko' }, 'reading')?.props.disabled, true);
  assert.equal(editNode(previous, true, { locale: 'ko' }, '', { opening: true })?.props.disabled, true);
  assert.equal(editNode({ ...previous, needsReview: true }), undefined);
  assert.equal(editNode({ ...previous, isExample: true }), undefined);
  assert.equal(editNode(previous, false), undefined);
  assert.equal(editNode(previous, true, { locale: 'en' })?.props.children, 'Save and open in the Korean editor');
  assert.equal(editNode(previous, true, { locale: 'en' }, '', { opening: true })?.props.disabled, true);
  assert.equal(editNode(previous, false, { locale: 'en' }), undefined);
  assert.equal(editNode({ ...previous, isExample: true }, true, { locale: 'en' }), undefined);
  assert.equal(editNode({ ...previous, needsReview: true }, true, { locale: 'en' }), undefined);
  const handoff = { file: { name: 'source.pdf' }, range: { start: 1, end: 1 } };
  const inline = { locale: 'ko', handoff, onEditorSavePending() {} };
  assert.equal(editNode(previous, true, { locale: 'ko', handoff }), undefined);
  assert.equal(editNode(previous, true, inline)?.props.disabled, false);
  assert.equal(editNode({ ...previous, needsReview: true }, true, inline), undefined);
  assert.equal(editNode(previous, true, { ...inline, officeFormat: 'hwpx' }), undefined);
  assert.equal(editNode(previous, true, { ...inline, locale: 'en' })?.props.disabled, false);
  assert.equal(editNode(previous, true, { locale: 'en', handoff }), undefined);
  assert.equal(editNode(previous, true, { ...inline, locale: 'en', officeFormat: 'docx' }), undefined);
  const english = { ...inline, locale: 'en' };
  const states = [{ name: 'source.pdf' }, '1', '', 0, 'auto', undefined, '', '', '', previous, true];
  const nodes = [...all(renderModule('converter', states).ScanConverter(english))];
  const help = nodes.find(n => n.props.id === 'scan-edit-storage')?.props.children;
  assert.match(help, /recognition.+this browser/i);
  assert.match(help, /does not save the PDF or merge/i);
  assert.ok(nodes.some(n => n.type === 'a' && n.props.download === previous.name));
});

test('a page count bounds both range fields without replacing the earlier download', () => {
  const states = [{ name: 'replacement.pdf' }, '1', '', 0, 'auto', 3, '', '', '', previous, false];
  const nodes = [...all(renderModule('converter', states).ScanConverter({ locale: 'en' }))];
  const inputs = nodes.filter(n => n.type === 'input' && n.props.type === 'number');
  assert.deepEqual(inputs.map(n => n.props.max), [3, 3]);
  assert.ok(inputs.every(n => n.props['aria-describedby'] === 'scan-page-count'));
  assert.match(nodes.find(n => n.props.id === 'scan-page-count').props.children, /3 pages/);
  assert.equal(nodes.find(n => n.type === 'a' && n.props.download === previous.name).props.href, previous.url);
});

test('plain-text copy and download are from the same scan and remain available after choosing another file', () => {
  const content = 'Page 1 (OCR)\n\n00123\n\nPage 2 (Page processing failed)\n';
  const plainText = { url: 'blob:plain-previous', name: 'first-scan.txt', content };
  const result = { ...previous, plainText, markdown: '## Page 1\n', needsReview: true };
  for (const stage of ['', 'checking']) {
    const states = [{ name: 'replacement.pdf' }, '1', '', 0, 'auto', undefined, stage, '', '', result, false];
    const nodes = [...all(renderModule('converter', states).ScanConverter({ locale: 'en' }))];
    const copy = nodes.find(n => n.type === 'copy-result' && n.props.kind === 'plain');
    assert.equal(copy.key, plainText.url);
    assert.equal(copy.props.markdown, content);
    assert.equal(copy.props.label, 'Copy plain text');
    assert.equal(copy.props.disabled, !!stage);
    const download = nodes.find(n => n.type === 'a' && n.props.download === plainText.name);
    assert.equal(download?.props.href, plainText.url);
    assert.equal(nodes.find(n => n.type === 'copy-result' && n.props.kind === undefined).props.markdown, result.markdown);
  }
});
