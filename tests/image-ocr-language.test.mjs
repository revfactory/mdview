import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import vm from 'node:vm';

const source = readFileSync(new URL('../public/ocr-v7/relay.mjs', import.meta.url), 'utf8')
  .replace(/^import Tesseract[^\n]*\n/, '')
  .replace('import.meta.url', JSON.stringify('https://mdview.example/ocr-v7/relay.mjs'));

function relay() {
  const models = [], responses = [];
  const self = { postMessage: value => responses.push(value) };
  const Tesseract = { async createWorker(languages) {
    models.push(Array.from(languages));
    return {
      async setParameters() {},
      async recognize() { return { data: { text: 'Synthetic OCR', confidence: 95 } }; },
    };
  } };
  vm.runInNewContext(source, { self, Tesseract, Blob, URL });
  return { models, responses, async recognize(language) {
    await self.onmessage({ isTrusted: true, origin: '', source: null, data: {
      kind: 'recognize', png: new Blob(['synthetic'], { type: 'image/png' }), language,
    } });
  } };
}

test('OCR relay loads only the requested language and keeps the older mixed default', async () => {
  for (const [language, expected] of [[undefined, ['kor', 'eng']], ['mixed', ['kor', 'eng']], ['eng', ['eng']], ['kor', ['kor']]]) {
    const worker = relay();
    await worker.recognize(language);
    await worker.recognize(language);
    assert.deepEqual(worker.models, [expected]);
    assert.equal(worker.responses.length, 2);
    assert.ok(worker.responses.every(response => response.kind === 'result'));
  }
});

test('OCR relay rejects unknown language without fetching a model and prevents silent model switching', async () => {
  const worker = relay();
  await worker.recognize('jpn');
  assert.equal(worker.responses[0].kind, 'error');
  assert.deepEqual(worker.models, []);
  await worker.recognize('eng');
  await worker.recognize('mixed');
  assert.deepEqual(worker.models, [['eng']]);
  assert.equal(worker.responses[1].kind, 'result');
  assert.equal(worker.responses[2].kind, 'error');
});
