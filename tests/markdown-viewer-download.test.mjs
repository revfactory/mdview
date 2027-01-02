import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const source = readFileSync(new URL('../src/components/growth/markdown-print-converter.tsx', import.meta.url), 'utf8');
const download = source.slice(source.indexOf('  function downloadMarkdown()'), source.indexOf('  function reset('));

test('download is an explicit viewer action on ready source, not an example or pending replacement', () => {
  assert.match(download, /if \(!viewer \|\| !ready \|\| status \|\| fence \|\| legacyFile \|\| viewerExampleSelected \|\| !input\.trim\(\)\) return/);
  assert.match(source, /\{viewer && !viewerExampleSelected && <>[\s\S]{0,200}data-md-download-source[\s\S]{0,180}onClick=\{downloadMarkdown\}/);
});

test('download exports source text as UTF-8 without rendering, persistence or analytics', () => {
  assert.match(download, /new Blob\(\[input\], \{ type: 'text\/markdown;charset=utf-8' \}\)/);
  assert.match(download, /link\.download = markdownExportFilename\(sourceFilename, 'md'\)/);
  assert.doesNotMatch(download, /localStorage|IndexedDB|analytics|preview\(|saveMarkdownBatch|fetch\(/);
  assert.match(source, /useEffect\(\(\) => \(\) => \{\s*if \(markdownDownload\.current\?\.document === ready && markdownDownload\.current\) \{\s*URL\.revokeObjectURL/);
});
