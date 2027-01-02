import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import JSZip from 'jszip';
import ts from 'typescript';

function moduleUrl(name, deps = {}) {
  let text = readFileSync(new URL('../src/lib/' + name + '.ts', import.meta.url), 'utf8');
  for (const [specifier, uri] of Object.entries(deps)) text = text.replaceAll("'" + specifier + "'", JSON.stringify(uri));
  const js = ts.transpileModule(text, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
}
const inputUrl = moduleUrl('docx-input');
const portable = moduleUrl('hwp-batch');
const localDeps = { './docx-input': inputUrl, './hwp-batch': portable, './text-import-encoding': moduleUrl('text-import-encoding') };
const { convertMarkdownWordBatch, checkMarkdownWordBatch, MARKDOWN_WORD_BATCH_MAX_FILE_BYTES,
  MARKDOWN_WORD_BATCH_MAX_INPUT_BYTES, MARKDOWN_WORD_BATCH_MAX_OUTPUT_BYTES } = await import(moduleUrl('markdown-word-batch', localDeps));
const { zipHwpWordBatch } = await import(moduleUrl('hwp-word-batch', { ...localDeps, jszip: import.meta.resolve('jszip') }));
const { markdownToDocx } = await import(moduleUrl('markdown-to-docx', {
  './docx-input': inputUrl, './hwp-docx-table-grid': moduleUrl('hwp-docx-table-grid'),
  jszip: import.meta.resolve('jszip'), marked: import.meta.resolve('marked'),
}));
const file = (name, contents) => new File([contents], name);
const signal = () => new AbortController().signal;
const ready = (n = 31) => ({ bytes: new ArrayBuffer(n), hasFallback: false });

test('validates the batch before reading and keeps per-file errors separate from successful DOCX', async () => {
  let reads = 0;
  const huge = { name: 'too-big.md', size: MARKDOWN_WORD_BATCH_MAX_INPUT_BYTES + 1, arrayBuffer: async () => { reads++; } };
  assert.equal(checkMarkdownWordBatch([]), 'count');
  assert.equal(checkMarkdownWordBatch(Array(11).fill({ size: 1 })), 'count');
  assert.equal(checkMarkdownWordBatch([{ size: NaN }]), 'total-size');
  await assert.rejects(convertMarkdownWordBatch([huge], { signal: signal(), write: async () => ready() }), /total-size/);
  assert.equal(reads, 0);

  const files = [file('회의록.md', '\uFEFF# 첫 번째'), file('wrong.pdf', 'not read'), file('blank.md', '\t'),
    file('too-large.md', 'a'.repeat(MARKDOWN_WORD_BATCH_MAX_FILE_BYTES + 1)), file('encoding.md', Uint8Array.of(0xff)),
    file('timeout.md', 'wait'), file('회의록'.normalize('NFD') + '.TXT', '# 두 번째')];
  const actual = [], progress = [];
  let active = 0;
  const rows = await convertMarkdownWordBatch(files, { signal: signal(),
    onProgress: (a, b) => progress.push([a, b]),
    write: async value => {
      assert.equal(++active, 1);
      await new Promise(r => setImmediate(r));
      active--;
      actual.push(value);
      return value === 'wait' ? { error: 'timeout' } : ready();
    } });
  assert.deepEqual(actual, ['# 첫 번째', 'wait', '# 두 번째']);
  assert.deepEqual(rows.map(row => row.output?.name ?? row.error),
    ['회의록.docx', 'format', 'empty', 'size', 'unreadable', 'timeout', '회의록 (2).docx']);
  assert.deepEqual(progress, Array.from({ length: 8 }, (_, i) => [i, 7]));
  assert.equal(await files[0].text(), '# 첫 번째');
  assert.equal(await files[6].text(), '# 두 번째');
});

test('oversized output does not consume allowance and cancellation stops before moving to another file', async () => {
  const list = [file('1.md', 'one'), file('2.md', 'two'), file('3.md', 'three')];
  const rows = await convertMarkdownWordBatch(list, { signal: signal(),
    write: async value => ready(value === 'one' ? MARKDOWN_WORD_BATCH_MAX_OUTPUT_BYTES - 1 : value === 'two' ? 2 : 1) });
  assert.deepEqual(rows.map(row => row.output?.name ?? row.error), ['1.docx', 'output-limit', '3.docx']);
  const c = new AbortController(), calls = [];
  await assert.rejects(convertMarkdownWordBatch(list, { signal: c.signal,
    write: async (value, activeSignal) => {
      assert.equal(activeSignal, c.signal);
      calls.push(value);
      c.abort();
      return ready();
    } }), { name: 'AbortError' });
  assert.deepEqual(calls, ['one']);
});

test('real DOCX writer and ZIP preserve separate headings, tables, language, and omit failures', async () => {
  const documents = [file('CON.md', '# Korean 한글\n\n| ID | State |\n| -- | -- |\n| 00123 | ready |'),
    file('con.MARKDOWN', '# Separate document\n\n![Image label](https://example.invalid/picture.png)'), file('empty.md', '')];
  for (const [locale, proofing] of [['ko', 'ko-KR'], ['en', 'en-US']]) {
    const active = signal();
    const rows = await convertMarkdownWordBatch(documents, { signal: active,
      write: source => markdownToDocx(source, { proofingLocale: locale }) });
    assert.deepEqual(rows.map(row => row.output?.name ?? row.error), ['_CON.docx', '_con (2).docx', 'empty']);
    assert.equal(rows[0].output.warning, false);
    assert.equal(rows[1].output.warning, true);
    const result = await zipHwpWordBatch(rows, active);
    const archive = await JSZip.loadAsync(await result.arrayBuffer(), { checkCRC32: true });
    assert.deepEqual(Object.keys(archive.files), ['_CON.docx', '_con (2).docx']);
    const first = await JSZip.loadAsync(await archive.file('_CON.docx').async('arraybuffer'), { checkCRC32: true });
    const second = await JSZip.loadAsync(await archive.file('_con (2).docx').async('arraybuffer'), { checkCRC32: true });
    const body1 = await first.file('word/document.xml').async('string');
    const body2 = await second.file('word/document.xml').async('string');
    assert.match(body1, /Heading1.*Korean 한글.*<w:tbl>.*00123/);
    assert.doesNotMatch(body1, /Separate document/);
    assert.match(body2, /Separate document.*Image label/);
    assert.doesNotMatch(body2, /example\.invalid/);
    assert.match(await second.file('word/styles.xml').async('string'), new RegExp('w:lang w:val="' + proofing + '"'));
  }
});

test('BOM-marked Unicode files produce real editable Word; malformed and over-limit files stay separate', async () => {
  const le = text => Buffer.concat([Buffer.from([0xff, 0xfe]), Buffer.from(text, 'utf16le')]);
  const be = text => Buffer.concat([Buffer.from([0xfe, 0xff]), Buffer.from(text, 'utf16le').swap16()]);
  const files = [
    file('notepad.txt', le('# 회의록\r\n\r\n| ID | 상태 |\r\n| --- | --- |\r\n| 00123 | 완료 |')),
    file('notes.md', be('# 日本語 😀')),
    file('NUL.txt', Buffer.from([0x23, 0, 0x41])),
    file('utf32.txt', Buffer.from([0xff, 0xfe, 0, 0, 0x23, 0, 0, 0])),
    file('truncated.md', Buffer.from([0xfe, 0xff, 0x00])),
    file('not-guessing.txt', Buffer.from([0xb0, 0xa1])),
    file('expands.txt', le('한'.repeat(87382))),
    file('normal.md', '# UTF-8'),
  ];
  const rows = await convertMarkdownWordBatch(files, {
    signal: signal(), write: source => markdownToDocx(source, { proofingLocale: 'ko' }),
  });
  assert.deepEqual(rows.map(row => row.output?.name ?? row.error),
    ['notepad.docx', 'notes.docx', 'unreadable', 'unreadable', 'unreadable', 'unreadable', 'size', 'normal.docx']);
  for (const [index, expected] of [[0, /Heading1.*회의록.*<w:tbl>.*00123.*완료/], [1, /Heading1.*日本語 😀/]]) {
    const zip = await JSZip.loadAsync(rows[index].output.bytes, { checkCRC32: true });
    assert.match(await zip.file('word/document.xml').async('string'), expected);
  }
});
