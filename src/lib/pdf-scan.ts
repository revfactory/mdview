import { hasPdfHeader, PDF_HEADER_SEARCH_BYTES, validatePdfFileMeta } from './pdf-file';
import {
  SCAN_MAX_BYTES, SCAN_MAX_SOURCE_PAGES, scanRasterScale, validScanPageSubset, validScanRange,
  type ScanPage, type ScanRange, type ScanRotation, type ScanMode,
} from './pdf-scan-output';
import type { PDFDocumentLoadingTask, PDFDocumentProxy, PDFPageProxy } from './pdfjs';

import { ocrClient, ScanWorkerError } from './local-ocr-worker';

class ScanInputError extends Error {
  constructor(message: string, readonly english: string) { super(message); }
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

export function describeScanError(error: unknown, locale: "ko" | "en" = "ko") {
  const en = locale === "en";
  if (error instanceof ScanInputError) return en ? error.english : error.message;
  const name = typeof error === 'object' && error !== null && 'name' in error ? error.name : '';
  if (name === 'PasswordException') return en ? 'Password-protected PDFs cannot be converted.' : '암호로 보호된 PDF는 변환할 수 없습니다.';
  if (name === 'InvalidPDFException') return en ? 'This PDF is damaged or invalid.' : '손상되었거나 올바르지 않은 PDF입니다.';
  if (error instanceof ScanWorkerError) return en ? 'Could not load or run OCR. Check your connection and try again.' : 'OCR 파일을 불러오거나 실행하지 못했습니다. 연결을 확인하고 다시 시도해 주세요.';
  return en ? 'Could not process this PDF. Check that the original opens normally.' : '스캔 PDF를 처리하지 못했습니다. 원본이 정상적으로 열리는지 확인해 주세요.';
}

type ScanResult = { pages: ScanPage[]; totalPages: number };

type ConvertOptions = {
  signal: AbortSignal;
  range: ScanRange;
  rotation: ScanRotation;
  mode?: ScanMode;
  retry?: { numbers: readonly number[]; totalPages: number };
  progress(current: number, stage: 'read' | 'ocr'): void;
};

export async function scanPdf(file: File, { signal, range, rotation, mode = 'auto', retry, progress }: ConvertOptions): Promise<ScanResult> {
  signal.throwIfAborted();
  if (!validScanRange(range) || ![0, 90, 180, 270].includes(rotation) || (mode !== 'auto' && mode !== 'all-image')) throw new ScanInputError('원본 순서 기준으로 최대 5페이지를 선택하세요.', 'Choose up to five consecutive pages from the original PDF.');
  const numbers = retry ? [...retry.numbers] :
    Array.from({ length: range.end - range.start + 1 }, (_, i) => range.start + i);
  if (retry && (!validScanPageSubset(range, numbers) || !Number.isSafeInteger(retry.totalPages) ||
      retry.totalPages < range.end || retry.totalPages > SCAN_MAX_SOURCE_PAGES)) {
    throw new ScanInputError('다시 인식할 페이지 범위를 확인하세요.', 'Check the page range to retry.');
  }
  return withScanPdf(file, signal, async pdf => {
    const { readPageText } = await import('./pdfjs');
    signal.throwIfAborted();
    let engine: ReturnType<typeof ocrClient> | undefined;
    try {
      if (range.end > pdf.numPages) throw new ScanInputError(`이 PDF는 ${pdf.numPages}페이지입니다. 범위를 확인하세요.`,
        `This PDF has ${pdf.numPages} ${pdf.numPages === 1 ? "page" : "pages"}. Check the page range.`);
      if (retry && retry.totalPages !== pdf.numPages) {
        throw new ScanInputError('원본 PDF의 페이지 수가 달라졌습니다. 새로 인식해 주세요.', 'The PDF page count changed. Start a new scan.');
      }
      const pages: ScanPage[] = [];
      let workerError = false;
      for (const number of numbers) {
        signal.throwIfAborted();
        progress(number, 'read');
        let page: PDFPageProxy | undefined;
        let originalText = '';
        const unavailable = (state: 'empty' | 'failed'): ScanPage =>
          originalText ? { number, state: 'original-fallback', text: originalText } : { number, state };
        try {
          page = await pdf.getPage(number);
          signal.throwIfAborted();
          try {
            const original = await readPageText(page);
            signal.throwIfAborted();
            const text = original.items.map(item => item.str + (item.hasEOL ? '\n' : ' ')).join('').trim();
            if (mode === 'auto' && text) {
              pages.push(text.length > 150_000 ? { number, state: 'failed' } : { number, state: 'original', text });
              continue;
            }
            if (text.length <= 150_000) originalText = text;
          } catch (error) {
            // Whole-page image recognition does not require a readable PDF text layer.
            signal.throwIfAborted();
            if (mode === 'auto') throw error;
          }
          if (workerError) { pages.push(unavailable('failed')); continue; }
          progress(number, 'ocr');
          const png = await rasterize(page, rotation, signal);
          engine ??= ocrClient(signal);
          const result = await engine.recognize(png);
          signal.throwIfAborted();
          const recognized = result.text.trim();
          pages.push(recognized ? {
            number, text: recognized, state: result.confidence < 70 ? 'low-confidence' : 'recognized',
          } : unavailable('empty'));
        } catch (error) {
          signal.throwIfAborted();
          if (error instanceof ScanWorkerError) workerError = true;
          pages.push(unavailable('failed'));
        } finally {
          page?.cleanup();
        }
      }
      if (workerError && !pages.some(page => 'text' in page)) throw new ScanWorkerError();
      return { pages, totalPages: pdf.numPages };
    } finally {
      engine?.close();
    }
  });
}

/** Count only the pages: no text extraction, rasterization or OCR. */
export function probeScanPdfPageCount(file: File, signal: AbortSignal) {
  return withScanPdf(file, signal, pdf => pdf.numPages);
}

async function withScanPdf<T>(file: File, signal: AbortSignal, handle: (pdf: PDFDocumentProxy) => T | Promise<T>): Promise<T> {
  signal.throwIfAborted();
  const fileError = validatePdfFileMeta(file);
  if (fileError) throw new ScanInputError(fileError, file.size === 0 ? "This file is empty." : "Choose a PDF file up to 25 MB.");
  if (file.size > SCAN_MAX_BYTES) throw new ScanInputError('25 MB 이하의 PDF만 열 수 있습니다.', 'Choose a PDF up to 25 MB.');
  const head = new Uint8Array(await file.slice(0, PDF_HEADER_SEARCH_BYTES).arrayBuffer());
  signal.throwIfAborted();
  if (!hasPdfHeader(head)) throw new ScanInputError('올바른 PDF 파일을 선택하세요.', 'Choose a valid PDF file.');
  const { openPdfDocument } = await import('./pdfjs');
  signal.throwIfAborted();
  const bytes = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  let task: PDFDocumentLoadingTask | undefined;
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
    if (pdf.numPages > SCAN_MAX_SOURCE_PAGES) throw new ScanInputError('원본은 최대 2,000페이지까지 열 수 있습니다.', 'The PDF can have up to 2,000 pages.');
    return await handle(pdf);
  } finally {
    signal.removeEventListener('abort', close);
    close();
  }
}
