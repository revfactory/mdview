/**
 * pdf.js 가 돌려준 페이지별 텍스트 조각을 마크다운으로 조립한다.
 * 명시적 태그가 검증된 표 이외의 문단·제목 구조는 글자 위치와 크기로 추정한다.
 * - 같은 높이(y)의 조각은 한 줄로 합친다.
 * - 줄 간격이 평소보다 넓거나 글자 크기가 바뀌면 문단을 나눈다.
 * - 본문보다 큰 글자로 된 짧은 줄은 제목(#, ##, ###)으로 만든다.
 * - 글머리 기호(•, ● 등)로 시작하는 줄은 "- " 목록으로 만든다.
 * - 원문 글자가 마크다운 문법으로 해석되지 않도록 특수문자를 이스케이프한다.
 * 이 모듈은 DOM·pdf.js에 의존하지 않는다(테스트 대상).
 */

export interface PdfTextItem {
  str: string;
  /** 기준선 왼쪽 x (PDF 좌표) */
  x: number;
  /** 기준선 y (PDF 좌표, 위로 갈수록 값이 크다) */
  y: number;
  width: number;
  fontSize: number;
  hasEOL: boolean;
}

export interface PdfPageTable {
  start: number;
  end: number;
  rows: PdfTextItem[][][];
}

export interface PdfPageText {
  items: PdfTextItem[];
  tables?: PdfPageTable[];
  columnCenter?: number;
}

interface Line {
  text: string;
  y: number;
  fontSize: number;
}

type BlockType = 'heading' | 'bullet' | 'paragraph';

interface Block {
  type: BlockType;
  level: number;
  fontSize: number;
  lines: string[];
}

const BULLET_GLYPH = /^([•●○◦▪▫■□◆◇▶▷►‣⁃∙ㆍ])\s*(.*)$/;
const BULLET_ASCII = /^([-–*·])\s+(.*)$/;
const MAX_HEADING_LENGTH = 100;

export interface PdfMarkdownResult {
  markdown: string;
  noTextPageCount: number;
  firstNoTextPages: number[];
  twoColumnPages?: number;
  reviewedColumnPages?: number;
}

export function pdfPagesToMarkdownResult(pages: PdfPageText[], firstPage = 1, twoColumns = false, pageHeadingLocale?: 'ko' | 'en'): PdfMarkdownResult {
  let twoColumnPages = 0;
  let reviewedColumnPages = 0;
  // PDF text extraction does not identify page-number fields. Preserve ambiguous
  // numeric lines, including at the beginning and end of a page.
  const segments = pages.map(({ items, tables = [], columnCenter }) => {
    if (twoColumns && items.some(item => item.str.trim())) {
      reviewedColumnPages++;
      // Keep exact tagged table order, and do not guess on rotated/unknown geometry.
      const parts = !tables.length && columnCenter !== undefined ? splitTwoColumnPage(items, columnCenter) : undefined;
      if (parts) {
        twoColumnPages++;
        return parts.map(lines => ({ lines }));
      }
    }
    const blocks: ({ lines: Line[] } | { table: PdfPageTable })[] = [];
    let start = 0;
    for (const table of tables) {
      blocks.push({ lines: buildLines(items.slice(start, table.start)) }, { table });
      start = table.end;
    }
    blocks.push({ lines: buildLines(items.slice(start)) });
    return blocks;
  });
  const bodySize = dominantFontSize(segments.flatMap(page => page.flatMap(part => 'lines' in part ? part.lines : [])));
  const sections: string[] = [];

  let noTextPageCount = 0;
  const firstNoTextPages: number[] = [];
  for (const [index, blocks] of segments.entries()) {
    const rendered = blocks.map(part => 'table' in part ? renderPdfTable(part.table)
      : renderBlocks(buildBlocks(part.lines, bodySize))).filter(Boolean).join('\n\n');
    if (rendered) {
      const page = index + firstPage;
      const heading = pageHeadingLocale === 'ko' ? `## PDF ${page}페이지` : `## PDF page ${page}`;
      sections.push(pageHeadingLocale ? `${heading}\n\n${rendered}` : rendered);
    }
    else {
      noTextPageCount++;
      if (firstNoTextPages.length < 6) firstNoTextPages.push(index + firstPage);
    }
  }

  return { markdown: sections.join('\n\n').trim(), noTextPageCount, firstNoTextPages,
    ...(twoColumns ? { twoColumnPages, reviewedColumnPages } : {}) };
}

export function pdfPagesToMarkdown(pages: PdfPageText[]): string {
  return pdfPagesToMarkdownResult(pages).markdown;
}

export function pdfCoverageNotice({ noTextPageCount, firstNoTextPages }: PdfMarkdownResult, locale: 'ko' | 'en' = 'ko'): string | undefined {
  if (!noTextPageCount) return;
  const remaining = noTextPageCount - firstNoTextPages.length;
  const list = firstNoTextPages.join(', ');
  if (locale === 'en') return `No text found on page${noTextPageCount === 1 ? '' : 's'} ${list}${remaining ? ` and ${remaining} more` : ''}. Check these pages in the original PDF.`;
  return remaining
    ? `${list}페이지 외 ${remaining}개 페이지에서 추출된 텍스트가 없습니다. 원본과 비교해 확인해 주세요.`
    : `${list}페이지에서 추출된 텍스트가 없습니다. 원본과 비교해 확인해 주세요.`;
}

/** Opt-in recovery for classic left-to-right PDFs, not a general layout detector. */
function splitTwoColumnPage(items: PdfTextItem[], center: number): Line[][] | undefined {
  const visible = items.filter(item => item.str.trim());
  if (!Number.isFinite(center) || visible.length < 8 || visible.length > 12000 ||
      visible.some(i => ![i.x, i.y, i.width, i.fontSize].every(Number.isFinite) || i.width < 0)) return;
  const sizes = visible.map(i => i.fontSize).filter(s => s > 0).sort((a, b) => a - b);
  const size = sizes[Math.floor(sizes.length / 2)] || 10;
  const gutter = Math.max(6, size * .55);
  const where = (i: PdfTextItem) => i.x + i.width <= center - gutter ? 'left' : i.x >= center + gutter ? 'right' : 'wide';
  const geometry = (source: PdfTextItem[]) => {
    const rows: { y: number; items: PdfTextItem[] }[] = [];
    for (const item of [...source].sort((a, b) => b.y - a.y || a.x - b.x)) {
      const last = rows.at(-1);
      if (last && last.y - item.y <= size * .32) last.items.push(item);
      else rows.push({ y: item.y, items: [item] });
    }
    return rows;
  };

  const rows = geometry(visible);
  const kinds = rows.map(row => {
    const locations = new Set(row.items.map(where));
    return { wide: locations.has('wide'), pair: locations.has('left') && locations.has('right') && !locations.has('wide') };
  });
  const paired = kinds.flatMap((kind, index) => kind.pair ? [index] : []);
  // Four shared baselines and sustained prose on both sides eliminate sparse headings and most tables.
  if (paired.length < 4) return;
  let start = paired[0];
  let end = paired.at(-1)!;
  if (kinds.slice(start, end + 1).some(kind => kind.wide)) return;
  const sameBand = (a: number, b: number) => rows[a].y - rows[b].y <= size * 2.5;
  while (start > 0 && !kinds[start - 1].wide && sameBand(start - 1, start)) start--;
  while (end + 1 < rows.length && !kinds[end + 1].wide && sameBand(end, end + 1)) end++;
  const band = rows.slice(start, end + 1);
  const letterCount = (row: typeof rows[number], side: 'left' | 'right') =>
    row.items.filter(i => where(i) === side).reduce((sum, i) => sum + i.str.trim().length, 0);
  if (band.filter(row => letterCount(row, 'left') >= 18).length < 4 ||
      band.filter(row => letterCount(row, 'right') >= 18).length < 4) return;

  // Keep all nonblank content and significant spaces. Never split a text item at the gutter.
  const topY = rows[start].y + size * .32;
  const bottomY = rows[end].y - size * .32;
  const top: PdfTextItem[] = [], left: PdfTextItem[] = [], right: PdfTextItem[] = [], bottom: PdfTextItem[] = [];
  for (const i of items) {
    if (i.y > topY) top.push(i);
    else if (i.y < bottomY) bottom.push(i);
    else if (where(i) === 'left') left.push(i);
    else if (where(i) === 'right') right.push(i);
    else if (i.str.trim()) return;
  }
  const lines = (column: PdfTextItem[]) => buildLines(geometry(column).flatMap(row => {
    row.items.sort((a, b) => a.x - b.x);
    return row.items.map((i, index) => ({ ...i, hasEOL: index === row.items.length - 1 }));
  }));
  return [buildLines(top), lines(left), lines(right), buildLines(bottom)];
}

export function pdfColumnNotice(result: PdfMarkdownResult, locale: 'ko' | 'en' = 'ko'): string | undefined {
  if (result.twoColumnPages === undefined || !result.reviewedColumnPages) return;
  const n = result.twoColumnPages, total = result.reviewedColumnPages;
  if (!n) return locale === 'en' ? 'No clear two-column layout was found. The original extraction order was kept.' : '두 단을 확실하게 구분할 수 없어 기존 변환 순서를 유지했습니다.';
  return locale === 'en'
    ? `Read the left column before the right on ${n} of ${total} text pages. Other pages kept their original extraction order.`
    : `텍스트가 있는 ${total}페이지 중 ${n}페이지를 왼쪽 단부터 읽었습니다. 나머지는 기존 변환 순서를 유지했습니다.`;
}

function normalizeSpaces(text: string): string {
  return text.replace(/[\s ]+/g, ' ').trim();
}

function buildLines(items: PdfTextItem[]): Line[] {
  const lines: Line[] = [];
  let parts: string[] = [];
  let lineY = 0;
  let endX = 0;
  let sizeWeights = new Map<number, number>();
  let maxSize = 0;
  let breakBeforeNext = true;

  const flush = () => {
    const text = normalizeSpaces(parts.join(''));
    if (text) {
      let fontSize = 0;
      let best = -1;
      for (const [size, weight] of sizeWeights) {
        if (weight > best) {
          best = weight;
          fontSize = size;
        }
      }
      lines.push({ text, y: lineY, fontSize: fontSize || maxSize });
    }
    parts = [];
    sizeWeights = new Map();
    maxSize = 0;
  };

  for (const item of items) {
    const str = item.str ?? '';
    if (!str.trim()) {
      // 공백뿐인 조각은 단어 사이 간격으로만 쓴다.
      if (str && parts.length) parts.push(' ');
      if (item.hasEOL) breakBeforeNext = true;
      continue;
    }
    const size = item.fontSize > 0 ? item.fontSize : 10;
    const sameLine = !breakBeforeNext && parts.length > 0
      && Math.abs(item.y - lineY) <= Math.max(maxSize, size) * 0.5;

    if (!sameLine) {
      flush();
      lineY = item.y;
    } else {
      const gap = item.x - endX;
      const prev = parts[parts.length - 1] ?? '';
      if (gap > size * 0.2 && !/\s$/.test(prev) && !/^\s/.test(str)) parts.push(' ');
    }

    parts.push(str);
    const size1 = Math.round(size * 2) / 2;
    sizeWeights.set(size1, (sizeWeights.get(size1) ?? 0) + str.trim().length);
    maxSize = Math.max(maxSize, size);
    endX = item.x + item.width;
    breakBeforeNext = item.hasEOL;
  }
  flush();
  return lines;
}

function dominantFontSize(lines: Line[]): number {
  const weights = new Map<number, number>();
  for (const line of lines) {
    weights.set(line.fontSize, (weights.get(line.fontSize) ?? 0) + line.text.length);
  }
  let size = 0;
  let best = -1;
  for (const [candidate, weight] of weights) {
    if (weight > best || (weight === best && candidate < size)) {
      best = weight;
      size = candidate;
    }
  }
  return size || 10;
}

function headingLevel(line: Line, bodySize: number): number {
  if (line.text.length > MAX_HEADING_LENGTH) return 0;
  const ratio = line.fontSize / bodySize;
  if (ratio >= 1.6) return 1;
  if (ratio >= 1.3) return 2;
  if (ratio >= 1.15) return 3;
  return 0;
}

/** 가장 자주 나오는 줄 간격(0.5pt 단위). 문단 간격이 섞여도 평소 줄 간격을 고르도록 동률이면 작은 값. */
function typicalGap(gaps: number[]): number {
  const counts = new Map<number, number>();
  for (const gap of gaps) {
    const rounded = Math.round(gap * 2) / 2;
    counts.set(rounded, (counts.get(rounded) ?? 0) + 1);
  }
  let result = 0;
  let best = 0;
  for (const [gap, count] of counts) {
    if (count > best || (count === best && gap < result)) {
      best = count;
      result = gap;
    }
  }
  return result;
}

function parseBullet(text: string): string | null {
  const match = text.match(BULLET_GLYPH) ?? text.match(BULLET_ASCII);
  return match ? match[2].trim() : null;
}

function buildBlocks(lines: Line[], bodySize: number): Block[] {
  const gaps: number[] = [];
  for (let i = 1; i < lines.length; i++) {
    const gap = lines[i - 1].y - lines[i].y;
    if (gap > 0 && gap < lines[i].fontSize * 3) gaps.push(gap);
  }
  const lineGap = typicalGap(gaps) || bodySize * 1.2;

  const blocks: Block[] = [];
  let current: Block | null = null;
  let prev: Line | null = null;

  for (const line of lines) {
    const bulletText = parseBullet(line.text);
    const level = bulletText === null ? headingLevel(line, bodySize) : 0;
    const type: BlockType = bulletText !== null ? 'bullet' : level ? 'heading' : 'paragraph';
    const text = bulletText ?? line.text;

    let startNew = !current || !prev || type === 'bullet';
    if (!startNew && current && prev) {
      const gap = prev.y - line.y;
      const sizeChanged = Math.abs(line.fontSize - current.fontSize) > bodySize * 0.15;
      // 단 바뀜처럼 위로 올라가는 경우와 문단 간격보다 넓게 떨어진 경우 새 블록으로 본다.
      const separated = gap <= 0 || gap > lineGap * 1.4;
      if (current.type === 'heading') {
        startNew = type !== 'heading' || current.level !== level || separated;
      } else if (current.type === 'bullet') {
        // 글머리 항목 다음의 일반 줄은 같은 항목이 이어지는 줄로 본다.
        startNew = type === 'heading' || separated || sizeChanged;
      } else {
        startNew = type === 'heading' || separated || sizeChanged;
      }
    }

    if (startNew || !current) {
      current = { type, level, fontSize: line.fontSize, lines: [text] };
      blocks.push(current);
    } else {
      current.lines.push(text);
    }
    prev = line;
  }
  return blocks;
}

function joinLines(lines: string[]): string {
  let result = '';
  let previous = '';
  for (const line of lines) {
    if (!result) {
      result = line;
    } else if (/[A-Za-z]-$/.test(previous) && /^[a-z]/.test(line)) {
      // An existing hyphen in the same token is a reason to retain the line-end
      // hyphen (end-to-/end). Otherwise keep the ordinary inter-/national rule.
      const compound = /[A-Za-z0-9]-[A-Za-z0-9]+-$/.test(previous);
      result = (compound ? result : result.slice(0, -1)) + line;
    } else {
      result += ` ${line}`;
    }
    previous = line;
  }
  return result;
}

/** 원문 글자가 강조·코드·링크·수식·HTML로 해석되지 않게 한다. */
export function escapeMarkdownInline(text: string): string {
  return text.replace(/[\\`*_[\]<>~$&]/g, (char) => `\\${char}`);
}

/** 줄 첫머리에서만 의미가 생기는 문법(제목, 인용, 목록, 구분선)을 막는다. */
export function escapeMarkdownBlockStart(text: string): string {
  return text
    .replace(/^(#{1,6})(?=\s|$)/, '\\$1')
    .replace(/^([+\-=])/, '\\$1')
    .replace(/^(\d{1,9})([.)])(?=\s|$)/, '$1\\$2');
}

function renderBlock(block: Block): string {
  const text = escapeMarkdownInline(joinLines(block.lines));
  if (block.type === 'heading') return `${'#'.repeat(block.level)} ${text}`;
  if (block.type === 'bullet') return `- ${escapeMarkdownBlockStart(text)}`;
  return escapeMarkdownBlockStart(text);
}

function renderBlocks(blocks: Block[]): string {
  let output = '';
  let prevType: BlockType | null = null;
  for (const block of blocks) {
    const rendered = renderBlock(block);
    if (!rendered.replace(/^[-#]+\s*/, '').trim()) continue;
    if (output) output += prevType === 'bullet' && block.type === 'bullet' ? '\n' : '\n\n';
    output += rendered;
    prevType = block.type;
  }
  return output;
}

function renderPdfTable(table: PdfPageTable): string {
  const row = (cells: string[]) => `| ${cells.join(' | ')} |`;
  const cells = table.rows.map(items => row(items.map(cell => {
    const text = buildLines(cell).map(line => line.text).join(' ');
    // An entity cannot be mistaken for a column separator next to a literal backslash.
    return escapeMarkdownInline(text).replace(/\|/g, '&#124;');
  })));
  return [cells[0], row(table.rows[0].map(() => '---')), ...cells.slice(1)].join('\n');
}
