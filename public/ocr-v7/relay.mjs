import Tesseract from './runtime/tesseract.esm.min.js';

const root = new URL('./runtime/', import.meta.url);
const asset = name => new URL(name, root).href;
let engine;
let engineLanguage;
let busy = false;

function fail() {
  self.postMessage({ kind: 'error' });
}

// The only sender is the owner of this dedicated Worker port. An untrusted
// synthetic event or any other origin never reaches the OCR library.
self.onmessage = async event => {
  if (!event.isTrusted || event.origin !== '' || event.source !== null) return;
  const request = event.data;
  if (!request || request.kind !== 'recognize' || busy || !(request.png instanceof Blob)
    || request.png.type !== 'image/png' || request.png.size < 1 || request.png.size > 20 * 1024 * 1024) return;
  // Do not turn user input into a path or let a later request change the
  // language of an already initialized engine. Old clients omit the mode.
  const language = request.language === undefined ? 'mixed' : request.language;
  const languages = language === 'eng' ? ['eng'] : language === 'kor' ? ['kor']
    : language === 'mixed' ? ['kor', 'eng'] : null;
  if (!languages || (engine && engineLanguage !== language)) {
    fail();
    return;
  }
  busy = true;
  try {
    if (!engine) {
      engine = await Tesseract.createWorker(languages, 1, {
        workerPath: asset('worker.min.js'),
        corePath: asset('core'),
        langPath: asset('lang'),
        cacheMethod: 'none',
        workerBlobURL: false,
        errorHandler: fail,
      });
      engineLanguage = language;
      await engine.setParameters({ tessedit_pageseg_mode: '6' });
    }
    if (request.reportProgress === true) self.postMessage({ kind: 'recognizing' });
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
