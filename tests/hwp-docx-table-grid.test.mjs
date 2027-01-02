import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import ts from 'typescript';
const src = readFileSync(new URL('../src/lib/hwp-docx-table-grid.ts', import.meta.url),'utf8');
const js = ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText;
const { parseHwpWordTable: parse } = await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'));
test('lays out a horizontal span and retains section and cell text order',()=>{
 const raw='<table>\n  <tr>\n    <td colspan="2">할 일</td>\n  </tr>\n  <tr>\n    <td>초안 정리</td>\n    <td>금요일</td>\n  </tr>\n</table>';
 assert.deepEqual(parse(raw),{columns:2,rows:[
   [{cols:2,encodedText:'할 일'}],[{cols:1,encodedText:'초안 정리'},{cols:1,encodedText:'금요일'}],
 ]});
});
test('emits one anchor and one continuation at the same columns for a combined span',()=>{
 const raw='<table><tr><td colspan="2" rowspan="2">병합 &amp; &lt;원문&gt;<br>다음 줄</td><td>첫째</td></tr><tr><td>둘째</td></tr><tr><td>0</td><td></td><td>00123</td></tr></table>';
 assert.deepEqual(parse(raw),{columns:3,rows:[
  [{cols:2,encodedText:'병합 &amp; &lt;원문&gt;\n다음 줄',vertical:'restart'},{cols:1,encodedText:'첫째'}],
  [{cols:2,encodedText:'',vertical:'continue'},{cols:1,encodedText:'둘째'}],
  [{cols:1,encodedText:'0'},{cols:1,encodedText:''},{cols:1,encodedText:'00123'}],
 ]});
});
test('keeps unsupported nested, ragged, overlapping or oversized tables on the recovery path',()=>{
 for(const raw of [
  '<table><tr><td><table><tr><td>중첩</td></tr></table></td></tr></table>',
  '<table><tr><td colspan="2">a</td></tr><tr><td>b</td></tr></table>',
  '<table><tr><td>a</td><td rowspan="2">b</td></tr><tr><td colspan="2">c</td></tr></table>',
  '<table><tr><td rowspan="2">a</td></tr></table>',
  '<table><tr><td colspan="25">a</td></tr></table>',
  '<table><tr><td rowspan="1" rowspan="1">a</td></tr></table>',
  '<table><tr><td class="other">a</td></tr></table>',
  '<table><tr><td>raw < other</td></tr></table>',
  '<table><tr><td>a</td></tr></table>other',
 ]) assert.equal(parse(raw),null,raw);
});
