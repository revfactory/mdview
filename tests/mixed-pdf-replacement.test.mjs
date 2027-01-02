import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

function moduleUrl(path, replace = []) {
  let source = readFileSync(new URL(path, import.meta.url), 'utf8');
  for (const [from, to] of replace) source = source.replace(from, to);
  const js = ts.transpileModule(source, {
    compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
  }).outputText;
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
}
const source = moduleUrl('../src/lib/mixed-markdown-source.ts');
// Use the real shared count and total byte limits.
const batch = moduleUrl('../src/lib/hwp-batch.ts');
const { replaceMixedPdf, replaceMixedSource } = await import(moduleUrl('../src/lib/mixed-pdf-replacement.ts', [
  ["'./hwp-batch'", JSON.stringify(batch)],
  ["'./mixed-markdown-source'", JSON.stringify(source)],
]));

test('replaces the exact PDF slot even when source names collide; preserves all other file identities', async () => {
  const first = new File(['first'], 'same.pdf');
  const second = new File(['second'], 'same.pdf');
  const word = new File(['other'], 'unrelated.docx');
  const replacement = new File(['\uFEFF# 검토\r\n00123\r\n'], 'ocr.MARKDOWN');
  const files = Object.freeze([first, second, word]);
  const next = await replaceMixedPdf(files, 1, replacement, new AbortController().signal);
  assert.deepEqual(next, [first, replacement, word]);
  assert.equal(next[1], replacement);
  assert.equal(files[1], second);
  assert.deepEqual(new Uint8Array(await next[1].arrayBuffer()), new Uint8Array(await replacement.arrayBuffer()));
});

test('rejects unsupported, empty and unreadable replacements without changing the batch', async () => {
  const files = [new File(['pdf'], 'sample.pdf'), new File(['text'], 'notes.md')];
  const signal = new AbortController().signal;
  for (const f of [new File(['words'], 'demo.txt'), new File([], 'empty.md'), new File(['   '], 'blank.md'),
    new File([Uint8Array.of(0)], 'binary.md'), new File([new Uint8Array(1024 * 1024 + 1)], 'big.md')]) {
    await assert.rejects(replaceMixedPdf(files, 0, f, signal), /MIXED_REPLACEMENT/);
  }
  for (const index of [-1, 1, 2, 0.5]) {
    await assert.rejects(replaceMixedPdf(files, index, new File(['reviewed'], 'ocr.md'), signal), /MIXED_REPLACEMENT/);
  }
  assert.deepEqual(files.map(file => file.name), ['sample.pdf', 'notes.md']);
});

test('rejects an oversized batch before reading and ignores a canceled file read', async () => {
  const files = [{ name: 'source.pdf', size: 3 }, { name: 'other.docx', size: 50 * 1024 * 1024 - 4 }];
  const neverRead = { name: 'review.md', size: 5, arrayBuffer: async () => assert.fail('over-limit input must not read') };
  await assert.rejects(replaceMixedPdf(files, 0, neverRead, new AbortController().signal), e => e.code === 'total-size');
  const c = new AbortController();
  await assert.rejects(replaceMixedPdf(files.slice(0, 1), 0, {
    name: 'review.md', size: 1, arrayBuffer: async () => { c.abort(); return new Uint8Array([65]).buffer; },
  }, c.signal), { name: 'AbortError' });
});

test('a reviewed Markdown file replaces only the chosen workbook, not another source type', async () => {
  const files = ['other.pdf', 'calc.ODS', 'table.XLSX', 'notes.md'].map(name => new File(['original'], name));
  const reviewed = new File(['# 검토한 시트\n00123\n'], 'reviewed.md');
  const signal = new AbortController().signal;
  for (const slot of [1, 2]) {
    const next = await replaceMixedSource(files, slot, reviewed, signal, 'spreadsheet');
    assert.deepEqual(next, files.map((f, i) => i === slot ? reviewed : f));
    assert.equal(await files[slot].text(), 'original');
  }
  for (const slot of [0, 3]) {
    await assert.rejects(replaceMixedSource(files, slot, reviewed, signal, 'spreadsheet'), /MIXED_REPLACEMENT/);
  }
  await assert.rejects(replaceMixedSource(files, 1, new File(['   '], 'empty.md'), signal, 'spreadsheet'), /MIXED_REPLACEMENT/);
  await assert.rejects(replaceMixedPdf(files, 1, reviewed, signal), /MIXED_REPLACEMENT/);
});
