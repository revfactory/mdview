import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const converter = readFileSync(new URL('../src/components/growth/ods-converter.tsx', import.meta.url), 'utf8');
const hook = readFileSync(new URL('../src/hooks/use-open-converted-markdown.ts', import.meta.url), 'utf8');

test('ODS only saves an explicitly opened current Markdown result, without new analytics', () => {
  assert.match(converter, /useOpenConvertedMarkdown\('ods', locale\)/);
  assert.equal((converter.match(/void openInEditor\(result\)/g) ?? []).length, 1);
  assert.match(converter, /if \(!request\.current && !locked\.current && !previous\) void openInEditor\(result\)/);
  assert.match(converter, /disabled=\{busy \|\| previous\}/);
  assert.doesNotMatch(hook, /if \(source === 'ods'\) analytics/);
});

test('ODS replacement or conversion failure keeps old download but prevents accidental editor save', () => {
  assert.match(converter, /setPrevious\(!!result\);\s+setReading\(true\)/);
  assert.match(converter, /catch \(problem\) \{\s+setPrevious\(!!result\);\s+setError\(!range/);
  assert.match(converter, /download=\{result\.name\}/);
  assert.match(converter, /download=\{bundle\.filename\}/);
});
