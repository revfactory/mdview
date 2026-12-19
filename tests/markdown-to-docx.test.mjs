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
const { checkDocxInput, DOCX_MAX_INPUT, docxFilename, docxMarkdownFence, docxBodyWithoutFrontMatter } = await import(inputUrl);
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

test('matched single-line Markdown notes become editable native Word footnotes, including URL-only and one-word notes', async () => {
  const { bytes, hasFallback } = await markdownToDocx([
    'Overview[^assumption] then source[^url]. Also [Reference][guide].', '',
    '[^url]: https://example.invalid/source',
    '[^assumption]: 미확인', '',
    '[guide]: https://example.org/guide',
  ].join('\n'), { nativeFootnotes: true, keepWebLinks: true });
  assert.equal(hasFallback, false);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const body = await zip.file('word/document.xml').async('string');
  const notes = await zip.file('word/footnotes.xml').async('string');
  const rels = await zip.file('word/_rels/document.xml.rels').async('string');
  assert.match(body, /Overview.*<w:footnoteReference w:id="2"\/>.*then source.*<w:footnoteReference w:id="3"\/>/);
  assert.doesNotMatch(body, /\[\^|미확인|invalid/);
  assert.match(notes, /<w:footnote w:id="2">.*?<w:footnoteRef\/>.*?미확인.*?<w:footnote w:id="3">.*?<w:footnoteRef\/>.*?https:\/\/example\.invalid\/source/);
  assert.doesNotMatch(notes, /w:hyperlink/);
  assert.match(notes, /<w:footnote w:type="separator" w:id="0">.*<w:footnote w:type="continuationSeparator" w:id="1">/);
  assert.match(await zip.file('word/settings.xml').async('string'), /<w:footnotePr><w:footnote w:id="0"\/><w:footnote w:id="1"\/>/);
  assert.match(rels, /Type="[^"]+\/settings" Target="settings\.xml"/);
  assert.match(rels, /Type="[^"]+\/footnotes" Target="footnotes\.xml"/);
  const targets = Array.from(rels.matchAll(/\bTarget="([^"]*)"/g), match => match[1]);
  assert.deepEqual(targets.filter(target => target.startsWith('https://')), ['https://example.org/guide']);
  assert.doesNotMatch(rels, /example\.invalid/);
  assert.match(await zip.file('[Content_Types].xml').async('string'), /PartName="\/word\/footnotes.xml" ContentType="[^"]+\.footnotes\+xml"/);
});

test('unsupported, repeated, missing or orphan note syntax stays visible instead of becoming a link or disappearing', async () => {
  const source = [
    'Leading [^repeat] and [^repeat] also [^missing] and [^long]. [^duplicate] and [^here].', '',
    '[^repeat]: repeated text',
    '[^duplicate]: first definition',
    '[^duplicate]: competing definition',
    '[^orphan]: unused URL https://example.invalid/orphan', '',
    '[^long]: first line',
    '    continued text', '',
    '[^here]:', '',
    '~~~md', 'code [^protected]', '[^protected]: never a footnote', '~~~', '',
    'Inline code `[^quote]` and escaped \\[^escaped].', '',
    '[^quote]: unmatched reference in code',
    '[^escaped]: unmatched escaped reference',
  ].join('\n');
  const { bytes, hasFallback } = await markdownToDocx(source, { nativeFootnotes: true, keepWebLinks: true });
  assert.equal(hasFallback, true);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const body = await zip.file('word/document.xml').async('string');
  for (const phrase of ['[^repeat]', '[^missing]', '[^duplicate]', '[^duplicate]: competing definition', 'https://example.invalid/orphan', 'continued text', '[^protected]: never a footnote', 'unmatched escaped reference', '[^here]:']) assert.ok(body.includes(phrase), phrase);
  assert.equal(zip.file('word/footnotes.xml'), null);
  assert.doesNotMatch(await zip.file('word/_rels/document.xml.rels').async('string'), /example\.invalid/);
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

test('converts plain HTML breaks inside Markdown table cells into native Word breaks', async () => {
  const { bytes, hasFallback } = await markdownToDocx([
    '| ID | Status |', '| --- | --- |',
    '| 00042 | 첫 줄<br>**Second<BR />third**<br/>끝 |',
  ].join('\n'), { proofingLocale: 'en' });
  assert.equal(hasFallback, false);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const body = await zip.file('word/document.xml').async('string');
  assert.equal((body.match(/<w:tc>/g) ?? []).length, 4);
  assert.equal((body.match(/<w:br\/>/g) ?? []).length, 3);
  assert.match(body, /00042<\/w:t>.*<w:tc>.*첫 줄<\/w:t>.*<w:br\/>.*<w:b\/>.*Second<\/w:t>.*<w:br\/>.*<w:b\/>.*third<\/w:t>.*<w:br\/>.*끝<\/w:t>/);
  assert.doesNotMatch(body, /&lt;br/i);
});

test('does not parse break-like source in code, entities, arbitrary HTML or prose', async () => {
  const { bytes, hasFallback } = await markdownToDocx([
    'Paragraph <br> still literal.', '',
    '| Status | Code |', '| --- | --- |',
    '| ordinary <br class="literal"> and &lt;br&gt; and \\<br> | `<br>` |',
  ].join('\n'));
  assert.equal(hasFallback, true);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const body = await zip.file('word/document.xml').async('string');
  assert.doesNotMatch(body, /<w:br\/>/);
  assert.equal((body.match(/&lt;br&gt;/g) ?? []).length, 3);
  assert.match(body, /&lt;<\/w:t><\/w:r><w:r><w:t xml:space="preserve">br&gt;/);
  assert.match(body, /&lt;br class="literal"&gt;/);
  assert.doesNotMatch(await zip.file('word/_rels/document.xml.rels').async('string'), /TargetMode/);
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
  for (const change of [{ isTrusted: false }, { origin: 'https://elsewhere.invalid' }, { source: {} }, { data: 1 }, { data: '# Heading' }, { data: { source: 1, locale: 'en' } }, { data: { source: '# Heading', locale: 'ja' } }, { data: { source: '# Heading', locale: 'en', keepWebLinks: 'yes' } }]) {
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

test('opt-in embeds only clickable HTTPS addresses without altering label formatting or default export', async () => {
  const source = [
    '[**공식 문서**](https://EXAMPLE.invalid/guide?x=1&y=2#part)',
    '[같은 주소](https://example.invalid/guide?x=1&y=2#part)',
    '', '| Docs |', '| --- |', '| [참고](https://example.invalid/another) |',
  ].join('\n');
  const off = await markdownToDocx(source);
  const original = await JSZip.loadAsync(off.bytes, { checkCRC32: true });
  assert.doesNotMatch(await original.file('word/_rels/document.xml.rels').async('string'), /TargetMode|\/hyperlink/);
  const on = await markdownToDocx(source, { keepWebLinks: true, proofingLocale: 'en' });
  assert.equal(on.hasFallback, false);
  const zip = await JSZip.loadAsync(on.bytes, { checkCRC32: true });
  const body = await zip.file('word/document.xml').async('string');
  const rels = await zip.file('word/_rels/document.xml.rels').async('string');
  assert.match(body, /xmlns:r="http:\/\/schemas.openxmlformats.org\/officeDocument\/2006\/relationships"/);
  assert.match(body, /<w:hyperlink r:id="rId3"><w:r><w:rPr><w:rStyle w:val="MDViewWebLink"\/><w:b\/><\/w:rPr>.*공식 문서/);
  assert.equal((body.match(/r:id="rId3"/g) ?? []).length, 2);
  assert.match(body, /<w:tc>.*<w:hyperlink r:id="rId4">.*참고/);
  assert.equal((rels.match(/TargetMode="External"/g) ?? []).length, 2);
  assert.match(rels, /Target="https:\/\/example.invalid\/guide\?x=1&amp;y=2#part"/);
  assert.match(rels, /Target="https:\/\/example.invalid\/another"/);
  assert.equal(Object.keys(zip.files).filter(k => !zip.files[k].dir).length, 6);
});

test('even opt-in keeps unsupported addresses and images inert without discarding their visible text', async () => {
  const {bytes,hasFallback}=await markdownToDocx([
    '[relative](notes.md) [local bookmark](#top) [unsecured](http://example.invalid)',
    '[file](file:///tmp/note) [inline action](javascript:alert%281%29)',
    '[credential](https://user:password@example.invalid/) [protocol relative](//example.invalid/)',
    '![image label](https://example.invalid/never-load.png)',
    '[very long](https://example.invalid/' + 'a'.repeat(2048) + ')',
  ].join('\n\n'), { keepWebLinks: true });
  assert.equal(hasFallback,true);
  const zip=await JSZip.loadAsync(bytes,{checkCRC32:true});
  const rels=await zip.file('word/_rels/document.xml.rels').async('string');
  assert.doesNotMatch(rels,/External|\/hyperlink|example.invalid/);
  const body=await zip.file('word/document.xml').async('string');
  assert.doesNotMatch(body,/w:hyperlink|never-load.png|user:password|javascript:/);
  for(const label of ['relative','local bookmark','unsecured','file','inline action','credential','protocol relative','image label','very long'])
    assert.ok(body.includes(label));
});

test('caps distinct external relationships while keeping the extra link labels readable', async () => {
  const source=Array.from({length:258},(_,i)=>`[Link label ${i}](https://example.invalid/${i})`).join('\n\n');
  const result=await markdownToDocx(source,{keepWebLinks:true});
  const zip=await JSZip.loadAsync(result.bytes);
  const rels=await zip.file('word/_rels/document.xml.rels').async('string');
  assert.equal((rels.match(/TargetMode="External"/g)??[]).length,256);
  assert.doesNotMatch(rels,/\/257"/);
  assert.match(await zip.file('word/document.xml').async('string'),/Link label 257/);
  assert.equal(result.hasFallback,true);
});


test('recognizes a bounded leading YAML-style metadata block without changing the source or body', () => {
  const source = '\uFEFF---\r\ntitle: 초안\r\ntags:\r\n- internal\r\n작성자: 사람\r\n---  \r\n\r\n# Body\r\n';
  assert.equal(docxBodyWithoutFrontMatter(source), '\r\n# Body\r\n');
  assert.equal(docxBodyWithoutFrontMatter('---\n# comment\nx: |\n  block text\n...\nbody'), 'body');
  for (const value of [
    '\n---\nkey: value\n---\nbody',
    '---\nnormal paragraph\n---\nbody',
    '---\nNote: prose\nordinary body text\n---\nnext',
    '---\nkey: value\nbody without close',
    '---\nkey: value\n---\n  ',
    '---\n---\nbody',
    '\x60\x60\x60md\n---\nkey: value\n---\nbody\n\x60\x60\x60',
    '---\nkey: ' + 'x'.repeat(9000) + '\n---\nbody',
  ]) assert.equal(docxBodyWithoutFrontMatter(value), undefined, value.slice(0,40));
});

test('Word keeps metadata by default, while the explicitly selected body does not contain it', async () => {
  const source = '---\ntitle: META-ONLY\n---\n\n# 본문\n\n| 번호 |\n| --- |\n| 00123 |\n';
  const render = async input => (await JSZip.loadAsync((await markdownToDocx(input)).bytes)).file('word/document.xml').async('string');
  assert.match(await render(source), /META-ONLY/);
  const body = await render(docxBodyWithoutFrontMatter(source));
  assert.doesNotMatch(body, /META-ONLY/);
  assert.match(body, /본\uBB38/);
  assert.match(body, /00123/);
});

test('preserves every source cell as editable text when Word table conversion would cut off extra cells', async () => {
  const input = [
    '# Before', '',
    '| 상태 | 이름 |', '| --- | --- |', '| 검토 | 초안 | 최종 담당자 김민호 |',
    '| 보류 | 후속 |', '',
    '> | Task | Owner |', '> | --- | --- |', '> | Review | Pat | Unexpected note |', '',
    '| Intact | Value |', '| --- | --- |', '| a \\| b | 0007 |', '| Padded |', '',
    '# After',
  ].join('\n');
  const { bytes, hasFallback } = await markdownToDocx(input, { proofingLocale: 'en' });
  assert.equal(hasFallback, true);
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const xml = await zip.file('word/document.xml').async('string');
  assert.match(xml, /\| 검토 \| 초안 \| 최종 담당자 김민호 \|/);
  assert.match(xml, /\| 보류 \| 후속 \|/);
  assert.match(xml, /\| Review \| Pat \| Unexpected note \|/);
  assert.equal((xml.match(/<w:tbl>/g) ?? []).length, 1);
  assert.match(xml, /<w:tbl>.*a \| b.*0007.*Padded.*<\/w:tbl>/);
  assert.match(xml, /Before.*김민호.*Unexpected note.*After/);
});

test('does not mistake odd backslashes for a cell boundary or even backslashes for a pipe escape', async () => {
  const head = '| A | B |\n| - | - |\n';
  const slash = '\\';
  assert.equal((await markdownToDocx(head + '| a ' + slash + '| b | intact |')).hasFallback, false);
  const { bytes, hasFallback } = await markdownToDocx(head + '| a ' + slash.repeat(2) + '| b | Extra |');
  assert.equal(hasFallback, true);
  const zip = await JSZip.loadAsync(bytes);
  assert.match(await zip.file('word/document.xml').async('string'), /Extra/);
});
