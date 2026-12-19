import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const converter = readFileSync(new URL('../src/components/growth/html-source-converter.tsx', import.meta.url), 'utf8');
const hook = readFileSync(new URL('../src/hooks/use-open-converted-markdown.ts', import.meta.url), 'utf8');

test('the HTML tool uses explicit local editor open with no HTML analytics', () => {
  assert.match(converter, /useOpenConvertedMarkdown\('html', locale\)/);
  assert.equal((converter.match(/void openInEditor\(result\)/g) ?? []).length, 1);
  assert.match(converter, /Open in Korean editor/);
  assert.match(converter, /Opening saves only the Markdown result/);
  assert.doesNotMatch(hook, /if \(source === 'html'\) analytics/);
});

test('an outdated or failed result stays downloadable but cannot be saved via the editor shortcut', () => {
  assert.match(converter, /const previous = !!result && \(failed \|\| \(!result\.fileName && source !== result\.source\)\)/);
  assert.match(converter, /if \(!pending\.current && !locked\.current && !previous\) void openInEditor\(result\)/);
  assert.match(converter, /disabled=\{busy \|\| opening \|\| previous\}/);
  assert.match(converter, /download=\{result\.name\}/);
});
