import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { dirname } from 'node:path';

const destination = new URL('../public/ocr-v7/runtime/', import.meta.url);
const deps = new URL('../node_modules/', import.meta.url);
const entries = [
  ['tesseract.js/dist/tesseract.esm.min.js', 'tesseract.esm.min.js', '64871d76c75609fd5413b88a8171e2ef40deedd77d5875ba23df104b2d05eb29'],
  ['tesseract.js/dist/worker.min.js', 'worker.min.js', '576b7df7e3393e137e51849357c9adb53fe7ac1bb69bfa06cf3d61520f182c6d'],
  ['tesseract.js-core/tesseract-core-lstm.wasm.js', 'core/tesseract-core-lstm.wasm.js', 'eef5f8b2f8e20e150680b20adaec4a60babafee3adbe8a94583c81fee46e8680'],
  ['tesseract.js-core/tesseract-core-relaxedsimd-lstm.wasm.js', 'core/tesseract-core-relaxedsimd-lstm.wasm.js', '861a536cf9ef8e63cb644d57bab39c388f37f7d6b6f60024b741c5f6b39a59b3'],
  ['tesseract.js-core/tesseract-core-simd-lstm.wasm.js', 'core/tesseract-core-simd-lstm.wasm.js', 'c58b46a4c796c0b8afccf77591d5b875b6896b45d402bbce8caa6f5362447b38'],
  ['@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', 'lang/eng.traineddata.gz', '45b4cb346724ac1774f1c36f42f182b887bcdb28ebe63e6fff90ac41f3fcff91'],
  ['@tesseract.js-data/kor/4.0.0_best_int/kor.traineddata.gz', 'lang/kor.traineddata.gz', '78c21276ab14c9bb734d83be1055d9fe5469a4e7e977c51ad385be5737e61126'],
];
for (const [sourcePath, outputPath, expected] of entries) {
  const source = new URL(sourcePath, deps);
  const bytes = await readFile(source);
  if (createHash('sha256').update(bytes).digest('hex') !== expected) throw new Error(`OCR asset digest mismatch: ${sourcePath}`);
  const output = new URL(outputPath, destination);
  await mkdir(dirname(fileURLToPath(output)), { recursive: true });
  await copyFile(source, output);
}
// These package licenses and bundled third-party notices are shipped next to
// the unmodified upstream runtime. Model provenance is recorded in NOTICE.txt.
for (const [source, output] of [
  ['tesseract.js/LICENSE.md', 'tesseract-LICENSE.md'],
  ['tesseract.js-core/LICENSE', 'core/LICENSE'],
  ['tesseract.js/dist/worker.min.js.LICENSE.txt', 'worker.min.js.LICENSE.txt'],
  ['tesseract.js/dist/tesseract.min.js.LICENSE.txt', 'tesseract.esm.min.js.LICENSE.txt'],
]) {
  await copyFile(new URL(source, deps), new URL(output, destination));
}
