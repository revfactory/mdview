// Shared between both file-conversion interfaces, without loading an XLSX parser or writer.
export const MARKDOWN_TABLE_MAX_BYTES = 256 * 1024;
export const MARKDOWN_XLSX_MAX_ROWS = 501;
export const MARKDOWN_XLSX_MAX_CELLS = 50_000;

export function markdownExceedsXlsxInputLimit(value: string) {
  return value.length > MARKDOWN_TABLE_MAX_BYTES || new TextEncoder().encode(value).byteLength > MARKDOWN_TABLE_MAX_BYTES;
}

type Shape = { bytes: number; rows: number; columns: number };

// These are the measurable limits, not a promise that all Markdown can round-trip.
export function markdownXlsxLimitReport(bytes: number, sheets: readonly Shape[]) {
  let cells = 0, largestRows = 0, sheetsOverLimit = 0;
  for (const sheet of sheets) {
    cells += sheet.rows * sheet.columns;
    largestRows = Math.max(largestRows, sheet.rows);
    if (sheet.bytes > MARKDOWN_TABLE_MAX_BYTES || sheet.rows > MARKDOWN_XLSX_MAX_ROWS) sheetsOverLimit++;
  }
  return { bytes: bytes > MARKDOWN_TABLE_MAX_BYTES, cells: cells > MARKDOWN_XLSX_MAX_CELLS,
    rows: largestRows > MARKDOWN_XLSX_MAX_ROWS, sheetsOverLimit };
}
export type MarkdownXlsxLimitReport = ReturnType<typeof markdownXlsxLimitReport>;
