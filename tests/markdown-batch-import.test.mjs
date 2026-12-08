import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const src = readFileSync(new URL('../src/lib/markdown-batch-import.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(src, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
} });
const { canSaveConvertedBatch, prepareMarkdownBatch, validateMarkdownBatchFiles, MARKDOWN_BATCH_LIMITS: limits } = await import('data:text/javascript;base64,' + Buffer.from(compiled.outputText).toString('base64'));
const signal = () => new AbortController().signal;

test('strict batch import preserves Unicode, CRLF, whitespace and duplicate base names', async () => {
  const sample = '001 🐚\r\n  내용\r\n\r\n';
  const files = [new File(['\uFEFF', sample], '예시.MD'), new File(['first\n'], '예시.markdown')];
  assert.deepEqual(await prepareMarkdownBatch(files, signal()), [
    { name: '예시.MD', title: '예시', content: sample },
    { name: '예시.markdown', title: '예시', content: 'first\n' },
  ]);
});

test('empty, count, type, per-file and cumulative limits reject before reading selected files', async () => {
  let read = 0;
  const file = (name, size) => ({ name, size, async arrayBuffer() { read++; } });
  const valid = file('ok.md', 5);
  await assert.rejects(prepareMarkdownBatch([], signal()), /1~50/);
  await assert.rejects(prepareMarkdownBatch(Array(51).fill(valid), signal()), /1~50/);
  await assert.rejects(prepareMarkdownBatch([valid, file('not.txt', 6)], signal()), /지원/);
  await assert.rejects(prepareMarkdownBatch([valid, file('empty.md', 0)], signal()), /내용이 없는/);
  await assert.rejects(prepareMarkdownBatch([valid, file('large.md', limits.fileBytes + 1)], signal()), /1 MB/);
  await assert.rejects(prepareMarkdownBatch(Array(9).fill(file('ok.md', limits.fileBytes)), signal()), /전체 용량/);
  assert.equal(read, 0);
});

test('bad UTF-8, binary NUL and BOM-only text reject the entire batch', async () => {
  const good = new File(['healthy'], 'ok.md');
  await assert.rejects(prepareMarkdownBatch([good, new File([Uint8Array.of(0xff)], 'bad.md')], signal()), /UTF-8/);
  await assert.rejects(prepareMarkdownBatch([good, new File(['a\0b'], 'binary.md')], signal()), /아닌 파일/);
  await assert.rejects(prepareMarkdownBatch([good, new File(['\uFEFF'], 'bom.md')], signal()), /비어/);
});

test('cancellation during native read suppresses that batch and does not read its remaining file', async () => {
  const run = new AbortController();
  let finish;
  let read = 0;
  const pending = { name: 'held.md', size: 2, arrayBuffer: () => new Promise(resolve => { finish = resolve; }) };
  const later = { name: 'later.md', size: 2, arrayBuffer: async () => { read++; } };
  const result = prepareMarkdownBatch([pending, later], run.signal);
  run.abort();
  finish(Uint8Array.of(0x70, 0x71).buffer);
  await assert.rejects(result, { name: 'AbortError' });
  assert.equal(read, 0);
});

test('paragraph/table alternation near size cap still partitions without changing CRLF', async () => {
  const source = readFileSync(new URL('../src/lib/chunk-document.ts', import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
  } }).outputText;
  const { chunkDocument, mergeChunks } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
  const input = '|x|\r\nbody\r\n\r\n'.repeat(72_000);
  const pages = chunkDocument(input);
  assert.ok(pages.length > 10);
  assert.equal(mergeChunks(pages), input);
  assert.ok(pages.slice(0, -1).every(page => page.markdown.endsWith('\r\n\r\n')));
});

test('converted Markdown handoff uses the same exact per-file, total and count caps', () => {
  const full = { size: limits.fileBytes };
  assert.equal(canSaveConvertedBatch(Array(8).fill(full)), true);
  assert.equal(canSaveConvertedBatch([...Array(8).fill(full), { size: 1 }]), false);
  assert.equal(canSaveConvertedBatch([{ size: limits.fileBytes + 1 }]), false);
  assert.equal(canSaveConvertedBatch([{ size: 0 }]), false);
  assert.equal(canSaveConvertedBatch([]), false);
  assert.equal(canSaveConvertedBatch(Array(51).fill({ size: 1 })), false);
});

test('home can check drop metadata without reading bytes and before showing a save path', () => {
  let reads = 0;
  const source = (name, size) => ({ name, size, arrayBuffer() { reads++; } });
  const valid = [source('first.MD', 2), source('second.markdown', 3)];
  assert.doesNotThrow(() => validateMarkdownBatchFiles(valid));
  assert.throws(() => validateMarkdownBatchFiles([valid[0], source('third.docx', 3)]), /마크다운|markdown/);
  assert.throws(() => validateMarkdownBatchFiles(Array(51).fill(valid[0])), /1~50/);
  assert.throws(() => validateMarkdownBatchFiles(Array(9).fill(source('ok.md', limits.fileBytes))), /전체 용량/);
  assert.equal(reads, 0);
});
