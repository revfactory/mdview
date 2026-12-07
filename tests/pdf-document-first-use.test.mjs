import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, mocks) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const exported = {};
  new Function('exports', 'require', js)(exported, name => mocks[name] ?? require(name));
  return exported;
}

test('PDF to Word keeps its last download until a new usable result, including canceled or failed drop', async () => {
  const state = [], refs = [], revoked = [], builds = [];
  let si, ri, urlIndex = 0, held;
  const realUrl = globalThis.URL;
  class ObjectUrl extends realUrl {
    static createObjectURL(blob) { assert.ok(blob instanceof Blob); return 'blob:result/' + ++urlIndex; }
    static revokeObjectURL(url) { revoked.push(url); }
  }
  const { PdfDocumentConverter } = load('../src/components/growth/pdf-document-converter.tsx', {
    react: {
      useState(value) {
        const i = si++;
        if (!(i in state)) state[i] = value;
        return [state[i], next => { state[i] = next; }];
      },
      useRef(current) { const i = ri++; return refs[i] ??= { current }; },
      useEffect() {},
    },
    'next/link': 'a',
    '@/lib/analytics': { analytics: { pdfWordReady() {}, pdfWordDownload() {} } },
    '@/lib/docx-input': {},
    '@/lib/word-to-hwpx-input': {},
    '@/lib/hwp-word-browser': { buildHwpWord: async source => {
      builds.push(source);
      return { kind: 'ready', bytes: new Uint8Array([7]), hasFallback: false };
    } },
    '@/lib/pdf-hwpx-browser': {},
    '@/lib/pdf-direct': {
      directPdfMetaError: f => f.name.endsWith('.pdf') && f.size > 0 ? null : 'Pick one valid PDF.',
      directPdfOutputName: n => n.replace('.pdf', '.md'),
      describeDirectPdfFailure: e => ({ kind: 'other', message: e.message }),
      convertDirectPdf: async (file, { signal }) => {
        if (file.name === 'broken.pdf') throw new Error('Bad PDF');
        if (file.name === 'slow.pdf') await new Promise(resolve => { held = () => { assert.ok(signal.aborted); resolve(); }; });
        return { markdown: file.name };
      },
    },
    '@/lib/pdf-to-markdown': { pdfCoverageNotice: () => '' },
    '@/lib/pdf-word-range': { parsePdfWordRange: () => { throw new Error('Bad range'); } },
    '@/lib/locale-paths': { localePaths: { scannedPdfToMarkdown: { en: '/ocr' } } },
    '@/lib/local-file-drop': load('../src/lib/local-file-drop.ts', {}),
  });
  function render() { si = ri = 0; return PdfDocumentConverter({ format: 'docx', locale: 'en' }); }
  function find(node, predicate) {
    if (!node) return undefined;
    if (node.props && predicate(node.props)) return node;
    return React.Children.toArray(node.props?.children).map(child => find(child, predicate)).find(Boolean);
  }
  const get = predicate => find(render(), predicate)?.props;
  const event = { preventDefault() {} };
  const pick = files => get(p => p.type === 'file').onChange({ currentTarget: { files, value: 'dummy' } });
  const drop = files => get(p => 'data-pdf-document-drop' in p).onDrop({ ...event, dataTransfer: { types: ['Files'], items: [], files } });
  const submit = () => render().props.onSubmit(event);
  const download = () => get(p => p.download);
  const file = (name, data = 'mock') => new File([data], name);
  try {
    globalThis.URL = ObjectUrl;
    const input = get(p => p.type === 'file');
    assert.match(input['aria-describedby'], /pdf-word-drop-help/);
    pick([file('first.pdf')]);
    await submit();
    assert.equal(download().href, 'blob:result/1');
    for (const invalid of [[file('empty.pdf', '')], [file('wrong.txt')], [file('one.pdf'), file('two.pdf')]]) {
      drop(invalid);
      assert.equal(download().href, 'blob:result/1');
      assert.equal(download()['aria-describedby'], undefined);
      assert.ok(get(p => p.role === 'alert'));
    }
    get(p => p.type === 'checkbox').onChange({ currentTarget: { checked: true } });
    await submit();
    assert.equal(download()['aria-describedby'], 'pdf-word-previous-output');
    assert.deepEqual(revoked, []);
    drop([file('broken.pdf')]);
    await submit();
    assert.equal(download().href, 'blob:result/1');
    drop([file('slow.pdf')]);
    const ongoing = submit();
    get(p => p.type === 'button' && p.children === 'Cancel').onClick();
    held(); await ongoing;
    assert.equal(download().href, 'blob:result/1');
    assert.deepEqual(builds, ['first.pdf']);
    drop([file('final.pdf')]);
    await submit();
    assert.equal(download().download, 'final.docx');
    assert.equal(download()['aria-describedby'], undefined);
    assert.deepEqual(revoked, ['blob:result/1']);
    assert.deepEqual(builds, ['first.pdf', 'final.pdf']);
  } finally {
    globalThis.URL = realUrl;
  }
});
