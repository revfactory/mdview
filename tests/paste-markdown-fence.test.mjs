import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, mocks = {}) {
  const js = ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText;
  const exported = {};
  new Function('exports', 'require', js)(exported, name => mocks[name] ?? require(name));
  return exported;
}

function find(node, predicate) {
  if (!node) return;
  if (predicate(node)) return node;
  for (const child of React.Children.toArray(node.props?.children)) {
    const element = find(child, predicate);
    if (element) return element;
  }
}

function mount(clipboardAvailable = false) {
  const state = [], refs = [], created = [];
  let si, ri;
  const { PasteMarkdownForm } = load('../src/components/growth/paste-markdown-form.tsx', {
    react: {
      useId: () => 'qa',
      useEffect() {},
      useMemo: fn => fn(),
      useSyncExternalStore: () => clipboardAvailable,
      useState(initial) { const i = si++; if (!(i in state)) state[i] = initial; return [state[i], next => { state[i] = next; }]; },
      useRef(initial) { const i = ri++; return refs[i] ??= { current: initial }; },
    },
    '@/components/ui/button': { Button: 'button' },
    '@/lib/import-document': { IMPORT_CHUNK_THRESHOLD: 10000, PASTED_MARKDOWN_MAX_LENGTH: 100000, PastedMarkdownLimitError: class extends Error {} },
    '@/lib/clipboard-table': { clipboardTableToMarkdown: () => null, isLiteralMarkdownTable: () => false },
    '@/lib/docx-input': load('../src/lib/docx-input.ts'),
  });
  const render = () => {
    si = ri = 0;
    const outer = PasteMarkdownForm({ onCreate: async text => { created.push(text); } });
    const fields = find(outer, e => typeof e.type === 'function');
    return fields.type(fields.props);
  };
  const field = () => find(render(), n => n.type === 'textarea');
  const choose = () => find(render(), n => n.type === 'input' && n.props.type === 'checkbox');
  return {
    field, choose, created,
    clipboard: () => find(render(), n => n.props?.['data-paste-clipboard-text'] === true),
    input: value => field().props.onChange({ target: { value }, nativeEvent: { inputType: 'insertFromPaste' } }),
    submit: () => render().props.onSubmit({ preventDefault() {} }),
  };
}
const inner = '# 제목\n\n| A | B |\n|---|---|\n| 00123 | 한글 |\n\n```js\nlet x = 1;\n```\n';
const wrapped = '````markdown\n' + inner + '````\n';

test('home paste defaults to literal text and lets the user explicitly keep Markdown formatting without editing the source', async () => {
  const a = mount();
  a.input(wrapped);
  assert.ok(a.choose(), 'complete tagged Markdown fence needs an explicit format choice');
  assert.equal(a.choose().props.checked, false);
  assert.deepEqual(a.created, []);
  await a.submit();
  assert.deepEqual(a.created, [wrapped]);
  a.choose().props.onChange({ target: { checked: true } });
  assert.equal(a.field().props.value, wrapped);
  await a.submit();
  assert.deepEqual(a.created, [wrapped, inner]);
  a.input(wrapped.replace('00123', '00456'));
  assert.equal(a.choose().props.checked, false);
});

test('does not offer a format choice for ordinary code, unclosed blocks, or a mixed answer', async () => {
  const a = mount();
  for (const source of ['```js\n# heading\n```', '```\n# heading\n```', '```md\n# heading', wrapped + 'Extra prose.', 'Prose\n' + wrapped, wrapped + wrapped]) {
    a.input(source);
    assert.equal(a.choose(), undefined);
    await a.submit();
    assert.equal(a.created.at(-1), source);
  }
});

test('clipboard read is explicit, does not save until submit, and ignores a late reply after typing', async (t) => {
  let resolve, reads = 0;
  const original = Object.getOwnPropertyDescriptor(globalThis.navigator, 'clipboard');
  Object.defineProperty(globalThis.navigator, 'clipboard', { configurable: true, value: { readText() {
    reads++;
    return new Promise(done => { resolve = done; });
  } } });
  t.after(() => {
    if (original) Object.defineProperty(globalThis.navigator, 'clipboard', original);
    else delete globalThis.navigator.clipboard;
  });

  assert.equal(mount().clipboard(), undefined);
  const a = mount(true);
  const field = { value: '', focus() {} };
  a.field().props.ref.current = field;
  assert.equal(reads, 0);
  a.clipboard().props.onClick();
  a.clipboard().props.onClick();
  assert.equal(reads, 1);
  resolve('# 제목\r\n00123');
  await new Promise(done => setImmediate(done));
  assert.equal(a.field().props.value, '# 제목\n00123');
  assert.deepEqual(a.created, []);
  await a.submit();
  assert.deepEqual(a.created, ['# 제목\n00123']);

  a.input('');
  a.clipboard().props.onClick();
  field.value = '새 초안';
  a.input(field.value);
  resolve('이전 클립보드');
  await new Promise(done => setImmediate(done));
  assert.equal(a.field().props.value, '새 초안');
  assert.equal(a.clipboard(), undefined);
});
