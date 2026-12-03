import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/conversion-catalog.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { conversionTools, sourceFormats, toolsForSource, outcomeFormats, findConversionTools, searchConversionTools } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

test('each supported conversion has a unique format pair and a real product route', () => {
  assert.equal(new Set(conversionTools.map(x => x.route)).size, conversionTools.length);
  assert.equal(new Set(conversionTools.map(x => x.from + ':' + x.to)).size, conversionTools.length);
  for (const { id } of sourceFormats) assert.ok(toolsForSource(id).length);
  for (const { route } of conversionTools) {
    if (route.startsWith('/tools/')) assert.ok(existsSync(new URL('../src/app/(ko)' + route + '/page.tsx', import.meta.url)), route);
    else assert.equal(route, '/guides/hwp-to-pdf');
  }
});

test('source filtering does not offer unsupported formats or send scans to a text-only PDF tool', () => {
  assert.deepEqual(toolsForSource('docx').map(x => x.route), ['/tools/docx-to-hwpx','/tools/docx-batch-to-hwpx','/tools/docx-batch-to-markdown','/tools/docx-to-markdown']);
  assert.deepEqual(toolsForSource('scan').map(x => x.route), ['/tools/scanned-pdf-to-markdown']);
  assert.deepEqual(toolsForSource('pdf').map(x => x.route), ['/tools/pdf-to-hwpx','/tools/pdf-batch-to-hwpx','/tools/pdf-to-docx','/tools/pdf-batch-to-docx','/tools/pdf-to-markdown','/tools/pdf-batch-to-markdown']);
  assert.deepEqual(toolsForSource('unknown'), []);
  assert.match(toolsForSource('scan')[0].target, /\.hwpx.*\.docx.*\.md/);
});

test('HWP Word ZIP is discoverable without replacing single Word or Markdown conversion', () => {
  assert.deepEqual(toolsForSource('hanword').map(x=>x.route), [
    '/tools/hwp-to-docx', '/tools/hwp-batch-to-docx', '/tools/hwp-batch', '/guides/hwp-to-pdf',
  ]);
});

test('outcome-only and combined filtering keeps individual, ZIP, and real OCR outputs discoverable', () => {
  assert.deepEqual(findConversionTools('', ''), conversionTools);
  for (const output of outcomeFormats) assert.ok(findConversionTools('', output.id).length);
  assert.deepEqual(findConversionTools('pdf', 'docx').map(x => x.route), [
    '/tools/pdf-to-docx', '/tools/pdf-batch-to-docx',
  ]);
  for (const out of ['hwpx', 'docx', 'markdown'])
    assert.deepEqual(findConversionTools('scan', out).map(x => x.route), ['/tools/scanned-pdf-to-markdown']);
  for (const out of ['text', 'markdown'])
    assert.deepEqual(findConversionTools('image', out).map(x => x.route), ['/tools/image-to-text']);
  assert.deepEqual(findConversionTools('image', 'xlsx'), []);
  assert.deepEqual(findConversionTools('pdf', 'arbitrary-output'), []);
  assert.deepEqual(findConversionTools('unknown-source', 'docx'), []);
});

test('task search respects direction, compatible format filters and published routes', () => {
  const routes = (query, from, to) => searchConversionTools(query, from, to).map(tool => tool.route);
  for (const query of ['PDF → Word', 'ＰＤＦ -> Ｗｏｒｄ', 'pdf TO 워드', 'PDF에서 Word로']) {
    assert.deepEqual(routes(query), ['/tools/pdf-to-docx', '/tools/pdf-batch-to-docx']);
  }
  assert.deepEqual(routes('Word → PDF'), []);
  assert.deepEqual(routes('PDF → Word', 'scan'), []);
  assert.deepEqual(routes('PDF → Word', 'pdf', 'markdown'), []);
  assert.deepEqual(routes('스캔 PDF → 마크다운'), ['/tools/scanned-pdf-to-markdown']);
});

test('task search finds aliases and preserves no-query filtering without guessing an unrelated destination', () => {
  assert.equal(searchConversionTools('엑셀 마크다운')[0].route, '/tools/xlsx-to-markdown');
  assert.equal(searchConversionTools('한글 → PDF'.normalize('NFD'))[0].route, '/guides/hwp-to-pdf');
  assert.equal(searchConversionTools('회의자료')[0].route, '/tools/mixed-batch-to-markdown');
  assert.deepEqual(searchConversionTools('OCR').map(tool => tool.route).sort(),
    ['/tools/image-to-text', '/tools/scanned-pdf-to-markdown']);
  assert.deepEqual(searchConversionTools('   ', 'pdf', 'docx'), findConversionTools('pdf', 'docx'));
  assert.deepEqual(searchConversionTools('unsupported arbitrary query'), []);
});
