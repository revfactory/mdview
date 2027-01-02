import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const form = readFileSync(new URL('../src/components/growth/json-table-converter.tsx', import.meta.url), 'utf8');
const hook = readFileSync(new URL('../src/hooks/use-open-converted-markdown.ts', import.meta.url), 'utf8');

test('only a current, bounded JSON result can be handed off to the editor by explicit action', () => {
  assert.match(form, /const previous = !!result && \(failed \|\| input !== result\.source \|\| selected\?\.label !== result\.label\s*\|\| result\.range\?\.first !== range\?\.first \|\| result\.range\?\.last !== range\?\.last/);
  assert.match(form, /result\.markdown\.length > IMPORT_CHUNK_THRESHOLD \|\| \(result\.rows \+ 1\) \* result\.columns > editorCellLimit/);
  assert.match(form, /disabled=\{busy \|\| opening \|\| previous \|\| tooLargeForEditor\}/);
  assert.match(form, /onClick=\{\(\) => \{ if \(!reading\.current && !locked\.current && !previous && !tooLargeForEditor\) void openInEditor\(result\)/);
  assert.equal(form.match(/void openInEditor\(result\)/g)?.length, 1);
  assert.match(form, /data-json-md-download href=\{result\.url\}/);
  assert.match(hook, /await createImportedDocument\(result\.markdown,/);
  assert.doesNotMatch(hook, /source === 'json'[^\n]*analytics/);
});

test('changing the JSON input format invalidates only the editor action for the previous result', () => {
  assert.match(form, /result\.format !== format/);
  assert.match(form, /jsonToMarkdown\(input, selected\?\.path, range, format\)/);
  assert.match(form, /format === 'json' && !choices\.length/);
  assert.match(form, /setFormat\(\/\\\.\(jsonl\|ndjson\)\$\/i\.test\(file\.name\)/);
});

test('example input keeps the explicitly selected format and does not overwrite nonempty input', () => {
  assert.match(form, /disabled=\{busy \|\| opening \|\| !!input\.trim\(\)\}/);
  assert.match(form, /setInput\(\(format === 'jsonl' \? jsonLinesExamples : examples\)\[locale\]\)/);
});
