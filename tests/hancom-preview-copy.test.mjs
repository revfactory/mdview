import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React from 'react';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const source = readFileSync(new URL('../src/components/growth/hancom-print-converter.tsx', import.meta.url), 'utf8');
const code = ts.transpileModule(source.replace('import.meta.url', '"file:///test"'), { compilerOptions: {
  target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX,
} }).outputText;
function previewTree(locale, preview, busy = false) {
  let count = 0;
  const exported = {};
  const mocks = {
    react: {
      useState(init) {
        const i = count++;
        return [i === 0 ? preview : i === 1 ? busy : init, () => {}];
      },
      useEffect() {},
      useRef(current) { return {current}; },
    },
    './copy-markdown-result': {CopyMarkdownResult:'mock-full-copy'},
    './preview-text-find': {PreviewTextFind:'mock-find'},
    './markdown-print-converter': {renderPrintElements:() => null},
    '@/lib/hwp-batch': {},
    '@/lib/local-file-drop': {},
    '@/lib/hancom-print-input': {},
  };
  new Function('exports', 'require', code)(exported, name => mocks[name] ?? require(name));
  return exported.HancomPrintConverter({locale});
}
function find(node,type) {
  if (!node?.props) return undefined;
  if (node.type === type) return node;
  return React.Children.toArray(node.props.children).map(c=>find(c,type)).find(Boolean);
}

const markdown = '# 월간 보고\n\n| 코드 | 상태 |\n| --- | --- |\n| 00123 | 완료 |\n';
const preview = {id:7,name:'월간 보고.hwpx',markdown,document:{nodes:[]},limitations:false,readOnly:false};

for (const locale of ['ko','en']) test('Hancom preview copies exactly the available Markdown and resets on replacement: ' + locale, () => {
  const copy = (p,busy) => find(previewTree(locale,p,busy),'mock-full-copy');
  const ready = copy(preview);
  assert.ok(ready, 'editable result needs a copy action');
  assert.equal(ready.props.markdown,markdown);
  assert.equal(ready.props.locale,locale);
  assert.equal(ready.props.disabled,false);
  assert.equal(copy(preview,true).props.disabled,true);
  assert.notEqual(copy({...preview,id:8,markdown:'replacement'}).key,ready.key);
  assert.equal(copy(undefined),undefined);
  assert.equal(copy({...preview,readOnly:true,markdown:''}),undefined);
});
