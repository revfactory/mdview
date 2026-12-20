export const SCAN_MAX_PAGES = 5;
export const SCAN_MAX_BYTES = 25 * 1024 * 1024;
export const SCAN_MAX_SOURCE_PAGES = 2000;
export const SCAN_DEADLINE_MS = 100_000;

export type ScanMode = 'auto' | 'all-image';
export type ScanRotation = 0 | 90 | 180 | 270;
export type ScanRange = { start: number; end: number };
export type ScanPage =
  | { number: number; state: 'original' | 'recognized' | 'low-confidence' | 'original-fallback'; text: string }
  | { number: number; state: 'empty' | 'failed' };

export function ocrHandoffRange(range?: ScanRange): ScanRange | null {
  const start = range?.start ?? 1;
  if (range && !Number.isSafeInteger(range.end)) return null;
  const end = Math.min(range?.end ?? start, start + SCAN_MAX_PAGES - 1, SCAN_MAX_SOURCE_PAGES);
  const bounded = { start, end };
  return validScanRange(bounded) ? bounded : null;
}

// Start at the first contiguous run known to lack extractable text. Do not
// include intervening text pages or exceed the bounded OCR range.
export function ocrMissingTextRange(pages: readonly number[]): ScanRange | undefined {
  const start = pages[0];
  if (!Number.isSafeInteger(start) || start < 1 || start > SCAN_MAX_SOURCE_PAGES) return undefined;
  let end = start;
  for (let i = 1; i < Math.min(pages.length, SCAN_MAX_PAGES); i++) {
    if (pages[i] !== end + 1 || pages[i] > SCAN_MAX_SOURCE_PAGES) break;
    end = pages[i];
  }
  return { start, end };
}

export function validScanRange({ start, end }: ScanRange) {
  return Number.isSafeInteger(start) && Number.isSafeInteger(end)
    && start >= 1 && start <= end && end <= SCAN_MAX_SOURCE_PAGES && end - start < SCAN_MAX_PAGES;
}

export function validScanPageSubset(range: ScanRange, numbers: readonly number[]) {
  return validScanRange(range) && numbers.length > 0 && numbers.length <= SCAN_MAX_PAGES &&
    Array.from(numbers).every((n, i) => Number.isSafeInteger(n) && n >= range.start && n <= range.end &&
      (i === 0 || numbers[i - 1] < n));
}

export function scanPageNeedsReview(page: ScanPage) {
  return page.state !== 'original' && page.state !== 'recognized';
}

export function recoverScanPages(
  previous: ScanPage[], attempted: ScanPage[], range: ScanRange,
): ScanPage[] | null {
  if (!validScanRange(range) || previous.length !== range.end - range.start + 1 ||
      previous.some((page, i) => page.number !== range.start + i)) return null;
  const targets = previous.filter(scanPageNeedsReview).map(page => page.number);
  if (!targets.length || attempted.length !== targets.length ||
      attempted.some((page, i) => page.number !== targets[i])) return null;
  const candidates = new Map(attempted.map(page => [page.number, page]));
  let changed = false;
  const pages = previous.map(page => {
    const next = candidates.get(page.number);
    if (!next || !('text' in next) || !next.text.trim() ||
        (scanPageNeedsReview(next) && 'text' in page && page.text.trim())) return page;
    changed = true;
    return next;
  });
  return changed ? pages : previous;
}

export function nextScanRange(current: ScanRange, totalPages: number): ScanRange | null {
  if (!validScanRange(current) || !Number.isSafeInteger(totalPages) ||
      totalPages > SCAN_MAX_SOURCE_PAGES || current.end >= totalPages) return null;
  return { start: current.end + 1, end: Math.min(current.end + SCAN_MAX_PAGES, totalPages) };
}

export const SCAN_HISTORY_RANGES = 10; // Including the current range.
export const SCAN_HISTORY_BYTES = 2 * 1024 * 1024;

type ScanArchivePart = { range: ScanRange; bytes: number };

export function retainPriorScanRanges<T extends ScanArchivePart>(
  history: readonly T[], current: T,
) {
  const all = [...history, current];
  let first = all.length;
  let bytes = 0;
  // Keep a contiguous suffix, never drop an interior range to fit the cap.
  while (first > 0 && all.length - first < SCAN_HISTORY_RANGES - 1) {
    const nextBytes = bytes + all[first - 1].bytes;
    if (nextBytes > SCAN_HISTORY_BYTES) break;
    bytes = nextBytes;
    first--;
  }
  return { kept: all.slice(first), dropped: all.slice(0, first) };
}

export function combinedScanRange(history: readonly ScanArchivePart[], current: ScanArchivePart): ScanRange | null {
  if (!history.length || history.length >= SCAN_HISTORY_RANGES) return null;
  const all = [...history, current];
  let bytes = 0;
  for (let i = 0; i < all.length; i++) {
    const part = all[i];
    if (!validScanRange(part.range) || (i > 0 && part.range.start !== all[i - 1].range.end + 1)) return null;
    bytes += part.bytes + (i === 0 ? 0 : 1); // One LF between Markdown chunks.
    if (bytes > SCAN_HISTORY_BYTES) return null;
  }
  return { start: all[0].range.start, end: current.range.end };
}

export function scanRangeLabel({ start, end }: ScanRange, locale: "ko" | "en" = "ko") {
  if (locale === "en") return start === end ? `page ${start}` : `pages ${start}–${end}`;
  return start === end ? `${start}페이지` : `${start}~${end}페이지`;
}

export function scanRasterScale(width: number, height: number) {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 1 || height < 1) return null;
  const maxSide = 2600;
  const maxPixels = 4_000_000;
  const capped = Math.min(2, maxSide / width, maxSide / height, Math.sqrt(maxPixels / width / height));
  if (Math.floor(width * capped) < 1 || Math.floor(height * capped) < 1) return null;
  return capped;
}

function normalizeScanText(input: string) {
  return input.replace(/\r\n?/g, '\n').replace(/[\u0000\u000b\u000c]/g, '').trim();
}

export function scanTextBlock(input: string) {
  // Treat raw scan text as literal Markdown. A 4-space-indented block prevents
  // HTML, links, headings and delimiter content from becoming active markup.
  return normalizeScanText(input).split('\n').map(line => `    ${line}`).join('\n');
}

const stateLabel = {
  original: 'PDF 텍스트',
  'original-fallback': 'OCR 미완료 · 원본 텍스트만',
  recognized: 'OCR',
  'low-confidence': 'OCR · 정확도 확인 필요',
  empty: '인식할 글자 없음',
  failed: '페이지 처리 실패',
} as const;

const stateLabelEn: Record<ScanPage['state'], string> = {
  original: 'PDF text',
  'original-fallback': 'OCR incomplete · selectable PDF text only',
  recognized: 'OCR',
  'low-confidence': 'OCR · check accuracy',
  empty: 'No text recognized',
  failed: 'Page could not be processed',
};

export function scanPageLabel(state: ScanPage['state'], locale: 'ko' | 'en' = 'ko') {
  return (locale === 'en' ? stateLabelEn : stateLabel)[state];
}

function scanPageHeading(page: ScanPage, locale: 'ko' | 'en') {
  return `${locale === 'en' ? `Page ${page.number}` : `원본 ${page.number}페이지`} (${scanPageLabel(page.state, locale)})`;
}

export function scanMarkdown(pages: ScanPage[], locale: 'ko' | 'en' = 'ko'): string {
  return pages.map(page => [
    `## ${scanPageHeading(page, locale)}`,
    ...('text' in page ? [scanTextBlock(page.text)] : []),
  ].join('\n\n')).join('\n\n') + '\n';
}

/** Keep page provenance and review statuses even when saving without Markdown markup. */
export function scanPlainText(pages: ScanPage[], locale: 'ko' | 'en' = 'ko'): string {
  return pages.map(page => [
    scanPageHeading(page, locale),
    ...('text' in page ? [normalizeScanText(page.text)] : []),
  ].join('\n\n')).join('\n\n') + '\n';
}
