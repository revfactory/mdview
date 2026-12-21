import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import domino from '@mixmark-io/domino';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, mocks = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8')
    .replace('import.meta.url', '"file:///isolated-worker-entry.js"');
  const js = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const exported = {};
  new Function('exports', 'require', js)(exported, name => mocks[name] ?? require(name));
  return exported;
}

const { DocxConverter } = load('../src/components/growth/docx-converter.tsx', {
  '@/lib/analytics': { analytics: {} },
  '@/lib/text-import-encoding': load('../src/lib/text-import-encoding.ts'),
  '@/lib/docx-converter-messages': load('../src/lib/docx-converter-messages.ts'),
  '@/lib/docx-input': load('../src/lib/docx-input.ts'),
});
for (const locale of ['ko', 'en']) {
  test(`own file and pasted content precede the separate example on the ${locale} Markdown to Word page`, () => {
    const page = domino.createDocument(renderToStaticMarkup(React.createElement(DocxConverter, { locale })));
    const file = page.querySelector('input#docx-file');
    const source = page.querySelector('textarea#docx-source');
    const convert = page.querySelector('button[type=submit]');
    const example = page.querySelector('[aria-labelledby=docx-example-heading]');
    assert.ok(file.compareDocumentPosition(source) & 4);
    assert.ok(source.compareDocumentPosition(convert) & 4);
    assert.ok(convert.compareDocumentPosition(example) & 4);
    assert.equal(file.type, 'file');
    assert.equal(file.accept, '.md,.markdown,.txt');
    const drop = page.querySelector('[data-docx-file-drop]');
    assert.ok(drop.contains(file));
    assert.ok(drop.querySelector('#docx-drop-help')?.textContent.trim());
    assert.equal(file.getAttribute('aria-describedby'), 'docx-help docx-drop-help');
    assert.ok(page.querySelector('label[for=docx-file]'));
    assert.ok(page.querySelector('label[for=docx-source]'));
    assert.equal(example.querySelector('button').type, 'button');
    assert.ok(convert.disabled);
  });
}

test('single-file UTF-16 import and rejected replacements preserve content until it is cleared', async () => {
  // Render the actual component callbacks with deterministic hook state.
  const state = [];
  const refs = [];
  let stateIndex, refIndex;
  const { DocxConverter: Converter } = load('../src/components/growth/docx-converter.tsx', {
    react: {
      useState(initial) {
        const i = stateIndex++;
        if (!(i in state)) state[i] = initial;
        return [state[i], value => { state[i] = value; }];
      },
      useRef(initial) {
        const i = refIndex++;
        return refs[i] ??= { current: initial };
      },
      useEffect() {},
      useMemo(factory) { return factory(); }
    },
    '@/lib/analytics': { analytics: {} },
    '@/lib/text-import-encoding': load('../src/lib/text-import-encoding.ts'),
    '@/lib/docx-converter-messages': load('../src/lib/docx-converter-messages.ts'),
    '@/lib/docx-input': load('../src/lib/docx-input.ts'),
  });
  function render() {
    stateIndex = refIndex = 0;
    return Converter({ locale: 'en' });
  }
  function find(node, type, id) {
    if (!node) return;
    if (node.type === type && (!id || node.props.id === id)) return node;
    for (const child of React.Children.toArray(node.props?.children)) {
      const element = find(child, type, id);
      if (element) return element;
    }
  }
  const source = () => find(render(), 'textarea', 'docx-source');
  const preview = () => find(render(), 'textarea', 'docx-legacy-preview');
  const name = () => find(render(), 'bdi')?.props.children;
  const edit = value => source().props.onChange({ currentTarget: { value } });
  const currentTarget = { files: [new File([Buffer.from([0xff, 0xfe]), Buffer.from('# April', 'utf16le')], 'april.md')], value: 'april.md' };
  find(render(), 'input').props.onChange({ currentTarget });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(source().props.value, '# April');
  assert.equal(name(), 'april.md');
  for (const [file, error] of [
    [new File([Uint8Array.of(0x23, 0, 0x41)], 'binary.txt'), /Could not read/],
    [new File([Buffer.from([0xff, 0xfe]), Buffer.from('한'.repeat(87382), 'utf16le')], 'large.txt'), /exceeds 256 KB/],
  ]) {
    find(render(), 'input').props.onChange({ currentTarget: { files: [file], value: file.name } });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(source().props.value, '# April');
    assert.equal(name(), 'april.md');
    assert.ok(state.some(value => typeof value === 'string' && error.test(value)));
  }
  // A legacy file must wait for a deliberate choice and keep the active UTF-16 input meanwhile.
  const chooseLegacy = async () => {
    const file = new File([Uint8Array.of(0xc7, 0xd1, 0xb1, 0xdb)], 'legacy.txt');
    find(render(), 'input').props.onChange({ currentTarget: { files: [file], value: file.name } });
    await new Promise(resolve => setImmediate(resolve));
  };
  function findButton(node, label) {
    if (!node) return;
    if (node.type === 'button' && node.props.children === label) return node;
    for (const child of React.Children.toArray(node.props?.children)) {
      const hit = findButton(child, label);
      if (hit) return hit;
    }
  }
  await chooseLegacy();
  assert.equal(source().props.value, '# April');
  assert.equal(name(), 'april.md');
  assert.ok(findButton(render(), 'Convert to Word').props.disabled);
  findButton(render(), 'Cancel').props.onClick();
  assert.equal(name(), 'april.md');
  assert.equal(findButton(render(), 'Preview as Windows Korean (CP949)'), undefined);
  await chooseLegacy();
  findButton(render(), 'Preview as Western European Windows (1252)').props.onClick();
  assert.equal(source().props.value, '# April');
  assert.equal(name(), 'april.md');
  assert.equal(preview().props.value, 'ÇÑ±Û');
  findButton(render(), 'Preview as Windows Korean (CP949)').props.onClick();
  assert.equal(source().props.value, '# April');
  assert.equal(preview().props.value, '한글');
  findButton(render(), 'Use this text').props.onClick();
  assert.equal(source().props.value, '한글');
  assert.equal(name(), 'legacy.txt');

  for (const [bytes, fileName, expectedText] of [
    [[0x80, 0x01], 'binary-legacy.txt', '한글'],
    [[0x23, 0x20, 0x43, 0x61, 0x66, 0xe9, 0x20, 0x80], 'western.txt', '# Café €'],
  ]) {
    const file = new File([Uint8Array.from(bytes)], fileName);
    find(render(), 'input').props.onChange({ currentTarget: { files: [file], value: file.name } });
    await new Promise(resolve => setImmediate(resolve));
    assert.equal(source().props.value, '한글');
    if (fileName === 'western.txt') {
      findButton(render(), 'Preview as Windows Korean (CP949)').props.onClick();
      assert.equal(findButton(render(), 'Use this text'), undefined);
      assert.ok(state.some(value => typeof value === 'string' && value.includes('without choosing the file again')));
    }
    findButton(render(), 'Preview as Western European Windows (1252)').props.onClick();
    assert.equal(source().props.value, '한글');
    if (fileName === 'western.txt') findButton(render(), 'Use this text').props.onClick();
    else {
      assert.equal(findButton(render(), 'Use this text'), undefined);
      findButton(render(), 'Cancel').props.onClick();
    }
    assert.equal(source().props.value, expectedText);
    assert.equal(name(), fileName === 'binary-legacy.txt' ? 'legacy.txt' : 'western.txt');
  }

  edit('# April revised');
  assert.equal(name(), 'western.txt');
  edit('  ');
  assert.equal(name(), undefined);
  edit('# December');
  assert.equal(source().props.value, '# December');
  assert.equal(name(), undefined);
});


const { DocxImportConverter } = load('../src/components/growth/docx-import-converter.tsx', {
  '@/lib/analytics': { analytics: {} },
  '@/lib/local-file-drop': load('../src/lib/local-file-drop.ts'),
  '@/components/growth/copy-markdown-result': { CopyMarkdownResult: () => null },
  '@/hooks/use-open-converted-markdown': { useOpenConvertedMarkdown: () => ({ opening: false, locked: { current: false } }) },
});
for (const locale of ['ko', 'en']) {
  test(`Word import provides a keyboard-accessible picker inside the ${locale} file drop area`, () => {
    const page = domino.createDocument(renderToStaticMarkup(React.createElement(DocxImportConverter, { locale })));
    const drop = page.querySelector('[data-docx-import-drop]');
    const file = drop.querySelector('#docx-import-file');
    assert.equal(file.type, 'file');
    assert.match(file.accept, /[.]docx/);
    assert.ok(drop.querySelector('label[for=docx-import-file]'));
    assert.match(file.getAttribute('aria-describedby'), /docx-import-drop-help/);
    const hint = drop.querySelector('#docx-import-drop-help').textContent;
    assert.match(hint, locale === 'en' ? /drop one/ : /끌어놓으세요/);
  });
}

for (const locale of ['ko', 'en']) test(`Word reuses only the last successful file after an option change: ${locale}`, async () => {
  const state = [], refs = [], calls = [], opened = [];
  let si, ri, wait, openLanguage;
  const {DocxImportConverter: Converter} = load('../src/components/growth/docx-import-converter.tsx', {
    react: {
      useState(initial) {
        const i = si++;
        if (!(i in state)) state[i] = initial;
        return [state[i], value => { state[i] = typeof value === 'function' ? value(state[i]) : value; }];
      },
      useRef(initial) { return refs[ri++] ??= {current:initial}; },
      useEffect() {},
    },
    '@/lib/analytics': {analytics:{docxMarkdownReady(){}}},
    '@/lib/local-file-drop': {},
    '@/components/growth/copy-markdown-result': {CopyMarkdownResult: () => null},
    '@/hooks/use-open-converted-markdown': {useOpenConvertedMarkdown: (source, language = 'ko') => {
      assert.equal(source, 'docx');
      openLanguage = language;
      return {
        opening:false, locked:{current:false}, clearOpenError(){}, discardSavedResult(){},
        openInEditor(result) { opened.push(result); },
      };
    }},
    '@/lib/docx-to-markdown': {
      async convertDocxFile(file, signal, options) {
        calls.push({file, options});
        if (file.name === 'broken.docx') throw new Error('DOCX_EMPTY');
        if (wait) await wait;
        signal.throwIfAborted();
        return {markdown: file.name === 'lines.docx' ? '| a<br>b |' : options.keepBodyWebLinks ? '[Label](https://example.invalid)' : 'Label', omitted:[]};
      },
    },
  });
  function find(node, predicate) {
    if (!node?.props) return;
    if (predicate(node.props)) return node.props;
    return React.Children.toArray(node.props.children).map(x => find(x,predicate)).find(Boolean);
  }
  function get(predicate) {si = ri = 0; return find(Converter({locale}),predicate);}
  const pick = file => get(p => p.type === 'file').onChange({currentTarget:{files:[file],value:''}});
  const linkOption = () => {
    const label = get(p => React.Children.toArray(p.children).some(x => x.props?.children?.includes?.(locale==='en' ? 'Keep simple HTTPS' : '단순 HTTPS 링크')));
    return React.Children.toArray(label.children).find(x => x.props?.type === 'checkbox').props;
  };
  const again = () => get(p => p.id === 'docx-reconvert');
  const download = () => get(p => p.download)?.href;
  const open = () => get(p => p['aria-describedby'] === 'docx-edit-storage');
  const storage = () => get(p => p.id === 'docx-edit-storage');
  const turn = () => new Promise(resolve => setImmediate(resolve));
  const original = new File(['fixture'], 'original.docx');
  pick(original); await turn();
  const previous = download();
  assert.equal(opened.length, 0, 'converting must not write a local document');
  assert.equal(openLanguage, locale);
  assert.equal(open()?.children, locale === 'en' ? 'Open in Korean editor' : '편집기에서 열기');
  assert.match(storage()?.children, locale === 'en' ? /save.*this browser.*Korean/i : /현재 브라우저/);
  assert.equal(open().disabled, false);
  open().onClick();
  assert.deepEqual(opened.map(({name, markdown}) => [name, markdown]), [['original.md', 'Label']]);
  assert.equal(again(), undefined);
  linkOption().onChange({currentTarget:{checked:true}});
  assert.equal(calls.length, 1, 'settings alone must not run a conversion');
  assert.equal(download(), previous);
  const task = Promise.withResolvers(); wait = task.promise;
  assert.ok(again());
  again().onClick(); await turn();
  assert.equal(calls[1].file, original);
  assert.equal(calls[1].options.keepBodyWebLinks, true);
  assert.equal(download(), previous);
  assert.equal(open().disabled, true);
  open().onClick();
  assert.equal(opened.length, 1, 'busy jobs cannot save a previous result');
  const cancel = get(p => typeof p.onClick === 'function' && ['Cancel conversion','변환 취소'].includes(p.children));
  cancel.onClick();
  wait = undefined; task.resolve(); await turn();
  assert.equal(download(), previous);
  again().onClick(); await turn();
  const revised = download();
  assert.notEqual(revised, previous);
  assert.equal(again(), undefined);
  linkOption().onChange({currentTarget:{checked:false}});
  pick(new File(['corrupt'],'broken.docx')); await turn();
  assert.equal(again(), undefined, 'a new failed file must not offer the older file as the selected one');
  assert.equal(download(), revised);
  assert.equal(open().disabled, true);
  open().onClick();
  assert.equal(opened.length, 1, 'a failed replacement cannot save the stale result');
  const breakOption = () => get(p => p.type === 'checkbox');
  breakOption().onChange({currentTarget:{checked:true}});
  pick(new File(['test'], 'lines.docx')); await turn();
  assert.equal(open().disabled, true);
  assert.match(storage()?.children, locale === 'en' ? /line breaks.*download|download.*line breaks/i : /줄바꿈.*파일/);
  open().onClick();
  assert.equal(opened.length, 1, 'line breaks that the editor cannot preserve remain download-only');
  URL.revokeObjectURL(download());
});
