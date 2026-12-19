import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const converter = readFileSync(new URL('../src/components/growth/pptx-import-converter.tsx', import.meta.url), 'utf8');
const hook = readFileSync(new URL('../src/hooks/use-open-converted-markdown.ts', import.meta.url), 'utf8');

test('both locales explicitly open a real PowerPoint result in the Korean editor', () => {
  assert.match(converter, /useOpenConvertedMarkdown\('pptx', locale\)/);
  assert.match(converter, /!result\.example && <button type="button" onClick/);
  assert.doesNotMatch(converter, /!english && !result\.example/);
  assert.match(converter, /Open in Korean editor/);
  assert.match(converter, /any speaker notes you chose to include/);
  assert.match(hook, /source === 'pptx' && locale === 'ko'\) analytics\.pptxResultSaved\(\)/);
});

test('the editor shortcut cannot open stale results and does not change downloads', () => {
  assert.match(converter, /if \(!current\.current && !locked\.current && !stale\) void openInEditor\(result\)/);
  assert.match(converter, /disabled=\{busy \|\| stale \|\| opening\}/);
  assert.match(converter, /download=\{result\.name\}/);
  assert.match(converter, /if \(!checked\) clearNotesResult\(\)/);
});
