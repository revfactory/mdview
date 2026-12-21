import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { marked } from 'marked';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/json-to-markdown.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { jsonToMarkdown, JSON_TABLE_MAX_BYTES } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

test('creates first-seen columns, fills only missing values with blank and preserves number tokens', () => {
  const { markdown, rows, columns } = jsonToMarkdown('\uFEFF[{"b":9007199254740993,"1":"00123","a":false}, {"a":null,"2":1e+400,"b":-0}, {"a":""}]');
  assert.equal(rows,3);
  assert.equal(columns,4);
  assert.equal(markdown,'| b | 1 | a | 2 |\n| --- | --- | --- | --- |\n| 9007199254740993 | 00123 | false |  |\n| -0 |  | null | 1e+400 |\n|  |  |  |  |\n');
});

test('escapes inline table structure, formatting, links and HTML without dropping cell text', () => {
  const data = [{ 'A|B': '**한글** <i> ![x](https://example.test) www.example.test x@example.test | &#124; \\', nested: { n: 1, a: [true, null, '<br>'] } }];
  const { markdown } = jsonToMarkdown(JSON.stringify(data));
  const html = marked.parse(markdown, { gfm: true });
  assert.match(html,/<table>/);
  assert.equal([...html.matchAll(/<td>/g)].length,2);
  assert.doesNotMatch(html,/<(?:a|i|img|strong|br)\b/);
  const rendered = html.replace(/&#(\d+);|&(amp|lt|gt|quot);/g,(_,d,name)=>d ? String.fromCodePoint(Number(d)) : {amp:'&',lt:'<',gt:'>',quot:'"'}[name]);
  assert.ok(rendered.includes(data[0]['A|B']));
  assert.ok(rendered.includes(JSON.stringify(data[0].nested)));
});

test('nested objects preserve number spellings and own field names even when prototype-like', () => {
  const r = jsonToMarkdown('[{"__proto__":{"toString":[1.100,-12345678901234567890]},"constructor":true}]');
  assert.equal(r.columns,2);
  assert.match(r.markdown,/1\.100,-12345678901234567890/);
  assert.match(r.markdown,/constructor/);
  assert.equal(Object.prototype.toString.call({}),'[object Object]');
});

test('control characters are displayed as JSON text and never emit line or table delimiters', () => {
  const r = jsonToMarkdown('[{"a":"a\\n\\t\\u0000\\uD800가","b":"   ","c":"😀"}]');
  assert.equal(r.markdown.trimEnd().split('\n').length,3);
  assert.match(r.markdown,/&#92;n&#92;t&#92;u0000&#92;ud800/);
  assert.match(r.markdown,/&#32;&#32;&#32;/);
  assert.match(r.markdown,/😀/);
});

test('invalid, empty, duplicate, too deep, unsupported shape and resource limits fail explicitly', () => {
  const err = (s,code) => assert.throws(()=>jsonToMarkdown(s),{code});
  for(const s of ['[{"a":01}]','[{"a":1.}]','[{"a":1e+}]','[{"a":1},]','[{"a":"\\q"}]','[{"a":null}]x','[{"a":NaN}]','[{"a":true,}]']) err(s,'syntax');
  for(const s of ['{}','[]','[{}]','[{"a":1},42]','[[]]']) err(s,'shape');
  err('   ','empty');
  err('[{"a":1,"\\u0061":2}]','duplicate');
  err('[{"b":{"a":1,"a":2}}]','duplicate');
  err('[{"a":'+'['.repeat(33)+'0'+']'.repeat(33)+'}]','depth');
  err('가'.repeat(JSON_TABLE_MAX_BYTES/3+1),'size');
  err(JSON.stringify(Array.from({length:501},()=>({a:1}))),'rows');
  err(JSON.stringify([Object.fromEntries(Array.from({length:51},(_,i)=>['a'+i,1]))]),'columns');
  err(JSON.stringify([{x:'<'.repeat(210000)}]),'size');
});
