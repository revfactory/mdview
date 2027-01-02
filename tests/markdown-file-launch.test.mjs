import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

function load(name, require = () => ({})) {
  const source = readFileSync(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
  } }).outputText;
  const exports = {};
  new Function('exports', 'require', js)(exports, require);
  return exports;
}
const {readLaunchedMarkdown, subscribeMarkdownFileLaunch} = load('markdown-file-launch', () => load('markdown-batch-import'));
const next = () => new Promise(resolve => setImmediate(resolve));
function file(name, text = 'body') {
  const value = new File([text], name);
  value.arrayBuffer = () => assert.fail('Importer owns the byte read');
  return {kind:'file', getFile:async () => value};
}

test('reads only Markdown snapshots with the existing batch limits; rejects invalid selections atomically', async () => {
  assert.deepEqual((await readLaunchedMarkdown([file('회의.MD')])).map(f=>f.name), ['회의.MD']);
  assert.deepEqual((await readLaunchedMarkdown([file('a.md'),file('b.markdown')])).map(f=>f.name), ['a.md','b.markdown']);
  await assert.rejects(readLaunchedMarkdown([file('a.txt')]), /\.md/);
  await assert.rejects(readLaunchedMarkdown([file('a.md','')]), /내용이 없는/);
  await assert.rejects(readLaunchedMarkdown([file('a.md'),file('b.pdf')]), /\.md/);
  await assert.rejects(readLaunchedMarkdown([file('a.md'),file('b.md','x'.repeat(1024*1024+1))]), /1 MB/);
  await assert.rejects(readLaunchedMarkdown([file('a.md','x'.repeat(8*1024*1024+1))]), /8 MB/);
  await assert.rejects(readLaunchedMarkdown([{kind:'directory',getFile:async()=>assert.fail()}]), /폴더/);
  await assert.rejects(readLaunchedMarkdown(Array.from({length:51},()=>({kind:'file',getFile:async()=>assert.fail()}))), /50/);
});
test('ignores ordinary launch, refuses overlap and abandonment, never replaces an open dialog', async () => {
  let consumer, release;
  const opened=[], errors=[];
  let busy=false;
  const stop=subscribeMarkdownFileLaunch({launchQueue:{setConsumer(fn){consumer=fn;}}},{
    busy:()=>busy,open:files=>{opened.push(files.map(f=>f.name));busy=true;},error:e=>errors.push(e),
  });
  consumer({}); consumer({files:[]}); await next();
  assert.deepEqual(opened,[]);
  consumer({files:[{kind:'file',getFile:()=>new Promise(r=>{release=r;})}]});
  consumer({files:[file('overlap.md')]});
  release(new File(['body'],'first.md'));
  await next();
  consumer({files:[file('blocked.md')]});await next();
  assert.deepEqual(opened,[['first.md']]);assert.equal(errors.length,2);
  busy=false;
  consumer({files:[{kind:'file',getFile:()=>new Promise(r=>{release=r;})}]});
  stop();release(new File(['body'],'abandoned.md'));
  await next();
  assert.deepEqual(opened,[['first.md']]);
});

test('missing launch files can be picked directly without dismissing the notice on cancel', () => {
  const page=readFileSync(new URL('../src/app/(ko)/page.tsx', import.meta.url), 'utf8');
  const notice=page.slice(page.indexOf('{fileLaunchNotice &&'), page.indexOf('안내 닫기</button>'));
  assert.match(notice, /if \(launchBusy.current \|\| !picker\) return;[\s\S]*?manualLaunchPickerOpen.current = true;\s+picker\.click\(\);/);
  assert.match(notice, /<input ref=\{bindFileLaunchPicker\} type="file"/);
  assert.match(page, /const cancel = \(\) => \{ manualLaunchPickerOpen\.current = false; \};\s+picker\.addEventListener\('cancel', cancel\);/);
  assert.match(page, /busy: \(\) => launchBusy\.current \|\| manualLaunchPickerOpen\.current/);
  assert.match(notice, /if \(!initialFile \|\| launchBusy.current\) return;[\s\S]*?dismissFileLaunchNotice\(\);[\s\S]*?setMdImport\(\{ source: 'direct', batch: false, initialFile \}\);/);
  assert.doesNotMatch(notice, /handleStart\('import-markdown'/);
});
