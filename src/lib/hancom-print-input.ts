import { HWP_BATCH_MAX_FILE_BYTES } from './hwp-batch';
import { PRINT_INPUT_MAX } from './markdown-print-input';
import type { ToolLocale } from './locale-paths';

export function hancomPrintFileError(file: Pick<File, 'name' | 'size'>, locale: ToolLocale = 'ko') {
  if (!/\.(?:hwp|hwpx)$/i.test(file.name)) return locale === 'en' ? 'Choose one .hwp or .hwpx file.' : '한글 .hwp 또는 .hwpx 파일 한 개를 선택해 주세요.';
  if (!Number.isSafeInteger(file.size) || file.size < 1) return locale === 'en' ? 'This file is empty.' : '비어 있는 파일은 읽을 수 없습니다.';
  if (file.size > HWP_BATCH_MAX_FILE_BYTES) return locale === 'en' ? 'Choose a file of 20 MB or less.' : '20 MB 이하의 파일을 선택해 주세요.';
}

export function hancomNeedsTableReading(markdown: string, hasNestedTables: boolean) {
  return hasNestedTables || /^[ \t]{0,3}<table(?:[ \t]|>)/im.test(markdown);
}

export function hancomPrintTextError(markdown: string, hasNestedTables: boolean, locale: ToolLocale = 'ko', readOnly = false) {
  if (!markdown.trim()) return locale === 'en' ? 'No printable text was found.' : '인쇄할 본문을 찾지 못했습니다.';
  if (markdown.length > PRINT_INPUT_MAX || new TextEncoder().encode(markdown).length > PRINT_INPUT_MAX) {
    return locale === 'en' ? 'The extracted text is too large. Split the source document and try again.' : '읽어낸 본문이 너무 큽니다. 파일을 나누거나 편집기에서 필요한 부분만 인쇄해 주세요.';
  }
  // The HWP/HWPX worker uses a standalone HTML table for merged cells.
  // Never print raw markup or silently flatten a table that needs structure.
  if (!readOnly && hancomNeedsTableReading(markdown, hasNestedTables)) {
    return locale === 'en' ? 'This tool cannot print tables with merged cells or nested tables. Open the original in Hancom Office and export it as PDF.' : '병합 셀이나 표 안의 표를 그대로 인쇄할 수 없습니다. 한글 프로그램에서 원본을 열어 PDF로 저장해 주세요.';
  }
}
