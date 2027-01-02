import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { marked } from 'marked';
import ts from 'typescript';

function moduleUrl(file, replace = s => s) {
  const source = replace(readFileSync(new URL('../src/lib/' + file + '.ts', import.meta.url), 'utf8'));
  const js = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext,
  } }).outputText;
  return 'data:text/javascript;base64,' + Buffer.from(js).toString('base64');
}
const { makeLocalMarkdownBundle, LOCAL_MARKDOWN_BUNDLE_MAX_BYTES } = await import(moduleUrl('local-markdown-bundle',
  s => s.replace('./source-bundle-text', moduleUrl('source-bundle-text'))));

const good = (file, text, warning = false, kind = 'markdown') =>
  ({ file, output: { name: 'result.md', kind, warning, bytes: new TextEncoder().encode(text) } });

test('bundle groups exact markdown bytes in input order, excluding partial, failed and non-Markdown outputs', async () => {
  const a = good('회의\u202e\n정리.pdf', '\uFEFF# 첫 보고\r\n\r\n~~~\r\n\x60\x60\x60\x60\r\n내용 0012\r\n');
  const b = good('회의 정리.docx', '# 다음 보고\n\n표 | 값\n--- | ---\nA | 00123');
  const out = makeLocalMarkdownBundle([a, good('PARTIAL.pdf', 'partial marker', true),
    { file: 'FAIL.docx', error: 'failed' }, good('WORD.docx', 'word marker', false, 'docx'), b], true);
  assert.equal(out.kind, 'ready');
  assert.equal(out.blob.type, 'text/markdown;charset=utf-8');
  const bytes = Buffer.from(await out.blob.arrayBuffer());
  const text = bytes.toString('utf8');
  assert.equal(out.text, text);
  assert.deepEqual(Buffer.from(out.text, 'utf8'), bytes);
  assert.ok(bytes.indexOf(a.output.bytes) >= 0);
  assert.ok(bytes.indexOf(b.output.bytes) > bytes.indexOf(a.output.bytes));
  assert.match(text, /포함 2개 · 제외 3개/);
  assert.match(text, /원본 파일: 회의  정리\.pdf/);
  assert.match(text, /원본 파일: 회의 정리\.docx/);
  assert.doesNotMatch(text, /PARTIAL|FAIL|WORD|marker|\u202e/);
  const tokens = marked.lexer(text);
  assert.deepEqual(tokens.filter(t => t.type === 'heading').map(t => t.text),
    ['문서 마크다운 묶음', '문서 1', '문서 2']);
  assert.equal(tokens.filter(t => t.type === 'code').length, 2);
});

test('requires two complete Markdown outputs and caps exact Blob bytes including headings and fences', () => {
  const a = good('표.pdf', '가');
  const b = good('표.docx', '나');
  assert.deepEqual(makeLocalMarkdownBundle([a, good('partial.pdf', '결과', true)]), { kind: 'too-few' });
  const ordinary = makeLocalMarkdownBundle([a, b]);
  assert.equal('text' in ordinary, false);
  const baseline = ordinary.blob.size;
  const pad = LOCAL_MARKDOWN_BUNDLE_MAX_BYTES - baseline;
  assert.equal(makeLocalMarkdownBundle([good('표.pdf', '가' + 'a'.repeat(pad)), b]).blob.size, LOCAL_MARKDOWN_BUNDLE_MAX_BYTES);
  assert.deepEqual(makeLocalMarkdownBundle([good('표.pdf', '가' + 'a'.repeat(pad + 1)), b], true), { kind: 'size' });
});

test('English bundle only localizes its wrapper, preserving all source bytes and ordering', async () => {
  const a = good('Original.hwpx', '# 자료\n00123\n');
  const b = good('Second.pdf', '# Meeting\nA | B\n');
  const out = makeLocalMarkdownBundle([a, good('partial.pdf', 'Should not be included', true), b], true, 'en');
  assert.equal(out.kind, 'ready');
  const bytes = Buffer.from(await out.blob.arrayBuffer());
  assert.equal(out.text, bytes.toString('utf8'));
  assert.ok(bytes.indexOf(a.output.bytes) > 0);
  assert.ok(bytes.indexOf(b.output.bytes) > bytes.indexOf(a.output.bytes));
  assert.match(out.text, /^# Markdown document bundle\n\nIncluded: 2 · Excluded: 1\n/);
  assert.match(out.text, /## Document 1[\s\S]*Original file: Original\.hwpx[\s\S]*## Document 2[\s\S]*Original file: Second\.pdf/);
  assert.doesNotMatch(out.text, /partial\.pdf|Should not be included/);
});

test('Word clipboard text has the same bounded bytes as download and remains available without a ZIP', async () => {
  const inputs = [good('첫 Word.docx', '# 제목\n00123'), good('Second.docx', '# Memo\n00456'),
    good('Partial.docx', 'excluded content', true), { file: 'Broken.docx', error: 'unreadable' }];
  const zippedIndependent = makeLocalMarkdownBundle(inputs, true, 'ko');
  assert.equal(zippedIndependent.kind, 'ready');
  assert.deepEqual(Buffer.from(zippedIndependent.text), Buffer.from(await zippedIndependent.blob.arrayBuffer()));
  assert.match(zippedIndependent.text, /원본 파일: 첫 Word\.docx[\s\S]*00123[\s\S]*원본 파일: Second\.docx[\s\S]*00456/);
  assert.doesNotMatch(zippedIndependent.text, /excluded content|Partial\.docx|Broken\.docx/);
  const remaining = LOCAL_MARKDOWN_BUNDLE_MAX_BYTES - zippedIndependent.blob.size;
  inputs[0] = good('첫 Word.docx', '# 제목\n00123' + 'x'.repeat(remaining));
  const bounded = makeLocalMarkdownBundle(inputs, true, 'ko');
  assert.equal(bounded.kind, 'ready');
  assert.equal(Buffer.byteLength(bounded.text), LOCAL_MARKDOWN_BUNDLE_MAX_BYTES);
  inputs[0] = good('첫 Word.docx', '# 제목\n00123' + 'x'.repeat(remaining + 1));
  assert.deepEqual(makeLocalMarkdownBundle(inputs, true, 'ko'), { kind: 'size' });
});
