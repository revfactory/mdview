import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';

const ui = readFileSync(new URL('../src/components/growth/delimited-table-converter.tsx',import.meta.url),'utf8');
test('CSV first-task ordering exposes the real-file path before paste and the example', () => {
  for (const marker of ['data-table-drop', 'id="table-file"', 'id="table-source"', '<DelimitedTableExample locale={locale} />']) {
    assert.ok(ui.includes(marker), marker);
  }
  assert.ok(ui.indexOf('data-table-drop') < ui.indexOf('id="table-source"'));
  assert.ok(ui.indexOf('id="table-source"') < ui.indexOf('<DelimitedTableExample locale={locale} />'));
  assert.match(ui, /aria-describedby="table-drop-help table-converter-limits"/);
});
test('both file entry points share the bounded read and only commit decoded input', () => {
  assert.match(ui, /if \(file\) void openFile\(file\)/);
  assert.match(ui, /void openFile\(selection\.files\[0\]\)/);
  assert.match(ui, /if \(!file\.size \|\| file\.size > TABLE_MAX_BYTES\)/);
  assert.match(ui, /if \(generation\.current !== id\) return/);
  assert.match(ui, /function applyFileText[\s\S]*?if \(!value\.trim\(\)\)[\s\S]*?restart\(true\);\s*setInput/);
});


test('TXT file and encoding retry use the same selector as the initial file read', () => {
  assert.match(ui, /applyFileText\(decoded\.text, file\.name\)/);
  assert.match(ui, /applyFileText\(decoded\.text, name\)/);
  assert.match(ui, /delimitedTableFileInput\(name, value\)/);
  assert.match(ui, /setFormatSelection\(\{ value: delimiter, fromFile: true, pipeColumns \}\)/);
});

test('CSV cell line breaks are opt-in and cannot be lost through the editor handoff', () => {
  assert.match(ui, /const \[keepCellLineBreaks, setKeepCellLineBreaks\] = useState\(false\)/);
  assert.match(ui, /preserveCellLineBreaks = delimiter !== 'lines' && keepCellLineBreaks/);
  assert.match(ui, /delimitedToMarkdown\(input, delimiter, header, \{ allowSingleColumn, headerLanguage: locale, preserveCellLineBreaks, keepOnlyRowAsData: true \}\)/);
  assert.match(ui, /preserveCellLineBreaks && data.markdown.includes\('<br>'\)/);
  assert.match(ui, /restart\(true\); setKeepCellLineBreaks/);
  assert.match(ui, /!reading && !result.keptCellLineBreaks\) void openInEditor\(result\)/);
});

test('English CSV result has a localized explicit local-save action and keeps the download fallback', () => {
  assert.match(ui, /useOpenConvertedMarkdown\('table', locale\)/);
  assert.match(ui, /Open in Korean editor/);
  assert.match(ui, /Saved as a new document in this browser only when you open it/);
  assert.match(ui, /Download the \.md file to preserve cell line breaks/);
  assert.match(ui, /disabled=\{stale \|\| awaitingEncoding \|\| reading \|\| opening \|\| result\.keptCellLineBreaks\}/);
  assert.match(ui, /<a href=\{result\.url\} download=\{result\.name\}/);
  const hook = readFileSync(new URL('../src/hooks/use-open-converted-markdown.ts',import.meta.url),'utf8');
  assert.match(hook, /source === 'table' && locale === 'ko'\) analytics\.tableResultSaved\(\)/);
});
