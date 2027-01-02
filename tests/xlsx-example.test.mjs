import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import JSZip from 'jszip';

test('the public inventory example contains two visible sheets and a text code with leading zeros', async () => {
  const bytes = await readFile(new URL('../public/examples/excel-to-markdown-sample.xlsx', import.meta.url));
  assert.ok(bytes.length < 16 * 1024);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const workbook = await zip.file('xl/workbook.xml').async('string');
  assert.equal((workbook.match(/<sheet /g) ?? []).length, 2);
  assert.match(workbook, /<sheet [^>]*name="Inventory"[^>]*state="visible"/);
  assert.match(workbook, /<sheet [^>]*name="Locations"[^>]*state="visible"/);
  assert.match(await zip.file('xl/worksheets/sheet1.xml').async('string'), /<c r="A2" t="inlineStr"><is><t>00123<\/t>/);
  assert.ok(Object.keys(zip.files).every(name => !/vbaProject|externalLinks|embeddings/i.test(name)));
});
