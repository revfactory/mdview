import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { test } from 'node:test';
import React, { act } from 'react';
import domino from '@mixmark-io/domino';
import ts from 'typescript';
const require = createRequire(import.meta.url);
const js = ts.transpileModule(readFileSync(new URL('../src/components/features/import-export/hwp-import.tsx', import.meta.url), 'utf8'), { compilerOptions: {module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022, jsx:ts.JsxEmit.ReactJSX, esModuleInterop:true} }).outputText;
const dropContext = {exports:{}};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../src/lib/local-file-drop.ts', import.meta.url), 'utf8'), { compilerOptions: {module:ts.ModuleKind.CommonJS} }).outputText, dropContext);
const batchContext = {exports:{}};
vm.runInNewContext(ts.transpileModule(readFileSync(new URL('../src/lib/hwp-batch.ts', import.meta.url), 'utf8'), { compilerOptions: {module:ts.ModuleKind.CommonJS} }).outputText, batchContext);
async function mounted(run, options = {}) {
  const window = domino.createWindow('<html><body><div id="root"></div></body></html>');
  const previous = new Map(['window','document','IS_REACT_ACT_ENVIRONMENT'].map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]));
  for(const [k,v] of Object.entries({window,document:window.document,IS_REACT_ACT_ENVIRONMENT:true})) Object.defineProperty(globalThis,k,{configurable:true,value:v});
  let error = null, busy = false, picks = 0, open = true;
  const reads = [], commits = [];
  let finish;
  const context = {exports:{},require: name => {
    if(name==='@/components/ui/modal') return {Modal: ({children, open: shown, onClose})=>shown && React.createElement('div',{role:'dialog'}, React.createElement('button',{onClick:onClose,'aria-label':'qa close'}),children)};
    if(name==='@/components/ui/button') return {Button: ({children,...props})=>React.createElement('button',props,children)};
    if(name==='@/lib/local-file-drop') return dropContext.exports;
    if(name==='@/lib/hwp-batch') return batchContext.exports;
    if(name==='@/hooks/use-hwp') return {useHwpImport:()=>({error,isImporting:busy,reset(){},importFile:file=>{reads.push(file); return new Promise(resolve=>{finish=resolve;});}})};
    return require(name);
  }};
  vm.runInNewContext(js,context);
  const {createRoot}=require('react-dom/client');
  const container=window.document.getElementById('root'),root=createRoot(container);
  const render = async () => {
    await act(async()=>root.render(React.createElement(context.exports.HwpImport,{open,initialFile:options.initialFile,autoReadInitialFile:options.autoReadInitialFile,onClose(){open=false;},onImportComplete(...args){commits.push(args);}})));
    const input=container.querySelector('input');
    // Native file choosers and Tab focus movement are not implemented by Domino.
    if(input) Object.defineProperty(input,'click',{configurable:true,value:()=>picks++});
  };
  try {
    await render();
    await run({
      container,reads,commits,render,finish:async content=>{await act(async()=>finish({content,warnings:[]}));},
      click:async(selector,times=1)=>{const el=typeof selector==='string'?container.querySelector(selector):selector;
        assert.ok(el); await act(async()=>{for(let i=0;i<times;i++)el.dispatchEvent(new window.Event('click',{bubbles:true,cancelable:true}));});},
      picks:()=>picks,error:v=>{error=v;},busy:v=>{busy=v;},key:async(key,props={})=>{
      const event=new window.Event('keydown',{bubbles:true,cancelable:true});
      for(const [k,v] of Object.entries({key,...props})) Object.defineProperty(event,k,{value:v});
      await act(async()=>container.querySelector('[role="button"]').dispatchEvent(event));
      return event.defaultPrevented;
    }});
  } finally {
    await act(async()=>root.unmount());
    for(const [k,d] of previous) {if(d) Object.defineProperty(globalThis,k,d);else delete globalThis[k];}
  }
}
test('mounted HWP picker handles real React keyboard events and keeps ignored keys native',async()=>{
  await mounted(async h=>{
    const picker=h.container.querySelector('[role="button"]');
    assert.equal(picker.getAttribute('tabindex'),'0');
    assert.equal(picker.getAttribute('aria-label'),'HWP/HWPX 파일 선택');
    for(const key of ['Enter',' ']) assert.equal(await h.key(key),true);
    assert.equal(h.picks(),2);
    for(const [key,props] of [['Tab',{}],['Escape',{}],['Enter',{repeat:true}],['Enter',{isComposing:true}],['Enter',{keyCode:229}]]) assert.equal(await h.key(key,props),false);
    assert.equal(h.picks(),2);
  });
});
test('mounted HWP picker remains operable after error and disappears while processing',async()=>{
  await mounted(async h=>{
    h.error('합성 오류');await h.render();
    assert.match(h.container.textContent,/합성 오류/);
    assert.equal(await h.key('Enter'),true);assert.equal(h.picks(),1);
    h.busy(true);await h.render();
    assert.ok(!h.container.querySelector('[role="button"]'));
    h.busy(false);h.error(null);await h.render();
    assert.equal(await h.key(' '),true);assert.equal(h.picks(),2);
  });
});


test('a homepage HWP handoff preselects without reading or saving; explicit actions read and commit once',async()=>{
  const initialFile=new File(['synthetic'],'보고.hwpx');
  await mounted(async h=>{
    assert.match(h.container.textContent,/가져올 파일: 보고\.hwpx/);
    assert.ok(!h.container.querySelector('input'));
    assert.deepEqual(h.reads,[]);
    assert.deepEqual(h.commits,[]);
    await h.click('[data-modal-initial-focus]',2);
    assert.deepEqual(h.reads,[initialFile]);
    await h.finish('합성 원문 00123');
    assert.deepEqual(h.commits,[]);
    const save=Array.from(h.container.querySelectorAll('button')).find(node=>node.textContent.includes('문서 열기'));
    await h.click(save,2);
    assert.deepEqual(h.commits,[['합성 원문 00123','보고']]);
  },{initialFile});
});

test('closing before reading or during a homepage HWP read does not save or leave a stale result',async()=>{
  const initialFile=new File(['synthetic'],'보고.hwp');
  await mounted(async h=>{
    await h.click('[aria-label="qa close"]');
    await h.render();
    assert.ok(!h.container.querySelector('[role="dialog"]'));
    assert.deepEqual(h.reads,[]);
    assert.deepEqual(h.commits,[]);
  },{initialFile});
  await mounted(async h=>{
    await h.click('[data-modal-initial-focus]');
    await h.click('[aria-label="qa close"]');
    await h.render();
    await h.finish('오래된 결과');
    assert.ok(!h.container.querySelector('[role="dialog"]'));
    assert.deepEqual(h.reads,[initialFile]);
    assert.deepEqual(h.commits,[]);
  },{initialFile});
});


test('native Hancom selection reads once and waits for an explicit save',async()=>{
  const initialFile=new File(['synthetic'],'선택.hwpx');
  await mounted(async h=>{
    assert.deepEqual(h.reads,[initialFile]);
    await h.render();
    assert.deepEqual(h.reads,[initialFile]);
    assert.deepEqual(h.commits,[]);
    assert.doesNotMatch(h.container.textContent,/파일 읽기취소/);
    await h.finish('합성 원문 00123');
    assert.deepEqual(h.commits,[]);
    const save=Array.from(h.container.querySelectorAll('button')).find(node=>node.textContent.includes('문서 열기'));
    await h.click(save,2);
    assert.deepEqual(h.commits,[['합성 원문 00123','선택']]);
  },{initialFile,autoReadInitialFile:true});
});

test('canceling an automatic native Hancom read ignores its late result',async()=>{
  const initialFile=new File(['synthetic'],'취소.hwp');
  await mounted(async h=>{
    assert.deepEqual(h.reads,[initialFile]);
    await h.click('[aria-label="qa close"]');
    await h.render();
    await h.finish('오래된 결과');
    assert.ok(!h.container.querySelector('[role="dialog"]'));
    assert.deepEqual(h.commits,[]);
  },{initialFile,autoReadInitialFile:true});
});
