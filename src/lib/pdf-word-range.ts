import { PDF_DIRECT_MAX_PAGES, PDF_DIRECT_MAX_SOURCE_PAGES, type PdfDirectRange } from './pdf-direct';

export function parsePdfWordRange(start: string, end: string, locale: 'ko' | 'en' = 'ko', sourcePages?: number): PdfDirectRange {
  const max = Math.min(sourcePages ?? PDF_DIRECT_MAX_SOURCE_PAGES, PDF_DIRECT_MAX_SOURCE_PAGES);
  const first = start.trim();
  const last = end.trim() || first;
  const a = Number(first);
  const b = Number(last);
  if (!/^\d+$/.test(first) || !/^\d+$/.test(last) || !Number.isSafeInteger(a) ||
      !Number.isSafeInteger(b) || a < 1 || b < a || b > max) {
    throw new Error(locale === 'en' ? `Enter page numbers from 1 to ${max}, in ascending order.` :
      `시작과 끝에 1~${max} 사이의 페이지 번호를 순서대로 입력해 주세요.`);
  }
  if (b - a + 1 > PDF_DIRECT_MAX_PAGES) {
    throw new Error(locale === 'en' ? `Choose no more than ${PDF_DIRECT_MAX_PAGES} pages at a time.` :
      `한 번에 최대 ${PDF_DIRECT_MAX_PAGES}페이지를 선택할 수 있습니다.`);
  }
  return { start: a, end: b };
}
