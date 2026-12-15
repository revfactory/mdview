import { pipeCsvRecoveryColumns, readCsvFileTable, type TableDelimiter } from './delimited-to-markdown';

export type DelimitedFileSelection = TableDelimiter | 'auto';

export function defaultDelimitedFileSelection(name: string): DelimitedFileSelection {
  return /\.csv$/i.test(name) ? 'csv' : /\.txt$/i.test(name) ? 'auto' : 'tsv';
}

// TXT has no agreed delimiter. Let the same guarded resolver used for paste
// find a single rectangular interpretation at conversion time. Do not treat
// a TXT line as a CSV sep= directive or change data in preview.
export function delimitedTableFileInput(name: string, text: string) {
  const format = defaultDelimitedFileSelection(name);
  const csv = format === 'csv' ? readCsvFileTable(text) : undefined;
  const pipeColumns = csv?.delimiter === 'csv' && !csv.hasPreamble ? pipeCsvRecoveryColumns(text) : undefined;
  return {
    text: csv?.text ?? text, delimiter: csv?.delimiter ?? format, preamble: csv?.hasPreamble ?? false,
    ...(pipeColumns === undefined ? {} : { pipeColumns }),
  };
}
