import type { DocxMarkdownResult } from './docx-to-markdown';
import { convertDocxMarkdownBatch } from './docx-markdown-batch';
import { reservePortableBatchName, validateHwpBatch } from './hwp-batch';
import { HWP_WORD_BATCH_OUTPUT_MAX, type LocalDocumentBatchItem } from './hwp-word-batch';
import { convertPdfDocumentBatch } from './pdf-document-batch';
import type { PdfMarkdownResult } from './pdf-to-markdown';

type Input = Pick<File, 'name' | 'size'>;
type Options<F extends Input> = {
  readPdf: (file: F, signal: AbortSignal) => Promise<PdfMarkdownResult>;
  readDocx: (file: F, signal: AbortSignal) => Promise<DocxMarkdownResult>;
  signal: AbortSignal;
  onProgress?: (done: number, total: number) => void;
};

/** One bounded parser at a time, in selection order; one ZIP name and output budget across formats. */
export async function convertMixedMarkdownBatch<F extends Input>(
  files: readonly F[], { readPdf, readDocx, signal, onProgress }: Options<F>,
): Promise<LocalDocumentBatchItem<'markdown'>[]> {
  signal.throwIfAborted();
  validateHwpBatch(files);
  const rows: LocalDocumentBatchItem<'markdown'>[] = [];
  const names = new Set<string>();
  let remaining = HWP_WORD_BATCH_OUTPUT_MAX;
  onProgress?.(0, files.length);
  for (const file of files) {
    signal.throwIfAborted();
    const pdf = /\.pdf$/i.test(file.name);
    const docx = /\.docx$/i.test(file.name);
    if (!pdf && !docx) rows.push({ file: file.name, error: 'format' });
    else {
      const [row] = pdf
        ? await convertPdfDocumentBatch([file], 'markdown', { read: readPdf, signal })
        : await convertDocxMarkdownBatch([file], { read: readDocx, signal });
      signal.throwIfAborted();
      if ('error' in row) rows.push(row);
      else if (row.output.bytes.byteLength > remaining) rows.push({ file: file.name, error: 'output-limit' });
      else {
        remaining -= row.output.bytes.byteLength;
        const kind = pdf
          ? row.output.warning ? 'pdf-to-partial-md' : 'pdf-to-md'
          : row.output.warning ? 'docx-to-partial-md' : 'docx-to-md';
        rows.push({ ...row, output: { ...row.output, name: reservePortableBatchName(file.name, names, kind) } });
      }
    }
    onProgress?.(rows.length, files.length);
  }
  signal.throwIfAborted();
  return rows;
}
