import { DOCX_MAX_BYTES } from './docx-package';
import type { pptxToMarkdown } from './pptx-to-markdown';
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
  readPptx: (file: F, signal: AbortSignal) => ReturnType<typeof pptxToMarkdown>;
  readHwp: (file: F, signal: AbortSignal) => Promise<HancomText>;
  signal: AbortSignal;
  onProgress?: (done: number, total: number) => void;
};

/** One bounded parser at a time, in selection order; one ZIP name and output budget across formats. */
export async function convertMixedMarkdownBatch<F extends Input>(
  files: readonly F[], { readPdf, readDocx, readPptx, readHwp, signal, onProgress }: Options<F>,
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
  async function powerpoint(file: F): Promise<MarkdownItem> {
    if (!file.size || file.size > DOCX_MAX_BYTES) return { file: file.name, error: 'size' };
    let result: Awaited<ReturnType<typeof pptxToMarkdown>>;
    try {
      result = await readPptx(file, signal);
    } catch (error) {
      signal.throwIfAborted();
      const code = error instanceof Error ? error.message : '';
      return { file: file.name, error: code === 'PPTX_TYPE' ? 'format'
        : code === 'PPTX_LIMIT' ? 'limit' : code === 'PPTX_EMPTY' || code === 'PPTX_TABLES_UNSUPPORTED' ? 'empty' : 'unreadable' };
    }
    signal.throwIfAborted();
    if (!result.markdown.trim()) return { file: file.name, error: 'empty' };
    if (result.markdown.length > remaining) return { file: file.name, error: 'output-limit' };
    const bytes = encoder.encode(result.markdown);
    const issues = [];
    if (result.withoutText) issues.push(`옮기지 못한 슬라이드 ${result.withoutText}장`);
    if (result.skippedTables) issues.push(`건너뛴 표 ${result.skippedTables}개`);
    if (result.omittedVisuals) issues.push('그림·차트 등 시각 요소 제외');
    const visibility = result.hidden ? ` 숨긴 슬라이드 ${result.hidden}장은 제외했습니다.` : '';
    return { file: file.name, output: { name: '', bytes, kind: 'markdown', warning: issues.length > 0,
      ...(issues.length ? { coverage: issues.join(' · ') + '. 원본과 비교해 주세요.' } : {}),
      advisory: '보이는 슬라이드의 제목·본문·기본 표만 옮겼습니다. 발표자 노트는 포함하지 않습니다.' + visibility,
    } };
  }

  onProgress?.(0, files.length);
  for (const file of files) {
    signal.throwIfAborted();
    const format = /\.pdf$/i.test(file.name) ? 'pdf' : /\.docx$/i.test(file.name) ? 'docx'
      : /\.pptx$/i.test(file.name) ? 'pptx' : /\.(?:hwp|hwpx)$/i.test(file.name) ? 'hwp' : undefined;
    if (!format) rows.push({ file: file.name, error: 'format' });
    else {
      const [row] = format === 'pdf'
        ? await convertPdfDocumentBatch([file], 'markdown', { read: readPdf, signal })
        : format === 'docx' ? await convertDocxMarkdownBatch([file], { read: readDocx, signal })
        : [format === 'pptx' ? await powerpoint(file) : await hancom(file)];
      signal.throwIfAborted();
      if ('error' in row) rows.push(row);
      else if (row.output.bytes.byteLength > remaining) rows.push({ file: file.name, error: 'output-limit' });
      else {
        remaining -= row.output.bytes.byteLength;
        const kind = `${format}-to-${row.output.warning ? 'partial-md' : 'md'}` as const;
        rows.push({ ...row, output: { ...row.output, name: reservePortableBatchName(file.name, names, kind) } });
      }
    }
    onProgress?.(rows.length, files.length);
  }
  signal.throwIfAborted();
  return rows;
}
