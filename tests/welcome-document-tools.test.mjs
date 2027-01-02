import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import domino from '@mixmark-io/domino';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const mixedSource = readFileSync(new URL('../src/lib/mixed-markdown-source.ts', import.meta.url), 'utf8');
const mixedExports = {};
new Function('exports', ts.transpileModule(mixedSource, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
} }).outputText)(mixedExports);
const file = new URL('../src/components/growth/welcome-panel.tsx', import.meta.url);
function render() {
  const source = readFileSync(file, 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const exported = {};
  const Icon = () => React.createElement('svg');
  const mocks = {
    'next/link': ({ children, href }) => React.createElement('a', { href }, children),
    'lucide-react': Object.fromEntries(['ArrowRight', 'FilePlus2', 'FileText', 'FolderOpen', 'FileType2', 'Image', 'ScanText'].map(n => [n, Icon])),
    '@/components/ui/error-boundary': { ErrorBoundary: ({ children }) => children },
    '@/components/ui/modal': { Modal: () => null },
    '@/lib/docx-package': { DOCX_MAX_BYTES: 16 * 1024 * 1024 },
    '@/lib/table-file-limits': { TABLE_MAX_BYTES: 256 * 1024, XLSX_FILE_LIMIT: 8 * 1024 * 1024 },
    '@/components/ui/button': { Button: ({children, type, 'data-welcome-hwp-pick': pick, 'data-welcome-md-pick': md, 'data-welcome-pdf-pick': pdf, 'aria-describedby': help}) => React.createElement('button', {type, 'data-welcome-hwp-pick': pick, 'data-welcome-md-pick': md, 'data-welcome-pdf-pick': pdf, 'aria-describedby': help}, children) },
    '@/lib/analytics': { analytics: {} },
    '@/lib/local-file-drop': {},
    '@/lib/pdf-file': {},
    '@/lib/markdown-batch-import': { MARKDOWN_BATCH_LIMITS: { count: 50 } },
    '@/lib/mixed-markdown-source': mixedExports,
    '@/lib/hwp-batch': { HWP_BATCH_MAX_FILE_BYTES: 20 * 1024 * 1024 },
    './tool-favorites-storage': { useToolFavoritesSnapshot: () => '' },
    './site-footer': { SiteInfoLinks: () => null },
    './paste-markdown-form': { PasteMarkdownForm: () => React.createElement('details', { id: 'qa-paste' }) },
  };
  new Function('exports', 'require', js)(exported, path => mocks[path] ?? require(path));
  const props = { onStart() {}, async onPasteMarkdown() {}, onWelcomeMarkdownFile() {}, onDropMarkdownBatch() {}, onWelcomePdfFile() {}, onWelcomeHwpFile() {} };
  return domino.createDocument(renderToStaticMarkup(React.createElement(exported.WelcomePanel, props)));
}

test('first-visit home links directly to mixed batch and keeps ordinary editing and tool paths', () => {
  const page = render();
  const links = [...page.querySelectorAll('nav[aria-label="문서 변환 바로가기"] a')];
  assert.deepEqual(links.map(el => [el.getAttribute('href'), el.textContent.trim()]), [
    ['/tools/pdf-to-markdown', 'PDF → 마크다운'],
    ['/tools/mixed-batch-to-markdown', '한글·PDF·Word 일괄 변환'],
    ['/tools', '문서 변환 도구'],
  ]);
  assert.equal(page.querySelectorAll('a[href="/tools/pdf-to-markdown"]').length, 1);
  const paste = page.querySelector('details#qa-paste');
  assert.ok(paste.compareDocumentPosition(links[0]) & 4); // Keep the first-document path before the secondary tools.
  assert.equal(page.querySelectorAll('a[href="/tools/mixed-batch-to-markdown"]').length, 1);
  assert.deepEqual([...page.querySelectorAll('section > div button')].slice(0, 5).map(el => el.textContent),
    ['HWP·HWPX 열기', '마크다운 열기', 'PDF 열기', '새 문서 만들기', '마크다운 여러 파일 열기']);
  const word = page.querySelector('nav[aria-label="문서 변환 바로가기"] button[aria-haspopup="dialog"]');
  assert.equal(word?.textContent.trim(), 'Word(.docx) 열기');
  assert.ok(paste.compareDocumentPosition(word) & 4);
  assert.ok(page.querySelector('a[href="/tools/hwp-batch"]'));
  assert.ok(page.querySelector('a[href="/tools/image-to-text"]'));
  assert.ok(page.querySelector('a[href="/tools/scanned-pdf-to-markdown"]'));
  assert.ok(page.querySelector('details#qa-paste'));
  assert.match(page.querySelector('[data-welcome-markdown-drop]').textContent, /한글 20 MiB 이하, 마크다운·텍스트 8 MiB 이하, PDF 100 MiB 이하, Word 16 MiB 이하/);
  assert.match(page.querySelector('[data-welcome-markdown-drop]').textContent, /여러 개를 함께 놓을 수 있습니다.*최대 50개/);
  assert.match(page.querySelector('[data-welcome-markdown-drop]').textContent, /여러 형식은 함께 변환할 수 있습니다.*최대 10개, 전체 50 MiB/);
  assert.match(page.querySelector('[data-welcome-markdown-drop]').textContent, /PowerPoint\(\.pptx\)·Excel\(\.xlsx\)·CSV·TSV는 하나만 놓아도 마크다운으로 바꿀 수 있습니다/);
});

test('first visit exposes a dedicated accessible single-file picker for tables and slides', () => {
  const page = render();
  const pick = page.querySelector('button[data-welcome-table-pick]');
  const input = page.querySelector('input[data-welcome-table-input]');
  assert.equal(pick?.textContent.trim(), '표·발표 파일 → 마크다운');
  assert.equal(pick?.getAttribute('type'), 'button');
  assert.match(page.getElementById(pick.getAttribute('aria-describedby')).textContent, /PowerPoint, Excel, Calc ODS, CSV, TSV/);
  assert.equal(input?.getAttribute('type'), 'file');
  assert.equal(input?.getAttribute('accept'), '.pptx,.xlsx,.ods,.csv,.tsv');
  assert.equal(input?.hasAttribute('multiple'), false);
  assert.equal(pick?.closest('[data-welcome-markdown-drop]'), null);
  assert.ok(pick.compareDocumentPosition(page.querySelector('details#qa-paste')) & 4);
});

test('first visit can select several local documents without relying on desktop drag and drop', () => {
  const page = render();
  const pick = page.querySelector('button[data-welcome-mixed-pick]');
  const input = page.querySelector('input[data-welcome-mixed-input]');
  assert.equal(pick?.textContent.trim(), '여러 문서 바로 선택');
  assert.equal(pick?.getAttribute('type'), 'button');
  assert.match(page.getElementById(pick.getAttribute('aria-describedby')).textContent, /최대 10개, 합계 50 MiB/);
  assert.equal(input?.getAttribute('type'), 'file');
  assert.equal(input?.hasAttribute('multiple'), true);
  const accepts = input?.getAttribute('accept').split(',');
  for (const extension of ['.hwp', '.hwpx', '.pdf', '.docx', '.pptx', '.xlsx', '.csv', '.tsv', '.md', '.markdown']) {
    assert.ok(accepts.includes(extension));
  }
  assert.equal(pick?.closest('[data-welcome-markdown-drop]'), null);
  assert.ok(page.querySelector('details#qa-paste').compareDocumentPosition(pick) & 4);
});


test('the primary Markdown action exposes a dedicated single-file picker and a save-confirmation hint', () => {
  const page = render();
  const pick = page.querySelector('button[data-welcome-md-pick]');
  const input = page.querySelector('input[data-welcome-md-input]');
  assert.equal(pick?.textContent.trim(), '마크다운 열기');
  assert.equal(pick?.getAttribute('type'), 'button');
  assert.match(page.getElementById(pick.getAttribute('aria-describedby')).textContent, /확인한 뒤.*저장/);
  assert.equal(input?.getAttribute('type'), 'file');
  assert.equal(input?.getAttribute('accept'), '.md,.markdown,.txt,.mdx');
  assert.equal(input?.hasAttribute('multiple'), false);
  assert.equal(pick?.closest('[data-welcome-markdown-drop]'), null);
});

test('the primary Hancom action opens a dedicated native single-file picker', () => {
  const page = render();
  const pick = page.querySelector('button[data-welcome-hwp-pick]');
  const input = page.querySelector('input[data-welcome-hwp-input]');
  assert.equal(pick?.textContent.trim(), 'HWP·HWPX 열기');
  assert.equal(pick?.getAttribute('type'), 'button');
  assert.match(page.getElementById(pick.getAttribute('aria-describedby')).textContent, /확인해야.*저장/);
  assert.equal(input?.getAttribute('type'), 'file');
  assert.equal(input?.getAttribute('accept'), '.hwp,.hwpx');
  assert.equal(input?.hasAttribute('multiple'), false);
  assert.equal(pick?.closest('[data-welcome-markdown-drop]'), null);
});

test('the primary PDF action selects one file outside the desktop drop zone and explains save confirmation', () => {
  const page = render();
  const pick = page.querySelector('button[data-welcome-pdf-pick]');
  const input = page.querySelector('input[data-welcome-pdf-input]');
  assert.equal(pick?.textContent.trim(), 'PDF 열기');
  assert.equal(pick?.getAttribute('type'), 'button');
  assert.match(page.getElementById(pick.getAttribute('aria-describedby')).textContent, /확인을 눌러야.*브라우저에 저장/);
  assert.equal(input?.getAttribute('accept'), '.pdf,application/pdf');
  assert.equal(input?.hasAttribute('multiple'), false);
  assert.equal(pick?.closest('[data-welcome-markdown-drop]'), null);
});

test('the home file converter keeps its modal on a backdrop tap without disabling explicit close', () => {
  const source = readFileSync(new URL('../src/components/ui/modal.tsx', import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
    jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const exported = {};
  const react = { ...React, useRef: () => ({ current: null }), useEffect() {}, useCallback: callback => callback };
  new Function('exports', 'require', js)(exported, path => path === 'react' ? react : require(path));
  const onClose = () => {};
  function controls(props) {
    const modal = exported.Modal({ open: true, onClose, title: 'Convert', ...props });
    const [backdrop, content] = modal.props.children;
    const [, close] = content.props.children[0].props.children;
    return [backdrop.props.onClick, close.props.disabled, close.props.onClick];
  }
  assert.deepEqual(controls({}), [onClose, false, onClose]);
  assert.deepEqual(controls({ closeOnBackdrop: false }), [undefined, false, onClose]);
  assert.deepEqual(controls({ dismissible: false }), [undefined, true, onClose]);
  assert.match(readFileSync(file, 'utf8'), /importModal\?\.kind === 'mixed' && createPortal\(\s*<Modal[^>]+closeOnBackdrop=\{false\}/);
});

test('a first visit has no empty favorites block or hard-coded saved tool links', () => {
  const page = render();
  assert.ok(!page.querySelector('nav[aria-label="즐겨찾는 변환 도구"]'));
});

test('the home paste entry comes before the secondary OCR tools', () => {
  const page = render();
  const paste = page.querySelector('details#qa-paste');
  const ocr = page.querySelector('nav[aria-label="글자 추출 도구"]');
  assert.ok(paste && ocr);
  assert.ok(paste.compareDocumentPosition(ocr) & 4);
});
