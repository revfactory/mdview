import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import React from 'react';
import ts from 'typescript';

const req = createRequire(import.meta.url);
const source = readFileSync(new URL('../src/components/features/document/document-list.tsx', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: {
  module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
} });
function setup(count, activeDocumentId) {
  const docs = Array.from({length:count}, (_, i) => ({
    id: String(i), title: String(i), updatedAt: new Date(100000-i),
    isFavorite: i === count-2,
  }));
  const values = [], refs = [];
  let si, ri;
  const exports = {};
  const react = {useMemo: fn => fn(), useRef: initial => (refs[ri++] ??= {current:initial}),
    useState: initial => { const i=si++; return [values[i] ??= initial, v => {values[i]=v;}]; },
    useLayoutEffect: () => {},
  };
  new Function('require', 'exports', outputText)(name => name==='react' ? react : name==='./document-item'
    ? {DocumentItem:'stub-document'} : req(name), exports);
  const render = () => {
    si=ri=0;
    const tree = exports.DocumentList({ documents:docs, activeDocumentId, onSelect(){} });
    const direct = React.Children.toArray(tree.props.children);
    const rows = direct.filter(e=>e.type==='stub-document').map(x=>x.props.id);
    const more = direct.find(e=>e.props?.children?.some?.(x=>x?.type==='button'))?.props.children.find(x=>x.type==='button');
    return {rows,more};
  };
  return render;
}

test('sidebar keeps ordering and an out-of-batch active row while exposing the complete list in batches', () => {
  const render=setup(251,'250');
  let state=render();
  assert.equal(state.rows.length,101);
  assert.equal(state.rows[0],'249','favorite kept first');
  assert.equal(state.rows.at(-1),'250','active row would otherwise be outside first batch');
  state.more.props.onClick(); state=render();
  assert.equal(state.rows.length,201);
  assert.equal(state.rows.at(-1),'250');
  state.more.props.onClick(); state=render();
  assert.equal(state.rows.length,251);
  assert.equal(new Set(state.rows).size,251);
  assert.equal(state.more,undefined);
});

test('small sidebar list does not show a needless paging control', () => {
  const state=setup(20,'19')();
  assert.equal(state.rows.length,20);
  assert.equal(state.more,undefined);
});
