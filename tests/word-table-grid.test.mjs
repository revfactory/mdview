import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
const source = readFileSync(new URL('../src/lib/word-table-grid.ts', import.meta.url), 'utf8');
const code = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { resolveWordGrid: grid } = await import('data:text/javascript;base64,' + Buffer.from(code).toString('base64'));
const c = (text, columns=1, vertical='none') => ({text, columns, vertical});

test('real start cells retain their positions and logical spans', () => {
  assert.deepEqual(grid([[c('A',2,'restart'),c('B')],[c('',2,'continue'),c('C')],[c('D'),c('E'),c('F')]],3), {
    columns:3, rows:[
      [{text:'A',col:0,columns:2,rows:2},{text:'B',col:2,columns:1,rows:1}],
      [{text:'C',col:2,columns:1,rows:1}],
      [{text:'D',col:0,columns:1,rows:1},{text:'E',col:1,columns:1,rows:1},{text:'F',col:2,columns:1,rows:1}],
    ],
  });
  assert.equal(grid([[c('한 셀')]]).rows[0][0].text,'한 셀');
});

test('unmatched, shifted, nonempty, ragged and entirely covered rows fail rather than dropping data', () => {
  for(const candidate of [
    [[c('',1,'continue')]],
    [[c('single',1,'restart')]],
    [[c('A',2,'restart'),c('B')],[c('should not disappear',2,'continue'),c('C')]],
    [[c('A',1,'restart'),c('B',2)],[c('',2,'continue'),c('C')]],
    [[c('A',2)],[c('B')]], [[c('A',41)]],
    [[c('A',1,'restart')],[c('',1,'continue')]],
    Array(220).fill([c('A',40)]),
  ]) assert.equal(grid(candidate),undefined);
  assert.equal(grid([[c('A',2)]],3),undefined);
});
