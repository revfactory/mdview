import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, mocks = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, {compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
  }}).outputText;
  const exported = {};
  new Function('exports', 'require', js)(exported, name => mocks[name] ?? require(name));
  return exported;
}
const docx = load('../src/lib/docx-input.ts');
const max = 256 * 1024;
const body = '# 제목\r\n\r\n| 품번 | 수량 |\r\n| --- | --- |\r\n| 00123 | 4 |\r\n';
const fenced = '````markdown\r\n' + body + '````\r\n';

function setup(locale) {
  const state = [], refs = [], inputs = [];
  let si, ri, failed = false;
  const { HwpxPasteConverter } = load('../src/components/growth/hwpx-paste-converter.tsx', {
    react: {
      useState(value) { const i = si++; if (!(i in state)) state[i] = value; return [state[i], v => {state[i] = v;}]; },
      useRef(value) { return refs[ri++] ??= {current:value}; },
      useEffect() {},
      useMemo(fn) { return fn(); },
    },
    '@/lib/docx-input': docx,
    '@/lib/hwpx-batch-browser': {generateBatchHwpx() {}},
    '@/lib/hwpx-batch': {
      HWPX_BATCH_MAX_FILE_BYTES: max,
      async convertHwpxBatch([file]) {
        inputs.push(await file.text());
        if (failed) return [{error:'unreadable'}];
        return [{outputName:'sample.hwpx', buffer:new Uint8Array([1]).buffer}];
      },
    },
  });
  function find(node, predicate) {
    if (!node?.props) return;
    if (predicate(node.props)) return node.props;
    return React.Children.toArray(node.props.children).map(child => find(child, predicate)).find(Boolean);
  }
  return {inputs, fail() {failed = true;}, get(pred) {si = ri = 0; return find(HwpxPasteConverter({locale}),pred);}};
}

for (const locale of ['ko','en']) test('HWPX paste strips only a complete outer Markdown fence by explicit choice: '+locale, async () => {
  const {get,inputs,fail} = setup(locale);
  const edit = value => get(p => p.id === 'hwpx-paste-input').onChange({currentTarget:{value}});
  const choice = () => get(p => p.id === 'hwpx-paste-unwrap');
  const convert = async () => {
    get(p => p.type === 'button').onClick();
    await new Promise(resolve => setImmediate(resolve));
  };
  const output = () => get(p => p.download);
  edit(fenced);
  assert.equal(choice()?.checked, false);
  await convert();
  assert.equal(inputs.at(-1), fenced);
  const initial = output().href;
  choice().onChange({currentTarget:{checked:true}});
  assert.equal(output().href, initial);
  assert.match(output().children, /이전에|previous/);
  await convert();
  assert.equal(inputs.at(-1), body);
  assert.equal(get(p => p.id === 'hwpx-paste-input').value, fenced);
  const effective = output().href;
  edit(fenced + 'outside');
  assert.equal(choice(), undefined);
  fail();
  await convert();
  assert.equal(inputs.at(-1), fenced + 'outside');
  assert.equal(output().href, effective);
  edit(fenced);
  assert.equal(choice().checked, false);
  edit('~~~markdown\n'+'가'.repeat(90_000)+'\n~~~');
  assert.equal(choice().checked, false);
  await convert();
  assert.equal(inputs.length, 3, 'original UTF-8 byte limit still holds');
  URL.revokeObjectURL(effective);
});
