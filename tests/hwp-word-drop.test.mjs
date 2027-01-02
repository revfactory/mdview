import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, dependencies = {}) {
  const input = readFileSync(new URL(path, import.meta.url), 'utf8');
  const js = ts.transpileModule(input, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const exports = {};
  new Function('exports', 'require', js)(exports, name => dependencies[name] ?? require(name));
  return exports;
}

test('Hancom → Word drop selects one file without converting and preserves the older download', async () => {
  const values = [], refs = [], reads = [], events = [], sampleRequests = [];
  let state = 0, ref = 0, unblock;
  const { HwpWordConverter } = load('../src/app/(ko)/tools/hwp-to-docx/converter.tsx', {
    react: {
      useEffect() {},
      useRef(initial) { return refs[ref++] ??= { current: initial }; },
      useState(initial) {
        const index = state++;
        if (!(index in values)) values[index] = initial;
        return [values[index], value => { values[index] = value; }];
      },
    },
    '@/lib/local-file-drop': load('../src/lib/local-file-drop.ts'),
    '@/lib/hwp-word-input': load('../src/lib/hwp-word-input.ts', {
      './docx-input': load('../src/lib/docx-input.ts'), './hwp-batch': load('../src/lib/hwp-batch.ts'),
    }),
    '@/lib/docx-input': { DOCX_MIME: 'application/test' },
    '@/lib/analytics': { analytics: {
      hwpWordReady(format) { events.push(['ready', format]); },
      hwpWordDownload(format) { events.push(['download', format]); },
    } },
    '@/lib/mixed-markdown-samples': { loadHancomViewerSample: async (signal, locale) => {
      sampleRequests.push(locale);
      signal.throwIfAborted();
      if (sampleRequests.length === 1) throw new Error('synthetic fetch failure');
      return new File(['synthetic'], 'sample-hancom.hwpx');
    } },
    '@/lib/hwp-batch-browser': { parseBatchHwpFile: async file => {
      reads.push(file.name);
      if (file.name === 'new.hwpx') await new Promise(resolve => { unblock = resolve; });
      return { content: file.name, warnings: [] };
    } },
    '@/lib/hwp-word-browser': { buildHwpWord: async content => ({
      kind: 'ready', bytes: new TextEncoder().encode(content),
    }) },
  });
  function props(predicate) {
    state = ref = 0;
    function match(node) {
      if (!node?.props) return;
      if (predicate(node.props)) return node.props;
      return React.Children.toArray(node.props.children).map(match).find(Boolean);
    }
    return match(HwpWordConverter({ locale: 'en' }));
  }
  const file = name => new File(['synthetic'], name);
  function drop(files, items = [], types = ['Files']) {
    let prevented = false;
    props(p => 'data-hwp-word-drop' in p).onDrop({
      dataTransfer: { files, items, types },
      preventDefault() { prevented = true; },
    });
    return prevented;
  }
  const submit = () => props(p => typeof p.onSubmit === 'function').onSubmit({ preventDefault() {} });
  const download = () => props(p => p.download);
  const sampleButton = () => props(p => 'data-hwp-word-sample' in p);
  assert.deepEqual(sampleRequests, []);
  await sampleButton().onClick();
  assert.match(props(p => p.role === 'alert').children, /Could not convert the sample/);
  assert.equal(download(), undefined);
  await sampleButton().onClick();
  assert.deepEqual(sampleRequests, ['en', 'en']);
  assert.match(props(p => p.id === 'hwp-word-output-source').children.join(''), /Sample result/);
  const sample = download();
  assert.equal(sample.download, 'sample-hancom.docx');
  sample.onClick();
  assert.deepEqual(events, []);
  assert.equal(sampleButton(), undefined);
  reads.length = 0;
  assert.equal(drop([], [], ['text/plain']), false);
  assert.equal(drop([file('old.hwpx')]), true);
  assert.deepEqual(reads, []);
  assert.equal(download().href, sample.href);
  await submit();
  const original = download();
  assert.equal(original.download, 'old.docx');
  await assert.rejects(fetch(sample.href));
  original.onClick();
  original.onClick();
  assert.deepEqual(events, [['ready', 'hwpx'], ['download', 'hwpx']]);
  assert.match(props(p => p.type === 'file')['aria-describedby'], /hwp-word-drop-help/);
  for (const items of [[], [{ kind: 'file', webkitGetAsEntry: () => ({ isDirectory: true }) }]]) {
    assert.equal(drop([file('one.hwpx'), file('two.hwp')], items), true);
    assert.match(props(p => p.role === 'alert').children, /Drop one Hancom file/);
    assert.equal(download().href, original.href);
  }
  drop([file('wrong.txt')]);
  assert.match(props(p => p.role === 'alert').children, /previous selection/);
  assert.deepEqual(reads, ['old.hwpx']);
  drop([file('new.hwpx')]);
  const pending = submit();
  await Promise.resolve();
  drop([file('ignored.hwp')]);
  assert.equal(download().href, original.href);
  unblock();
  await pending;
  assert.deepEqual(reads, ['old.hwpx', 'new.hwpx']);
  assert.equal(download().download, 'new.docx');
  await assert.rejects(fetch(original.href));
  URL.revokeObjectURL(download().href);
});
