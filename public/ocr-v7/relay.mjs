import Tesseract from './runtime/tesseract.esm.min.js';

const root = new URL('./runtime/', import.meta.url);
const asset = name => new URL(name, root).href;
const parentOrigin = self.location.origin;
let engine;
let busy = false;

function fail() {
  self.postMessage({ kind: 'error' });
}

// The only sender is the owner of this dedicated Worker port. An untrusted
// synthetic event or any other origin never reaches the OCR library.
self.onmessage = async event => {
  if (!event.isTrusted || event.origin !== parentOrigin || event.source !== null) return;
  const request = event.data;
  if (!request || request.kind !== 'recognize' || busy || !(request.png instanceof Blob)
    || request.png.type !== 'image/png' || request.png.size < 1 || request.png.size > 20 * 1024 * 1024) return;
  busy = true;
  try {
    if (!engine) {
      engine = await Tesseract.createWorker(['kor', 'eng'], 1, {
        workerPath: asset('worker.min.js'),
        corePath: asset('core'),
        langPath: asset('lang'),
        cacheMethod: 'none',
        workerBlobURL: false,
        errorHandler: fail,
      });
      await engine.setParameters({ tessedit_pageseg_mode: '3' });
    }
    const result = await engine.recognize(request.png);
    const { text, confidence } = result.data;
    if (typeof text !== 'string' || text.length > 150_000 || !Number.isFinite(confidence)) {
      fail();
    } else {
      self.postMessage({ kind: 'result', text, confidence });
    }
  } catch {
    fail();
  } finally {
    busy = false;
  }
};
