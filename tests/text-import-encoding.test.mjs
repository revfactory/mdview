import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

const code = ts.transpileModule(readFileSync(new URL('../src/lib/text-import-encoding.ts', import.meta.url), 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const exports = {};
vm.runInNewContext(code, { exports, TextDecoder });
const decode = (hex, korean) => exports.decodeImportedText(Uint8Array.from(Buffer.from(hex, 'hex')).buffer, korean);

test('preserves UTF-8 Korean, whitespace, literal replacement character and supported BOMs', () => {
  assert.equal(decode('efbbbfeab0800d0a20efbfbd').text, '가\r\n �');
  assert.equal(decode('fffe00ac3dd842de').text, '가🙂');
  assert.equal(decode('feffac00d83dde42').text, '가🙂');
  assert.equal(decode('').text, '');
});

test('never guesses CP949 or misdecodes an explicit corrupt Unicode BOM', () => {
  assert.equal(decode('bec8b3e7').kind, 'needs-encoding');
  assert.equal(decode('bec8b3e7', true).text, '안녕');
  assert.equal(decode('be', true).kind, 'unsupported');
  assert.equal(decode('fffe4b', true).kind, 'unsupported');
  assert.equal(decode('efbbbfbe', true).kind, 'unsupported');
});

test('rejects NUL and unsupported UTF-32 BOMs without preview', () => {
  for (const hex of ['410042', 'fffe000041000000', '0000feff00000041', 'ff004b']) {
    assert.equal(decode(hex, true).kind, 'unsupported', hex);
  }
});
