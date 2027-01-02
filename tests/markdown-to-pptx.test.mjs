import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import JSZip from 'jszip';
import ts from 'typescript';

const require = createRequire(import.meta.url);
const markedPath = import.meta.resolve('marked');
const zipPath = new URL('file://' + require.resolve('jszip')).href;
const moduleUrl = content => 'data:text/javascript;base64,' + Buffer.from(ts.transpileModule(content, {
  compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},
}).outputText).toString('base64');
const limitsUrl = moduleUrl(readFileSync(new URL('../src/lib/markdown-slide-limits.ts', import.meta.url), 'utf8'));
const decodingUrl = moduleUrl(readFileSync(new URL('../src/lib/text-import-encoding.ts', import.meta.url), 'utf8'));
const { readSlideMarkdownBytes, slidePptxFilename } = await import(moduleUrl(readFileSync(new URL('../src/lib/markdown-slide-file.ts', import.meta.url), 'utf8')
  .replace("'./markdown-slide-limits'", JSON.stringify(limitsUrl)).replace("'./text-import-encoding'", JSON.stringify(decodingUrl))));
const fenceUrl = moduleUrl(readFileSync(new URL('../src/lib/docx-input.ts', import.meta.url), 'utf8'));
const outlineUrl = moduleUrl(readFileSync(new URL('../src/lib/markdown-slide-outline.ts', import.meta.url), 'utf8')
  .replace("'marked'", JSON.stringify(markedPath)).replace("'./markdown-slide-limits'", JSON.stringify(limitsUrl)).replace("'./docx-input'", JSON.stringify(fenceUrl)));
const { markdownSlideOutline } = await import(outlineUrl);
const { exportMarkdownPptx } = await import(moduleUrl(readFileSync(new URL('../src/lib/markdown-to-pptx.ts', import.meta.url), 'utf8')
  .replace("'./markdown-slide-outline'", JSON.stringify(outlineUrl)).replace("'jszip'", JSON.stringify(zipPath))));

test('uses only top-level level-one and level-two headings as slide boundaries', () => {
  const out = markdownSlideOutline('\ufeff# 발표 &amp; 검토\r\n\r\n- **요약** 00123\r\n  - 하위\r\n\r\n### 세부\r\n\r\n> ## 인용 안\r\n\r\n## 다음\r\n\r\n7. 일곱\r\n8. 여덟', 'ko');
  assert.deepEqual(out.slides.map(s => s.title), ['발표 & 검토', '다음']);
  assert.deepEqual(out.slides[0].body.map(({text,kind,depth}) => [text,kind,depth]), [
    ['요약 00123','bullet',0],['하위','bullet',1],['세부','subheading',0],['인용 안','subheading',1],
  ]);
  assert.deepEqual(out.slides[1].body.map(t => t.text), ['7. 일곱','8. 여덟']);
});

test('continues a long section and preserves all lines, title and intact graphemes', () => {
  const words = Array.from({length:22}, (_, i) => `item_${String(i).padStart(3,'0')}`);
  const out = markdownSlideOutline('# Long\n\n'+words.join('\n\n')+'\n\n## Next\n\nDone');
  assert.deepEqual(out.slides.map(x=>[x.title,x.body.length,x.continued]), [
    ['Long',9,false],['Long',9,true],['Long',4,true],['Next',1,false],
  ]);
  assert.deepEqual(out.slides.slice(0,3).flatMap(s=>s.body.map(t=>t.text)),words);
  const family = '👩‍👩‍👧‍👦';
  const emoji = markdownSlideOutline(family.repeat(70));
  const lines = emoji.slides[0].body;
  assert.ok(lines.length > 1);
  assert.ok(lines.every(line=>line.text === family.repeat([...new Intl.Segmenter().segment(line.text)].length)));
  assert.equal(lines.map(x=>x.text).join(''),family.repeat(70));
  const longTitle = '우리발표'.repeat(14);
  const h = markdownSlideOutline('# '+longTitle).slides[0];
  assert.equal(h.title + h.body.map(x=>x.text).join(''),longTitle);
});

test('creates editable text and a closed OPC package without link destinations or image payloads', async () => {
  const md = '# 개요\n\n- A & B < C\n\n[visible label](https://links.example/test)\n\n![image label](https://assets.example/test.jpg)\n\n<div>not markup</div>\n\n| N | V |\n| -- | -- |\n| 00123 | yes |\n\n## 다음\n\nDone';
  const { bytes, outline } = await exportMarkdownPptx(md,'ko');
  assert.deepEqual(outline.warnings,['links','images','html','tables']);
  const book = await JSZip.loadAsync(bytes,{checkCRC32:true});
  const all = Object.values(book.files);
  const texts = await Promise.all(all.map(file=>file.async('string')));
  const one = await book.file('ppt/slides/slide1.xml').async('string');
  assert.match(one, /<a:t>개요<\/a:t>/);
  assert.match(one, /<a:buChar char="•"\/>/);
  assert.match(one, /<a:t>A &amp; B &lt; C<\/a:t>/);
  assert.match(one, /<a:t>&lt;div&gt;not markup&lt;\/div&gt;<\/a:t>/);
  assert.match(one, /<a:t>00123 \| yes<\/a:t>/);
  assert.match(one, /visible label/);
  assert.match(one, /image label/);
  assert.doesNotMatch(texts.join(''),/TargetMode|links\.example|assets\.example|<p:pic|<a:hlinkClick/);
  assert.equal(all.length,14);
  if (process.env.MDVIEW_PPTX_QA_OUTPUT) writeFileSync(process.env.MDVIEW_PPTX_QA_OUTPUT, Buffer.from(bytes));
});

test('fails closed on empty or excessive input and respects a cancelled export', async () => {
  assert.throws(()=>markdownSlideOutline('   \n'),{message:'SLIDE_MARKDOWN_EMPTY'});
  assert.throws(()=>markdownSlideOutline('한'.repeat(32769)),{message:'SLIDE_MARKDOWN_LIMIT'});
  assert.throws(()=>markdownSlideOutline(Array.from({length:65},()=>'# Heading').join('\n\n')),{message:'SLIDE_MARKDOWN_LIMIT'});
  await assert.rejects(exportMarkdownPptx('# Draft','en',AbortSignal.abort()),{name:'AbortError'});
});

test('optional exact --- boundaries ignore nested rules, setext headings and code blocks', () => {
  const md = [
    '---', '', '# 첫 장', '', '## 하위 제목', '', '00123', '', '> ---', '',
    '```text', '---', '```', '', '---', '', '---', '', '다음 장', '---',
    '', '끝', '', '***', '', '---',
  ].join('\n');
  const out = markdownSlideOutline(md, 'ko', { split: 'rules' });
  assert.deepEqual(out.slides.map(s=>s.title), ['첫 장','다음 장']);
  assert.deepEqual(out.slides[0].body.map(x=>x.text), ['하위 제목','00123','—','---']);
  assert.deepEqual(out.slides[1].body.map(x=>x.text), ['끝','—']);
  const leadingText = markdownSlideOutline('본문부터\n\n# 뒤늦은 제목\n\n---\n\n다음', 'ko', { split: 'rules' });
  assert.deepEqual(leadingText.slides.map(s=>s.title), ['제목 없는 슬라이드','제목 없는 슬라이드']);
  assert.deepEqual(leadingText.slides[0].body.map(x=>x.text), ['본문부터','뒤늦은 제목']);
});

test('an explicitly chosen full Markdown fence unwraps without changing mixed examples', async () => {
  const wrapped = '````markdown\n# One\n\n- 00123\n\n---\n\n## Two\n\n```text\n---\n```\n````';
  const keep = markdownSlideOutline(wrapped, 'en', { split: 'rules' });
  assert.equal(keep.slides[0].title, 'Untitled slide');
  assert.equal(keep.slides[0].body[0].kind, 'code');
  const { outline, bytes } = await exportMarkdownPptx(wrapped, 'en', undefined, { split: 'rules', unwrapFence: true });
  assert.deepEqual(outline.slides.map(s=>s.title), ['One','Two']);
  assert.deepEqual(outline.slides[0].body.map(x=>x.text), ['00123']);
  assert.deepEqual(outline.slides[1].body.map(x=>x.text), ['---']);
  const z = await JSZip.loadAsync(bytes,{checkCRC32:true});
  assert.ok(z.file('ppt/slides/slide2.xml'));
  assert.equal(z.file('ppt/slides/slide3.xml'), null);
  assert.equal(markdownSlideOutline(wrapped+'\n\nOutside', 'en', { split:'rules', unwrapFence:true }).slides[0].title,'Untitled slide');
  assert.equal(markdownSlideOutline(wrapped.replace('markdown','text'), 'en', { split:'rules', unwrapFence:true }).slides[0].title,'Untitled slide');
  assert.throws(()=>markdownSlideOutline(' '.repeat(100*1024)+wrapped,'en',{unwrapFence:true}),{message:'SLIDE_MARKDOWN_LIMIT'});
});

test('UTF-8 and marked UTF-16 drafts produce equivalent editable slides, but input and UTF-8 budgets still apply', async () => {
  const content = '# 발표 🎞\n\n- 품번 00123\n\n## 두 번째\n\n완료';
  const bytes = b => new Uint8Array(b).buffer;
  const le = Buffer.concat([Buffer.from([0xff,0xfe]),Buffer.from(content,'utf16le')]);
  const be = Buffer.from(le).swap16();
  for (const file of [Buffer.from(content,'utf8'), le, be]) {
    assert.equal(readSlideMarkdownBytes(bytes(file)),content);
    const {outline}=await exportMarkdownPptx(readSlideMarkdownBytes(bytes(file)));
    assert.deepEqual(outline.slides.map(s=>s.title),['발표 🎞','두 번째']);
    assert.equal(outline.slides[0].body[0].text,'품번 00123');
  }
  const invalid = [
    Buffer.from(content,'utf16le'),
    Buffer.from([0xff,0xfe,0x61]),
    Buffer.from([0xff,0xfe,0x00,0x00,0x23,0x00,0x00,0x00]),
    Buffer.from([0xfe,0xff,0xd8,0x00]),
  ];
  for (const file of invalid) assert.throws(()=>readSlideMarkdownBytes(bytes(file)),{message:'FILE_ENCODING'});
  assert.throws(()=>readSlideMarkdownBytes(new ArrayBuffer(96*1024+1)),{message:'SLIDE_MARKDOWN_LIMIT'});
  const expansive=Buffer.concat([Buffer.from([0xff,0xfe]), Buffer.from('한'.repeat(35_000),'utf16le')]);
  assert.ok(expansive.length<96*1024);
  assert.throws(()=>readSlideMarkdownBytes(bytes(expansive)),{message:'SLIDE_MARKDOWN_LIMIT'});
});

test('Markdown-to-PowerPoint downloads budget bytes without splitting Unicode or losing the extension', () => {
  assert.equal(slidePptxFilename('팀 발표.Markdown'), '팀 발표.pptx');
  assert.equal(slidePptxFilename('cafe\u0301.md'), 'café.pptx');
  assert.equal(slidePptxFilename('CON.md'), '_CON.pptx');
  assert.equal(slidePptxFilename('a|b\u202E.md'), 'a_b_.pptx');
  assert.equal(slidePptxFilename(''), 'markdown-slides.pptx');
  assert.equal(slidePptxFilename('가'.repeat(84)+'.md'), '가'.repeat(78)+'.pptx');
  const emoji = slidePptxFilename('📊'.repeat(63)+'.md');
  assert.equal(emoji, '📊'.repeat(58)+'.pptx');
  assert.ok(Buffer.byteLength(emoji) <= 240);
});


test('CP949 is explicit, does not override UTF-8/BOM and preserves Korean plus literal codes in PPTX', async () => {
  const content = '# 회의 발표 각\n\n- 품번 00123';
  const original = Buffer.from('2320c8b8c0c720b9dfc7a520b0a20a0a2d20c7b0b9f8203030313233', 'hex');
  const bytes = new Uint8Array(original).buffer;
  assert.throws(() => readSlideMarkdownBytes(bytes), {message:'FILE_LEGACY'});
  assert.equal(readSlideMarkdownBytes(bytes,'euc-kr'),content);
  assert.equal(readSlideMarkdownBytes(new Uint8Array(Buffer.from(content)).buffer,'euc-kr'),content);
  assert.throws(()=>readSlideMarkdownBytes(new Uint8Array([0xff,0xfe,0x61]).buffer,'euc-kr'),{message:'FILE_ENCODING'});
  assert.throws(()=>readSlideMarkdownBytes(new Uint8Array([0xb0,0x00]).buffer,'euc-kr'),{message:'FILE_ENCODING'});
  const {bytes: deck} = await exportMarkdownPptx(readSlideMarkdownBytes(bytes,'euc-kr'));
  const zip = await JSZip.loadAsync(deck);
  const slide = await zip.file('ppt/slides/slide1.xml').async('string');
  assert.match(slide,/<a:t>회의 발표 각<\/a:t>/);
  assert.match(slide,/<a:t>품번 00123<\/a:t>/);
});

test('Western Windows is explicit, preserves accented text and rejects binary controls', async () => {
  const content = '# Café — Noël\n\n- Crème €00123';
  const bytes = Uint8Array.from(Buffer.from('2320436166e92097204e6feb6c0a0a2d204372e86d6520803030313233','hex')).buffer;
  assert.throws(() => readSlideMarkdownBytes(bytes), {message:'FILE_LEGACY'});
  assert.equal(readSlideMarkdownBytes(bytes,'windows-1252'),content);
  assert.equal(readSlideMarkdownBytes(Uint8Array.from(Buffer.from(content)).buffer,'windows-1252'),content);
  const bom = Uint8Array.from(Buffer.concat([Buffer.from([0xff,0xfe]), Buffer.from(content,'utf16le')])).buffer;
  assert.equal(readSlideMarkdownBytes(bom,'windows-1252'),content);
  for (const invalid of [[0xe9,0x00],[0xe9,0x01],[0xe9,0x7f],[0xe9,0x81],[0xef,0xbb,0xbf,0xe9]]) {
    assert.throws(() => readSlideMarkdownBytes(Uint8Array.from(invalid).buffer,'windows-1252'),{message:'FILE_ENCODING'});
  }
  assert.throws(() => readSlideMarkdownBytes(new Uint8Array(50_000).fill(0xe9).buffer,'windows-1252'), {message:'SLIDE_MARKDOWN_LIMIT'});
  const {bytes: deck} = await exportMarkdownPptx(readSlideMarkdownBytes(bytes,'windows-1252'),'en');
  const zip = await JSZip.loadAsync(deck,{checkCRC32:true});
  const slide = await zip.file('ppt/slides/slide1.xml').async('string');
  assert.match(slide,/<a:t>Café — Noël<\/a:t>/);
  assert.match(slide,/<a:t>Crème €00123<\/a:t>/);
});

test('optional front-matter removal exports only the slide body, after opted-in fence unwrapping', async () => {
  const metadata = '\ufeff---\r\nmarp: true\r\ntheme: internal-theme\r\npaginate: true\r\n---\r\n';
  const body = '# 검토\r\n\r\n- 품번 00123\r\n\r\n---\r\n\r\n## Next\r\n\r\n```text\r\n---\r\n```\r\n';
  const source = metadata + body;
  const regular = markdownSlideOutline(source, 'en', { split: 'rules' });
  assert.match(JSON.stringify(regular), /internal-theme/);
  for (const [input, unwrapFence] of [[source, false], ['````markdown\r\n' + source + '````', true]]) {
    const { outline, bytes } = await exportMarkdownPptx(input, 'en', undefined, { split: 'rules', unwrapFence, skipFrontMatter: true });
    assert.deepEqual(outline.slides.map(s => s.title), ['검토', 'Next']);
    const archive = await JSZip.loadAsync(bytes, {checkCRC32:true});
    const first = await archive.file('ppt/slides/slide1.xml').async('string');
    const second = await archive.file('ppt/slides/slide2.xml').async('string');
    assert.match(first, /<a:t>품번 00123<\/a:t>/);
    assert.match(second, /<a:t>---<\/a:t>/);
    assert.doesNotMatch(first + second, /internal-theme|marp:|paginate:/);
    assert.equal(archive.file('ppt/slides/slide3.xml'), null);
  }
});

test('front-matter opt-in preserves ordinary separators, code, and incomplete metadata', () => {
  for (const source of [
    '---\n\n# Body\n\n---\n\n## Next',
    '---\nkey: value\n## Incomplete',
    '```text\n---\nkey: value\n---\n```',
    '# Body\n\n---\nkey: value\n---\n\n## Tail',
  ]) {
    assert.deepEqual(
      markdownSlideOutline(source, 'en', { split:'rules', skipFrontMatter:true }),
      markdownSlideOutline(source, 'en', { split:'rules' }),
    );
  }
});

const { markdownSlideSample } = await import(moduleUrl(readFileSync(new URL('../src/lib/markdown-slide-sample.ts', import.meta.url), 'utf8')));
for (const [locale, first, last, bullet] of [
  ['ko', '프로젝트 브리핑', '다음 단계', '파일 선택'],
  ['en', 'Project briefing', 'Next steps', 'Choosing a file'],
]) test('first-use sample creates three editable slides in ' + locale, async () => {
  const { bytes, outline } = await exportMarkdownPptx(markdownSlideSample[locale], locale, undefined, { split: 'headings' });
  assert.equal(outline.slides.length, 3);
  assert.equal(outline.slides[0].title, first);
  assert.equal(outline.slides[2].title, last);
  assert.ok(outline.slides[1].body.some(line => line.text === bullet && line.kind === 'bullet' && line.depth === 1));
  const zip = await JSZip.loadAsync(bytes);
  const media = Object.keys(zip.files).filter(path => path.startsWith('ppt/media/') && !zip.files[path].dir);
  assert.deepEqual(media, []);
  const second = await zip.file('ppt/slides/slide2.xml').async('string');
  assert.ok(second.includes('<a:t>' + bullet + '</a:t>'));
});

test('keeps task state once on its editable list row, in tight and loose lists', async () => {
  const md = [
    '# 작업 / Tasks', '', '- [x] 완료 00123', '  - [ ] 하위',
    '- [ ] Open', '', '## Loose', '', '5. [x] Done', '', '6. [ ] Later',
    '', '7. Literal `[x]`',
  ].join('\n');
  for (const locale of ['ko', 'en']) {
    const { outline, bytes } = await exportMarkdownPptx(md, locale);
    const rows = s => s.body.map(({ text, kind, depth }) => [text, kind, depth]);
    assert.deepEqual(rows(outline.slides[0]), [
      ['[x] 완료 00123', 'bullet', 0], ['[ ] 하위', 'bullet', 1], ['[ ] Open', 'bullet', 0],
    ]);
    assert.deepEqual(rows(outline.slides[1]), [
      ['5. [x] Done', 'text', 0], ['6. [ ] Later', 'text', 0], ['7. Literal [x]', 'text', 0],
    ]);
    const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
    const first = await zip.file('ppt/slides/slide1.xml').async('string');
    assert.match(first, /<a:t>\[x\] 완료 00123<\/a:t>/);
    assert.doesNotMatch(first, /<a:t>\[[x ]\]<\/a:t>/);
  }
});
