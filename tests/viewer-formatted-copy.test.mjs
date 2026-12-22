import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {test} from 'node:test';

const viewer = readFileSync(new URL('../src/components/growth/markdown-print-converter.tsx', import.meta.url), 'utf8');
const copy = readFileSync(new URL('../src/components/growth/viewer-copy-control.tsx', import.meta.url), 'utf8');

test('a formatted copy becomes available only after the worker accepts the explicit inner-source preview', () => {
  assert.match(viewer, /setReady\(data\)[\s\S]{0,280}setFormattedCopySource\(text !== original \? text : undefined\)/);
  assert.match(viewer, /formattedContent=\{formattedCopySource\}/);
  assert.match(viewer, /if \(!keepReady\) \{\s*setReady\(undefined\);\s*setFormattedCopySource\(undefined\)/);
  assert.match(viewer, /new Blob\(\[input\], \{ type: 'text\/markdown;charset=utf-8'/);
});

test('the copy action defaults to the original, independently retaining the ID of each explicitly saved variant', () => {
  assert.match(copy, /const variant = useFormatted \? 'formatted' : 'source'/);
  assert.match(copy, /const chosenContent = useFormatted \? formattedContent : content/);
  assert.match(copy, /const saved = savedCopies\[variant\]/);
  assert.match(copy, /content: chosenContent/);
  assert.match(copy, /\[variant\]: \{ id, content: chosenContent, filename \}/);
  assert.match(copy, /setSelection\(event\.target\.value === 'formatted' \? \{ original: content, formatted: formattedContent, filename \} : undefined\)/);
});
