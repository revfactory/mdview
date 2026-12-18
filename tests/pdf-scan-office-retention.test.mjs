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

function renderModule(name, states) {
  const jsx = (type, props, key) => ({ type, props, key });
  const routes = { en: '/en/test', ko: '/test' };
  const modules = {
    react: { useEffect() {}, useRef: current => ({ current }), useState: initial => [states.length ? states.shift() : initial, () => {}] },
    'react/jsx-runtime': { jsx, jsxs: jsx, Fragment: 'fragment' },
    'next/link': { default: 'a' },
    './document-export': { ScanDocumentExport: 'office-export' },
    '@/lib/analytics': { analytics: {} },
    '@/lib/locale-paths': { localePaths: { scannedPdfToMarkdown: routes, pdfToMarkdown: routes } },
    '@/lib/pdf-scan-document': { supportsScanOfficeExport: (locale, inline) => locale === 'en' || !inline },
    '@/lib/pdf-scan-output': { nextScanRange: () => null, scanRangeLabel: () => '1', scanPageLabel: state => state },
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
const formatNode = (result, current, stage, props = { locale: 'en' }) => {
  const states = [{ name: 'selected.pdf' }, '1', '', 0, 'auto', stage, '', '', result, current];
  return [...all(renderModule('converter', states).ScanConverter(props))].find(n => n.type === 'office-export');
};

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
