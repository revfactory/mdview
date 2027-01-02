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
  const columnModes = [];
  const state = [], refs = [], revoked = [], builds = [], attempts = [];
  let downloadEvents = 0;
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
        return [state[i], next => { state[i] = typeof next === 'function' ? next(state[i]) : next; }];
      },
      useRef(current) { const i = ri++; return refs[i] ??= { current }; },
      useEffect() {},
    },
    'next/link': 'a',
    'next/dynamic': () => 'mock-scan-converter',
    '@/lib/pdf-scan-output': { ...load('../src/lib/pdf-scan-output.ts', {}) },
    '@/lib/analytics': { analytics: { pdfWordReady() {}, pdfWordDownload() { downloadEvents++; } } },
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
      PDF_DIRECT_MAX_PAGES: 200,
      describeDirectPdfFailure: e => e.name === 'RangeRequiredError'
        ? { kind: 'needs-range', message: e.message, pageCount: 201 }
        : ({ kind: e.name === 'PasswordException' ? 'password' : e.name === 'NoPdfTextError' ? 'no-text' : 'other', message: e.message }),
      convertDirectPdf: async (file, { signal, range, password, twoColumns }) => {
        columnModes.push(twoColumns);
        attempts.push([file.name, range, password]);
        if (file.name.startsWith('locked') && password !== ' test-only ') {
          throw Object.assign(new Error(password === undefined ? 'Use the opening password' : 'Wrong password'), {name: 'PasswordException'});
        }
        if (file.name.includes('large') && !range) throw Object.assign(new Error('Needs range'), {name:'RangeRequiredError'});
        if (file.name === 'scan.pdf') throw Object.assign(new Error('No selectable text'),{name:'NoPdfTextError'});
        if (file.name === 'broken.pdf') throw new Error('Bad PDF');
        if (file.name === 'slow.pdf') await new Promise(resolve => { held = () => { assert.ok(signal.aborted); resolve(); }; });
        return { markdown: file.name, firstNoTextPages: file.name === 'mixed.pdf' ? [5, 6, 8] : [] };
      },
    },
    '@/lib/pdf-to-markdown': { pdfColumnNotice: () => undefined, pdfCoverageNotice: parsed => parsed.firstNoTextPages.length ? 'Partial text.' : '' },
    '@/lib/pdf-word-range': { parsePdfWordRange: (start, end, locale, sourcePages) => {
      if (start === '201' && sourcePages === 201) return {start: 201, end: 201};
      if (start === '2') return {start: 2, end: end === '9' ? 9 : 2};
      throw new Error('Bad range');
    } },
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
  const submit = () => get(p => p['aria-label'] === 'PDF to Word converter').onSubmit(event);
  const download = () => get(p => p.download);
  const file = (name, data = 'mock') => new File([data], name);
  try {
    globalThis.URL = ObjectUrl;
    const input = get(p => p.type === 'file');
    assert.match(input['aria-describedby'], /pdf-word-drop-help/);
    pick([file('first.pdf')]);
    await submit();
    assert.equal(download().href, 'blob:result/1');
    const textRecovery = get(p => p['aria-controls'] === 'pdf-word-inline-ocr');
    assert.equal(textRecovery['aria-expanded'], false);
    assert.equal(get(p => p.handoff), undefined);
    assert.ok(get(p => p.id === 'pdf-word-ocr-body-help'));
    textRecovery.onClick({detail:1});
    assert.equal(get(p => p.handoff).handoff.file.name, 'first.pdf');
    assert.deepEqual(get(p => p.handoff).handoff.range, {start:1,end:1});
    assert.equal(download().href, 'blob:result/1');
    get(p => p.children === 'Close OCR and clear its result').onClick({detail:1});
    assert.equal(download().href, 'blob:result/1');
    for (const invalid of [[file('empty.pdf', '')], [file('wrong.txt')], [file('one.pdf'), file('two.pdf')]]) {
      drop(invalid);
      assert.equal(download().href, 'blob:result/1');
      assert.equal(download()['aria-describedby'], undefined);
      assert.ok(get(p => p.role === 'alert'));
    }
    get(p => p.type === 'checkbox').onChange({ currentTarget: { checked: true } });
    await submit();
    assert.equal(get(p => p['aria-controls'] === 'pdf-word-inline-ocr'), undefined);
    assert.equal(download()['aria-describedby'], 'pdf-word-previous-native');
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
    pick([file('locked.pdf')]);
    get(p => p.type === 'checkbox').onChange({ currentTarget: { checked: true } });
    get(p => p.inputMode === 'numeric').onChange({ currentTarget: { value: '2' } });
    await submit();
    const secret = get(p => p.type === 'password');
    assert.equal(secret.autoComplete, 'off');
    assert.equal(secret.name, undefined);
    assert.equal(download().download, 'final.docx');
    const columns = () => get(p => p['aria-describedby'] === 'pdf-word-column-help');
    assert.equal(columns().checked, false);
    assert.equal(columnModes.at(-1), false);
    columns().onChange({ currentTarget: { checked: true } });
    assert.equal(download().download, 'final.docx');
    assert.ok(get(p => p.type === 'password'));
    const range = {start: 2, end: 2};
    assert.deepEqual(attempts.at(-1), ['locked.pdf', range, undefined]);
    secret.ref.current = {value: 'no'};
    await submit();
    assert.equal(secret.ref.current.value, '');
    assert.equal(get(p => p.role === 'alert').children, 'Wrong password');
    assert.equal(download().download, 'final.docx');
    get(p => p.type === 'button' && p.children === 'Cancel').onClick();
    assert.equal(get(p => p.type === 'password'), undefined);
    assert.equal(download().download, 'final.docx');
    await submit();
    secret.ref.current.value = ' test-only ';
    await submit();
    assert.equal(secret.ref.current.value, '');
    assert.deepEqual(attempts.at(-1), ['locked.pdf', range, ' test-only ']);
    assert.equal(get(p => p.type === 'password'), undefined);
    assert.equal(download().download, 'locked.docx');
    assert.equal(columnModes.at(-1), true);
    assert.equal(download()['aria-describedby'], 'pdf-word-unencrypted-output');
    assert.ok(get(p => p.children === 'The downloaded file is not protected by the original PDF password.'));
    assert.equal(get(p => p.href === '/ocr'), undefined);
    assert.equal(get(p => p['aria-controls'] === 'pdf-word-inline-ocr'), undefined);
    const scan = file('scan.pdf');
    pick([scan]);
    assert.equal(columns().checked, false);
    get(p => p.type === 'checkbox').onChange({ currentTarget: { checked: true } });
    get(p => p.inputMode === 'numeric').onChange({ currentTarget: { value: '2' } });
    await submit();
    const button = get(p => p['aria-controls'] === 'pdf-word-inline-ocr');
    assert.equal(button['aria-expanded'], false);
    assert.equal(download().download, 'locked.docx');
    button.onClick({detail:1});
    const handed = get(p => p.handoff);
    assert.equal(handed.handoff.file, scan);
    assert.deepEqual(handed.handoff.range, {start:2,end:2});
    assert.equal(get(p => p.type === 'file').disabled,true);
    drop([file('replacement.pdf')]);
    assert.equal(get(p => p.handoff).handoff.file,scan);
    get(p => p.children === 'Close OCR and clear its result').onClick({detail:1});
    assert.equal(get(p => p.handoff),undefined);
    assert.equal(download().download,'locked.docx');
    const previous = download();
    previous.onClick();
    assert.equal(downloadEvents, 1);
    const mixed = file('mixed.pdf');
    pick([mixed]);
    get(p => p.type === 'checkbox').onChange({ currentTarget: { checked: true } });
    get(p => p.inputMode === 'numeric').onChange({ currentTarget: { value: '2' } });
    get(p => p.inputMode === 'numeric' && p.value === '').onChange({ currentTarget: { value: '9' } });
    await submit();
    assert.deepEqual(attempts.at(-1), ['mixed.pdf', {start:2,end:9}, undefined]);
    const partial = download();
    assert.equal(partial.download,'mixed-partial.md');
    const retained = get(p => p.download === 'locked.docx');
    assert.equal(retained.href, previous.href);
    assert.equal(retained['aria-describedby'], 'pdf-word-previous-native pdf-word-unencrypted-output');
    assert.equal(partial['aria-describedby'], undefined);
    retained.onClick();
    assert.equal(downloadEvents, 1);
    assert.ok(!revoked.includes(previous.href));
    get(p => p['aria-controls'] === 'pdf-word-inline-ocr').onClick({detail:1});
    assert.deepEqual(get(p => p.handoff).handoff,{file:mixed,range:{start:5,end:6}});
    assert.equal(get(p => p.officeFormat).officeFormat,'docx');
    assert.equal(download().href,partial.href);
    get(p => p.children === 'Close OCR and clear its result').onClick({detail:1});
    pick([file('last.pdf')]);
    await submit();
    assert.equal(download().download, 'last.docx');
    assert.equal(get(p => p.download === 'locked.docx'), undefined);
    assert.equal(get(p => p.download === 'mixed-partial.md'), undefined);
    assert.deepEqual(revoked.slice(-2), [partial.href, previous.href]);
    download().onClick();
    assert.equal(downloadEvents, 2);

    const prior = download();
    pick([file('large.pdf')]);
    await submit();
    assert.equal(get(p => p.type === 'checkbox').checked, true);
    assert.match(get(p => p.role === 'alert').children, /201 pages/);
    assert.equal(download().href, prior.href);
    assert.ok(!revoked.includes(prior.href));
    get(p => p.inputMode === 'numeric').onChange({ currentTarget: { value: '201' } });
    await submit();
    assert.equal(download().download, 'large.docx');
    assert.deepEqual(attempts.at(-1), ['large.pdf', {start:201,end:201}, undefined]);
    get(p => p['aria-controls'] === 'pdf-word-inline-ocr').onClick({detail:1});
    assert.deepEqual(get(p => p.handoff).handoff.range, {start:201,end:201});
    assert.equal(get(p => p.officeFormat).officeFormat,'docx');
    assert.equal(download().download, 'large.docx');
    get(p => p.children === 'Close OCR and clear its result').onClick({detail:1});

    pick([file('locked-large.pdf')]);
    assert.equal(get(p => p.type === 'checkbox').checked, false);
    await submit();
    const lockedPrompt = get(p => p.type === 'password');
    lockedPrompt.ref.current = {value:' test-only '};
    await submit();
    assert.equal(get(p => p.type === 'checkbox').checked, true);
    assert.equal(get(p => p.type === 'password').ref.current.value, '');
    assert.match(get(p => p.role === 'alert').children, /opening password again/);
    get(p => p.inputMode === 'numeric').onChange({ currentTarget: { value: '201' } });
    get(p => p.type === 'password').ref.current = {value:' test-only '};
    await submit();
    assert.equal(download().download, 'locked-large.docx');
    assert.deepEqual(attempts.at(-1), ['locked-large.pdf', {start:201,end:201}, ' test-only ']);

  } finally {
    globalThis.URL = realUrl;
  }
});
