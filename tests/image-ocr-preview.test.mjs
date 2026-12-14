import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/image-ocr.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
function harness({ width = 1200, height = 600, verify = () => 'image/png', duringDecode } = {}) {
  const calls = [];
  const canvas = {
    getContext: () => ({
      fillRect() {}, translate() {}, rotate(angle) { calls.push(['rotate', angle]); }, drawImage() {},
    }),
    toBlob(resolve) { resolve(new Blob(['qa'], { type: 'image/png' })); },
  };
  const exports = {};
  vm.runInNewContext(js, {
    exports, Blob,
    createImageBitmap: async () => {
      calls.push('decode');
      duringDecode?.();
      return { width, height, close() { calls.push('closeBitmap'); } };
    },
    document: { createElement: () => canvas },
    require(key) {
      if (key === './image-ocr-input') return {
        imageOcrType(bytes) { calls.push('validate'); return verify(bytes); },
        ImageInputError: class extends Error {},
        IMAGE_OCR_MAX_BYTES: 12 * 1024 * 1024, IMAGE_OCR_MAX_SIDE: 8192, IMAGE_OCR_MAX_PIXELS: 16_000_000,
      };
      if (key === './pdf-scan-output') return { scanRasterScale: () => 1 };
      if (key === './local-ocr-worker') return {
        ocrClient() {
          calls.push('createWorker');
          return { async recognize(_png, onRecognizing) { onRecognizing(); return { text: '  Report\r\n00123  ' }; }, close() { calls.push('closeWorker'); } };
        },
      };
      throw new Error(key);
    },
  });
  return { calls, canvas, ...exports };
}
const sample = new File(['fixture'], 'sample.png');
const signal = new AbortController().signal;

test('preview validates before decoding, caps the longest edge, clears raster memory, and never starts OCR', async () => {
  const h = harness();
  const result = await h.previewOcrImage(sample, signal);
  assert.equal(result.width, 480);
  assert.equal(result.height, 240);
  assert.equal(result.png.type, 'image/png');
  assert.deepEqual(h.calls.slice(0, 3), ['validate', 'decode', ['rotate', 0]]);
  assert.ok(h.calls.includes('closeBitmap'));
  assert.ok(!h.calls.includes('createWorker'));
  assert.equal(h.canvas.width, 0);
  assert.equal(h.canvas.height, 0);
});

test('invalid raster never reaches a decoder, and aborted decode closes the bitmap without starting OCR', async () => {
  const wrong = harness({ verify() { throw new Error('not a raster'); } });
  await assert.rejects(wrong.previewOcrImage(sample, signal), /not a raster/);
  assert.deepEqual(wrong.calls, ['validate']);

  const cancel = new AbortController();
  const h = harness({ duringDecode() { cancel.abort(); } });
  await assert.rejects(h.previewOcrImage(sample, cancel.signal), { name: 'AbortError' });
  assert.deepEqual(h.calls, ['validate', 'decode', 'closeBitmap']);
});

test('recognition still rotates the normal-size raster and starts the existing worker only after rendering', async () => {
  const h = harness();
  const result = await h.recognizeImage(sample, 90, 'eng', signal, {
    onPreparing: () => h.calls.push('preparing'),
    onRecognizing: () => h.calls.push('recognizing'),
  });
  assert.equal(result.text, 'Report\n00123');
  assert.ok(h.calls.some(call => Array.isArray(call) && call[1] === Math.PI / 2));
  assert.deepEqual(h.calls.slice(-4), ['preparing', 'createWorker', 'recognizing', 'closeWorker']);
  assert.ok(h.calls.indexOf('closeBitmap') < h.calls.indexOf('preparing'));
  assert.equal(h.calls.at(-1), 'closeWorker');
});
