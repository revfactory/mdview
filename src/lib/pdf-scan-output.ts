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

export function validScanRange({ start, end }: ScanRange) {
  return Number.isSafeInteger(start) && Number.isSafeInteger(end)
    && start >= 1 && start <= end && end <= SCAN_MAX_SOURCE_PAGES && end - start < SCAN_MAX_PAGES;
}

export function nextScanRange(current: ScanRange, totalPages: number): ScanRange | null {
  if (!validScanRange(current) || !Number.isSafeInteger(totalPages) ||
      totalPages > SCAN_MAX_SOURCE_PAGES || current.end >= totalPages) return null;
  return { start: current.end + 1, end: Math.min(current.end + SCAN_MAX_PAGES, totalPages) };
}

export function scanRangeLabel({ start, end }: ScanRange) {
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

export function scanTextBlock(input: string) {
  const text = input.replace(/\r\n?/g, '\n').replace(/[\u0000\u000b\u000c]/g, '').trim();
  // Treat raw scan text as literal Markdown. A 4-space-indented block prevents
  // HTML, links, headings and delimiter content from becoming active markup.
  return text.split('\n').map(line => `    ${line}`).join('\n');
}

const stateLabel = {
  original: 'PDF 텍스트',
  'original-fallback': 'OCR 미완료 · 원본 텍스트만',
  recognized: 'OCR',
  'low-confidence': 'OCR · 정확도 확인 필요',
  empty: '인식할 글자 없음',
  failed: '페이지 처리 실패',
} as const;

export function scanPageLabel(state: ScanPage['state']) {
  return stateLabel[state];
}

export function scanMarkdown(pages: ScanPage[]): string {
  return pages.map(page => [
    `## 원본 ${page.number}페이지 (${scanPageLabel(page.state)})`,
    ...('text' in page ? [scanTextBlock(page.text)] : []),
  ].join('\n\n')).join('\n\n') + '\n';
}
