import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

const converter = readFileSync(new URL('../src/components/growth/markdown-print-converter.tsx', import.meta.url), 'utf8');

test('print-only metadata control retains source and changes state only on preview success', () => {
  assert.match(converter, /!viewer && ready \? docxBodyWithoutFrontMatter\(input\) : undefined/);
  assert.match(converter, /preview\(metadataOmitted \? input : printableBody, \{ text: input, name: sourceFilename \}, !metadataOmitted\)/);
  assert.match(converter, /function preview\(text: string, replacement\?: PreviewReplacement, omitMetadata = false\)/);
  assert.match(converter, /setInput\(replacement\.text\)[\s\S]+?setReady\(data\);\s*setMetadataOmitted\(omitMetadata\)/);
  assert.match(converter, /data-print-toggle-metadata disabled=\{!!status \|\| !!fence \|\| !!legacyFile\}/);
});
