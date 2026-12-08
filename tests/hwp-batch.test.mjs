import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
const source = readFileSync(new URL('../src/lib/hwp-batch.ts', import.meta.url), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { hasLegacyHwpmlHeader, LegacyHwpmlError, HWPML_PREFIX_BYTES, convertHwpBatch, reserveBatchOutputName, validateHwpBatch, HWP_BATCH_MAX_FILES, HWP_BATCH_MAX_FILE_BYTES,
  HWP_BATCH_MAX_INPUT_BYTES, HWP_BATCH_MAX_OUTPUT_BYTES } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
const file = (name, size = 100) => ({ name, size });

test('batch uses a flat archive namespace and reserves portable names without overwrite', () => {
  const used = new Set();
  assert.equal(reserveBatchOutputName('회의록.HWP', used), '회의록.md');
  assert.equal(reserveBatchOutputName('회의록'.normalize('NFD') + '.hwpx', used), '회의록 (2).md');
  assert.equal(reserveBatchOutputName('REPORT.hwp', used), 'REPORT.md');
  assert.equal(reserveBatchOutputName('report.hwpx', used), 'report (2).md');
  assert.equal(reserveBatchOutputName('CON.hwp', used), '_CON.md');
  assert.equal(reserveBatchOutputName('aux.txt.hwpx', used), '_aux.txt.md');
  assert.equal(reserveBatchOutputName('..\\label/컨트롤\u202e.hwp', used), '_label_컨트롤_.md');
  assert.equal(reserveBatchOutputName('.. .hwpx', used), '문서.md');
  assert.ok(new TextEncoder().encode(reserveBatchOutputName('🙂'.repeat(90) + '.hwp', used)).byteLength <= 250);
});

test('rejects invalid entire selection without starting a parser', async () => {
  assert.throws(() => validateHwpBatch([]), { code: 'count' });
  assert.throws(() => validateHwpBatch(Array(HWP_BATCH_MAX_FILES + 1).fill(file('a.hwp'))), { code: 'count' });
  let calls = 0;
  await assert.rejects(convertHwpBatch([file('a.hwp', HWP_BATCH_MAX_INPUT_BYTES), file('b.hwpx')], {
    parse: async () => { calls++; return { content: '본문', warnings: [] }; },
  }), { code: 'total-size' });
  assert.equal(calls, 0);
});

test('serial work retains successful output, warnings, input order, and independent failures', async () => {
  const seen = [], steps = [];
  const inputs = ['첫 문서.hwp','failed.hwpx','첫 문서.hwpx','not.pdf','empty.hwp','too-big.hwp'];
  const items = await convertHwpBatch(inputs.map(name => file(name, name === 'too-big.hwp' ? HWP_BATCH_MAX_FILE_BYTES + 1 : 100)), {
    async parse(input) {
      seen.push(input.name);
      await Promise.resolve();
      if (input.name === 'failed.hwpx') throw new Error('private error details');
      return { content: input.name === 'empty.hwp' ? ' ' : '한국어 | 42', warnings: ['예제 경고'] };
    },
    onProgress: (done, total) => steps.push([done, total]),
  });
  assert.deepEqual(items.map(x => x.fileName), inputs);
  assert.deepEqual(seen, ['첫 문서.hwp','failed.hwpx','첫 문서.hwpx','empty.hwp']);
  assert.deepEqual(items.map(x => x.outputName || x.error), ['첫 문서.md','unreadable','첫 문서 (2).md','format','empty','size']);
  assert.deepEqual(items[2].warnings, ['예제 경고']);
  assert.deepEqual(steps, Array.from({ length: 7 }, (_, i) => [i, 6]));
  assert.doesNotMatch(JSON.stringify(items), /private error details/);
});

test('counts output in UTF-8 bytes, limit failure still permits a smaller later file', async () => {
  const oversized = '가'.repeat(Math.floor(HWP_BATCH_MAX_OUTPUT_BYTES / 3) + 1);
  const items = await convertHwpBatch([file('big.hwp'),file('small.hwp')], {
    parse: async file => ({ content: file.name.startsWith('big') ? oversized : '정상', warnings: [] }),
  });
  assert.equal(items[0].error, 'output-limit');
  assert.equal(items[1].markdown, '정상');
});

test('abort prevents partial results and next parser starts', async () => {
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(convertHwpBatch([file('a.hwp'), file('b.hwpx')], {
    signal: controller.signal,
    async parse(_file, passed) {
      assert.equal(passed, controller.signal);
      calls++;
      controller.abort();
      throw new Error('worker terminated');
    },
  }), { name: 'AbortError' });
  assert.equal(calls, 1);
});

test('legacy HWPML diagnosis is limited to a complete bounded HWPML 2.x opening tag', () => {
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="no"?><HWPML Style="embed" SubVersion="9.0.1.0" Version="2.9"><HEAD/>';
  const encode = value => new TextEncoder().encode(value).buffer;
  for (const fixture of [xml, '\uFEFF' + xml, "\n<HWPML Version='2.0'><HEAD/>"]) {
    assert.equal(hasLegacyHwpmlHeader(encode(fixture)), true);
  }
  for (const fixture of [
    '<?xml version="1.0"?><root><HWPML Version="2.9"></HWPML></root>',
    '<!-- <HWPML Version="2.9"> -->', '<!DOCTYPE HWPML SYSTEM "unused"><HWPML Version="2.9">',
    "<HWPML Note='Version=\"2.9\"'>", '<HWPML SubVersion="2.9">', '<HWPML Version="2.9" Version="2.9">',
    '<HWPMLDocument Version="2.9">', '<HWPML Version="1.0">', '<HWPML Version="2.9"' + ' '.repeat(HWPML_PREFIX_BYTES) + '>',
    'PK\u0003\u0004' + xml,
  ]) assert.equal(hasLegacyHwpmlHeader(encode(fixture)), false, fixture.slice(0, 85));
  assert.equal(hasLegacyHwpmlHeader(Uint8Array.of(0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1).buffer), false);
});

test('recognized HWPML gets its own row without interrupting successes or exposing worker errors', async () => {
  const items = await convertHwpBatch(['legacy.hwp', 'good.hwpx', 'other.hwp', 'good.hwp'].map(name => file(name)), {
    async parse(input) {
      if (input.name === 'legacy.hwp') throw new LegacyHwpmlError();
      if (input.name === 'other.hwp') throw new Error('private parser details');
      return { content: '본문', warnings: [] };
    },
  });
  assert.deepEqual(items.map(item => item.error ?? item.outputName), ['legacy-hwpml', 'good.md', 'unreadable', 'good (2).md']);
  assert.doesNotMatch(JSON.stringify(items), /private parser details/);
});
