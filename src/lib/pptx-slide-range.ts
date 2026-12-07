export const PPTX_MAX_SLIDES = 100;
export const PPTX_MAX_SOURCE_SLIDES = 500;
export type PptxSlideRange = { start: number; end: number };

export function checkedPptxRange(range: PptxSlideRange) {
  if (!Number.isSafeInteger(range.start) || !Number.isSafeInteger(range.end) ||
    range.start < 1 || range.end < range.start || range.end > PPTX_MAX_SOURCE_SLIDES ||
    range.end - range.start + 1 > PPTX_MAX_SLIDES) throw new Error('PPTX_RANGE_INVALID');
  return range;
}

export function parsePptxRange(first: string, last: string) {
  const a = first.trim(), b = last.trim();
  if (!/^\d{1,3}$/.test(a) || (b && !/^\d{1,3}$/.test(b))) throw new Error('PPTX_RANGE_INVALID');
  return checkedPptxRange({ start: Number(a), end: Number(b || a) });
}
