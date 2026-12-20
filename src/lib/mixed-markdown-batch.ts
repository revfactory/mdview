import { inspectMixedMarkdownSource, isMixedMarkdownSource, MIXED_MARKDOWN_SOURCE_MAX } from './mixed-markdown-source';
import { fenceFor } from './source-bundle-text';
import { decodeImportedText } from './text-import-encoding';
import { DelimitedTableError, delimitedToMarkdown, detectPastedDelimiter, readCsvFileTable, TABLE_MAX_BYTES } from './delimited-to-markdown';
import { DOCX_MAX_BYTES } from './docx-package';
import { XLSX_FILE_LIMIT } from './xlsx-to-markdown';
import type { workbookToMarkdown } from './xlsx-workbook-markdown';
import type { pptxToMarkdown } from './pptx-to-markdown';
import type { OdsWorkbookMarkdown } from './ods-workbook-markdown';
import type { OdtMarkdownResult } from './odt-to-markdown';
import type { DocxMarkdownResult } from './docx-to-markdown';
import { convertDocxMarkdownBatch } from './docx-markdown-batch';
import { HWP_BATCH_MAX_FILE_BYTES, reservePortableBatchName, validateHwpBatch } from './hwp-batch';
import { HWP_WORD_BATCH_OUTPUT_MAX, type LocalDocumentBatchItem } from './hwp-word-batch';
import { convertPdfDocumentBatch } from './pdf-document-batch';
import { HTML_SOURCE_MAX_BYTES } from './html-source-file';
import type { htmlSourceToMarkdown } from './html-source-to-markdown';
import type { PdfMarkdownResult } from './pdf-to-markdown';

type Input = Pick<File, 'name' | 'size'>;
type HancomText = { content: string; warnings: string[]; hasNestedTables: boolean; omittedPictures?: true };
type MarkdownItem = LocalDocumentBatchItem<'markdown'>;
type Options<F extends Input> = {
  readMarkdown?: (file: F) => Promise<ArrayBuffer>;
  readTable?: (file: F) => Promise<ArrayBuffer>;
  readHtml?: (file: F, signal: AbortSignal) => Promise<ReturnType<typeof htmlSourceToMarkdown>>;
  readPlainText?: (file: F) => Promise<ArrayBuffer>;
  readPdf: (file: F, signal: AbortSignal) => Promise<PdfMarkdownResult>;
  readDocx: (file: F, signal: AbortSignal) => Promise<DocxMarkdownResult>;
  readOds: (file: F, signal: AbortSignal) => Promise<OdsWorkbookMarkdown>;
  readOdt: (file: F, signal: AbortSignal) => Promise<OdtMarkdownResult>;
  readPptx: (file: F, signal: AbortSignal) => ReturnType<typeof pptxToMarkdown>;
  readXlsx: (file: F, signal: AbortSignal) => ReturnType<typeof workbookToMarkdown>;
  readHwp: (file: F, signal: AbortSignal) => Promise<HancomText>;
  signal: AbortSignal;
  locale?: 'ko' | 'en';
  onProgress?: (done: number, total: number) => void;
};

/** One bounded parser at a time, in selection order; one ZIP name and output budget across formats. */
export async function convertMixedMarkdownBatch<F extends Input>(
  files: readonly F[], { readMarkdown, readTable, readPlainText, readHtml, readPdf, readDocx, readOdt, readOds, readPptx, readHwp, readXlsx, signal, onProgress, locale }: Options<F>,
): Promise<LocalDocumentBatchItem<'markdown'>[]> {
  signal.throwIfAborted();
  validateHwpBatch(files);
  const rows: MarkdownItem[] = [];
  const names = new Set<string>();
  let remaining = HWP_WORD_BATCH_OUTPUT_MAX;
  const encoder = new TextEncoder();
  const t = (ko: string, en: string) => locale === 'en' ? en : ko;
  const compare = t('. 원본과 비교해 주세요.', '. Compare with the original.');

  async function existingMarkdown(file: F): Promise<MarkdownItem> {
    if (!file.size || file.size > MIXED_MARKDOWN_SOURCE_MAX) return { file: file.name, error: 'size' };
    if (file.size > remaining) return { file: file.name, error: 'output-limit' };
    if (!readMarkdown) return { file: file.name, error: 'unreadable' };
    try {
      const buffer = await readMarkdown(file);
      signal.throwIfAborted();
      if (buffer.byteLength !== file.size) return { file: file.name, error: 'unreadable' };
      const bytes = new Uint8Array(buffer);
      const check = inspectMixedMarkdownSource(bytes);
      if (check !== 'ready') return { file: file.name, error: check };
      return { file: file.name, output: { name: '', bytes, kind: 'markdown', warning: false } };
    } catch {
      signal.throwIfAborted();
      return { file: file.name, error: 'unreadable' };
    }
  }

  async function plainText(file: F): Promise<MarkdownItem> {
    if (!file.size || file.size > TABLE_MAX_BYTES) return { file: file.name, error: 'size' };
    if (!readPlainText) return { file: file.name, error: 'unreadable' };
    try {
      const buffer = await readPlainText(file);
      signal.throwIfAborted();
      if (buffer.byteLength !== file.size) return { file: file.name, error: 'unreadable' };
      const decoded = decodeImportedText(buffer);
      if (decoded.kind !== 'decoded' || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(decoded.text)) {
        return { file: file.name, error: 'unreadable' };
      }
      if (encoder.encode(decoded.text).byteLength > TABLE_MAX_BYTES) return { file: file.name, error: 'size' };
      const text = decoded.text.replace(/\r\n?/g, '\n');
      if (!text.trim()) return { file: file.name, error: 'empty' };
      // A fenced block keeps Markdown, HTML and URLs literal. Pick a fence
      // longer than any matching run in the text, using the shorter option.
      const fence = fenceFor(text);
      const bytes = encoder.encode(fence + 'text\n' + text + (text.endsWith('\n') ? '' : '\n') + fence + '\n');
      return { file: file.name, output: {
        name: '', bytes, kind: 'markdown', warning: false,
        advisory: t('일반 텍스트는 마크다운 서식으로 해석하지 않고 글자 그대로 옮겼습니다.',
          'Kept the plain text literal without interpreting Markdown formatting.'),
      } };
    } catch {
      signal.throwIfAborted();
      return { file: file.name, error: 'unreadable' };
    }
  }

  async function html(file: F): Promise<MarkdownItem> {
    if (!file.size || file.size > HTML_SOURCE_MAX_BYTES) return { file: file.name, error: 'size' };
    if (!readHtml) return { file: file.name, error: 'unreadable' };
    try {
      const result = await readHtml(file, signal);
      signal.throwIfAborted();
      if (!result.markdown.trim()) return { file: file.name, error: 'empty' };
      if (result.markdown.length > remaining) return { file: file.name, error: 'output-limit' };
      const warning = result.simplifiedTable;
      const coverage = warning ? t('복잡한 표를 글자로 옮겼습니다. 원본과 비교해 주세요.',
        'Complex tables became plain text. Compare with the original.') : undefined;
      const advisory = t('본문 구조와 글자만 변환합니다. 이미지와 외부 페이지는 불러오지 않습니다.',
        'Only text and document structure were converted. No image or external page was fetched.')
        + (result.addedTableHeaders ? t(' 머리글 없는 표에 열 번호를 추가했습니다.', ' Added numbered headers to tables without headers.') : '')
        + (result.keptListNumbers ? t(' 사용자 지정 목록 번호는 글머리표 옆에 표시했습니다.', ' Kept custom list numbers as bullet labels.') : '');
      return { file: file.name, output: {
        name: '', bytes: encoder.encode(result.markdown), kind: 'markdown', warning, coverage, advisory,
      } };
    } catch (error) {
      signal.throwIfAborted();
      const code = error instanceof Error ? error.message : '';
      return { file: file.name, error: code === 'HTML_SOURCE_LIMIT' ? 'limit'
        : code === 'HTML_SOURCE_EMPTY' ? 'empty' : 'unreadable' };
    }
  }

  async function delimited(file: F, format: 'csv' | 'tsv'): Promise<MarkdownItem> {
    if (!file.size || file.size > TABLE_MAX_BYTES) return { file: file.name, error: 'size' };
    if (!readTable) return { file: file.name, error: 'unreadable' };
    try {
      const buffer = await readTable(file);
      signal.throwIfAborted();
      if (buffer.byteLength !== file.size) return { file: file.name, error: 'unreadable' };
      const decoded = decodeImportedText(buffer);
      if (decoded.kind !== 'decoded') return { file: file.name, error: 'unreadable' };
      const { text, delimiter, hasPreamble } = format === 'csv' ? readCsvFileTable(decoded.text)
        : { text: decoded.text, delimiter: format, hasPreamble: false };
      if (format === 'csv' && !hasPreamble && decoded.text.includes(';') && decoded.text.includes(',')
        && detectPastedDelimiter(decoded.text, false) === 'ambiguous') {
        return { file: file.name, error: 'unreadable' };
      }
      const options = { allowSingleColumn: true, headerLanguage: locale };
      let result;
      try {
        result = delimitedToMarkdown(text, delimiter, true, options);
      } catch (error) {
        if (!(error instanceof DelimitedTableError) || error.code !== 'records') throw error;
        // A one-record file is still useful. Keep that record as data;
        // the same record limit still applies when using generated headers.
        result = delimitedToMarkdown(text, delimiter, false, options);
      }
      if (result.markdown.length > remaining) return { file: file.name, error: 'output-limit' };
      const bytes = encoder.encode(result.markdown);
      return { file: file.name, output: {
        name: '', bytes, kind: 'markdown', warning: result.normalizedWhitespaceCells > 0,
        ...(result.normalizedWhitespaceCells > 0 ? {
          coverage: locale === 'en' ? 'Line breaks or tabs inside cells became spaces. Compare with the original table.'
            : '셀 안의 줄바꿈·탭을 공백으로 바꿨습니다. 원본 표와 비교해 주세요.',
        } : {}),
        ...(result.syntheticHeaders ? {
          advisory: locale === 'en' ? 'Added column headers to keep the only record as data.'
            : '값이 한 행뿐이어서 제목 행을 추가하고 원본 행은 데이터로 남겼습니다.',
        } : {}),
      } };
    } catch (error) {
      signal.throwIfAborted();
      const code = error instanceof DelimitedTableError ? error.code : undefined;
      return { file: file.name, error: code === 'empty' ? 'empty' : code === 'size' ? 'size'
        : code === 'columns' || code === 'records' ? 'limit' : 'unreadable' };
    }
  }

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
    if (parsed.omittedPictures) warnings.push(t('그림 제외', 'Images were not included'));
    if (parsed.hasNestedTables) warnings.push(t('중첩 표가 다르게 표시될 수 있음', 'Nested tables may look different'));
    if (parsed.warnings.length) warnings.push(t('일부 내용 확인 필요', 'Some content needs review'));
    const warning = warnings.length > 0;
    return { file: file.name, output: { name: '', bytes, kind: 'markdown', warning,
      ...(warning ? { coverage: warnings.join(' · ') + compare } : {}),
    } };
  }
  async function writer(file: F): Promise<MarkdownItem> {
    // ODT uses the same 16 MiB archive bound as DOCX, plus its own XML limits.
    if (!file.size || file.size > DOCX_MAX_BYTES) return { file: file.name, error: 'size' };
    try {
      const result = await readOdt(file, signal);
      signal.throwIfAborted();
      if (!result.markdown.trim()) return { file: file.name, error: 'empty' };
      if (result.markdown.length > remaining) return { file: file.name, error: 'output-limit' };
      const warning = result.warnings.length > 0;
      return { file: file.name, output: {
        name: '', kind: 'markdown', bytes: encoder.encode(result.markdown), warning,
        ...(warning ? { coverage: locale === 'en'
          ? 'Some Writer layout or content could not be preserved. Compare with the original ODT.'
          : 'Writer 문서의 일부 서식이나 내용을 옮기지 못했습니다. 원본 ODT와 비교해 주세요.' } : {}),
        ...(result.synthesizedTableHeaders ? { advisory: locale === 'en'
          ? 'Added column headers so original rows stay as data.'
          : '제목 행을 추가하고 원본 표의 행은 데이터로 남겼습니다.' } : {}),
      } };
    } catch (error) {
      signal.throwIfAborted();
      const code = error instanceof Error ? error.message : '';
      return { file: file.name, error: code === 'ODT_EMPTY' ? 'empty' : code === 'ODT_SIZE' ? 'limit'
        : code === 'ODT_TYPE' ? 'format' : code === 'ODT_WRITER_WEB' ? 'odt-writer-web' : 'unreadable' };
    }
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
        : code === 'PPTX_LIMIT' || code === 'PPTX_RANGE_REQUIRED' ? 'limit' : code === 'PPTX_EMPTY' || code === 'PPTX_TABLES_UNSUPPORTED' ? 'empty' : 'unreadable' };
    }
    signal.throwIfAborted();
    if (!result.markdown.trim()) return { file: file.name, error: 'empty' };
    if (result.markdown.length > remaining) return { file: file.name, error: 'output-limit' };
    const bytes = encoder.encode(result.markdown);
    const issues = [];
    if (result.withoutText) issues.push(t(`옮기지 못한 슬라이드 ${result.withoutText}장`, `Slides not extracted: ${result.withoutText}`));
    if (result.skippedTables) issues.push(t(`건너뛴 표 ${result.skippedTables}개`, `Tables skipped: ${result.skippedTables}`));
    if (result.omittedVisuals) issues.push(t('그림·차트 등 시각 요소 제외', 'Pictures, charts or other visuals were omitted'));
    const visibility = result.hidden ? t(` 숨긴 슬라이드 ${result.hidden}장은 제외했습니다.`, ` Hidden slides excluded: ${result.hidden}.`) : '';
    return { file: file.name, output: { name: '', bytes, kind: 'markdown', warning: issues.length > 0,
      ...(issues.length ? { coverage: issues.join(' · ') + compare } : {}),
      advisory: t('보이는 슬라이드의 제목·본문·기본 표만 옮겼습니다. 발표자 노트는 포함하지 않습니다.',
        'Only titles, text and basic tables from visible slides were included. Speaker notes are not included.') + visibility,
    } };
  }

  async function spreadsheet(file: F): Promise<MarkdownItem> {
    if (!file.size || file.size > XLSX_FILE_LIMIT) return { file: file.name, error: 'size' };
    try {
      const result = await readXlsx(file, signal);
      signal.throwIfAborted();
      if (!result.markdown.trim()) return { file: file.name, error: 'empty' };
      if (result.markdown.length > remaining) return { file: file.name, error: 'output-limit' };
      const bytes = encoder.encode(result.markdown);
      const issues = [];
      if (result.missingFormulas) issues.push(t(`저장된 결과가 없는 수식 ${result.missingFormulas}개`, `Formulas without saved results: ${result.missingFormulas}`));
      if (result.merged) issues.push(t('셀 병합 구조 제외', 'Merged-cell structure was omitted'));
      if (result.normalizedWhitespaceCells) issues.push(t('셀 안 줄바꿈·탭을 공백으로 변경', 'Line breaks or tabs inside cells became spaces'));
      if (result.omittedVisuals) issues.push(t('그림·차트 등 시각 요소 제외', 'Pictures, charts or other visuals were omitted'));
      return { file: file.name, output: { name: '', bytes, kind: 'markdown', warning: issues.length > 0,
        ...(issues.length ? { coverage: issues.join(' · ') + compare } : {}),
        advisory: t(`표시된 워크시트 ${result.converted}개의 셀 값을 옮겼습니다. 숨긴 시트와 셀 서식은 제외합니다.`,
          `Visible worksheets converted: ${result.converted}. Hidden sheets and cell formatting are not included.`) +
          (result.empty ? t(` 빈 시트 ${result.empty}개는 건너뛰었습니다.`, ` Empty sheets skipped: ${result.empty}.`) : '') +
          (result.singleRow ? t(` 값이 한 행뿐인 시트 ${result.singleRow}개에는 제목 행을 추가했습니다.`, ` Headers added to single-row sheets: ${result.singleRow}.`) : ''),
      } };
    } catch (error) {
      signal.throwIfAborted();
      const code = error instanceof Error ? (error.message === 'XLSX_SHEET' && error.cause instanceof Error
        ? error.cause.message : error.message) : '';
      return { file: file.name, error: code === 'XLSX_TYPE' ? 'format' : code === 'XLSX_EMPTY' ? 'empty'
        : code === 'XLSX_LIMIT' || code === 'XLSX_WORKBOOK_LIMIT' ? 'limit' : 'unreadable' };
    }
  }

  async function calc(file: F): Promise<MarkdownItem> {
    if (!file.size || file.size > XLSX_FILE_LIMIT) return { file: file.name, error: 'size' };
    try {
      const result = await readOds(file, signal);
      signal.throwIfAborted();
      const issues: string[] = [];
      if (result.unsupported) issues.push(t(`지원하지 않는 시트 ${result.unsupported}개 제외`, `Unsupported sheets skipped: ${result.unsupported}`));
      if (result.warned) issues.push(t(`시트 ${result.warned}개에서 일부 서식이나 내용이 빠질 수 있음`,
        `Some formatting or content may be missing from ${result.warned} worksheet(s)`));
      return { file: file.name, output: { name: '', kind: 'markdown', bytes: encoder.encode(result.markdown), warning: !!issues.length,
        ...(issues.length ? { coverage: issues.join(' · ') + compare } : {}),
        advisory: t(`표시된 Calc 시트 ${result.converted}개를 옮겼습니다. 숨긴 시트와 수식은 포함하지 않습니다.`,
          `Visible Calc worksheets converted: ${result.converted}. Hidden sheets and formulas are not included.`) +
          (result.empty ? t(` 빈 시트 ${result.empty}개는 건너뛰었습니다.`, ` Empty sheets skipped: ${result.empty}.`) : '') +
          (result.singleRow ? t(` 값이 한 행인 시트 ${result.singleRow}개에는 제목 행을 추가했습니다.`, ` Headers added to single-row sheets: ${result.singleRow}.`) : ''),
      } };
    } catch (error) {
      signal.throwIfAborted();
      const code = error instanceof Error ? error.message : '';
      return { file: file.name, error: code === 'ODS_TYPE' ? 'format' : code === 'ODS_EMPTY' ? 'empty'
        : code === 'ODS_LIMIT' || code === 'ODS_WORKBOOK_LIMIT' ? 'limit' : 'unreadable' };
    }
  }

  onProgress?.(0, files.length);
  for (const file of files) {
    signal.throwIfAborted();
    const format = isMixedMarkdownSource(file.name) ? 'md' : /\.pdf$/i.test(file.name) ? 'pdf' : /\.docx$/i.test(file.name) ? 'docx'
      : /\.(?:odt|oth)$/i.test(file.name) ? 'odt' : /\.ods$/i.test(file.name) ? 'ods' : /\.pptx$/i.test(file.name) ? 'pptx' : /\.xlsx$/i.test(file.name) ? 'xlsx' : /\.csv$/i.test(file.name) ? 'csv' : /\.tsv$/i.test(file.name) ? 'tsv' : /\.txt$/i.test(file.name) ? 'txt' : /\.html?$/i.test(file.name) ? 'html' : /\.(?:hwp|hwpx)$/i.test(file.name) ? 'hwp' : undefined;
    if (!format) rows.push({ file: file.name, error: 'format' });
    else {
      const [row] = format === 'md' ? [await existingMarkdown(file)] : format === 'txt' ? [await plainText(file)] : format === 'html' ? [await html(file)] : format === 'pdf'
        ? await convertPdfDocumentBatch([file], 'markdown', { read: readPdf, signal, locale })
        : format === 'docx' ? await convertDocxMarkdownBatch([file], { read: readDocx, signal, locale })
        : [format === 'odt' ? await writer(file) : format === 'ods' ? await calc(file) : format === 'pptx' ? await powerpoint(file) : format === 'xlsx' ? await spreadsheet(file)
          : format === 'csv' || format === 'tsv' ? await delimited(file, format) : await hancom(file)];
      signal.throwIfAborted();
      if ('error' in row) rows.push(row);
      else if (row.output.bytes.byteLength > remaining) rows.push({ file: file.name, error: 'output-limit' });
      else {
        remaining -= row.output.bytes.byteLength;
        const kind = format === 'md' ? 'md-to-md' : format === 'txt' ? 'txt-to-md' : `${format}-to-${row.output.warning ? 'partial-md' : 'md'}` as const;
        rows.push({ ...row, output: { ...row.output, name: reservePortableBatchName(file.name, names, kind) } });
      }
    }
    onProgress?.(rows.length, files.length);
  }
  signal.throwIfAborted();
  return rows;
}
