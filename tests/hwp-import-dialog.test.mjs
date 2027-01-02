import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/components/features/import-export/hwp-import.tsx', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, jsx: ts.JsxEmit.ReactJSX } }).outputText;
const dropSource = readFileSync(new URL('../src/lib/local-file-drop.ts', import.meta.url), 'utf8');
const dropJs = ts.transpileModule(dropSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const dropExports = {};
vm.runInNewContext(dropJs, { exports: dropExports });
const batchSource = readFileSync(new URL('../src/lib/hwp-batch.ts', import.meta.url), 'utf8');
const batchJs = ts.transpileModule(batchSource, { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const batchExports = {};
vm.runInNewContext(batchJs, { exports: batchExports });


function render(isImporting, error = null, { ready, file, failDownload = false } = {}) {
  let resets = 0, closed = 0, picks = 0;
  const imported = [], stateWrites = [], downloads = [], blobs = [], revoked = [], effects = [];
  let saves = 0, stateIndex = 0, releasedElements = 0;
  const states = ready ? [file, ready] : [];
  const react = { useState: initial => [states[stateIndex++] ?? initial, value => stateWrites.push(value)], useRef: current => ({ current: current === null ? { click: () => picks++ } : current }), useCallback: fn => fn, useEffect: fn => { effects.push(fn()); }, useLayoutEffect: () => {}, useId: () => "warning-id" };
  const jsx = (type, props) => ({ type, props });
  const exports = {};
  vm.runInNewContext(js, { exports, require(name) {
    if (name === '@/lib/local-file-drop') return dropExports;
    if (name === '@/lib/hwp-batch') return batchExports;
    if (name === 'react') return react;
    if (name === 'react/jsx-runtime') return { jsx, jsxs: jsx };
    if (name === '@/hooks/use-hwp') return { useHwpImport: () => ({ isImporting, error, reset: () => resets++, importFile: async file => { imported.push(file); throw new Error('synthetic failed file'); } }) };
    return {};
  }, Blob, URL: {
    createObjectURL: blob => { blobs.push(blob); return 'blob:test-' + blobs.length; },
    revokeObjectURL: url => revoked.push(url),
  }, document: {
    body: { appendChild() {} },
    createElement: () => ({
      click() { if (failDownload) throw Error('download unavailable'); downloads.push({ href: this.href, name: this.download }); },
      remove() { releasedElements++; },
    }),
  } });
  const root = exports.HwpImport({ open: true, onClose: () => closed++, onImportComplete() { saves++; } });
  return { root, imported, stateWrites, counts: () => ({ resets, closed }), picks: () => picks, saves: () => saves,
    downloads, blobs, revoked, releasedElements: () => releasedElements, cleanup: () => effects.forEach(fn => fn?.()) };
}
function findInput(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) return node.map(findInput).find(Boolean);
  if (node.type === 'input') return node;
  return findInput(node.props?.children);
}

test('closing the HWP dialog while importing calls reset and closes', () => {
  const { root, counts } = render(true);
  root.props.onClose();
  assert.deepEqual(counts(), { resets: 1, closed: 1 });
});

test('file selection clears input so the same failed file can be selected again', async () => {
  const { root, imported } = render(false);
  const input = findInput(root); assert.ok(input);
  const file = { name: '합성.hwpx' };
  const target = { files: [file], value: '합성.hwpx' };
  input.props.onChange({ target });
  assert.equal(target.value, '');
  target.value = '합성.hwpx';
  input.props.onChange({ target });
  assert.equal(target.value, '');
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(imported.length, 2); assert.equal(imported[0], file); assert.equal(imported[1], file);
});

function findPicker(node) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) return node.map(findPicker).find(Boolean);
  if (node.props?.role === 'button') return node;
  return findPicker(node.props?.children);
}
for (const error of [null, '합성 변환 실패']) {
  test(`HWP picker is keyboard operable${error ? ' after failure' : ''}`, () => {
    const h = render(false, error), picker = findPicker(h.root);
    assert.ok(picker);
    assert.equal(picker.props.tabIndex, 0);
    assert.equal(picker.props['aria-label'], 'HWP/HWPX 파일 선택');
    assert.match(picker.props.className, /focus-visible:outline/);
    for (const key of ['Enter', ' ']) {
      let prevented = 0;
      picker.props.onKeyDown({ key, nativeEvent: {}, preventDefault: () => prevented++ });
      assert.equal(prevented, 1);
    }
    assert.equal(h.picks(), 2);
    for (const event of [{key:'Tab'}, {key:'Escape'}, {key:'Enter',repeat:true}, {key:'Enter',nativeEvent:{isComposing:true}}, {key:'Enter',keyCode:229}]) {
      picker.props.onKeyDown({nativeEvent: {}, ...event, preventDefault: () => assert.fail('unhandled keys must retain native behavior')});
    }
    assert.equal(h.picks(), 2);
    picker.props.onClick(); assert.equal(h.picks(), 3);
  });
}
test('processing HWP dialog exposes no active drop-zone picker', () => {
  assert.equal(findPicker(render(true).root), undefined);
});

test('the single-file HWP picker rejects a batch rather than choosing an arbitrary first file', () => {
  const h = render(false);
  const picker = findPicker(h.root);
  const file = { name: 'first.hwpx' };
  const send = (files, items = []) => picker.props.onDrop({
    preventDefault() {},
    dataTransfer: { files, items, types: ['Files'] },
  });
  send([file, { name: 'second.hwp' }]);
  assert.equal(h.imported.length, 0);
  assert.equal(h.counts().resets, 0);
  assert.ok(h.stateWrites.includes('multiple'));
  send([file], [{ kind: 'file', webkitGetAsEntry: () => ({ isDirectory: true }) }]);
  assert.equal(h.imported.length, 0);
  assert.ok(h.stateWrites.includes('directory'));
  send([{ name: 'other.pdf' }]);
  assert.equal(h.imported.length, 0);
  assert.ok(h.stateWrites.includes('format'));
  send([file]);
  assert.deepEqual(h.imported, [file]);
});

function findTextAction(node, text) {
  if (!node || typeof node !== 'object') return;
  if (Array.isArray(node)) return node.map(child => findTextAction(child, text)).find(Boolean);
  if (node.props?.onClick && node.props.children === text) return node;
  return findTextAction(node.props?.children, text);
}

test('current HWP result downloads the full converted source without closing or storing an editor copy', async () => {
  const markdown = '# 회의록\n\n| 값 |\n| --- |\n| 00123 |\n';
  const h = render(false, null, { ready: { content: markdown, warnings: ['그림을 확인하세요.'] }, file: { name: 'CON.hwpx' } });
  const action = findTextAction(h.root, '마크다운 (.md) 받기');
  assert.ok(action);
  assert.equal(action.props['aria-describedby'], 'hwp-import-download-help warning-id');
  assert.equal(h.blobs.length, 0);
  action.props.onClick(); action.props.onClick();
  assert.equal(h.blobs.length, 1, 'same rendered result keeps one bounded Blob URL');
  assert.equal(await h.blobs[0].text(), markdown);
  assert.deepEqual(h.downloads, [{href:'blob:test-1',name:'_CON.md'},{href:'blob:test-1',name:'_CON.md'}]);
  assert.equal(h.releasedElements(), 2);
  assert.equal(h.saves(), 0);
  assert.equal(h.counts().closed, 0);
  assert.deepEqual(h.revoked, []);
  h.cleanup();
  assert.deepEqual(h.revoked, ['blob:test-1']);
});

test('a failed HWP download keeps the imported text and editing available', () => {
  const h = render(false, null, { ready: { content: '복구 원문', warnings: [] }, file: { name: '회의록.hwp' }, failDownload: true });
  findTextAction(h.root, '마크다운 (.md) 받기').props.onClick();
  assert.ok(h.stateWrites.some(value => typeof value === 'string' && value.includes('변환 결과는 그대로')));
  assert.equal(h.downloads.length, 0);
  assert.equal(h.releasedElements(), 1);
  assert.equal(h.saves(), 0);
  assert.ok(findTextAction(h.root, '편집할 문서 열기'));
});

test('HWP result preview is collapsed, bounded, and does not shorten the real download', async () => {
  const content = 'A'.repeat(1999) + '😀' + '\nEND';
  const h = render(false, null, { ready: { content, warnings: [] }, file: { name: 'test.hwpx' } });
  function find(node, predicate) {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) return node.map(n => find(n, predicate)).find(Boolean);
    if (predicate(node)) return node;
    return find(node.props?.children, predicate);
  }
  const details = find(h.root, n => n.type === 'details');
  assert.ok(details);
  assert.equal(details.props.open, undefined);
  const pre = find(details, n => n.type === 'pre');
  assert.equal(pre.props.children, 'A'.repeat(1999));
  assert.equal(pre.props.tabIndex, 0);
  assert.equal(h.saves(), 0);
  findTextAction(h.root, '마크다운 (.md) 받기').props.onClick();
  assert.equal(await h.blobs[0].text(), content);
  assert.equal(h.saves(), 0);
});
