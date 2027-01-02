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
function previewTree(locale, preview, busy = false, current = true, write = () => {}) {
  let count = 0;
  const exported = {};
  const mocks = {
    react: {
      useState(init) {
        const i = count++;
        return [i === 0 ? preview : i === 1 ? busy : i === 2 ? current : init, () => {}];
      },
      useEffect() {},
      useRef(current) { return {current}; },
    },
    '@/hooks/use-open-converted-markdown': {useOpenConvertedMarkdown: () => ({openInEditor:write, locked:{current:false}, opening:false})},
    './copy-markdown-result': {CopyMarkdownResult:'mock-full-copy'},
    './preview-text-find': {PreviewTextFind:'mock-find'},
    './markdown-print-converter': {renderPrintElements:() => null},
    '@/lib/hwp-batch': {reserveBatchOutputName: n => n.replace(/\.(?:hwp|hwpx)$/i, '.md')},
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

function byAttr(node, attr) {
  if (!node?.props) return undefined;
  if (node.props[attr] !== undefined) return node;
  return React.Children.toArray(node.props.children).map(c => byAttr(c, attr)).find(Boolean);
}

for (const locale of ['ko','en']) test('Hancom viewer opens only the current personal editable preview after explicit click: ' + locale, () => {
  const calls = [];
  const open = (p, busy, current) => byAttr(previewTree(locale, p, busy, current, x => calls.push(x)), 'data-hancom-open-editor');
  assert.deepEqual(calls, []);
  open(preview, false, true).props.onClick();
  assert.deepEqual(calls, [{name:'월간 보고.md', markdown}]);
  const stale = open(preview, false, false);
  assert.ok(stale.props.disabled);
  stale.props.onClick();
  const processing = open(preview, true, true);
  assert.ok(processing.props.disabled);
  processing.props.onClick();
  assert.equal(open({...preview,example:true}, false, true), undefined);
  assert.equal(open({...preview,readOnly:true,markdown:''}, false, true), undefined);
  assert.equal(open(undefined, false, true), undefined);
  assert.equal(calls.length, 1);
});
