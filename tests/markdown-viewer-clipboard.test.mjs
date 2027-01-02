import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const source = readFileSync(new URL('../src/components/growth/markdown-print-converter.tsx', import.meta.url), 'utf8');
const action = source.slice(source.indexOf('async function previewClipboard'), source.indexOf('  function stop()'));

test('the viewer reads clipboard text only on an explicit action for empty input', () => {
  assert.equal([...source.matchAll(/await navigator\.clipboard\.readText\(\)/g)].length, 1);
  assert.match(source, /viewer && clipboardAvailable && !input && !status && !legacyFile && !fence/);
  assert.match(source, /data-md-preview-clipboard[\s\S]{0,120}onClick=\{\(\) => void previewClipboard\(\)\}/);
  assert.match(action, /if \(!viewer \|\| input \|\| status \|\| fence \|\| legacyFile \|\| clipboardPending\.current\) return/);
});

test('clipboard preview shares the worker limits and fence choices without replacing input on failure', () => {
  assert.match(action, /await navigator\.clipboard\.readText\(\);\s*if \(id !== generation\.current\) return/);
  assert.match(action, /prepareText\(text, \{ text \}\)/);
  assert.doesNotMatch(action, /setInput|window\.print|analytics|localStorage/);
  assert.match(source, /if \(!fitsMarkdownPrintInput\(text\)\)[\s\S]+?taggedMarkdownFence\(text\)/);
  assert.match(source, /job\.onmessage[\s\S]+?if \('error' in data\)[\s\S]+?if \(replacement\) \{\s*setInput\(replacement\.text\)/);
});
