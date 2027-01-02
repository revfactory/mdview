import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { marked } from 'marked';
import ts from 'typescript';

const helper = readFileSync(new URL('../src/lib/source-bundle-text.ts', import.meta.url), 'utf8');
const helperJs = ts.transpileModule(helper, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const helperUrl = 'data:text/javascript;base64,' + Buffer.from(helperJs).toString('base64');
const source = readFileSync(new URL('../src/lib/hwp-batch-source-bundle.ts', import.meta.url), 'utf8').replace('./source-bundle-text', helperUrl);
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { makeHwpSourceBundle, HWP_SOURCE_BUNDLE_MAX_BYTES } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));
const good = (fileName, markdown) => ({ fileName, markdown, outputName: 'result.md', warnings: [] });

test('preserves each successful source and original order without loose Markdown constructs', () => {
  const sources = [
    good('예시\n# 제목.hwpx', '# 첫째\n\n~~~\n표 | 값\n'),
    { fileName: '제외.hwp', error: 'unreadable' },
    good('두 번째.hwp', '둘째\n\n```python\n끝'),
  ];
  const out = makeHwpSourceBundle(sources);
  assert.equal(out.kind, 'ready');
  const text = out.parts.join('');
  const parsed = marked.lexer(text);
  assert.deepEqual(parsed.filter(t => t.type === 'heading').map(t => t.text), ['한글 문서 본문 묶음', '문서 1', '문서 3']);
  const blocks = parsed.filter(t => t.type === 'code');
  assert.equal(blocks.length, 2);
  assert.equal(blocks[0].text, '원본 파일: 예시 # 제목.hwpx\n\n' + sources[0].markdown.trimEnd());
  assert.equal(blocks[1].text, '원본 파일: 두 번째.hwp\n\n' + sources[2].markdown);
  assert.match(text, /성공 2개 · 제외 1개/);
  assert.doesNotMatch(text, /제외\.hwp/);
});

test('does not offer a bundle for one success; enforces actual UTF-8 limit including wrapper', () => {
  assert.deepEqual(makeHwpSourceBundle([good('A.hwp', 'A'), { fileName: 'bad.hwp', error: 'unreadable' }]), { kind: 'too-few' });
  const input = [good('A.hwp', 'a'), good('B.hwp', 'b')];
  const baseline = Buffer.byteLength(makeHwpSourceBundle(input).parts.join(''));
  const exact = [good('A.hwp', 'a'.repeat(1 + HWP_SOURCE_BUNDLE_MAX_BYTES - baseline)), input[1]];
  assert.equal(Buffer.byteLength(makeHwpSourceBundle(exact).parts.join('')), HWP_SOURCE_BUNDLE_MAX_BYTES);
  exact[0].markdown += '한';
  assert.deepEqual(makeHwpSourceBundle(exact), { kind: 'size' });
});

test('English HWP bundle labels original filenames without modifying Markdown payloads', () => {
  const a = '# HWP body\r\n\r\nFile 00123\r\n';
  const b = '## 한글 문서\n\n~~~\nText';
  const body = makeHwpSourceBundle([good('a.hwp', a), { fileName: 'bad.hwp', error: 'unreadable' }, good('b.hwpx', b)], 'en').parts.join('');
  assert.match(body, /^# Hancom Markdown source bundle\n\nIncluded: 2 · Excluded: 1\n/);
  assert.match(body, /## Document 1\n[\s\S]*Original file: a\.hwp/);
  assert.match(body, /## Document 3\n[\s\S]*Original file: b\.hwpx/);
  assert.ok(body.includes(a));
  assert.ok(body.includes(b));
  assert.doesNotMatch(body, /bad\.hwp/);
});
