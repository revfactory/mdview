import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const converter = readFileSync(new URL('../src/components/growth/odt-import-converter.tsx', import.meta.url), 'utf8');
const hook = readFileSync(new URL('../src/hooks/use-open-converted-markdown.ts', import.meta.url), 'utf8');

test('Writer conversion can explicitly open the current real-file result in either locale', () => {
  assert.match(converter, /useOpenConvertedMarkdown\('odt', locale\)/);
  assert.match(converter, /\{!output\.isSample && <button/);
  assert.match(converter, /!request\.current && !locked\.current && currentOutput\.current === output\) void openInEditor\(output\)/);
  assert.match(converter, /Open in Korean editor/);
  assert.match(converter, /Only the converted Markdown is saved to this browser/);
  assert.match(hook, /createImportedDocument\(result\.markdown,/);
  assert.doesNotMatch(hook, /source === 'odt'\) analytics/);
});

test('trying another file preserves the download but invalidates the old editor save immediately', () => {
  assert.match(converter, /function markPrevious\(\) \{\s*currentOutput\.current = undefined;\s*discardSavedResult\(\);\s*clearOpenError\(\);\s*setPrevious\(!!output\);/);
  assert.match(converter, /if \(!\/.*?test\(file\.name\)\) \{\s*markPrevious\(\);/);
  assert.match(converter, /selection\.files\.length !== 1\) \{\s*markPrevious\(\);/);
  assert.match(converter, /setBusy\(true\);\s*markPrevious\(\);/);
  assert.match(converter, /currentOutput\.current = completed;\s*setOutput\(completed\);\s*setPrevious\(false\);/);
  assert.match(converter, /download=\{output\.name\}/);
  assert.match(converter, /disabled=\{busy \|\| previous \|\| opening\}/);
});
