import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { marked } from 'marked';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/json-to-markdown.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { jsonToMarkdown, findJsonRecordArrays, inspectJsonObject, JSON_TABLE_MAX_BYTES } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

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

test('discovers only record arrays under object keys and never guesses which to convert', () => {
  const input = '{"data":{"items":[{"code":"00123","id":9007199254740993}]},"extra":[{"name":"omit"}],"mixed":[{"x":1},0],"primitives":[1,2],"none":[{}]}';
  assert.throws(() => jsonToMarkdown(input), { code: 'shape' });
  const choices = findJsonRecordArrays(input);
  assert.deepEqual(choices, [
    { path: ['data','items'], label: '$["data"]["items"]', rows: 1 },
    { path: ['extra'], label: '$["extra"]', rows: 1 },
  ]);
  assert.equal(jsonToMarkdown(input, choices[0].path).markdown, '| code | id |\n| --- | --- |\n| 00123 | 9007199254740993 |\n');
  assert.match(jsonToMarkdown(input, choices[1].path).markdown, /omit/);
  assert.throws(() => jsonToMarkdown(input, ['items']), { code: 'shape' });
});

test('keeps exact field identity and does not walk into array elements', () => {
  const input = '{"a.b":{"__proto__":[{"x":-0}]},"a":{"b":[{"x":2}]},"legacy":[{"nested":[{"x":3}]}]}';
  const choices = findJsonRecordArrays(input);
  assert.deepEqual(choices.map(choice => choice.path), [['a.b','__proto__'],['a','b'],['legacy']]);
  assert.match(jsonToMarkdown(input, choices[0].path).markdown, /-0/);
  assert.match(jsonToMarkdown(input, choices[1].path).markdown, /2/);
});

test('requires valid JSON throughout and enforces discovery and selected-array bounds', () => {
  assert.throws(() => findJsonRecordArrays('{"good":[{"x":1}],"bad":{"x":2,"x":3}}'), { code: 'duplicate' });
  const big = JSON.stringify({ data: Array.from({length: 501}, () => ({x: 1})) });
  assert.equal(findJsonRecordArrays(big)[0].rows, 501);
  assert.throws(() => jsonToMarkdown(big, ['data']), { code: 'rows' });
  assert.throws(() => findJsonRecordArrays(JSON.stringify(Object.fromEntries(Array.from({length: 51}, (_, i) => ['key' + i, [{a:i}]])))), { code: 'choices' });
  assert.deepEqual(findJsonRecordArrays('[{"a":1}]'), []);
});

test('preview is a bounded literal table and does not alter the full Markdown', () => {
  const long = '😀'.repeat(161) + '<img>';
  const first = { 'A|B': long, B: 'https://example.test', C: '<img src="x">', D: null, E: 'a\nb', F: '00123', G: 0, H: '  ', I: 'ninth column' };
  const result = jsonToMarkdown(JSON.stringify([first, ...Array.from({length:8}, (_, i) => ({'A|B': 'record-' + i}))]));
  assert.equal(result.preview.headers.length,8);
  assert.equal(result.preview.rows.length,8);
  assert.deepEqual(result.preview.rows[0], ['😀'.repeat(160) + '…','https://example.test','<img src="x">','null','"a\\nb"','00123','0','  ']);
  assert.equal(result.preview.clippedCells,true);
  assert.equal(result.preview.rows[1][1],'');
  assert.equal(result.columns,9);
  assert.equal(result.rows,9);
  assert.match(result.markdown, /ninth column/);
  assert.match(result.markdown, /record-7/);
  assert.ok(result.markdown.includes('😀'.repeat(161)));
  assert.doesNotMatch(result.markdown,/…/);
});

test('discovers oversized siblings without blocking an explicitly selected 500-row array', () => {
  const at = Array.from({length:500}, (_, i) => ({ code: i ? 'x' : '00123', status: '검토' }));
  const input = JSON.stringify({history:[...at, {code:'over'}],data:{items:at}});
  const choices = findJsonRecordArrays(input);
  assert.deepEqual(choices.map(choice => choice.rows), [501, 500]);
  assert.throws(() => jsonToMarkdown(input, choices[0].path), { code: 'rows' });
  const result = jsonToMarkdown(input, choices[1].path);
  assert.equal(result.rows,500);
  assert.match(result.markdown,/00123 \| 검토/);
  assert.doesNotMatch(result.markdown,/over/);
});

test('large arrays require a range and preserve exact record positions and number spelling', () => {
  const data = '[' + Array.from({length: 507}, (_, i) =>
    i === 502 ? '{"id":"00123","score":9007199254740999}' : '{"id":"id-' + (i + 1) + '"}').join(',') + ']';
  assert.throws(() => jsonToMarkdown(data), {code:'rows', recordCount:507});
  const two = jsonToMarkdown(data, [], {first:502,last:503});
  assert.equal(two.rows, 2);
  assert.match(two.markdown, /id-502/);
  assert.match(two.markdown, /00123 \| 9007199254740999/);
  assert.doesNotMatch(two.markdown, /id-50[014]/);
  const wrapped = jsonToMarkdown('{"data":' + data + '}', ['data'], {first:507,last:507});
  assert.equal(wrapped.rows, 1);
  assert.equal(wrapped.markdown, '| id |\n| --- |\n| id-507 |\n');
  for(const [first,last] of [[0,500],[1,501],[505,504],[500,508],[1.2,2],[1,Infinity]]) {
    assert.throws(() => jsonToMarkdown(data, [], {first,last}), {code:'rows', recordCount:507});
  }
});

test('explicit range does not bypass whole-input syntax, shape, duplicate or byte limits', () => {
  const range = {first:1,last:1};
  assert.throws(() => jsonToMarkdown('[{"id":1},null]', [], range), {code:'shape'});
  assert.throws(() => jsonToMarkdown('[{"id":1},{"id":2,"id":3}]', [], range), {code:'duplicate'});
  assert.throws(() => jsonToMarkdown('[{"id":1},]', [], range), {code:'syntax'});
  assert.throws(() => jsonToMarkdown('[{"id":1},{"long":"'+'x'.repeat(262144)+'"}]', [], range), {code:'size'});
});

test('JSON Lines consumes LF or CRLF with blank lines, preserving exact tokens and text', () => {
  const raw = '\uFEFF{"코드":"00123","id":9007199254740999}\r\n\t \r\n{"코드":"00200","id":1.10e+8,"note":"A\\nB"}\n';
  const r = jsonToMarkdown(raw, [], undefined, 'jsonl');
  assert.equal(r.rows, 2);
  assert.equal(r.columns, 3);
  assert.equal(r.markdown, '| 코드 | id | note |\n| --- | --- | --- |\n| 00123 | 9007199254740999 |  |\n| 00200 | 1.10e+8 | "A&#92;nB" |\n');
  assert.throws(() => jsonToMarkdown(raw), { code: 'syntax' });
  assert.equal(jsonToMarkdown('{"only":1}', [], undefined, 'jsonl').rows, 1);
});

test('JSON Lines reports physical source line on bad records, including outside a selected range', () => {
  for (const [invalid, code] of [['[{}]', 'shape'], ['{"a":01}', 'syntax'], ['{"a":1,"a":2}', 'duplicate'], ['{"n":'+ '['.repeat(34)+'0'+']'.repeat(34)+'}', 'depth']]) {
    assert.throws(() => jsonToMarkdown('{"n":1}\n\n'+invalid, [], {first:1,last:1}, 'jsonl'), { code, lineNumber: 3 });
  }
  assert.throws(() => jsonToMarkdown('한'.repeat(JSON_TABLE_MAX_BYTES), [], undefined, 'jsonl'), { code: 'size' });
});

test('JSON Lines range counts only nonblank records and enforces the existing row and column bounds', () => {
  const raw = Array.from({length: 503}, (_, i) => '{"n":'+(i+1)+'}').join('\n\n');
  assert.throws(() => jsonToMarkdown(raw, [], undefined, 'jsonl'), { code: 'rows', recordCount: 503 });
  assert.throws(() => jsonToMarkdown(raw, [], {first:1,last:501}, 'jsonl'), { code: 'rows', recordCount: 503 });
  const r = jsonToMarkdown(raw, [], {first:502,last:503}, 'jsonl');
  assert.equal(r.markdown, '| n |\n| --- |\n| 502 |\n| 503 |\n');
  const tooMany = Object.fromEntries(Array.from({length: 51}, (_, i) => ['key'+i,i]));
  assert.throws(() => jsonToMarkdown(JSON.stringify(tooMany), [], undefined, 'jsonl'), {code:'columns'});
});

test('a standalone object converts directly without adding array brackets or changing nested values', () => {
  const r = inspectJsonObject('\uFEFF{\n"코드":"00123","id":9007199254740999,"nested":{"score":1.10,"tags":["ok"]}\n}');
  assert.equal(r.kind, 'table');
  assert.equal(r.table.rows, 1);
  assert.equal(r.table.columns, 3);
  assert.deepEqual(r.table.preview.rows[0], ['00123', '9007199254740999', '{"score":1.10,"tags":["ok"]}']);
  assert.match(r.table.markdown, /00123 \| 9007199254740999/);
});

test('object inspection still requires an explicit choice for wrapped record arrays and rejects empty or invalid objects', () => {
  const raw = '{"meta":"keep out","records":[{"id":"00123"}],"other":[{"id":"omit"}]}';
  const r = inspectJsonObject(raw);
  assert.equal(r.kind, 'choices');
  assert.deepEqual(r.choices.map(item => item.path), [['records'], ['other']]);
  assert.doesNotMatch(jsonToMarkdown(raw, r.choices[0].path).markdown, /keep out|omit/);
  assert.throws(() => inspectJsonObject('{}'), {code:'shape'});
  assert.throws(() => inspectJsonObject('{"id":1,"id":2}'), {code:'duplicate'});
  assert.throws(() => inspectJsonObject(JSON.stringify(Object.fromEntries(Array.from({length:51},(_,i)=>['f'+i,i])))), {code:'columns'});
});
