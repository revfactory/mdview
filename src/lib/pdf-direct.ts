import { formatFileSize, hasPdfHeader, PDF_HEADER_SEARCH_BYTES, pdfTitleFromFileName, validatePdfFileMeta } from './pdf-file';
import type { PdfMarkdownResult } from './pdf-to-markdown';

export const PDF_DIRECT_MAX_BYTES = 25 * 1024 * 1024;
export const PDF_DIRECT_MAX_PAGES = 200;
const MAX_MARKDOWN_LENGTH = 2_000_000;

interface ConvertOptions {
  signal: AbortSignal;
  onProgress: (completed: number, total: number) => void;
}

export function directPdfError(error: unknown): string {
  const name = error instanceof Error ? error.name : '';
  if (error instanceof InputError) return error.message;
  if (name === 'PasswordException') return '암호로 보호된 PDF는 변환할 수 없습니다.';
  if (name === 'InvalidPDFException') return '손상되었거나 올바르지 않은 PDF입니다.';
  return 'PDF를 변환하지 못했습니다. 원본이 정상적으로 열리는지 확인해 주세요.';
}
class InputError extends Error {}

export function directPdfOutputName(input: string) {
  const normalized = pdfTitleFromFileName(input).normalize('NFC')
    .replace(/[\p{C}<>:"/\\|?*]/gu, '_').replace(/^[. ]+|[. ]+$/g, '');
  // 45 Unicode code points are at most 180 UTF-8 bytes.
  const stem = Array.from(normalized).slice(0, 45).join('').replace(/[. ]+$/g, '');
  const safe = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem) ? `_${stem}` : stem;
  return `${safe || 'MDView'}.md`;
}

export async function convertDirectPdf(file: File, { signal, onProgress }: ConvertOptions): Promise<PdfMarkdownResult> {
  signal.throwIfAborted();
  const meta = validatePdfFileMeta(file);
  if (file.size > PDF_DIRECT_MAX_BYTES) {
    throw new InputError(`바로 변환은 ${formatFileSize(PDF_DIRECT_MAX_BYTES)} 이하의 PDF만 지원합니다.`);
  }
  if (meta) throw new InputError(meta);
  const header = new Uint8Array(await file.slice(0, PDF_HEADER_SEARCH_BYTES).arrayBuffer());
  signal.throwIfAborted();
  if (!hasPdfHeader(header)) throw new InputError('PDF 원본이 아닙니다. 확장자만 바꾼 파일은 변환할 수 없습니다.');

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
    if (doc.numPages > PDF_DIRECT_MAX_PAGES) {
      throw new InputError(`바로 변환은 최대 ${PDF_DIRECT_MAX_PAGES}페이지까지 지원합니다.`);
    }
    onProgress(0, doc.numPages);
    const result = await extractPdfMarkdownResult(doc, { signal, onProgress });
    signal.throwIfAborted();
    if (!result.markdown) throw new InputError('추출할 글자가 없습니다. 스캔 이미지를 글자로 바꾸는 OCR은 지원하지 않습니다.');
    if (result.markdown.length > MAX_MARKDOWN_LENGTH) {
      throw new InputError('변환 결과가 너무 큽니다. PDF를 몇 개로 나누어 다시 선택해 주세요.');
    }
    return result;
  } finally {
    signal.removeEventListener('abort', dispose);
    dispose();
  }
}
