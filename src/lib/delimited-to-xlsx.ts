import { DelimitedTableError, parseRecords, type TableDelimiter, type TableInputFormat } from './delimited-to-markdown';
import { textGridToXlsx } from './markdown-table-to-xlsx';

export async function delimitedToXlsx(input: string, format: TableInputFormat) {
  // Do not infer a header, add rows, or normalize whitespace through Markdown.
  return textGridToXlsx(parseRecords(input, format));
}

// Auto mode for clipboard and TXT must not silently flatten a separated table.
// Single-column text without a separator keeps the existing TSV behavior.
export function resolvePastedXlsxDelimiter(input: string): TableDelimiter | undefined {
  const separators = [['tsv', '\t'], ['csv', ','], ['semicolon', ';']] as const;
  const present = separators.filter(([, char]) => input.includes(char));
  if (!present.length) return 'tsv';

  let candidate: TableDelimiter | undefined;
  for (const [format] of present) {
    try {
      const rows = parseRecords(input, format);
      if (rows[0].length < 2) continue;
      if (candidate) return undefined;
      candidate = format;
    } catch (error) {
      if (!(error instanceof DelimitedTableError) || present.length === 1) throw error;
      if (error.code === 'control' || error.code === 'size' || error.code === 'empty') throw error;
    }
  }
  return candidate;
}
