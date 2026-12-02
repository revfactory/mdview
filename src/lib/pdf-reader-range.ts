import { PDF_DIRECT_MAX_PAGES, type PdfDirectRange } from './pdf-direct';

export type ReaderRangeResult = { range: PdfDirectRange } | { error: string };

/** Do not clamp or partially parse input: an invalid range must never change which pages get saved. */
export function validatePdfReaderRange(rawStart: string, rawEnd: string, total: number): ReaderRangeResult {
  const start = Number(rawStart.trim());
  const end = Number(rawEnd.trim());
  if (![rawStart, rawEnd].every(value => /^\d+$/.test(value.trim())) ||
      !Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 1 || start > end || end > total) {
    return { error: '1~' + total + ' 사이에서 시작과 끝 페이지를 순서대로 입력해 주세요.' };
  }
  if (end - start + 1 > PDF_DIRECT_MAX_PAGES) {
    return { error: '한 번에 최대 ' + PDF_DIRECT_MAX_PAGES + '페이지까지 변환할 수 있습니다.' };
  }
  return { range: { start, end } };
}
