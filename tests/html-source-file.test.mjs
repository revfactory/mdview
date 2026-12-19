import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/html-source-file.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
const { readHtmlSourceFile, HTML_SOURCE_MAX_BYTES } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));

test('reads UTF-8 .html and .htm locally, including a BOM and Korean text', async () => {
  const source = '<h1>회의록 · café</h1>';
  assert.equal(await readHtmlSourceFile(new File(['\uFEFF', source], '회의.HTM')), source);
  assert.equal(await readHtmlSourceFile(new File([source], 'report.html', { type:'text/html' })), source);
});

test('rejects unsupported or oversized files before reading contents', async () => {
  for (const [name, size, error] of [
    ['report.mhtml', 1, /HTML_FILE_TYPE/],
    ['report.txt', 1, /HTML_FILE_TYPE/],
    ['report.html', HTML_SOURCE_MAX_BYTES + 1, /HTML_SOURCE_LIMIT/],
    ['report.html', 0, /HTML_SOURCE_EMPTY/],
  ]) {
    await assert.rejects(readHtmlSourceFile({ name, size, arrayBuffer: () => assert.fail('should not read') }), error);
  }
});

test('rejects invalid UTF-8 and NUL without substituting damaged text', async () => {
  await assert.rejects(readHtmlSourceFile(new File([Uint8Array.of(0xc3, 0x28)], 'legacy.html')), /HTML_FILE_ENCODING/);
  await assert.rejects(readHtmlSourceFile(new File(['text\u0000'], 'binary.html')), /HTML_FILE_ENCODING/);
});
