import { formatFileSize, hasPdfHeader, isPdfFileName, PDF_HEADER_SEARCH_BYTES, pdfTitleFromFileName, validatePdfFileMeta } from './pdf-file';
import type { PdfMarkdownResult } from './pdf-to-markdown';

export const PDF_DIRECT_MAX_BYTES = 25 * 1024 * 1024;
export const PDF_DIRECT_MAX_PAGES = 200;
export const PDF_DIRECT_MAX_SOURCE_PAGES = 2000;
export type PdfDirectRange = { start: number; end: number };
const MAX_MARKDOWN_LENGTH = 2_000_000;

interface ConvertOptions {
  signal: AbortSignal;
  range?: PdfDirectRange;
  locale?: 'ko' | 'en';
  onProgress: (completed: number, total: number) => void;
}

export type PdfDirectFailure = { kind: 'no-text' | 'other'; message: string };

export function describeDirectPdfFailure(error: unknown, locale: 'ko' | 'en' = 'ko'): PdfDirectFailure {
  const name = error instanceof Error ? error.name : '';
  if (error instanceof NoPdfTextError) return { kind: 'no-text', message: error.message };
  if (error instanceof InputError) return { kind: 'other', message: error.message };
  if (locale === 'en') return { kind: 'other', message: name === 'PasswordException' ? 'Password-protected PDFs are not supported.' : name === 'InvalidPDFException' ? 'This PDF is damaged or invalid.' : 'Could not convert this PDF. Check that the original opens normally.' };
  if (name === 'PasswordException') return { kind: 'other', message: '암호로 보호된 PDF는 변환할 수 없습니다.' };
  if (name === 'InvalidPDFException') return { kind: 'other', message: '손상되었거나 올바르지 않은 PDF입니다.' };
  return { kind: 'other', message: 'PDF를 변환하지 못했습니다. 원본이 정상적으로 열리는지 확인해 주세요.' };
}

class InputError extends Error {}
class NoPdfTextError extends Error {}

export function directPdfOutputName(input: string, range?: PdfDirectRange, locale: 'ko' | 'en' = 'ko') {
  const title = locale === 'en' && !input.replace(/\.pdf$/i, '').trim() ? 'Untitled' : pdfTitleFromFileName(input);
  const normalized = title.normalize('NFC')
    .replace(/[\p{C}<>:"/\\|?*]/gu, '_').replace(/^[. ]+|[. ]+$/g, '');
  // 45 Unicode code points are at most 180 UTF-8 bytes.
  const stem = Array.from(normalized).slice(0, 45).join('').replace(/[. ]+$/g, '');
  const safe = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem) ? `_${stem}` : stem;
  return `${safe || 'MDView'}${range ? `-p${range.start}${range.start === range.end ? '' : `-${range.end}`}` : ''}.md`;
}

/** Check metadata before changing the current selection on a drop; conversion still verifies PDF bytes. */
export function directPdfMetaError(file: { name: string; size: number; type?: string }, locale: 'ko' | 'en' = 'ko'): string | null {
  const t = (ko: string, en: string) => locale === 'en' ? en : ko;
  if (file.size > PDF_DIRECT_MAX_BYTES) {
    return t(`바로 변환은 ${formatFileSize(PDF_DIRECT_MAX_BYTES)} 이하의 PDF만 지원합니다.`, `This converter supports PDFs up to ${formatFileSize(PDF_DIRECT_MAX_BYTES)}.`);
  }
  const meta = validatePdfFileMeta(file);
  return meta && t(meta, !isPdfFileName(file.name) && file.type !== 'application/pdf' ? 'Choose a PDF file (.pdf).' : 'The file is empty.');
}

export async function convertDirectPdf(file: File, { signal, onProgress, range, locale = 'ko' }: ConvertOptions): Promise<PdfMarkdownResult> {
  const t = (ko: string, en: string) => locale === 'en' ? en : ko;
  signal.throwIfAborted();
  if (range && (!Number.isSafeInteger(range.start) || !Number.isSafeInteger(range.end) || range.start < 1 || range.end < range.start)) {
    throw new InputError(t('시작과 끝 페이지를 양의 정수로 입력해 주세요. 끝 페이지는 시작 페이지보다 앞설 수 없습니다.', 'Enter positive whole page numbers. The last page cannot come before the first.'));
  }
  const total = range ? range.end - range.start + 1 : undefined;
  if (total !== undefined && total > PDF_DIRECT_MAX_PAGES) {
    throw new InputError(t(`한 번에 최대 ${PDF_DIRECT_MAX_PAGES}페이지를 선택할 수 있습니다.`, `Choose no more than ${PDF_DIRECT_MAX_PAGES} pages at a time.`));
  }
  const meta = directPdfMetaError(file, locale);
  if (meta) throw new InputError(meta);
  const header = new Uint8Array(await file.slice(0, PDF_HEADER_SEARCH_BYTES).arrayBuffer());
  signal.throwIfAborted();
  if (!hasPdfHeader(header)) throw new InputError(t('PDF 원본이 아닙니다. 확장자만 바꾼 파일은 변환할 수 없습니다.', 'This file is not a PDF. Renaming a file to .pdf does not convert it.'));

  const { openPdfDocument, extractPdfMarkdownResult } = await import('./pdfjs');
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
    task = await openPdfDocument(bytes);
    // Attach to the load immediately, even if cancel arrived while creating the task.
    if (signal.aborted) {
      void task.promise.catch(() => {});
      signal.throwIfAborted();
    }
    const doc = await task.promise;
    signal.throwIfAborted();
    if (doc.numPages > PDF_DIRECT_MAX_SOURCE_PAGES) {
      throw new InputError(t(`원본은 최대 ${PDF_DIRECT_MAX_SOURCE_PAGES}페이지까지 열 수 있습니다. PDF를 나누어 다시 선택해 주세요.`, `The original PDF can have at most ${PDF_DIRECT_MAX_SOURCE_PAGES} pages. Split the file and try again.`));
    }
    if (range && range.end > doc.numPages) {
      throw new InputError(t(`이 PDF는 ${doc.numPages}페이지입니다. 범위를 확인해 주세요.`, `This PDF has ${doc.numPages} pages. Check the page range.`));
    }
    if (!range && doc.numPages > PDF_DIRECT_MAX_PAGES) {
      throw new InputError(t(`이 PDF는 ${doc.numPages}페이지입니다. ‘페이지 범위 지정’을 켜고 최대 ${PDF_DIRECT_MAX_PAGES}페이지를 골라 주세요.`, `This PDF has ${doc.numPages} pages. Enable Choose a page range and select up to ${PDF_DIRECT_MAX_PAGES} pages.`));
    }
    onProgress(0, total ?? doc.numPages);
    const result = await extractPdfMarkdownResult(doc, { signal, onProgress, range });
    signal.throwIfAborted();
    if (!result.markdown) throw new NoPdfTextError(t('이 범위에서 추출할 글자가 없습니다. 스캔 이미지나 빈 페이지일 수도 있습니다.', 'No text was found in this range. The pages may be scanned images or blank.'));
    if (result.markdown.length > MAX_MARKDOWN_LENGTH) {
      throw new InputError(t('변환 결과가 너무 큽니다. 더 작은 페이지 범위를 지정해 주세요.', 'The result is too large. Choose a smaller page range.'));
    }
    return result;
  } finally {
    signal.removeEventListener('abort', dispose);
    dispose();
  }
}
