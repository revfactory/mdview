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
  vm.runInNewContext(outputText, { exports, File, require: key => deps[key] });
  return exports;
}
const { imageOcrType, imageOcrName, suggestsHeifPhoto, transferImage, readClipboardImage, ImageInputError } = load('../src/lib/image-ocr-input.ts', {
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
  assert.throws(() => imageOcrType(new ArrayBuffer(0)), /정지 WebP/);
  assert.throws(() => imageOcrType(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"></svg>').buffer), /정지 WebP/);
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
  const webp = {type: 'image/webp', name: 'download'};
  const noMime = {type: 'application/octet-stream', name: 'image.WEBP'};
  assert.equal(transferImage({files: [webp]}), webp);
  assert.equal(transferImage({files: [noMime]}), noMime);
  assert.equal(transferImage({ files: [] }), undefined);
  assert.equal(transferImage({ files: [png, jpg] }), undefined);
  assert.equal(transferImage({ files: [{ type: 'image/svg+xml', name: 'vector.png' }] }), undefined);
});

test('image input error kinds keep Korean defaults and provide English recovery', () => {
  const labels = { size: /12 MiB/, rotation: /rotation/, bounds: /16 megapixels/, heif: /Export a JPEG copy/, type: /valid PNG, JPG, or still WebP/, animated: /Animated WebP/, decodedBounds: /smaller file/ };
  for (const [code, hint] of Object.entries(labels)) {
    const error = new ImageInputError(code);
    assert.match(error.localized('en'), hint);
    assert.equal(error.localized('ko'), error.message);
    assert.match(error.message, /[가-힣]/);
  }
  assert.throws(() => imageOcrType(png(8193, 1)), error => error instanceof ImageInputError && error.code === 'bounds');
  assert.throws(() => imageOcrType(new ArrayBuffer(0)), error => error instanceof ImageInputError && error.code === 'type');
});

function le(n, length) {
  const bytes = Buffer.alloc(length);
  bytes.writeUIntLE(n, 0, length);
  return bytes;
}
function chunk(tag, data) {
  return Buffer.concat([Buffer.from(tag), le(data.length, 4), Buffer.from(data), Buffer.alloc(data.length % 2)]);
}
function riff(...chunks) {
  const payload = Buffer.concat([Buffer.from('WEBP'), ...chunks]);
  return Uint8Array.from(Buffer.concat([Buffer.from('RIFF'), le(payload.length, 4), payload])).buffer;
}
function vp8(w, h) {
  return chunk('VP8 ', Buffer.concat([Buffer.from([0x10, 0, 0, 0x9d, 0x01, 0x2a]), le(w, 2), le(h, 2)]));
}
function vp8l(w, h) {
  return chunk('VP8L', Buffer.concat([Buffer.from([0x2f]), le((w - 1) | ((h - 1) << 14), 4)]));
}
function vp8x(w, h, flags = 0) {
  return chunk('VP8X', Buffer.concat([Buffer.from([flags, 0, 0, 0]), le(w - 1, 3), le(h - 1, 3)]));
}

test('still WebP accepts bounded VP8, VP8L, and VP8X with a matching bitstream', () => {
  assert.equal(imageOcrType(riff(vp8(640, 480))), 'image/webp');
  assert.equal(imageOcrType(riff(vp8l(640, 480))), 'image/webp');
  assert.equal(imageOcrType(riff(vp8x(800, 300, 0x10), chunk('ALPH',[0,1,2]), vp8(800, 300))), 'image/webp');
  assert.equal(imageOcrType(riff(vp8x(8192, 100), vp8l(8192, 100), chunk('EXIF',[0]))), 'image/webp');
});

test('WebP rejects animated, inconsistent, truncated and oversized files before decode', () => {
  const check = (buffer, code) => assert.throws(() => imageOcrType(buffer), {code});
  check(riff(vp8x(4, 4, 2), vp8(4, 4)), 'animated');
  check(riff(vp8(4, 4), chunk('ANIM', [])), 'animated');
  check(riff(vp8x(640, 300), vp8l(641, 300)), 'type');
  check(riff(vp8x(640, 300), vp8(9000, 300)), 'type');
  check(riff(vp8l(4001, 4000)), 'bounds');
  check(riff(vp8(8193, 1)), 'bounds');
  check(riff(vp8x(100, 100)), 'type');
  check(riff(vp8(640, 300), vp8l(640, 300)), 'type');
  check(riff(vp8l(5, 5)).slice(0,-1), 'type');
  const malformed = riff(vp8l(5, 5));
  new DataView(malformed).setUint32(16, 0xffffffff, true);
  check(malformed, 'type');
});


test('HEIC hints never change the raster accept list or transfer allowlist', () => {
  for (const file of [
    { type: 'image/heic', name: 'photo' },
    { type: 'image/heif-sequence', name: 'photo' },
    { type: 'application/octet-stream', name: 'photo.HEIF' },
    { type: '', name: 'photo.HeIc' },
  ]) {
    assert.equal(suggestsHeifPhoto(file), true);
    assert.equal(transferImage({ files: [file] }), undefined);
  }
  const validJpeg = { type: 'image/jpeg', name: 'photo.heic' };
  assert.equal(suggestsHeifPhoto(validJpeg), false);
  assert.equal(transferImage({ files: [validJpeg] }), validJpeg);
  assert.equal(suggestsHeifPhoto({ type: 'image/svg+xml', name: 'photo.heic' }), false);
  assert.throws(() => imageOcrType(new TextEncoder().encode('....ftypheic').buffer), { code: 'type' });
});

test('explicit clipboard read requests only one supported raster payload, never its text or HTML alternatives', async () => {
  const types = [];
  const image = new Blob(['mock PNG bytes'], { type: 'image/png' });
  const clipboard = { async read() {
    return [{
      types: ['text/plain', 'text/html', 'image/png'],
      async getType(type) { types.push(type); return image; },
    }];
  }};
  const file = await readClipboardImage(clipboard, new AbortController().signal);
  assert.deepEqual(types, ['image/png']);
  assert.equal(file.name, 'clipboard-image.png');
  assert.equal(file.type, 'image/png');
  assert.equal(await file.text(), 'mock PNG bytes');
});

test('a stale clipboard permission prompt does not read bytes; text, multiple items and over-limit images fail closed', async () => {
  const controller = new AbortController();
  const before = { types: ['image/png'], getType() { throw Error('must not read the clipboard payload'); } };
  await assert.rejects(readClipboardImage({ async read() {
    controller.abort();
    return [before];
  } }, controller.signal), { name: 'AbortError' });
  const signal = new AbortController().signal;
  assert.equal(await readClipboardImage({ async read() { return [{ ...before, types: ['text/plain', 'image/svg+xml'] }]; } }, signal), undefined);
  assert.equal(await readClipboardImage({ async read() { return [before, before]; } }, signal), undefined);
  const big = { types: ['image/png'], async getType() { return new Blob([new Uint8Array(12 * 1024 * 1024 + 1)], { type: 'image/png' }); } };
  await assert.rejects(readClipboardImage({ async read() { return [big]; } }, signal), { code: 'size' });
});
