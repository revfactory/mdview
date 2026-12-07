import { HWP_BATCH_MAX_FILE_BYTES } from './hwp-batch';
import { PRINT_INPUT_MAX } from './markdown-print-input';

export function hancomPrintFileError(file: Pick<File, 'name' | 'size'>) {
  if (!/\.(?:hwp|hwpx)$/i.test(file.name)) return '한글 .hwp 또는 .hwpx 파일 한 개를 선택해 주세요.';
  if (!Number.isSafeInteger(file.size) || file.size < 1) return '비어 있는 파일은 읽을 수 없습니다.';
  if (file.size > HWP_BATCH_MAX_FILE_BYTES) return '20 MB 이하의 파일을 선택해 주세요.';
}

export function hancomPrintTextError(markdown: string, hasNestedTables: boolean) {
  if (!markdown.trim()) return '인쇄할 본문을 찾지 못했습니다.';
  if (markdown.length > PRINT_INPUT_MAX || new TextEncoder().encode(markdown).length > PRINT_INPUT_MAX) {
    return '읽어낸 본문이 너무 큽니다. 파일을 나누거나 편집기에서 필요한 부분만 인쇄해 주세요.';
  }
  // The HWP/HWPX worker uses a standalone HTML table for merged cells.
  // Never print raw markup or silently flatten a table that needs structure.
  if (hasNestedTables || /^[ \t]{0,3}<table(?:[ \t]|>)/im.test(markdown)) {
    return '병합 셀이나 표 안의 표를 그대로 인쇄할 수 없습니다. 한글 프로그램에서 원본을 열어 PDF로 저장해 주세요.';
  }
}
