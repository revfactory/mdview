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


test('Japanese and Korean legacy decoders are explicit and can produce different valid text', () => {
  const bytes = Uint8Array.from(Buffer.from('4c6162656c2c436f64650d0ab1b22c30303132330d0a', 'hex')).buffer;
  assert.equal(exports.decodeImportedText(bytes).kind, 'needs-encoding');
  assert.equal(exports.decodeLegacyDelimitedText(bytes, 'shift_jis').text, 'Label,Code\r\nｱｲ,00123\r\n');
  assert.equal(exports.decodeLegacyDelimitedText(bytes, 'euc-kr').text, 'Label,Code\r\n굉,00123\r\n');
});

test('legacy choice rejects malformed bytes and does not override a Unicode BOM', () => {
  const retry = (hex) => exports.decodeLegacyDelimitedText(Uint8Array.from(Buffer.from(hex, 'hex')).buffer, 'shift_jis');
  for (const hex of ['82', 'efbbbfb1b2', 'fffe41', '410042', 'fffe000041000000']) {
    assert.equal(retry(hex).kind, 'unsupported', hex);
  }
  assert.equal(retry('fffe00ac').text, '가');
});


test('Windows-1252 never auto-guesses and preserves Western punctuation on explicit retry', () => {
  const retry = (hex) => exports.decodeLegacyDelimitedText(Uint8Array.from(Buffer.from(hex, 'hex')).buffer, 'windows-1252');
  const csv = '4c6162656c3b436f64650d0a436166e9209720803b30303132330d0a';
  assert.equal(decode(csv).kind, 'needs-encoding');
  assert.equal(retry(csv).text, 'Label;Code\r\nCafé — €;00123\r\n');
  assert.equal(retry('410042').kind, 'unsupported');
  assert.equal(retry('efbbbfe9').kind, 'unsupported');
  assert.equal(retry('fffe00ac').text, '가');
});
