import { formatFileSize, hasPdfHeader, isPdfFileName, PDF_HEADER_SEARCH_BYTES, pdfTitleFromFileName, validatePdfFileMeta } from './pdf-file';
import type { PdfMarkdownResult } from './pdf-to-markdown';
import type { PDFDocumentProxy } from './pdfjs';

export const PDF_DIRECT_MAX_BYTES = 25 * 1024 * 1024;
export const PDF_DIRECT_MAX_PAGES = 200;
export const PDF_DIRECT_MAX_SOURCE_PAGES = 2000;
export type PdfDirectRange = { start: number; end: number };
const MAX_MARKDOWN_LENGTH = 2_000_000;

interface ConvertOptions {
  signal: AbortSignal;
  range?: PdfDirectRange;
  password?: string;
  twoColumns?: boolean;
  pageHeadings?: boolean;
  locale?: 'ko' | 'en';
  onPageCount?: (count: number) => void;
  onProgress: (completed: number, total: number) => void;
}

export type PdfDirectFailure = { kind: 'no-text' | 'password' | 'other'; message: string }
  | { kind: 'needs-range'; message: string; pageCount: number };

export function describeDirectPdfFailure(error: unknown, locale: 'ko' | 'en' = 'ko', passwordTried = false): PdfDirectFailure {
  const name = error instanceof Error ? error.name : '';
  if (error instanceof NoPdfTextError) return { kind: 'no-text', message: error.message };
  if (error instanceof RangeRequiredError) return { kind: 'needs-range', message: error.message, pageCount: error.pageCount };
  if (error instanceof InputError) return { kind: 'other', message: error.message };
  if (name === 'PasswordException') {
    return { kind: 'password', message: passwordTried
      ? (locale === 'en' ? 'That password did not open the PDF. Try again.' : '암호가 올바르지 않습니다. 다시 입력해 주세요.')
      : (locale === 'en' ? 'This password-protected PDF requires its opening password.' : '이 PDF를 열려면 암호가 필요합니다.') };
  }
  if (locale === 'en') return { kind: 'other', message: name === 'InvalidPDFException' ? 'This PDF is damaged or invalid.' : 'Could not convert this PDF. Check that the original opens normally.' };
  if (name === 'InvalidPDFException') return { kind: 'other', message: '손상되었거나 올바르지 않은 PDF입니다.' };
  return { kind: 'other', message: 'PDF를 변환하지 못했습니다. 원본이 정상적으로 열리는지 확인해 주세요.' };
}

class InputError extends Error {}
class NoPdfTextError extends Error {}
class RangeRequiredError extends Error {
  constructor(message: string, readonly pageCount: number) { super(message); }
}

export function directPdfOutputName(input: string, range?: PdfDirectRange, locale: 'ko' | 'en' = 'ko') {
  const title = locale === 'en' && !input.replace(/\.pdf$/i, '').trim() ? 'Untitled' : pdfTitleFromFileName(input);
  const normalized = title.normalize('NFC')
    .replace(/[\p{C}<>:"/\\|?*]/gu, '_').replace(/^[. ]+|[. ]+$/g, '');
  // 45 Unicode code points are at most 180 UTF-8 bytes.
  const stem = Array.from(normalized).slice(0, 45).join('').replace(/[. ]+$/g, '');
  const safe = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem) ? `_${stem}` : stem;
  return `${safe || 'MDView'}${range ? `-p${range.start}${range.start === range.end ? '' : `-${range.end}`}` : ''}.md`;
}

/** Check metadata before changing the current selection; conversion still verifies PDF bytes. */
export function directPdfMetaError(file: { name: string; size: number; type?: string }, locale: 'ko' | 'en' = 'ko'): string | null {
  const t = (ko: string, en: string) => locale === 'en' ? en : ko;
  if (file.size > PDF_DIRECT_MAX_BYTES) {
    return t(`바로 변환은 ${formatFileSize(PDF_DIRECT_MAX_BYTES)} 이하의 PDF만 지원합니다.`, `This converter supports PDFs up to ${formatFileSize(PDF_DIRECT_MAX_BYTES)}.`);
  }
  const meta = validatePdfFileMeta(file);
  return meta && t(meta, !isPdfFileName(file.name) && file.type !== 'application/pdf' ? 'Choose a PDF file (.pdf).' : 'The file is empty.');
}

/** Offer the editor reader only for plausible PDFs above the direct converter limit. */
export function canOpenLargerPdfInReader(file: { name: string; size: number; type?: string }): boolean {
  return file.size > PDF_DIRECT_MAX_BYTES && validatePdfFileMeta(file) === null;
}

export async function convertDirectPdf(file: File, { signal, onProgress, onPageCount, range, password, twoColumns, pageHeadings, locale = 'ko' }: ConvertOptions): Promise<PdfMarkdownResult> {
  const t = (ko: string, en: string) => locale === 'en' ? en : ko;
  signal.throwIfAborted();
  if (range && (!Number.isSafeInteger(range.start) || !Number.isSafeInteger(range.end) || range.start < 1 || range.end < range.start)) {
    throw new InputError(t('시작과 끝 페이지를 양의 정수로 입력해 주세요. 끝 페이지는 시작 페이지보다 앞설 수 없습니다.', 'Enter positive whole page numbers. The last page cannot come before the first.'));
  }
  const total = range ? range.end - range.start + 1 : undefined;
  if (total !== undefined && total > PDF_DIRECT_MAX_PAGES) {
    throw new InputError(t(`한 번에 최대 ${PDF_DIRECT_MAX_PAGES}페이지를 선택할 수 있습니다.`, `Choose no more than ${PDF_DIRECT_MAX_PAGES} pages at a time.`));
  }
  return withDirectPdf(file, signal, locale, password, async doc => {
    onPageCount?.(doc.numPages);
    if (range && range.end > doc.numPages) {
      throw new InputError(t(`이 PDF는 ${doc.numPages}페이지입니다. 범위를 확인해 주세요.`, `This PDF has ${doc.numPages} pages. Check the page range.`));
    }
    if (!range && doc.numPages > PDF_DIRECT_MAX_PAGES) {
      throw new RangeRequiredError(t(`이 PDF는 ${doc.numPages}페이지입니다. ‘페이지 범위 지정’을 켜고 최대 ${PDF_DIRECT_MAX_PAGES}페이지를 골라 주세요.`, `This PDF has ${doc.numPages} pages. Enable Choose a page range and select up to ${PDF_DIRECT_MAX_PAGES} pages.`), doc.numPages);
    }
    const { extractPdfMarkdownResult } = await import('./pdfjs');
    signal.throwIfAborted();
    onProgress(0, total ?? doc.numPages);
    const result = await extractPdfMarkdownResult(doc, { signal, onProgress, range, twoColumns, pageHeadingLocale: pageHeadings ? locale : undefined });
    signal.throwIfAborted();
    if (!result.markdown && password !== undefined) throw new InputError(t(
      '이 범위에서 추출할 글자가 없습니다. 암호가 있는 PDF는 이 도구에서 글자 인식(OCR)을 지원하지 않습니다.',
      'No text was found in this range. This tool does not support OCR for password-protected PDFs.',
    ));
    if (!result.markdown) throw new NoPdfTextError(t('이 범위에서 추출할 글자가 없습니다. 스캔 이미지나 빈 페이지일 수도 있습니다.', 'No text was found in this range. The pages may be scanned images or blank.'));
    if (result.markdown.length > MAX_MARKDOWN_LENGTH) {
      throw new InputError(t('변환 결과가 너무 큽니다. 더 작은 페이지 범위를 지정해 주세요.', 'The result is too large. Choose a smaller page range.'));
    }
    return result;
  });
}

/** Range selection can read the page count without opening page text. */
export function probeDirectPdfPageCount(file: File, signal: AbortSignal, locale: 'ko' | 'en' = 'ko') {
  return withDirectPdf(file, signal, locale, undefined, doc => doc.numPages);
}

async function withDirectPdf<T>(file: File, signal: AbortSignal, locale: 'ko' | 'en', password: string | undefined,
  handle: (doc: PDFDocumentProxy) => T | Promise<T>): Promise<T> {
  const t = (ko: string, en: string) => locale === 'en' ? en : ko;
  signal.throwIfAborted();
  const meta = directPdfMetaError(file, locale);
  if (meta) throw new InputError(meta);
  const header = new Uint8Array(await file.slice(0, PDF_HEADER_SEARCH_BYTES).arrayBuffer());
  signal.throwIfAborted();
  if (!hasPdfHeader(header)) throw new InputError(t('PDF 원본이 아닙니다. 확장자만 바꾼 파일은 변환할 수 없습니다.', 'This file is not a PDF. Renaming a file to .pdf does not convert it.'));

  const { openPdfDocument, pdfAllowsTextCopy } = await import('./pdfjs');
  signal.throwIfAborted();
  const bytes = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();

  let task: Awaited<ReturnType<typeof openPdfDocument>> | undefined;
  let disposed = false;
  const dispose = () => {
    if (!task || disposed) return;
    disposed = true;
    try { void Promise.resolve(task.destroy()).catch(() => {}); } catch {}
  };
  signal.addEventListener('abort', dispose, { once: true });
  try {
    task = await openPdfDocument(bytes, password === undefined ? undefined : { password });
    // Attach to the load immediately, even if cancel arrived while creating the task.
    if (signal.aborted) {
      void task.promise.catch(() => {});
      signal.throwIfAborted();
    }
    const doc = await task.promise;
    signal.throwIfAborted();
    if (!(await pdfAllowsTextCopy(doc))) {
      throw new InputError(t('이 PDF는 텍스트 복사를 허용하지 않아 변환할 수 없습니다.', 'This PDF does not allow text copying and cannot be converted.'));
    }
    signal.throwIfAborted();
    if (doc.numPages > PDF_DIRECT_MAX_SOURCE_PAGES) {
      throw new InputError(t(`원본은 최대 ${PDF_DIRECT_MAX_SOURCE_PAGES}페이지까지 열 수 있습니다. PDF를 나누어 다시 선택해 주세요.`, `The original PDF can have at most ${PDF_DIRECT_MAX_SOURCE_PAGES} pages. Split the file and try again.`));
    }
    return await handle(doc);
  } finally {
    signal.removeEventListener('abort', dispose);
    dispose();
  }
}
