import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/batch-download-urls.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { createBatchDownloadUrls } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);

test('object URLs resolve to their exact per-file bytes and release is idempotent', async () => {
  const items = [{ outputName: '보고.md', text: '첫 번째' }, { outputName: '보고 (2).md', text: '두 번째' }];
  const { urls, release } = createBatchDownloadUrls(items, item => new Blob([item.text]));
  const saved = [...urls.values()];
  try {
    assert.notEqual(saved[0], saved[1]);
    for (const item of items) assert.equal(await (await fetch(urls.get(item.outputName))).text(), item.text);
  } finally {
    release();
  }
  release();
  assert.equal(urls.size, 0);
  for (const url of saved) await assert.rejects(fetch(url));
});

test('partial preparation releases previously created URLs on failure', async t => {
  const create = t.mock.method(URL, 'createObjectURL');
  assert.throws(() => createBatchDownloadUrls([
    { outputName: 'first.md' }, { outputName: 'second.md' },
  ], item => {
    if (item.outputName === 'second.md') throw new Error('synthetic failure');
    return new Blob(['first']);
  }), /synthetic failure/);
  assert.equal(create.mock.callCount(), 1);
  await assert.rejects(fetch(create.mock.calls[0].result));
});
