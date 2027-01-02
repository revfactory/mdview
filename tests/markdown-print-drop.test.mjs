import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';

const converter = readFileSync(new URL('../src/components/growth/markdown-print-converter.tsx', import.meta.url), 'utf8');
test('print drop starts preview only, retains older output until success, and keeps picker unchanged', () => {
  assert.match(converter, /onDrop=\{dropFile\}/);
  assert.match(converter, /readLocalFileDrop\(event\.dataTransfer\)[\s\S]+?selection\.files\.length !== 1[\s\S]+?void readFile\(selection\.files\[0\], true\)/);
  assert.match(converter, /if \(file\) void readFile\(file\);/);
  assert.match(converter, /async function readFile\(file: File, autoPreview = viewer\) \{\s*const id = reset\(true\)/);
  assert.match(converter, /if \(autoPreview\) prepareText\(text, \{ text, name \}\)/);
  assert.match(converter, /setLegacyFile\(\{ bytes, name: file\.name, autoPreview \}\)/);
  assert.match(converter, /const \{ bytes, name, autoPreview \} = legacyFile/);
  assert.match(converter, /acceptFile\(result\.text, name, autoPreview\)/);
  assert.doesNotMatch(converter.match(/function dropFile[\s\S]+?(?=async function readFile)/)[0], /window\.print/);
});
