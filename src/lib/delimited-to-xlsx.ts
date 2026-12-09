import { parseRecords, type TableDelimiter } from './delimited-to-markdown';
import { textGridToXlsx } from './markdown-table-to-xlsx';

export async function delimitedToXlsx(input: string, format: TableDelimiter) {
  // Do not infer a header, add rows, or normalize whitespace through Markdown.
  return textGridToXlsx(parseRecords(input, format));
}
