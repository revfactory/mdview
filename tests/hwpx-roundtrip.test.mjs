import { requireWithEmbeddedRaster } from './load-embedded-raster.mjs';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { test } from 'node:test';
import ts from 'typescript';
import JSZip from 'jszip';
import { marked } from 'marked';
import domino from '@mixmark-io/domino';

const require = createRequire(import.meta.url);
const options = { paperSize: 'A4', orientation: 'portrait', marginTop: 20, marginBottom: 20, marginLeft: 20, marginRight: 20, fontSize: 10, fontFamily: '맑은 고딕', lineHeight: 1.6 };
async function runWorker(name, data) {
  const source = readFileSync(new URL(`../src/workers/${name}.worker.ts`, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, esModuleInterop: true, target: ts.ScriptTarget.ES2020 } }).outputText;
  const messages = [];
  const self = { postMessage(message) { messages.push(message); } };
  vm.runInNewContext(js, { exports: {}, require: name => requireWithEmbeddedRaster(require, name), self, console, TextEncoder, TextDecoder, ArrayBuffer, Uint8Array, Blob, atob, btoa, setTimeout, clearTimeout });
  await self.onmessage({ data });
  assert.equal(messages.find(message => message.type === 'error'), undefined, JSON.stringify(messages));
  const result = messages.find(message => message.type === 'complete');
  assert.ok(result, 'worker must finish');
  return result;
}
const generate = async markdown => (await runWorker('hwp-generator', { type: 'generate', markdown, options })).buffer;
const parse = async file => (await runWorker('hwp-parser', { type: 'parse', file })).content;

test('synthetic Korean heading, paragraphs, list and table survive generator/parser roundtrip', async () => {
  const content = await parse(await generate('# 합성 회의록\n\n첫 문단입니다.\n\n- 첫 항목\n- 다음 항목\n\n| 작업 | 담당 |\n| --- | --- |\n| 검토 | 작성자 |\n\n마지막 문단입니다.'));
  for (const text of ['합성 회의록', '첫 문단입니다.', '첫 항목', '다음 항목', '| 작업 | 담당 |', '| 검토 | 작성자 |', '마지막 문단입니다.']) assert.ok(content.includes(text), `${text}: ${content}`);
  assert.ok(content.indexOf('첫 문단') < content.indexOf('마지막 문단'));
});

test('HWPX sections remain in numeric document order beyond section9', async () => {
  const zip = await JSZip.loadAsync(await generate('# 합성 제목\n\n섹션본문'));
  const xml = await zip.file('Contents/section0.xml').async('text');
  for (let i = 0; i < 12; i++) zip.file(`Contents/section${i}.xml`, xml.replace('섹션본문', `섹션본문${i}끝`));
  const content = await parse(await zip.generateAsync({ type: 'arraybuffer' }));
  const indices = Array.from({ length: 12 }, (_, i) => content.indexOf(`섹션본문${i}끝`));
  assert.ok(indices.every((value, i) => value >= 0 && (i === 0 || value > indices[i - 1])), content);
});

test('merged table XML entities are decoded once before safe HTML output', async () => {
  const content = await parse(await generate('<table><tr><td colspan="2">연구 &amp; 개발</td></tr><tr><td>가</td><td>나</td></tr></table>'));
  assert.match(content, /<td colspan="2">연구 &amp; 개발<\/td>/);
  assert.doesNotMatch(content, /&amp;amp;/);
});

test('merged cells decode numeric XML entities once and keep markup inert', async () => {
  const zip = await JSZip.loadAsync(await generate('<table><tr><td colspan="2">합성셀</td></tr></table>'));
  const section = await zip.file('Contents/section0.xml').async('text');
  zip.file('Contents/section0.xml', section.replace('합성셀', '&#xD55C;&#44544; &lt;b&gt;텍스트&lt;/b&gt; &amp;lt; &#x110000;'));
  const content = await parse(await zip.generateAsync({ type: 'arraybuffer' }));
  assert.match(content, /한글 &lt;b&gt;텍스트&lt;\/b&gt; &amp;lt; &amp;#x110000;/);
  assert.doesNotMatch(content, /<b>/);
});

test('exported image package returns its original embedded bytes and following paragraph on import', async () => {
  const png = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8AARAwQCgAf7gP9i18U1AAAAABJRU5ErkJggg==';
  const content = await parse(await generate(`앞 문장\n\n![사각형](data:image/png;base64,${png})\n\n뒤 문장`));
  const expected = `data:image/png;base64,${png}`;
  assert.ok(content.includes(expected));
  assert.ok(content.indexOf('앞 문장') < content.indexOf(expected) && content.indexOf(expected) < content.indexOf('뒤 문장'));
});

const cellPng = 'iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAEElEQVR4nGP4z8AARAwQCgAf7gP9i18U1AAAAABJRU5ErkJggg==';
const imageData = `data:image/png;base64,${cellPng}`;

async function pictureTable(markdown, injected, withFiles = () => {}) {
  const zip = await JSZip.loadAsync(await generate(markdown));
  const path = 'Contents/section0.xml';
  const xml = await zip.file(path).async('text');
  assert.ok(xml.includes('<hp:t>그림자리</hp:t>'));
  zip.file(path, xml.replace('<hp:t>그림자리</hp:t>', injected));
  zip.file('BinData/image1.png', Buffer.from(cellPng, 'base64'));
  withFiles(zip);
  return runWorker('hwp-parser', { type: 'parse', file: await zip.generateAsync({ type: 'arraybuffer' }) });
}

const imageTag = '<hc:img binaryItemIDRef="image1"/>';

test('keeps a small HWPX cell picture between its captions in a simple table', async () => {
  const { content } = await pictureTable('| 머리 | 열 |\n| --- | --- |\n| 그림자리 | 이웃 |\n\n표 다음',
    `<hp:t>그림 &amp; 설명</hp:t>${imageTag}<hp:t>아래 설명</hp:t>`);
  assert.ok(content.includes(`<td><p>그림 &amp; 설명</p><img src="${imageData}" alt="이미지"><p>아래 설명</p></td>`), content);
  assert.match(content, /<td>이웃<\/td>/);
  assert.ok(content.indexOf('</table>') < content.indexOf('표 다음'));
});

test('keeps HWPX cell image bytes in a merged cell and leaves a text-only neighbor intact', async () => {
  const { content } = await pictureTable('<table><tr><td colspan="2">그림자리</td></tr><tr><td>하나</td><td>둘</td></tr></table>',
    `${imageTag}<hp:t>&lt;b&gt;테스트&lt;/b&gt;</hp:t>`);
  assert.ok(content.includes(`<td colspan="2"><img src="${imageData}" alt="이미지"><p>&lt;b&gt;테스트&lt;/b&gt;</p></td>`), content);
  assert.match(content, /<td>하나<\/td>\s*<td>둘<\/td>/);
});

test('keeps captions when an HWPX cell picture exceeds the import size limit', async () => {
  const { content, warnings } = await pictureTable('| 머리 | 열 |\n| --- | --- |\n| 그림자리 | 이웃 |',
    '<hp:t>설명</hp:t><hc:img binaryItemIDRef="large"/>', zip => {
      zip.file('BinData/large.png', Buffer.alloc(200 * 1024 + 1));
    });
  assert.match(content, /\| 설명 \| 이웃 \|/);
  assert.doesNotMatch(content, /<img|data:image/);
  assert.ok(warnings.some(warning => warning.includes('제외되었습니다')));
});

test('applies the aggregate output limit to resolved cell images without losing the caption', async () => {
  const { content, warnings } = await pictureTable('| 머리 | 열 |\n| --- | --- |\n| 그림자리 | 이웃 |',
    `<hp:t>유지</hp:t>${'<hc:img binaryItemIDRef="reused"/>'.repeat(9)}`, zip => {
      const png = Buffer.alloc(195 * 1024);
      Buffer.from(cellPng, 'base64').copy(png);
      zip.file('BinData/reused.png', png);
    });
  assert.doesNotMatch(content, /data:image/);
  assert.match(content, /<p>유지<\/p><p>이미지 제외됨<\/p>/);
  assert.ok(warnings.some(warning => warning.includes('문서가 매우 커서')));
});

test('HWPX export and reimport preserve the same merged cell picture and ordered captions', async () => {
  const exported = await generate(`<table><tr><td colspan="2"><p>그림 전 설명</p><img src="${imageData}" alt="그림"><p>그림 후 설명</p></td></tr><tr><td>하나</td><td>둘</td></tr></table>\n\n뒤 문장`);
  const content = await parse(exported);
  assert.ok(content.includes(`<td colspan="2"><p>그림 전 설명</p><img src="${imageData}" alt="이미지"><p>그림 후 설명</p></td>`), content);
  assert.match(content, /<td>하나<\/td>\s*<td>둘<\/td>/);
  assert.ok(content.includes('뒤 문장'));
});

test('literal HWPX cell punctuation and adjacent values survive export and reimport', async () => {
  const input = [
    '| 항목\\|별칭 | 수량 |',
    '| --- | --- |',
    '| <code>홀짝 &#92;&#124; &#42;값&#42; &#38;lt&#59;</code> | 137 |',
    '| <code>경로&#92;&#92;&#124;이름</code> | 149 |',
    '| 한글 \\| 값 | 159 |',
  ].join('\n');
  const data = await generate(input);
  const zip = await JSZip.loadAsync(data);
  const xml = await zip.file('Contents/section0.xml').async('text');
  assert.match(xml, /홀짝 \\\| \*값\* &amp;lt;/);
  assert.doesNotMatch(xml, /&amp;#(?:92|124|42);/);
  const markdown = await parse(data);
  const html = marked.parse(markdown, { gfm: true });
  const doc = domino.createDocument(html);
  const rows = Array.from(doc.querySelectorAll('tr'), row => Array.from(row.cells, cell => cell.textContent));
  assert.deepEqual(rows, [
    ['항목|별칭', '수량'],
    ['홀짝 \\| *값* &lt;', '137'],
    ['경로\\\\|이름', '149'],
    ['한글 | 값', '159'],
  ]);
  assert.equal(doc.querySelectorAll('tbody em').length, 0, 'literal stars in plain HWPX text are not Markdown');
});

test('simple HWPX XML cell entities are decoded once and punctuation remains literal', async () => {
  const data = await generate('| 항목 | 수량 |\n| --- | --- |\n| 합성셀 | 137 |');
  const zip = await JSZip.loadAsync(data);
  const section = await zip.file('Contents/section0.xml').async('text');
  zip.file('Contents/section0.xml', section.replace('합성셀', '&#xD55C;&#44544; &lt;b&gt;메모&lt;/b&gt; &amp;lt; &#92;|'));
  const markdown = await parse(await zip.generateAsync({ type: 'arraybuffer' }));
  const doc = domino.createDocument(marked.parse(markdown, { gfm: true }));
  assert.deepEqual(Array.from(doc.querySelectorAll('td'), cell => cell.textContent),
    ['한글 <b>메모</b> &lt; \\|', '137']);
  assert.equal(doc.querySelectorAll('td b').length, 0);
});

test('table export handles quoted tag delimiters and preserves adjacent literal text boundaries', async () => {
  const data = await generate('<table><tr><td><span title="측정 &gt; 기준">정상</span><!-- 안내 --> 표시</td><td>&l<b>t</b>;</td></tr><tr><td><span title="측정 > 기준">통과</span></td><td>137</td></tr></table>');
  const zip = await JSZip.loadAsync(data);
  const xml = await zip.file('Contents/section0.xml').async('text');
  assert.match(xml, /<hp:t>정상 표시<\/hp:t>/);
  assert.match(xml, /<hp:t>&amp;lt;<\/hp:t>/);
  assert.match(xml, /<hp:t>통과<\/hp:t>/);
  assert.match(xml, /<hp:t>137<\/hp:t>/);
  assert.doesNotMatch(xml, /측정|안내/);
});

test('only direct HWPX outline properties become headings and literal terminal hashes survive', async () => {
  const zip = new JSZip();
  zip.file('Contents/header.xml', `<hh:head xmlns:hh="http://www.hancom.co.kr/hwpml/2011/head"><hh:refList><hh:paraProperties>
    <hh:paraPr id="2"><hh:heading type="OUTLINE" level="0"/></hh:paraPr>
    <hh:paraPr id="3"><hh:heading type="OUTLINE" level="1"/></hh:paraPr>
    <hh:paraPr id="4"><hh:heading type="NUMBER" level="0"/></hh:paraPr>
    <hh:paraPr id="5"><!--<hh:heading type="OUTLINE" level="0"/>--></hh:paraPr>
    <hh:paraPr id="6"><hp:switch><hp:case><hh:heading type="OUTLINE" level="1"/></hp:case></hp:switch></hh:paraPr>
  </hh:paraProperties></hh:refList></hh:head>`);
  const values = ['제목 ##', '목적', '번호 문단', '일반 문단', '분기 문단'];
  zip.file('Contents/section0.xml', values.map((v, i) => `<hp:p paraPrIDRef="${i + 2}"><hp:t>${v}</hp:t></hp:p>`).join(''));
  const parseFixture = async () => parse(await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' }));
  const content = await parseFixture();
  assert.deepEqual(content.split('\n'), ['# 제목 \\#\\#', '## 목적', ...values.slice(2)]);
  assert.match(marked.parse(content), /<h1>제목 ##<\/h1>/);
  zip.file('Contents/header.xml', 'x'.repeat(2 * 1024 * 1024 + 10));
  assert.deepEqual((await parseFixture()).split('\n'), values);
});

test('batch HWPX keeps ordinary Korean sections and tables without images', async () => {
  const original = await generate(`# 회의록\n\n| 작업 | 담당 |\n| --- | --- |\n| 검토 | 작성자 |\n\n![예제 그림](${imageData})\n\n마지막 문장`);
  const { content } = await runWorker('hwp-parser', { type: 'parse', file: original, batchTextOnly: true });
  for (const text of ['회의록', '| 작업 | 담당 |', '| 검토 | 작성자 |', '마지막 문장']) assert.ok(content.includes(text));
  assert.doesNotMatch(content, /data:image/);
});

test('only batch parsing enforces its section count limit before converting', async () => {
  const zip = await JSZip.loadAsync(await generate('# 기본 문서\n\n본문'));
  const section = await zip.file('Contents/section0.xml').async('text');
  for (let i = 1; i <= 128; i++) zip.file(`Contents/section${i}.xml`, section);
  const file = await zip.generateAsync({ type: 'arraybuffer' });
  await assert.rejects(runWorker('hwp-parser', { type: 'parse', file, batchTextOnly: true }), /일괄 변환에서 처리할 수 있는 문서 크기/);
  assert.match(await parse(file), /기본 문서/);
});

test('paragraphs and headings decode safe Markdown entities only once before XML escaping', async () => {
  // The Word importer uses these entities to stop literal punctuation from
  // becoming numbered lists, bullets, or setext headings.
  const zip = await JSZip.loadAsync(await generate(
    '# 한글 &amp;lt; 제목\n\n1&#46; 계약\n\n&#45; 원문\n\n&#61;\n\n&#65; &lt;원문&gt; &amp;quot;'
  ));
  const xml = await zip.file('Contents/section0.xml').async('text');
  for (const value of ['한글 &amp;lt; 제목', '1. 계약', '- 원문', '=', 'A &lt;원문&gt; &amp;quot;']) {
    assert.ok(xml.includes('<hp:t>' + value + '</hp:t>'), xml);
  }
});

test('batch HWPX reports an omitted in-document image while retaining both captions', async () => {
  const file = await generate(`앞 문장\n\n![사각형](${imageData})\n\n뒤 문장`);
  const result = await runWorker('hwp-parser', { type: 'parse', file, batchTextOnly: true });
  assert.equal(result.omittedPictures, true);
  assert.match(result.content, /앞 문장[\s\S]*뒤 문장/);
  assert.doesNotMatch(result.content, /data:image/);
  const single = await runWorker('hwp-parser', { type: 'parse', file });
  assert.equal(single.omittedPictures, undefined);
  assert.ok(single.content.includes(imageData));
});

test('batch HWPX ignores pictures in comments, CDATA and unused resources', async () => {
  const zip = await JSZip.loadAsync(await generate('본문만 있는 문서'));
  const path = 'Contents/section0.xml';
  const xml = await zip.file(path).async('text');
  zip.file(path, xml.replace('<hp:t>본문만 있는 문서</hp:t>', '<hp:t>본문만 있는 문서</hp:t><!-- <hp:pic/> --><![CDATA[<hc:img/>]]>'));
  zip.file('BinData/unused.png', Buffer.from(cellPng, 'base64'));
  const file = await zip.generateAsync({ type: 'arraybuffer' });
  const result = await runWorker('hwp-parser', { type: 'parse', file, batchTextOnly: true });
  assert.match(result.content, /본문만 있는 문서/);
  assert.equal(result.omittedPictures, undefined);
});

const inlineHwpxText = (text) => `<hp:run><hp:t>${text}</hp:t></hp:run>`;
const inlineHwpxTable = (value) => `<hp:tbl><hp:tr><hp:tc><hp:subList><hp:p>${inlineHwpxText(value)}</hp:p></hp:subList></hp:tc></hp:tr></hp:tbl>`;
const inlineHwpxParagraph = (body) => `<hp:p paraPrIDRef="0">${body}</hp:p>`;

async function inlineHwpxFixture(xml) {
  const zip = new JSZip();
  zip.file('Contents/section0.xml', xml);
  return zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' });
}

test('HWPX keeps text before, between, and after two tables in a single paragraph', async () => {
  const file = await inlineHwpxFixture(
    inlineHwpxParagraph(inlineHwpxText('독립 앞 문단')) +
    inlineHwpxParagraph(inlineHwpxText('첫 표의 설명') + inlineHwpxTable('00123') +
      inlineHwpxText('두 표 사이 설명') + inlineHwpxTable('00456') + inlineHwpxText('둘째 표 뒤 설명')) +
    inlineHwpxParagraph(inlineHwpxText('독립 뒤 문단')));
  for (const batchTextOnly of [false, true]) {
    const { content } = await runWorker('hwp-parser', { type: 'parse', file, batchTextOnly });
    const doc = domino.createDocument(marked.parse(content, { gfm: true }));
    assert.deepEqual(Array.from(doc.body.children, el => [el.tagName, el.textContent.trim()]), [
      ['P', '독립 앞 문단\n첫 표의 설명'], ['TABLE', '00123'], ['P', '두 표 사이 설명'],
      ['TABLE', '00456'], ['P', '둘째 표 뒤 설명\n독립 뒤 문단'],
    ]);
  }
});

test('HWPX nested tables do not split or duplicate surrounding paragraphs', async () => {
  const nested = `<hp:tbl><hp:tr><hp:tc><hp:subList>${inlineHwpxParagraph(
    inlineHwpxText('바깥셀') + inlineHwpxTable('안쪽셀') + inlineHwpxText('바깥셀끝')
  )}</hp:subList></hp:tc></hp:tr></hp:tbl>`;
  const file = await inlineHwpxFixture(inlineHwpxParagraph(
    inlineHwpxText('최상위 앞') + nested + inlineHwpxText('최상위 뒤')) +
    inlineHwpxParagraph(inlineHwpxText('다음 독립 문단')));
  const { content, hasNestedTables } = await runWorker('hwp-parser', { type: 'parse', file, batchTextOnly: true });
  const doc = domino.createDocument(marked.parse(content, { gfm: true }));
  assert.equal(hasNestedTables, true);
  assert.equal(doc.querySelectorAll('table').length, 1, content);
  assert.match(doc.querySelector('table').textContent, /바깥셀 안쪽셀 바깥셀끝/);
  for (const label of ['최상위 앞', '최상위 뒤', '다음 독립 문단']) assert.equal(content.split(label).length, 2, content);
  assert.match(content, /최상위 앞[\s\S]+안쪽셀[\s\S]+최상위 뒤[\s\S]+다음 독립 문단/);
});

test('HWPX nested cell values appear once and their spans do not reshape the outer row', async () => {
  const cell = (body, attrs = '') => `<hp:tc><hp:subList>${inlineHwpxParagraph(body)}</hp:subList>${attrs}</hp:tc>`;
  const row = (cells) => `<hp:tr>${cells.join('')}</hp:tr>`;
  const inner = `<hp:tbl>${row([cell(inlineHwpxText('00123'), '<hp:cellSpan colSpan="2" rowSpan="1"/>')])}${row([cell(inlineHwpxText('00456')), cell(inlineHwpxText('00789'))])}</hp:tbl>`;
  const outer = `<hp:tbl>${row([cell(inlineHwpxText('설명 ')+inner+inlineHwpxText(' 참고')),cell(inlineHwpxText('이웃'))])}${row([cell(inlineHwpxText('다음')),cell(inlineHwpxText('마지막'))])}</hp:tbl>`;
  const file = await inlineHwpxFixture(inlineHwpxParagraph(outer));
  for (const batchTextOnly of [false, true]) {
    const { content, hasNestedTables } = await runWorker('hwp-parser', { type: 'parse', file, batchTextOnly });
    const output = domino.createDocument(marked.parse(content, { gfm: true }));
    const rows = Array.from(output.querySelectorAll('tr'), tr => Array.from(tr.cells));
    assert.deepEqual(rows.map(cells => cells.length), [2, 2], content);
    assert.equal(rows[0][0].colSpan, 1);
    assert.equal(rows[0][1].textContent, '이웃');
    assert.equal(rows[1][1].textContent, '마지막');
    assert.match(rows[0][0].textContent, /설명 +00123 +00456 +00789 +참고/);
    for (const label of ['00123', '00456', '00789']) assert.equal(content.split(label).length, 2, content);
    assert.equal(hasNestedTables, batchTextOnly);
  }
});

test('HWPX manual breaks render in prose while remaining within the same table cell', async () => {
  const file = await inlineHwpxFixture(
    inlineHwpxParagraph(inlineHwpxText('첫 줄<hp:lineBreak />둘째 줄 00123')) +
    inlineHwpxParagraph(inlineHwpxTable('셀 첫 줄<hp:lineBreak/>셀 둘째 줄')) +
    inlineHwpxParagraph(inlineHwpxText('표 뒤 &lt;hp:lineBreak/&gt; 문자')));
  for (const batchTextOnly of [false, true]) {
    const { content } = await runWorker('hwp-parser', { type: 'parse', file, batchTextOnly });
    assert.match(content, /첫 줄 {2}\n둘째 줄 00123/);
    assert.match(content, /\| 셀 첫 줄 셀 둘째 줄 \|/);
    assert.doesNotMatch(content, /<hp:lineBreak\s*\/>/);
    const parsed = domino.createDocument(marked.parse(content, { gfm: true }));
    assert.equal(parsed.querySelectorAll('p br').length, 1);
    assert.equal(parsed.querySelector('th').textContent, '셀 첫 줄 셀 둘째 줄');
    assert.match(parsed.body.textContent, /표 뒤 <hp:lineBreak\/> 문자/);
  }
});

test('HWPX image cell text flattens manual breaks without altering the image or its position', async () => {
  const { content } = await pictureTable('| 머리 | 열 |\n| --- | --- |\n| 그림자리 | 이웃 |',
    '<hp:t>캡션 앞<hp:lineBreak/>캡션 뒤</hp:t>' + imageTag + '<hp:t>사진 끝</hp:t>');
  assert.ok(content.includes(`<td><p>캡션 앞 캡션 뒤</p><img src="${imageData}" alt="이미지"><p>사진 끝</p></td>`), content);
});
