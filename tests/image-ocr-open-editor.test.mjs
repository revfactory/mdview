import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = file => readFileSync(new URL('../' + file, import.meta.url), 'utf8');
const converter = read('src/app/(ko)/tools/image-to-text/converter.tsx');
const hook = read('src/hooks/use-open-converted-markdown.ts');

test('the image OCR handoff is explicit, local, literal, and not a new analytics event', () => {
  assert.match(converter, /useOpenConvertedMarkdown\('image-ocr', locale\)/);
  assert.match(hook, /createImportedDocument\(result\.markdown, result\.title \?\?/);
  assert.doesNotMatch(hook, /source === 'image-ocr'/);
  assert.equal((converter.match(/void openInEditor\(result\)/g) || []).length, 1);
  assert.match(converter, /openResult = !!result && !result\.isSample && result\.editorRevision === editorRevision/);
  assert.match(converter, /result\.editorRevision === editorGeneration\.current\) void openInEditor\(result\)/);
  assert.match(converter, /new Blob\(\[markdown\], \{ type: 'text\/markdown;charset=utf-8' \}\)/);
  assert.match(converter, /const markdown = scanTextBlock\(recognized\.text\) \+ '\\n';/);
  assert.match(converter, /setResult\(\{ \.\.\.result, text: correction\.text, markdown, urls \}\)/);
});

test('file and option changes or a new OCR attempt invalidate the old handoff', () => {
  const select = converter.slice(converter.indexOf('  function select('), converter.indexOf('  function offerTransfer('));
  const submit = converter.slice(converter.indexOf('  async function submit('), converter.indexOf('  function finishEdit('));
  assert.match(select, /invalidateEditorResult\(\)/);
  assert.match(submit, /invalidateEditorResult\(\);[^]*?await recognizeImage/);
  assert.match(submit, /editorRevision: editorGeneration\.current/);
  assert.match(converter, /invalidateEditorResult\(\); setLanguage\(value\)/);
  assert.match(converter, /invalidateEditorResult\(\); setRotation\(value\)/);
  assert.match(converter, /disabled=\{!openResult \|\| !!stage \|\| opening \|\| readingClipboard \|\| loadingSample\}/);
  assert.match(converter, /The previous result is still available below/);
});
