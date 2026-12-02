import type { DocxMarkdownResult } from './docx-to-markdown';
import { convertDocxMarkdownBatch } from './docx-markdown-batch';
import { HWP_BATCH_MAX_FILE_BYTES, reservePortableBatchName, validateHwpBatch } from './hwp-batch';
import { HWP_WORD_BATCH_OUTPUT_MAX, type LocalDocumentBatchItem } from './hwp-word-batch';
import { convertPdfDocumentBatch } from './pdf-document-batch';
import type { PdfMarkdownResult } from './pdf-to-markdown';

type Input = Pick<File, 'name' | 'size'>;
type HancomText = { content: string; warnings: string[]; hasNestedTables: boolean; omittedPictures?: true };
type MarkdownItem = LocalDocumentBatchItem<'markdown'>;
type Options<F extends Input> = {
  readPdf: (file: F, signal: AbortSignal) => Promise<PdfMarkdownResult>;
  readDocx: (file: F, signal: AbortSignal) => Promise<DocxMarkdownResult>;
  readHwp: (file: F, signal: AbortSignal) => Promise<HancomText>;
  signal: AbortSignal;
  onProgress?: (done: number, total: number) => void;
};

/** One bounded parser at a time, in selection order; one ZIP name and output budget across formats. */
export async function convertMixedMarkdownBatch<F extends Input>(
  files: readonly F[], { readPdf, readDocx, readHwp, signal, onProgress }: Options<F>,
): Promise<LocalDocumentBatchItem<'markdown'>[]> {
  signal.throwIfAborted();
  validateHwpBatch(files);
  const rows: MarkdownItem[] = [];
  const names = new Set<string>();
  let remaining = HWP_WORD_BATCH_OUTPUT_MAX;
  const encoder = new TextEncoder();

  async function hancom(file: F): Promise<MarkdownItem> {
    const fail = (error: 'size' | 'unreadable' | 'empty' | 'output-limit'): MarkdownItem => ({ file: file.name, error });
    if (!file.size || file.size > HWP_BATCH_MAX_FILE_BYTES) return fail('size');
    let parsed: HancomText;
    try {
      parsed = await readHwp(file, signal);
    } catch {
      signal.throwIfAborted();
      return fail('unreadable');
    }
    signal.throwIfAborted();
    if (!parsed.content.trim()) return fail('empty');
    if (parsed.content.length > remaining) return fail('output-limit');
    const bytes = encoder.encode(parsed.content);
    if (bytes.byteLength > remaining) return fail('output-limit');
    const warnings: string[] = [];
    if (parsed.omittedPictures) warnings.push('그림 제외');
    if (parsed.hasNestedTables) warnings.push('중첩 표가 다르게 표시될 수 있음');
    if (parsed.warnings.length) warnings.push('일부 내용 확인 필요');
    const warning = warnings.length > 0;
    return { file: file.name, output: { name: '', bytes, kind: 'markdown', warning,
      ...(warning ? { coverage: warnings.join(' · ') + '. 원본과 비교해 주세요.' } : {}),
    } };
  }
  onProgress?.(0, files.length);
  for (const file of files) {
    signal.throwIfAborted();
    const pdf = /\.pdf$/i.test(file.name);
    const docx = /\.docx$/i.test(file.name);
    const hwp = /\.(?:hwp|hwpx)$/i.test(file.name);
    if (!pdf && !docx && !hwp) rows.push({ file: file.name, error: 'format' });
    else {
      const [row] = pdf
        ? await convertPdfDocumentBatch([file], 'markdown', { read: readPdf, signal })
        : docx ? await convertDocxMarkdownBatch([file], { read: readDocx, signal })
        : [await hancom(file)];
      signal.throwIfAborted();
      if ('error' in row) rows.push(row);
      else if (row.output.bytes.byteLength > remaining) rows.push({ file: file.name, error: 'output-limit' });
      else {
        remaining -= row.output.bytes.byteLength;
        const kind = pdf
          ? row.output.warning ? 'pdf-to-partial-md' : 'pdf-to-md'
          : docx ? row.output.warning ? 'docx-to-partial-md' : 'docx-to-md'
          : row.output.warning ? 'hwp-to-partial-md' : 'hwp-to-md';
        rows.push({ ...row, output: { ...row.output, name: reservePortableBatchName(file.name, names, kind) } });
      }
    }
    onProgress?.(rows.length, files.length);
  }
  signal.throwIfAborted();
  return rows;
}
