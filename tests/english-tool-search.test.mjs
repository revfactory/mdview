import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function load(path, deps = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, require: name => deps[name] });
  return exports;
}

const locales = load('../src/lib/locale-paths.ts');
const { searchEnglishTools, ENGLISH_TOOL_SEARCH_LIMIT } = load('../src/lib/english-tool-search.ts', { './locale-paths': locales });
const entries = Object.entries(locales.localePaths).filter(([, p]) => p.en !== '/en')
  .map(([title, p]) => ({ route: p.en, title, description: '' }));
const routes = query => Array.from(searchEnglishTools(entries, query), e => e.route.replace('/en/tools/', ''));

test('directional worksheet, Word and PDF queries do not match the reversed task', () => {
  assert.deepEqual(routes('How to convert ＭＡＲＫＤＯＷＮ → ＰＤＦ'), ['markdown-to-pdf']);
  assert.deepEqual(routes('view markdown'), ['markdown-viewer']);
  assert.deepEqual(routes('md to preview'), ['markdown-viewer']);
  assert.deepEqual(routes('PDF to markdown').sort(), ['pdf-batch-to-markdown', 'pdf-to-markdown', 'scanned-pdf-to-markdown']);
  assert.deepEqual(routes('markdown tables into xlsx'), ['markdown-table-to-xlsx']);
  assert.deepEqual(routes('xlsx => markdown'), ['xlsx-to-markdown']);
  assert.deepEqual(routes('docx -> md').sort(), ['docx-batch-to-markdown', 'docx-to-markdown']);
  assert.deepEqual(routes('multiple docx to markdown zip'), ['docx-batch-to-markdown']);
  assert.deepEqual(routes('word from markdown'), ['markdown-to-docx']);
  assert.deepEqual(routes('hwp to docx'), ['hwp-batch-to-docx']);
  assert.deepEqual(routes('batch PDF to Markdown'), ['pdf-batch-to-markdown']);
  assert.deepEqual(routes('multiple PDFs to Markdown ZIP'), ['pdf-batch-to-markdown']);
  assert.deepEqual(routes('PDF to Word'), ['pdf-to-docx']);
  assert.deepEqual(routes('PDF to editable Word'), ['pdf-to-docx']);
  assert.deepEqual(routes('DOCX to PDF'), []);
  assert.deepEqual(routes('jpg to pdf'), []);
});

test('OCR inputs stay distinct and plain task searches use curated aliases', () => {
  assert.deepEqual(routes('extract text from a scanned PDF'), ['scanned-pdf-to-markdown']);
  assert.deepEqual(routes('extract plain text from a photo'), ['image-to-text']);
  assert.deepEqual(routes('screenshot OCR'), ['image-to-text']);
  assert.deepEqual(routes('csv'), ['csv-to-markdown']);
  assert.deepEqual(routes('combine PDF Word'), ['mixed-batch-to-markdown']);
  assert.deepEqual(routes(''), []);
  assert.deepEqual(routes('  →   '), []);
  assert.deepEqual(routes('unknown-private-notes'), []);
  assert.deepEqual(routes(' '.repeat(ENGLISH_TOOL_SEARCH_LIMIT) + 'hwp'), []);
});
