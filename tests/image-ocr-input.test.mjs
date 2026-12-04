import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { test } from 'node:test';
import ts from 'typescript';

function load(path, deps = {}) {
  const source = fs.readFileSync(new URL(path, import.meta.url), 'utf8');
  const { outputText } = ts.transpileModule(source, { compilerOptions: {
    target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS,
  } });
  const exports = {};
  vm.runInNewContext(outputText, { exports, require: key => deps[key] });
  return exports;
}
const { imageOcrType, imageOcrName, transferImage, ImageInputError } = load('../src/lib/image-ocr-input.ts', {
  './embedded-raster': load('../src/lib/embedded-raster.ts'),
});
function png(w, h) {
  const buf = new ArrayBuffer(26);
  const v = new DataView(buf);
  [0x89504e47, 0x0d0a1a0a, 13, 0x49484452, w, h].forEach((n, i) => v.setUint32(i * 4, n));
  return buf;
}
function jpeg(w, h) {
  const buf = new ArrayBuffer(28);
  const v = new DataView(buf);
  v.setUint16(0, 0xffd8);
  v.setUint16(2, 0xffc2);
  v.setUint16(4, 9);
  v.setUint16(7, h);
  v.setUint16(9, w);
  v.setUint16(26, 0xffd9);
  return buf;
}

test('whitelists bounded PNG and JPEG headers before browser decoding', () => {
  assert.equal(imageOcrType(png(4000, 4000)), 'image/png');
  assert.equal(imageOcrType(jpeg(8192, 1200)), 'image/jpeg');
  assert.throws(() => imageOcrType(png(4001, 4000)), /화소/);
  assert.throws(() => imageOcrType(jpeg(8193, 100)), /화소/);
  assert.throws(() => imageOcrType(png(0, 800)), /화소/);
  assert.throws(() => imageOcrType(new ArrayBuffer(0)), /PNG 또는 JPG/);
  assert.throws(() => imageOcrType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>').buffer), /PNG 또는 JPG/);
});
test('download names retain Korean and remove path characters', () => {
  assert.equal(imageOcrName('한글 사진.jpeg'), '한글 사진-ocr.md');
  assert.equal(imageOcrName('a/b:c.PNG'), 'a_b_c-ocr.md');
  assert.equal(imageOcrName('.png'), 'image-ocr.md');
  assert.equal(Array.from(imageOcrName('한'.repeat(200) + '.png')).length, 103);
});

test('paste and drop accept one local PNG/JPG and never inspect text or URLs', () => {
  const png = { type: 'image/png', name: 'screenshot.png' };
  const jpg = { type: '', name: '시험.JPG' };
  assert.equal(transferImage({ files: [png], getData() { throw new Error('not a local file'); } }), png);
  assert.equal(transferImage({ files: [jpg] }), jpg);
  assert.equal(transferImage({ files: [] }), undefined);
  assert.equal(transferImage({ files: [png, jpg] }), undefined);
  assert.equal(transferImage({ files: [{ type: 'image/svg+xml', name: 'vector.png' }] }), undefined);
});

test('image input error kinds keep Korean defaults and provide English recovery', () => {
  const labels = { size: /12 MiB/, rotation: /rotation/, bounds: /16 megapixels/, type: /valid PNG or JPG/, decodedBounds: /smaller file/ };
  for (const [code, hint] of Object.entries(labels)) {
    const error = new ImageInputError(code);
    assert.match(error.localized('en'), hint);
    assert.equal(error.localized('ko'), error.message);
    assert.match(error.message, /[가-힣]/);
  }
  assert.throws(() => imageOcrType(png(8193, 1)), error => error instanceof ImageInputError && error.code === 'bounds');
  assert.throws(() => imageOcrType(new ArrayBuffer(0)), error => error instanceof ImageInputError && error.code === 'type');
});
