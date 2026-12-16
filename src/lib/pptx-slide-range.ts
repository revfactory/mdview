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

export const PPTX_MAX_SLIDE_LIST_LENGTH = 800;
export type PptxSlideList = { slides: readonly number[] };
export type PptxSlideSelection = PptxSlideRange | PptxSlideList;

export function checkedPptxSlideList(input: PptxSlideList): PptxSlideList {
  if (!Array.isArray(input.slides) || !input.slides.length || input.slides.length > PPTX_MAX_SOURCE_SLIDES) {
    throw new Error('PPTX_RANGE_INVALID');
  }
  const slides = new Set<number>();
  for (const n of input.slides) {
    if (!Number.isSafeInteger(n) || n < 1 || n > PPTX_MAX_SOURCE_SLIDES) throw new Error('PPTX_RANGE_INVALID');
    slides.add(n);
    if (slides.size > PPTX_MAX_SLIDES) throw new Error('PPTX_RANGE_INVALID');
  }
  return { slides: [...slides].sort((a, b) => a - b) };
}

export function parsePptxSlideList(raw: string) {
  if (raw.length > PPTX_MAX_SLIDE_LIST_LENGTH) throw new Error('PPTX_RANGE_INVALID');
  const slides = new Set<number>();
  for (const token of raw.split(',')) {
    const match = /^(\d{1,3})(?:\s*[-–]\s*(\d{1,3}))?$/.exec(token.trim());
    if (!match) throw new Error('PPTX_RANGE_INVALID');
    const { start, end } = parsePptxRange(match[1], match[2] ?? '');
    for (let n = start; n <= end; n++) slides.add(n);
    if (slides.size > PPTX_MAX_SLIDES) throw new Error('PPTX_RANGE_INVALID');
  }
  return checkedPptxSlideList({ slides: [...slides] });
}

/** Reserve room for the scope/notes suffix and for browser collision numbering. */
export function pptxMarkdownOutputName(input: string, metadata: {
  range?: PptxSlideRange;
  selectedSlides?: readonly number[];
  notesIncluded?: number;
}) {
  const { range, selectedSlides, notesIncluded } = metadata;
  const scope = range ? '-s' + range.start + (range.start === range.end ? '' : '-' + range.end)
    : selectedSlides?.length ? '-selected-slides' : '';
  const suffix = scope + (notesIncluded ? '-with-notes' : '') + '.md';
  const cleaned = input.replace(/\.pptx$/i, '').normalize('NFC')
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]/g, '_')
    .trim().replace(/^[. ]+|[. ]+$/g, '');
  const portable = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i.test(cleaned) ? '_' + cleaned : cleaned;
  const encoder = new TextEncoder();
  const room = 240 - encoder.encode(suffix).length;
  let base = '';
  let bytes = 0;
  for (const c of Array.from(portable).slice(0, 120)) {
    bytes += encoder.encode(c).length;
    if (bytes > room) break;
    base += c;
  }
  return (base.replace(/[. ]+$/g, '') || 'slides') + suffix;
}
