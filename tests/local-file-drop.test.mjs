import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/local-file-drop.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { hasLocalFiles, readLocalFileDrop } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

test('recognizes protected file drags without intercepting text and URLs', () => {
  const transfer = (types, items = [], files = []) => ({ types, items, files });
  assert.equal(hasLocalFiles(transfer(['Files'])), true);
  assert.equal(hasLocalFiles(transfer([], [{ kind: 'file' }])), true);
  assert.equal(hasLocalFiles(transfer([], [], [new File(['x'], 'a.pdf')])), true);
  assert.equal(hasLocalFiles(transfer(['text/plain', 'text/uri-list'], [{ kind: 'string' }])), false);
});

test('reads files in browser order with or without the entry API', () => {
  const files = [new File(['a'], '두 번째.pdf'), new File(['b'], '첫 번째.hwpx')];
  const items = [{ kind: 'file', webkitGetAsEntry: () => ({ isDirectory: false }) }, { kind: 'file' }];
  assert.deepEqual(readLocalFileDrop({ files, items }), { kind: 'files', files });
  assert.deepEqual(readLocalFileDrop({ files: [], items: [] }), { kind: 'empty' });
});

test('rejects the entire directory drop without traversing it or touching files', () => {
  const data = { items: [{ kind: 'file', webkitGetAsEntry: () => ({ isDirectory: true }) }],
    get files() { throw new Error('directory must be rejected first'); } };
  assert.deepEqual(readLocalFileDrop(data), { kind: 'directory' });
});
