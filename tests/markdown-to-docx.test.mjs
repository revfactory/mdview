import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import JSZip from 'jszip';
import ts from 'typescript';
import vm from 'node:vm';

function load(name, rewrite = source => source) {
  const source = rewrite(readFileSync(new URL(`../src/lib/${name}.ts`, import.meta.url), 'utf8'));
  const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return `data:text/javascript;base64,${Buffer.from(js).toString('base64')}`;
}
const inputUrl = load('docx-input');
const { checkDocxInput, DOCX_MAX_INPUT, docxFilename, docxMarkdownFence } = await import(inputUrl);
const { markdownToDocx } = await import(load('markdown-to-docx', source => source
  .replace("'./docx-input'", JSON.stringify(inputUrl))
  .replace("'./hwp-docx-table-grid'", JSON.stringify(load('hwp-docx-table-grid')))
  .replace("'jszip'", JSON.stringify(import.meta.resolve('jszip')))
  .replace("'marked'", JSON.stringify(import.meta.resolve('marked')))));

test('creates editable Korean headings, styled runs, lists and tables in a valid DOCX package', async () => {
  const { bytes, hasFallback } = await markdownToDocx([
    '# 출시 검토', '', '문자 &amp; &lt; A 😀 **우선순위** *담당자*', '',
    '7. 첫째', '   - [x] 하위 항목', '8. 둘째', '', '다른 목록', '', '9. 셋째', '',
    '| 지표 | 담당 |', '| --- | ---: |', '| 신규 사용자 | 운영 |', '',
    '~~~text', '내용\t값', '다음 줄', '~~~', '', '> 인용',
  ].join('\n'));
  assert.equal(hasFallback, false);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const body = await zip.file('word/document.xml').async('string');
  const numbering = await zip.file('word/numbering.xml').async('string');
  const styles = await zip.file('word/styles.xml').async('string');
  const relationships = await zip.file('word/_rels/document.xml.rels').async('string');
  const contentTypes = await zip.file('[Content_Types].xml').async('string');
  assert.match(body, /<w:pStyle w:val="Heading1"\/>.*출시 검토/);
  assert.match(body, /<w:b\/>.*우선순위/);
  assert.match(body, /<w:i\/>.*담당자/);
  assert.match(body, /문자 &amp; &lt; A 😀/);
  assert.match(body, /<w:numPr><w:ilvl w:val="1"\/>.*☑ .*하위 항목/);
  assert.match(body, /<w:tbl>.*<w:tblHeader\/>.*신규 사용자/);
  assert.match(body, /<w:jc w:val="right"\/>/);
  assert.match(body, /내용<\/w:t><w:tab\/>.*값<\/w:t><w:br\/>.*다음 줄/);
  assert.match(body, /<w:pStyle w:val="MDViewQuote"\/>/);
  assert.match(styles, /w:styleId="Heading6".*w:outlineLvl w:val="5"/);
  assert.match(numbering, /<w:startOverride w:val="7"\/>/);
  assert.match(numbering, /<w:startOverride w:val="9"\/>/);
  assert.match(relationships, /Target="numbering.xml"/);
  assert.match(contentTypes, /PartName="\/word\/document.xml"/);
});

test('keeps unsupported markup inert, leaves links and images out of relationships', async () => {
  const { bytes, hasFallback } = await markdownToDocx([
    '[링크](https://example.invalid/path) ![그림](https://example.invalid/a.png)', '',
    '<span>원문</span> &#65; &#x1F600; &#0; \x01', '', '\uD800',
  ].join('\n'));
  assert.equal(hasFallback, true);
  const zip = await JSZip.loadAsync(bytes);
  const body = await zip.file('word/document.xml').async('string');
  assert.match(body, /링크.*\[이미지: 그림\]/);
  assert.match(body, /&lt;span&gt;.*원문.*&lt;\/span&gt;.*A 😀 � �/);
  assert.doesNotMatch(body, /example\.invalid|<span|\x01/);
  assert.equal(Object.keys(zip.files).filter(k => !zip.files[k].dir).length, 6);
  assert.doesNotMatch(await zip.file('word/_rels/document.xml.rels').async('string'), /TargetMode|example\.invalid/);
});

test('limits UTF-8 bytes and complex documents, never silently truncates', async () => {
  assert.doesNotThrow(() => checkDocxInput('x'.repeat(DOCX_MAX_INPUT)));
  assert.throws(() => checkDocxInput('한'.repeat(88_000)), /input-size/);
  await assert.rejects(markdownToDocx('  \n '), /empty/);
  await assert.rejects(markdownToDocx('[note]: https://example.invalid'), /empty/);
  const row = '|' + ' x |'.repeat(25);
  await assert.rejects(markdownToDocx([row, '|' + ' --- |'.repeat(25), row].join('\n')), /table/);
  await assert.rejects(markdownToDocx('### a\n\n'.repeat(9500)), /structure/);
});
test('generates a portable download name without losing Korean', () => {
  assert.equal(docxFilename('회의록'.normalize('NFD') + '.MARKDOWN'), '회의록.docx');
  assert.equal(docxFilename('.md'), 'MDView.docx');
  assert.equal(docxFilename('a/b?.txt'), 'a_b_.docx');
  assert.equal(docxFilename('CON.note.md'), '_CON.note.docx');
  assert.equal(Buffer.byteLength(docxFilename('한'.repeat(200) + '.md')), 185);
});

test('dedicated worker accepts only authentic parent-port conversion requests with supported locales', async () => {
  const workerSource = readFileSync(new URL('../src/workers/markdown-to-docx.worker.ts', import.meta.url), 'utf8');
  const js = ts.transpileModule(workerSource, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
  } }).outputText;
  const responses = [];
  const worker = { postMessage: (...args) => responses.push(args) };
  const modules = { '../lib/docx-input': await import(inputUrl), '../lib/markdown-to-docx': { markdownToDocx } };
  vm.runInNewContext(js, { exports: {}, self: worker, require: name => modules[name] });
  const handler = worker.onmessage;
  const correct = { isTrusted: true, origin: '', source: null, data: { source: '# Heading 한글', locale: 'ko' } };
  for (const change of [{ isTrusted: false }, { origin: 'https://elsewhere.invalid' }, { source: {} }, { data: 1 }, { data: '# Heading' }, { data: { source: 1, locale: 'en' } }, { data: { source: '# Heading', locale: 'ja' } }]) {
    await handler({ ...correct, ...change });
  }
  assert.deepEqual(responses, []);
  await handler(correct);
  await handler({ ...correct, data: { ...correct.data, locale: 'en' } });
  assert.equal(responses.length, 2);
  const documents = [];
  for (const [index, language] of ['ko-KR', 'en-US'].entries()) {
    const [result, options] = responses[index];
    const zip = await JSZip.loadAsync(result.bytes, { checkCRC32: true });
    documents.push(await zip.file('word/document.xml').async('string'));
    assert.match(await zip.file('word/styles.xml').async('string'),
      new RegExp(`<w:lang w:val="${language}" w:eastAsia="ko-KR"/>`));
    assert.equal(options.transfer[0], result.bytes);
  }
  assert.match(documents[0], /Heading 한글/);
  assert.equal(documents[0], documents[1]);
});

test('HWP-only table mode emits one readable anchor and native horizontal and vertical Word spans', async () => {
  const raw = '<table><tr><td rowspan="2" colspan="2">병합 &amp; &lt;원문&gt;<br>다음 줄</td><td>첫째</td></tr><tr><td>둘째</td></tr></table>';
  const { bytes, hasFallback } = await markdownToDocx('본문\n\n'+raw, { hwpTables: true });
  assert.equal(hasFallback, false);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const body = await zip.file('word/document.xml').async('string');
  assert.match(body, /<w:tbl>.*<w:gridSpan w:val="2"\/><w:vMerge w:val="restart"\/>/);
  assert.match(body, /병합 &amp; &lt;원문&gt;.*<w:br\/>.*다음 줄/);
  assert.match(body, /<w:gridSpan w:val="2"\/><w:vMerge w:val="continue"\/>/);
  assert.equal((body.match(/병합/g) ?? []).length, 1);
  assert.doesNotMatch(body, /&lt;table/);
  const plain = await markdownToDocx(raw);
  assert.equal(plain.hasFallback, true, 'generic Markdown export remains unchanged');
  const nested = '<table><tr><td>' + raw + '</td></tr></table>';
  await assert.rejects(markdownToDocx(nested, { hwpTables: true }), /unsupported HWP table/);
});

test('recognizes only a complete explicitly tagged Markdown fence without changing the interior', () => {
  const body = '# Editable heading\r\n\r\n  ` `\r\n\r\n  ';
  assert.equal(docxMarkdownFence('\uFEFF\r\n~~~ MARKDOWN\r\n' + body + '\r\n~~~~\r\n'), body + '\r\n');
  assert.equal(docxMarkdownFence('````md\n# Title\n```text\n00123\n```\n````'), '# Title\n```text\n00123\n```\n');
  for (const text of [
    '\n'.repeat(50_000), '\r\n'.repeat(50_000) + 'ordinary text',
    '```\n# Title\n```', '```js\n# Title\n```', '```md\n# Title',
    '```md\n# Title\n~~~', '```md\n\t\n```', 'Intro\n```md\n# Title\n```',
    '```md\n# Title\n```\nOutro\n```',
    '```md\n' + 'A'.repeat(DOCX_MAX_INPUT) + '\n```',
  ]) assert.equal(docxMarkdownFence(text), undefined);
});

test('a copied Markdown fence can produce structured Word content or stay literal', async () => {
  const input = '```markdown\n# Meeting notes\n\n| Code | Status |\n| --- | --- |\n| 00123 | Ready |\n```';
  const body = async (source) => {
    const { bytes } = await markdownToDocx(source, { proofingLocale: 'en' });
    const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
    return zip.file('word/document.xml').async('string');
  };
  const literal = await body(input);
  assert.match(literal, /<w:pStyle w:val="MDViewCode"\/>/);
  assert.doesNotMatch(literal, /<w:tbl>|Heading1/);
  const formatted = await body(docxMarkdownFence(input));
  assert.match(formatted, /Heading1.*Meeting notes/);
  assert.match(formatted, /<w:tbl>.*00123/);
});

test('the Word browser worker keeps its legacy Korean input and accepts explicit English proofing', async () => {
  const workerSource = readFileSync(new URL('../src/workers/hwp-to-docx.worker.ts', import.meta.url), 'utf8');
  const js = ts.transpileModule(workerSource, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
  } }).outputText;
  const responses = [];
  const worker = { postMessage: data => responses.push(data) };
  const modules = {
    '../lib/docx-input': await import(inputUrl),
    '../lib/hwp-word-input': { HwpWordInputError: class extends Error {}, prepareHwpWordSource: markdown => ({ markdown }) },
    '../lib/hwp-docx-table-grid': { UnsupportedHwpWordTable: class extends Error {} },
    '../lib/markdown-to-docx': { markdownToDocx },
  };
  vm.runInNewContext(js, { exports: {}, self: worker, require: name => modules[name] });
  const envelope = { isTrusted: true, origin: '', source: null };
  for (const data of [null, { source: 'Test', locale: 'ja' }, { source: 1, locale: 'en' }]) await worker.onmessage({ ...envelope, data });
  await worker.onmessage({ ...envelope, isTrusted: false, data: { source: 'Test', locale: 'en' } });
  assert.deepEqual(responses, []);
  await worker.onmessage({ ...envelope, data: '# Text' });
  await worker.onmessage({ ...envelope, data: { source: '# Text', locale: 'en' } });
  for (const [i, locale] of ['ko-KR', 'en-US'].entries()) {
    assert.equal(responses[i].kind, 'ready');
    const zip = await JSZip.loadAsync(responses[i].bytes, { checkCRC32: true });
    assert.match(await zip.file('word/styles.xml').async('string'), new RegExp('w:lang w:val="' + locale + '"'));
  }
});
