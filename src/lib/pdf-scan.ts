import { hasPdfHeader, PDF_HEADER_SEARCH_BYTES, validatePdfFileMeta } from './pdf-file';
import {
  SCAN_MAX_BYTES, SCAN_MAX_SOURCE_PAGES, scanRasterScale, validScanRange,
  type ScanPage, type ScanRange, type ScanRotation,
} from './pdf-scan-output';
import type { PDFDocumentLoadingTask, PDFPageProxy } from './pdfjs';

class ScanInputError extends Error {}
class ScanWorkerError extends Error {}
type Recognized = { text: string; confidence: number };

function ocrClient(signal: AbortSignal) {
  const worker = new Worker('/ocr-v7/relay.mjs', { type: 'module' });
  const origin = window.location.origin;
  let pending: { resolve(value: Recognized): void; reject(reason: unknown): void } | undefined;
  let disposed = false;
  const close = (reason: unknown = new ScanWorkerError()) => {
    if (disposed) return;
    disposed = true;
    worker.terminate();
    signal.removeEventListener('abort', cancel);
    pending?.reject(reason);
    pending = undefined;
  };
  const cancel = () => close(signal.reason);
  signal.addEventListener('abort', cancel, { once: true });
  worker.onerror = () => close();
  worker.onmessageerror = () => close();
  worker.onmessage = event => {
    // Dedicated Worker: the implicit port is the one opened above.
    if (!event.isTrusted || event.origin !== origin || event.source !== null || !pending) return;
    const result: unknown = event.data;
    if (typeof result !== 'object' || !result || !('kind' in result)
      || result.kind !== 'result' || !('text' in result) || typeof result.text !== 'string'
      || result.text.length > 150_000 || !('confidence' in result)
      || typeof result.confidence !== 'number' || !Number.isFinite(result.confidence)
      || result.confidence < 0 || result.confidence > 100) {
      close();
      return;
    }
    const resolve = pending.resolve;
    pending = undefined;
    resolve({ text: result.text, confidence: result.confidence });
  };
  return {
    recognize(png: Blob): Promise<Recognized> {
      signal.throwIfAborted();
      if (disposed || pending) throw new ScanWorkerError();
      return new Promise((resolve, reject) => {
        pending = { resolve, reject };
        try { worker.postMessage({ kind: 'recognize', png }); }
        catch { close(); }
      });
    },
    close,
  };
}

async function rasterize(page: PDFPageProxy, extraRotation: ScanRotation, signal: AbortSignal) {
  signal.throwIfAborted();
  const rotation = (page.rotate + extraRotation) % 360;
  const unit = page.getViewport({ scale: 1, rotation });
  const scale = scanRasterScale(unit.width, unit.height);
  if (!scale) throw new Error('Invalid page dimensions');
  const viewport = page.getViewport({ scale, rotation });
  const canvas = document.createElement('canvas');
  canvas.width = Math.floor(viewport.width);
  canvas.height = Math.floor(viewport.height);
  try {
    const rendering = page.render({ canvas, viewport, background: '#fff' });
    const stop = () => rendering.cancel();
    signal.addEventListener('abort', stop, { once: true });
    try { await rendering.promise; }
    finally { signal.removeEventListener('abort', stop); }
    signal.throwIfAborted();
    const png = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Page image unavailable')), 'image/png');
    });
    signal.throwIfAborted();
    return png;
  } finally {
    canvas.width = canvas.height = 0;
  }
}

export function describeScanError(error: unknown) {
  if (error instanceof ScanInputError) return error.message;
  const name = typeof error === 'object' && error !== null && 'name' in error ? error.name : '';
  if (name === 'PasswordException') return '암호로 보호된 PDF는 변환할 수 없습니다.';
  if (name === 'InvalidPDFException') return '손상되었거나 올바르지 않은 PDF입니다.';
  if (error instanceof ScanWorkerError) return 'OCR 파일을 불러오거나 실행하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.';
  return '스캔 PDF를 처리하지 못했습니다. 원본이 정상적으로 열리는지 확인해 주세요.';
}

type ConvertOptions = {
  signal: AbortSignal;
  range: ScanRange;
  rotation: ScanRotation;
  progress(current: number, stage: 'read' | 'ocr'): void;
};

export async function scanPdf(file: File, { signal, range, rotation, progress }: ConvertOptions): Promise<ScanPage[]> {
  signal.throwIfAborted();
  if (!validScanRange(range) || ![0, 90, 180, 270].includes(rotation)) throw new ScanInputError('원본 순서 기준으로 최대 5페이지를 선택하세요.');
  const fileError = validatePdfFileMeta(file);
  if (fileError) throw new ScanInputError(fileError);
  if (file.size > SCAN_MAX_BYTES) throw new ScanInputError('25 MB 이하의 PDF만 열 수 있습니다.');
  const head = new Uint8Array(await file.slice(0, PDF_HEADER_SEARCH_BYTES).arrayBuffer());
  signal.throwIfAborted();
  if (!hasPdfHeader(head)) throw new ScanInputError('올바른 PDF 파일을 선택하세요.');
  const { openPdfDocument, readPageText } = await import('./pdfjs');
  signal.throwIfAborted();
  const bytes = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  let task: PDFDocumentLoadingTask | undefined;
  let engine: ReturnType<typeof ocrClient> | undefined;
  let closed = false;
  const close = () => {
    if (!task || closed) return;
    closed = true;
    try { void Promise.resolve(task.destroy()).catch(() => {}); } catch {}
  };
  signal.addEventListener('abort', close, { once: true });
  try {
    // Bounds the largest embedded bitmap, in addition to our output canvas.
    task = await openPdfDocument(bytes, { maxImageSize: 24_000_000 });
    if (signal.aborted) {
      void task.promise.catch(() => {});
      signal.throwIfAborted();
    }
    const pdf = await task.promise;
    signal.throwIfAborted();
    if (pdf.numPages > SCAN_MAX_SOURCE_PAGES) throw new ScanInputError('원본은 최대 2,000페이지까지 열 수 있습니다.');
    if (range.end > pdf.numPages) throw new ScanInputError(`이 PDF는 ${pdf.numPages}페이지입니다. 범위를 확인하세요.`);
    const pages: ScanPage[] = [];
    let workerError = false;
    for (let number = range.start; number <= range.end; number++) {
      signal.throwIfAborted();
      progress(number, 'read');
      let page: PDFPageProxy | undefined;
      try {
        page = await pdf.getPage(number);
        signal.throwIfAborted();
        const original = await readPageText(page);
        signal.throwIfAborted();
        const text = original.items.map(item => item.str + (item.hasEOL ? '\n' : ' ')).join('').trim();
        if (text) {
          if (text.length > 150_000) pages.push({ number, state: 'failed' });
          else pages.push({ number, state: 'original', text });
          continue;
        }
        if (workerError) { pages.push({ number, state: 'failed' }); continue; }
        progress(number, 'ocr');
        const png = await rasterize(page, rotation, signal);
        engine ??= ocrClient(signal);
        const result = await engine.recognize(png);
        signal.throwIfAborted();
        const recognized = result.text.trim();
        pages.push(recognized ? {
          number, text: recognized, state: result.confidence < 70 ? 'low-confidence' : 'recognized',
        } : { number, state: 'empty' });
      } catch (error) {
        signal.throwIfAborted();
        if (error instanceof ScanWorkerError) workerError = true;
        pages.push({ number, state: 'failed' });
      } finally {
        page?.cleanup();
      }
    }
    if (workerError && !pages.some(page => 'text' in page)) throw new ScanWorkerError();
    return pages;
  } finally {
    signal.removeEventListener('abort', close);
    engine?.close();
    close();
  }
}
