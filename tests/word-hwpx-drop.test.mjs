import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import React, { act } from 'react';
import domino from '@mixmark-io/domino';
import ts from 'typescript';

const require = createRequire(import.meta.url);
function load(path, mocks={}) {
  const code=ts.transpileModule(readFileSync(new URL(path, import.meta.url), 'utf8'), {
    compilerOptions: { target:ts.ScriptTarget.ES2022, module:ts.ModuleKind.CommonJS, jsx:ts.JsxEmit.ReactJSX },
  }).outputText;
  const exports={};
  new Function('exports', 'require', code)(exports, id=>mocks[id]??require(id));
  return exports;
}

test('Word to HWPX drop waits for conversion and invalid or damaged input preserves the prior download', async () => {
  const win=domino.createWindow('<div id="root"></div>');
  const globals={ window:win, document:win.document, IS_REACT_ACT_ENVIRONMENT:true };
  const previous=Object.keys(globals).map(k=>[k,Object.getOwnPropertyDescriptor(globalThis,k)]);
  for(const [k,value] of Object.entries(globals))Object.defineProperty(globalThis,k,{configurable:true,value});
  const target=win.document.getElementById('root');
  const root=require('react-dom/client').createRoot(target);
  const input=load('../src/lib/word-to-hwpx-input.ts',{
    './docx-package':load('../src/lib/docx-package.ts'),'./docx-input':load('../src/lib/docx-input.ts'),
  });
  const calls=[];
  const { WordHwpxConverter }=load('../src/app/(ko)/tools/docx-to-hwpx/converter.tsx',{
    '@/lib/analytics':{analytics:{docxHwpxReady(){}}},
    '@/lib/local-file-drop':load('../src/lib/local-file-drop.ts'),
    '@/lib/word-to-hwpx-input':input,
    '@/lib/word-to-hwpx':{async convertWordToHwpx(file){
      calls.push(file.name);
      if(file.name==='broken.docx')throw new Error('DOCX_INVALID');
      return {kind:'hwpx',bytes:new Uint8Array([1,3,5]),hasFormattingLimits:false};
    }},
  });
  const file=(name,size=30)=>({name,size});
  const drop=async (files,items=[],types=['Files'])=>{
    const e=new win.Event('drop',{bubbles:true,cancelable:true});
    Object.defineProperty(e,'dataTransfer',{value:{files,items,types}});
    await act(async()=>target.querySelector('[data-word-hwpx-drop]').dispatchEvent(e));
    return e.defaultPrevented;
  };
  const submit=async()=>act(async()=>target.querySelector('form').dispatchEvent(new win.Event('submit',{bubbles:true,cancelable:true})));
  try {
    await act(async()=>root.render(React.createElement(WordHwpxConverter,{locale:'en'})));
    assert.match(target.querySelector('#word-hwpx-file').getAttribute('aria-describedby'),/word-hwpx-drop-help/);
    assert.equal(await drop([],[],['text/plain']),false);
    assert.equal(await drop([file('original.docx')]),true);
    assert.ok(!target.querySelector('a[download]'));
    assert.deepEqual(calls,[]);
    await submit();
    const old=target.querySelector('a[download]').getAttribute('href');
    assert.equal(target.querySelector('a[download]').getAttribute('download'),'original.hwpx');
    await drop([file('a.docx'),file('b.docx')]);
    assert.match(target.querySelector('[role=alert]').textContent,/not a folder or multiple/);
    await drop([file('folder.docx')],[{kind:'file',webkitGetAsEntry:()=>({isDirectory:true})}]);
    assert.match(target.querySelector('[role=alert]').textContent,/not a folder/);
    await drop([file('old.doc')]);
    assert.match(target.querySelector('[role=alert]').textContent,/Older \.doc files/);
    assert.equal(target.querySelector('bdi').textContent,'original.docx');
    await drop([file('broken.docx')]);
    assert.match(target.textContent,/Previous conversion result/);
    await submit();
    assert.match(target.querySelector('[role=alert]').textContent,/Could not read or convert/);
    assert.equal(target.querySelector('a[download]').getAttribute('href'),old);
    assert.deepEqual(new Uint8Array(await (await fetch(old)).arrayBuffer()),new Uint8Array([1,3,5]));
    assert.deepEqual(calls,['original.docx','broken.docx']);
  }finally{
    await act(async()=>root.unmount());
    for(const [k,value] of previous)if(value)Object.defineProperty(globalThis,k,value);else delete globalThis[k];
  }
});
