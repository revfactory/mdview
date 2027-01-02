import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const code = readFileSync(new URL('../src/components/growth/pdf-direct-converter.tsx', import.meta.url), 'utf8');
const js = ts.transpileModule(code, { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
} }).outputText;

function setup(locale, { needsRange = false, reportPageCount = false, passwordProtected = false, scannedPage = false, probe = async () => 3 } = {}) {
  const state = [], refs = [], calls = [], opened = [];
  let si, ri, reject;
  const exported = {};
  const mocks = {
    react: {
      useState(value) {
        const i = si++;
        if (!(i in state)) state[i] = value;
        return [state[i], next => { state[i] = next; }];
      },
      useRef(current) { return refs[ri++] ??= {current}; },
      useEffect() {},
    },
    'next/link': 'a',
    'next/dynamic': () => 'mock-scan',
    '@/components/growth/copy-markdown-result': {CopyMarkdownResult: 'mock-copy'},
    '@/hooks/use-open-converted-markdown': {useOpenConvertedMarkdown: () => ({
      locked: {current: false}, clearOpenError() {}, discardSavedResult() {}, openInEditor: result => opened.push(result),
    })},
    '@/lib/analytics': { analytics: {pdfMarkdownReady() {}, pdfMarkdownDownload() {}} },
    '@/lib/locale-paths': { localePaths: { scannedPdfToMarkdown: {en: '/en/ocr', ko: '/ocr'} } },
    '@/lib/local-file-drop': {},
    '@/lib/pdf-scan-output': {ocrHandoffRange: () => false, ocrMissingTextRange: () => undefined},
    '@/lib/pdf-to-markdown': {pdfCoverageNotice: () => scannedPage ? 'Page 2 has no text.' : undefined, pdfColumnNotice: () => ''},
    '@/lib/pdf-direct': {
      PDF_DIRECT_MAX_PAGES: 200,
      directPdfMetaError: file => file.name === 'large.pdf' ? 'Too large' : file.name.endsWith('.pdf') ? null : 'Not a PDF',
      canOpenLargerPdfInReader: file => file.name === 'large.pdf',
      directPdfOutputName: (_name, range) => range ? 'pages-p1.md' : 'pages.md',
      probeDirectPdfPageCount: probe,
      describeDirectPdfFailure: err => err.name === 'PasswordException'
        ? {kind: 'password', message: err.message}
        : err.pageCount
        ? {kind: 'needs-range', pageCount: err.pageCount, message: err.message}
        : {kind: 'other', message: err.message},
      async convertDirectPdf(file, options) {
        calls.push({file, range: options.range, password: options.password, twoColumns: options.twoColumns});
        if (passwordProtected && file.name === 'locked.pdf' && options.password !== 'test-only')
          throw Object.assign(new Error(options.password ? 'Wrong password' : 'Password needed'), {name: 'PasswordException'});
        if (reportPageCount) options.onPageCount?.(file.name === 'another.pdf' ? 1 : 3);
        if (needsRange && file.name === 'long.pdf' && !options.range)
          throw Object.assign(new Error('Range required'), {pageCount: 201});
        if (!needsRange && !passwordProtected && !options.range) await new Promise((_, bad) => { reject = bad; });
        return {markdown: '# First', noTextPageCount: 0};
      },
    },
  };
  new Function('exports', 'require', js)(exported, name => mocks[name] ?? require(name));
  function find(node, predicate) {
    if (!node?.props) return undefined;
    if (predicate(node.props)) return node.props;
    return React.Children.toArray(node.props.children).map(child => find(child, predicate)).find(Boolean);
  }
  function get(test) { si = ri = 0; return find(exported.PdfDirectConverter({locale}), test); }
  return {get, calls, opened, fail: () => reject(new Error('Synthetic conversion error'))};
}

for (const locale of ['ko','en']) test('PDF can return from one page to the selected whole file without another picker: ' + locale, async () => {
  const {get, calls, fail} = setup(locale);
  const toggle = checked => get(p => p['aria-controls'] === 'pdf-range-fields').onChange({currentTarget:{checked}});
  const file = new File(['%PDF-1.7'], 'pages.pdf', {type:'application/pdf'});
  const submit = () => get(p => typeof p.onSubmit === 'function').onSubmit({preventDefault(){}});
  const whole = () => get(p => p.id === 'pdf-convert-whole');
  const download = () => get(p => p.download);

  toggle(true);
  get(p => p.type === 'file').onChange({currentTarget:{files:[file], value:'unused'}});
  assert.equal(calls.length, 0);
  assert.equal(whole(), undefined);
  await submit();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(download().download, 'pages-p1.md');
  const last = download().href;

  toggle(false);
  assert.equal(calls.length, 1, 'scope change must not start a new conversion');
  assert.equal(download().href, last);
  assert.ok(whole(), 'user needs an action using the selected file');
  assert.equal(whole().type, 'button');
  whole().onClick();
  assert.equal(calls.length, 2);
  assert.equal(calls[1].file, file);
  assert.equal(calls[1].range, undefined);
  assert.equal(whole(), undefined);
  fail();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(download().href, last);
  assert.ok(whole(), 'failed whole conversion should be retryable');
  URL.revokeObjectURL(last);
});

for (const locale of ['ko', 'en']) test('large PDF recovery preserves the selected file and previous download: ' + locale, async () => {
  const { get, calls } = setup(locale, {needsRange:true});
  const choose = (name) => {
    const file = new File(['%PDF-1.7'], name, {type:'application/pdf'});
    get(p => p.type === 'file').onChange({currentTarget:{files:[file], value:'unused'}});
    return file;
  };
  const turn = () => new Promise(resolve => setImmediate(resolve));
  const toggle = checked => get(p => p['aria-controls'] === 'pdf-range-fields').onChange({currentTarget:{checked}});
  const button = () => get(p => p.id === 'pdf-use-page-range');
  const download = () => get(p => p.download);
  choose('previous.pdf');
  await turn();
  const previous = download().href;

  const long = choose('long.pdf');
  await turn();
  assert.equal(calls[1].file, long);
  assert.equal(download().href, previous);
  assert.ok(button());
  assert.equal(get(p => p.id === 'pdf-convert-whole'), undefined);
  choose('wrong.txt');
  assert.ok(button(), 'invalid replacement preserves the selected PDF');
  button().onClick();
  assert.equal(calls.length, 2, 'recovery opens controls but does not run extraction');
  assert.equal(get(p => p.type === 'number' && p.required).max, 201);
  get(p => p.type === 'number' && p.required).onChange({currentTarget:{value:'201'}});
  get(p => typeof p.onSubmit === 'function').onSubmit({preventDefault(){}});
  await turn();
  assert.equal(calls[2].file, long);
  assert.deepEqual(calls[2].range, {start:201, end:201});
  assert.notEqual(download().href, previous);
  toggle(false);
  assert.ok(button(), 'known long PDF still needs a range');
  choose('next.pdf');
  await turn();
  assert.equal(button(), undefined, 'new selection does not inherit the previous page count');
  URL.revokeObjectURL(download().href);
});

for (const locale of ['ko', 'en']) test('known page count bounds range inputs and resets for a different file: ' + locale, async () => {
  const {get, calls} = setup(locale, {needsRange:true, reportPageCount:true});
  const pick = name => get(p => p.type === 'file').onChange({currentTarget:{files:[new File(['%PDF-1.7'], name)], value:''}});
  const toggle = checked => get(p => p['aria-controls'] === 'pdf-range-fields').onChange({currentTarget:{checked}});
  const rangeMax = () => get(p => p.type === 'number' && p.required)?.max;
  const turn = () => new Promise(resolve => setImmediate(resolve));
  pick('short.pdf');
  await turn();
  const previous = get(p => typeof p.download === 'string').href;
  toggle(true);
  assert.equal(rangeMax(), 3);
  assert.ok(get(p => p.id === 'pdf-range-source-pages'));
  pick('wrong.txt');
  assert.equal(rangeMax(), 3);
  assert.equal(calls.length, 1);
  pick('another.pdf');
  assert.equal(rangeMax(), undefined);
  assert.equal(calls.length, 1, 'range selection must not start extraction automatically');
  assert.equal(get(p => typeof p.download === 'string').href, previous);
  URL.revokeObjectURL(previous);
});

for (const locale of ['ko', 'en']) for (const rangeMode of [false, true]) {
  test(`PDF reading order preserves the password retry, selected file and previous download: ${locale} / ${rangeMode}`, async () => {
    const {get, calls} = setup(locale, {passwordProtected:true});
    const turn = () => new Promise(resolve => setImmediate(resolve));
    const pick = file => get(p => p.type === 'file').onChange({currentTarget:{files:[file], value:''}});
    const submit = props => props.onSubmit({preventDefault(){}});
    const passwordField = () => get(p => p.id === 'pdf-direct-password');
    const passwordForm = () => get(p => typeof p.onSubmit === 'function' && p.className?.includes('guide-note'));
    pick(new File(['%PDF-1.7'], 'previous.pdf'));
    await turn();
    const previous = get(p => p.download).href;
    const locked = new File(['%PDF-1.7'], 'locked.pdf');
    if (rangeMode) get(p => p['aria-controls'] === 'pdf-range-fields').onChange({currentTarget:{checked:true}});
    pick(locked);
    if (rangeMode) {
      get(p => p.type === 'number' && p.required).onChange({currentTarget:{value:'2'}});
      assert.ok(get(p => typeof p.onSubmit === 'function'));
      submit(get(p => typeof p.onSubmit === 'function'));
    }
    await turn();
    passwordField().ref.current = {value:'wrong'};
    submit(passwordForm());
    await turn();
    assert.equal(get(p => p.role === 'alert').children, 'Wrong password');
    const before = calls.length;
    get(p => p['aria-describedby'] === 'pdf-column-hint').onChange({currentTarget:{checked:true}});
    assert.equal(calls.length, before, 'checkbox must not re-read the PDF without its password');
    assert.equal(get(p => p.role === 'alert').children, 'Wrong password');
    assert.equal(get(p => p.download).href, previous);
    assert.equal(passwordField().ref.current.value, '');
    passwordField().ref.current.value = 'test-only';
    submit(passwordForm());
    await turn();
    assert.equal(calls.at(-1).file, locked);
    assert.deepEqual(calls.at(-1).range, rangeMode ? {start:2,end:2} : undefined);
    assert.equal(calls.at(-1).twoColumns, true);
    assert.equal(passwordField(), undefined);
    assert.notEqual(get(p => p.download).href, previous);
    URL.revokeObjectURL(get(p => p.download).href);
  });
}

for (const locale of ['ko','en']) test('PDF password submission uses the edited, validated page range: ' + locale, async () => {
  const {get, calls} = setup(locale, {passwordProtected:true, reportPageCount:true});
  const turn = () => new Promise(resolve => setImmediate(resolve));
  const submit = form => form.onSubmit({preventDefault(){}});
  const pick = name => get(p => p.type === 'file').onChange({currentTarget:{files:[new File(['%PDF'], name)], value:''}});
  const firstPage = () => get(p => p.type === 'number' && p.required);
  const lastPage = () => get(p => p.type === 'number' && !p.required);
  const password = () => get(p => p.id === 'pdf-direct-password');
  const form = () => get(p => typeof p.onSubmit === 'function' && p.className?.includes('guide-note'));
  pick('previous.pdf');
  await turn();
  const previous = get(p => p.download).href;
  get(p => p['aria-controls'] === 'pdf-range-fields').onChange({currentTarget:{checked:true}});
  pick('locked.pdf');
  submit(get(p => typeof p.onSubmit === 'function'));
  await turn();
  assert.ok(password());
  firstPage().onChange({currentTarget:{value:'2'}});
  lastPage().onChange({currentTarget:{value:'3'}});
  assert.equal(lastPage().min, 2);
  const rangeForm = get(p => typeof p.onSubmit === 'function');
  const count = calls.length;
  submit(rangeForm);
  assert.equal(calls.length, count, 'the range form must not retry without the password');
  const secret = {value:'test-only'};
  password().ref.current = secret;
  rangeForm.ref.current = {reportValidity:() => false};
  submit(form());
  assert.equal(calls.length, count, 'invalid range must not consume the typed password');
  assert.equal(secret.value, 'test-only');
  rangeForm.ref.current = {reportValidity:() => true};
  assert.equal(get(p => p.download).href, previous);
  submit(form());
  await turn();
  assert.deepEqual(calls.at(-1).range, {start:2,end:3});
  assert.equal(calls.at(-1).file.name, 'locked.pdf');
  assert.equal(secret.value, '');
  assert.equal(password(), undefined);
  assert.notEqual(get(p => p.download).href, previous);
  URL.revokeObjectURL(get(p => p.download).href);
});

for (const locale of ['ko','en']) test('large PDF reader recovery keeps the previous output and does not forward the file: ' + locale, async () => {
  const {get,calls}=setup(locale,{reportPageCount:true});
  const toggle=checked=>get(p=>p['aria-controls']==='pdf-range-fields').onChange({currentTarget:{checked}});
  const select=name=>get(p=>p.type==='file').onChange({currentTarget:{files:[new File(['%PDF-1.7'],name)],value:'unused'}});
  const link=()=>get(p=>p.href==='/?action=import-pdf');
  const download=()=>get(p=>p.download);
  toggle(true); select('small.pdf');
  get(p=>typeof p.onSubmit==='function').onSubmit({preventDefault(){}});
  await new Promise(resolve=>setImmediate(resolve));
  const old=download().href;
  select('large.pdf');
  assert.equal(calls.length,1);
  assert.equal(download().href,old);
  assert.equal(link().target,'_blank');
  assert.equal(link().rel,'noopener noreferrer');
  assert.equal(link()['aria-describedby'],'pdf-large-reader-help');
  select('not-pdf.txt');
  assert.equal(link(),undefined);
  assert.equal(download().href,old);
  URL.revokeObjectURL(old);
});

for (const locale of ['ko','en']) test('a replacement PDF starts with a fresh range while the last download remains: ' + locale, async () => {
  const {get, calls} = setup(locale, {needsRange:true});
  const turn = () => new Promise(resolve => setImmediate(resolve));
  const pick = name => get(p => p.type === 'file').onChange({currentTarget:{files:[new File(['%PDF-1.7'], name)], value:''}});
  const first = () => get(p => p.type === 'number' && p.required);
  const last = () => get(p => p.type === 'number' && !p.required);
  const enter = (field, value) => field().onChange({currentTarget:{value}});
  const submit = () => get(p => typeof p.onSubmit === 'function').onSubmit({preventDefault(){}});
  get(p => p['aria-controls'] === 'pdf-range-fields').onChange({currentTarget:{checked:true}});
  enter(first, '3');
  enter(last, '4');
  pick('first.pdf');
  assert.equal(first().value, '3', 'range entered before the first file is retained');
  assert.equal(last().value, '4');
  submit();
  await turn();
  const oldDownload = get(p => p.download).href;
  pick('not-a-pdf.txt');
  assert.equal(first().value, '3', 'rejected replacement must not disturb range');
  assert.equal(last().value, '4');
  pick('second.pdf');
  assert.equal(first().value, '1');
  assert.equal(last().value, '');
  assert.equal(calls.length, 1, 'selecting a replacement must not start range conversion');
  assert.equal(get(p => p.download).href, oldDownload);
  submit();
  await turn();
  assert.equal(calls.at(-1).file.name, 'second.pdf');
  assert.deepEqual(calls.at(-1).range, {start:1,end:1});
  assert.notEqual(get(p => p.download).href, oldDownload);
  URL.revokeObjectURL(get(p => p.download).href);
});

test('English selectable PDFs can be saved to the clearly labeled Korean editor, but missing pages use OCR first', async () => {
  for (const scannedPage of [false, true]) {
    const { get, opened } = setup('en', { needsRange: true, scannedPage });
    get(p => p.type === 'file').onChange({ currentTarget: { files: [new File(['%PDF-1.7'], 'local.pdf')], value: '' } });
    await new Promise(resolve => setImmediate(resolve));
    const download = get(p => typeof p.download === 'string');
    assert.ok(download);
    const edit = get(p => p['aria-describedby'] === 'pdf-edit-storage');
    if (scannedPage) {
      assert.equal(edit, undefined);
      assert.match(get(p => p.id === 'pdf-edit-scan-note')?.children, /OCR first/);
    } else {
      assert.equal(edit?.children, 'Save and open in the Korean editor');
      assert.equal(Boolean(edit.disabled), false);
      assert.match(get(p => p.id === 'pdf-edit-storage').children, /this browser.*original PDF/i);
      assert.equal(opened.length, 0);
      edit.onClick();
      assert.equal(opened.length, 1);
      assert.equal(opened[0].markdown, '# First');
      get(p => p['aria-controls'] === 'pdf-range-fields').onChange({currentTarget:{checked:true}});
      assert.equal(get(p => p['aria-describedby'] === 'pdf-edit-storage').disabled, true);
      assert.equal(get(p => typeof p.download === 'string').href, download.href);
    }
    URL.revokeObjectURL(download.href);
  }
});

for (const locale of ['ko','en']) test('range-first PDF metadata does not extract pages and cannot carry a stale page count: ' + locale, async () => {
  const probes = [];
  const probe = (file, signal) => new Promise(resolve => probes.push({file, signal, resolve}));
  const {get, calls} = setup(locale, {needsRange: true, probe});
  const pick = name => get(p => p.type === 'file').onChange({currentTarget:{files:[new File(['%PDF-1.7'], name)], value:''}});
  const toggle = checked => get(p => p['aria-controls'] === 'pdf-range-fields').onChange({currentTarget:{checked}});
  const rangeMax = () => get(p => p.type === 'number' && p.required)?.max;
  const turn = () => new Promise(resolve => setImmediate(resolve));
  pick('previous.pdf');
  await turn();
  const previous = get(p => p.download).href;
  toggle(true);
  pick('a.pdf');
  pick('b.pdf');
  assert.equal(probes.length, 3);
  assert.ok(probes.slice(0, 2).every(p => p.signal.aborted));
  assert.equal(rangeMax(), undefined);
  probes[2].resolve(6);
  await turn();
  probes[1].resolve(75);
  await turn();
  assert.equal(rangeMax(), 6);
  assert.ok(get(p => p.id === 'pdf-range-source-pages'));
  assert.equal(calls.length, 1);
  assert.equal(get(p => p.download).href, previous);
  pick('c.pdf');
  get(p => typeof p.onSubmit === 'function').onSubmit({preventDefault(){}});
  assert.ok(probes[3].signal.aborted, 'explicit conversion supersedes its metadata probe');
  await turn();
  assert.equal(calls[1].file.name, 'c.pdf');
  URL.revokeObjectURL(get(p => p.download).href);
});
