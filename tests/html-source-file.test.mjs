import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const options = { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } };
const moduleURL = source => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(source, options).outputText).toString('base64');
const decoder = moduleURL(readFileSync(new URL('../src/lib/text-import-encoding.ts', import.meta.url), 'utf8'));
const source = readFileSync(new URL('../src/lib/html-source-file.ts', import.meta.url), 'utf8');
const { readHtmlSourceFile, HTML_SOURCE_MAX_BYTES } = await import(moduleURL(source.replace('./text-import-encoding', decoder)));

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

function utf16(source, bigEndian = false, bom = true) {
  const bytes = Buffer.from(source, 'utf16le');
  const data = bigEndian ? bytes.swap16() : bytes;
  return bom ? Buffer.concat([Buffer.from(bigEndian ? [0xfe, 0xff] : [0xff, 0xfe]), data]) : data;
}

test('opens BOM-marked UTF-16LE/BE HTML with complete Korean, accented and non-BMP text', async () => {
  const source = '<h1>보고서 · café ✈️ 😀</h1><p>00123</p>';
  for (const be of [false, true]) {
    assert.equal(await readHtmlSourceFile(new File([utf16(source, be)], 'report.HTM')), source);
  }
});

test('refuses unmarked UTF-16, UTF-32, truncation, unpaired surrogates and embedded NUL', async () => {
  for (const bytes of [
    utf16('<p>Text</p>', false, false),
    utf16('<p>Text</p>', true, false),
    Uint8Array.of(0xff, 0xfe, 0x00, 0x00, 0x3c, 0, 0, 0),
    Uint8Array.of(0, 0, 0xfe, 0xff, 0, 0, 0, 0x3c),
    Uint8Array.of(0xfe, 0xff, 0),
    Uint8Array.of(0xff, 0xfe, 0x00, 0xd8),
    utf16('<p>A\0B</p>'),
  ]) await assert.rejects(readHtmlSourceFile(new File([bytes], 'invalid.html')), /HTML_FILE_ENCODING/);
});
