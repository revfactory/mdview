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

// Leave headroom for the filesystem limit and duplicate-download suffixes.
function delimitedOutputFilename(sourceName: string, suffix: '.xlsx' | '.md'): string {
  const stem = sourceName.normalize('NFC').replace(/\.(?:csv|tsv|txt)$/i, '')
    .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]/g, '_')
    .trim().replace(/^[. ]+|[. ]+$/g, '');
  const reserved = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)(?:\.|$)/i;
  const portable = reserved.test(stem) ? '_' + stem : stem;
  const encoder = new TextEncoder();
  let bytes = 0;
  let name = '';
  for (const character of portable) {
    bytes += encoder.encode(character).length;
    if (bytes > 240 - suffix.length) break;
    name += character;
  }
  return (name.replace(/[. ]+$/g, '') || 'table') + suffix;
}

export function delimitedWorkbookFilename(sourceName: string): string {
  return delimitedOutputFilename(sourceName, '.xlsx');
}

export function delimitedMarkdownFilename(sourceName: string): string {
  return delimitedOutputFilename(sourceName, '.md');
}
