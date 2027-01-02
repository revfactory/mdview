import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';
import ts from 'typescript';

const raw = readFileSync(new URL('../src/lib/text-import-encoding.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(raw, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ES2022 } }).outputText;
const { readBoundedMarkdownFile } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const ui = readFileSync(new URL('../src/components/growth/markdown-table-to-xlsx-converter.tsx', import.meta.url), 'utf8');
const bytes = (hex) => Uint8Array.from(Buffer.from(hex, 'hex')).buffer;

test('legacy table text opens only on explicit choice and honors both limits and BOM', () => {
  const ko = bytes('7c20bec8b3e7207c');
  const en = bytes('7c20436166e9207c');
  assert.deepEqual(readBoundedMarkdownFile(ko, 30), { error: 'encoding', canTryLegacy: true });
  assert.equal(readBoundedMarkdownFile(ko, 30, 'euc-kr').text, '| 안녕 |');
  assert.equal(readBoundedMarkdownFile(en, 30, 'windows-1252').text, '| Café |');
  assert.equal(readBoundedMarkdownFile(ko, 8, 'euc-kr').error, 'limit');
  assert.equal(readBoundedMarkdownFile(ko, 7, 'euc-kr').error, 'limit');
  assert.equal(readBoundedMarkdownFile(bytes('efbbbfe9'), 30, 'windows-1252').error, 'encoding');
  assert.equal(readBoundedMarkdownFile(bytes('1b61e9'), 30, 'windows-1252').error, 'encoding');
});
test('pending encoding does not replace input or the existing workbook', () => {
  assert.match(ui, /if \(decoded\.canTryLegacy\) setLegacyFile\(\{ bytes, name: file\.name \}\)/);
  assert.match(ui, /if \('error' in decoded\) \{ setError\(fileProblem\(decoded\.error\)\); return; \}\s*update\(decoded\.text, legacyFile\.name\)/);
  assert.match(ui, /const previous = !!result && \(busy \|\| !!legacyFile \|\|/);
  assert.match(ui, /if \(busy \|\| packing \|\| legacyFile\) return;/);
  assert.match(ui, /onClick=\{\(\) => \{ setLegacyFile\(undefined\); setError\(''\); \}\}/);
});
