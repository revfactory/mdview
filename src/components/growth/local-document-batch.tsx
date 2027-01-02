'use client';

import Link from 'next/link';
import { CopyMarkdownResult } from './copy-markdown-result';
import { CopyMixedToolLink } from './copy-mixed-tool-link';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent, type ReactNode } from 'react';
import { analytics } from '@/lib/analytics';
import { localePaths, type ToolLocale } from '@/lib/locale-paths';
import { OPEN_DOCUMENTS_HREF } from '@/lib/entry-actions';
import { DOCX_MIME } from '@/lib/docx-input';
import { HwpBatchLimitError, validateHwpBatch } from '@/lib/hwp-batch';
import type { HwpWordBatchError, LocalDocumentBatchItem } from '@/lib/hwp-word-batch';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import { isPdfFileName } from '@/lib/pdf-file';
import { isMixedMarkdownConvertible, isMixedMarkdownSource, MIXED_MARKDOWN_ACCEPT } from '@/lib/mixed-markdown-source';
import { replaceMixedSource } from '@/lib/mixed-pdf-replacement';
import { makeLocalMarkdownBundle } from '@/lib/local-markdown-bundle';
import { canSaveConvertedBatch, prepareMarkdownBatch } from '@/lib/markdown-batch-import';

const wordIssues: Record<HwpWordBatchError, string> = {
  format: 'HWP 또는 HWPX가 아닙니다.',
  size: '비어 있거나 20 MB를 초과했습니다.',
  unreadable: '파일을 읽지 못했습니다. 암호나 손상 여부를 확인하세요.',
  empty: '옮길 수 있는 본문이 없습니다.',
  limit: '본문이 너무 크거나 구조가 복잡합니다. 문서를 나눠 다시 시도하세요.',
  failed: 'Word 파일을 만들지 못했습니다.',
  'no-text': '선택할 수 있는 글자가 없습니다. 이미지로 된 PDF는 스캔 PDF 글자 인식을 이용하세요.',
  'pdf-password': '이 PDF를 열려면 암호가 필요합니다.',
  'odt-writer-web': 'Writer/Web 서식 파일입니다. LibreOffice에서 원본은 그대로 두고 Word(.docx) 복사본을 따로 저장해 변환하세요.',
  'pdf-range': '이 PDF는 일괄 변환의 200페이지 한도를 넘었습니다.',
  timeout: '읽는 데 시간이 오래 걸립니다. 단일 변환에서 페이지 범위를 줄여 보세요.',
  'output-limit': '결과 합계 16 MiB 한도에 도달했습니다. 이 파일만 따로 변환해 보세요.',
};
const hancomIssues: typeof wordIssues = {
  ...wordIssues,
  format: 'Word .docx가 아닙니다. 이전 .doc는 지원하지 않습니다.',
  size: '비어 있거나 16 MB를 초과했습니다.',
  failed: 'HWPX 파일을 만들지 못했습니다.',
};
const pdfIssues: typeof wordIssues = {
  ...hancomIssues,
  format: 'PDF 형식이 아닙니다.',
  size: '비어 있거나 25 MB를 초과했습니다.',
  unreadable: 'PDF를 읽지 못했습니다. 암호, 손상 또는 최대 200페이지 한도를 확인하세요.',
};
const mixedIssuesEn: typeof wordIssues = {
  format: 'Unsupported file type. Choose .hwp, .hwpx, .pdf, .docx, .odt, .ods, .pptx, .xlsx, .csv, .tsv, .txt, .html, .htm, .md or .markdown.',
  size: 'The file is empty or exceeds the limit for its format.',
  unreadable: 'Could not read the file. Check for damage, password protection, or the 200-page PDF limit.',
  empty: 'No supported text or table data could be read.',
  limit: 'Content exceeds a conversion limit. Try a smaller file or convert worksheets individually.',
  failed: 'Could not produce Markdown.',
  'no-text': 'This PDF has no selectable text. Run OCR first, then try the text PDF again.',
  'pdf-password': 'This PDF requires its opening password.',
  'odt-writer-web': 'This is a Writer/Web template. In LibreOffice, save a separate Word (.docx) copy to convert, keeping the original unchanged.',
  'pdf-range': 'This PDF exceeds the batch limit of 200 pages.',
  timeout: 'Reading took too long. Split the file and retry.',
  'output-limit': 'The batch reached the 16 MiB output limit. Convert this file separately.',
};

const pdfMarkdownIssuesEn: typeof wordIssues = {
  ...mixedIssuesEn,
  format: 'This is not a PDF file.',
  size: 'The file is empty or exceeds 25 MiB.',
  unreadable: 'Could not read the PDF. Check for damage, password protection, or the 200-page limit.',
  limit: 'This PDF is too large or complex. Convert smaller page ranges separately.',
  'no-text': 'No selectable text was found. Use scanned PDF OCR instead.',
};

const pdfWordIssuesEn: typeof wordIssues = {
  ...pdfMarkdownIssuesEn,
  failed: 'Could not produce an editable Word file.',
};

const docxMarkdownIssuesEn: typeof wordIssues = {
  ...mixedIssuesEn,
  format: 'Choose a Word .docx file. Older .doc files are not supported.',
  size: 'The file is empty or exceeds 16 MiB.',
  unreadable: 'Could not read the Word file. Check for damage or password protection.',
  limit: 'This Word document is too large or complex. Split it and retry.',
};

const wordHwpxIssuesEn: typeof wordIssues = {
  ...docxMarkdownIssuesEn,
  failed: 'Could not produce an editable HWPX file.',
};

const hwpWordIssuesEn: typeof wordIssues = {
  ...mixedIssuesEn,
  format: 'This is not an HWP or HWPX file.',
  size: 'The file is empty or exceeds 20 MiB.',
  unreadable: 'Could not read this Hancom file. Check for damage, password protection or an unsupported HWP version.',
  limit: 'The extracted text or document structure exceeds a limit. Split the document and try again.',
  failed: 'Could not produce an editable Word file.',
};

function mixedNotesEn(file: string) {
  if (/\.pdf$/i.test(file)) return 'Some pages or elements were not extracted. Image-only pages require OCR.';
  if (/\.xlsx$/i.test(file)) return 'Some spreadsheet content could not be represented. Formulas need cached values. Cell formats and graphics are not included.';
  if (/\.pptx$/i.test(file)) return 'Some slide text, tables, or graphics were not extracted. Speaker notes and hidden slides are not included.';
  if (/\.docx$/i.test(file)) return 'Some content such as complex tables, images, or notes could not be extracted.';
  return 'Some Hancom content such as images or complex tables could not be preserved.';
}

const profiles = {
  'hwp-word': {
    id: 'hwp-word-batch-file', limitsId: 'hwp-word-batch-limits',
    input: '한글', target: 'Word', form: '한글 일괄 Word 변환',
    accept: '.hwp,.hwpx,application/x-hwp,application/hwp+zip', inputMb: 20,
    zip: 'MDView-Word.zip', issue: wordIssues,
    recovery: '복잡한 표는 Word로 바꾸지 않았습니다. 읽어낸 본문은 .md 파일로 따로 받을 수 있습니다.',
    ready: analytics.hwpWordBatchReady, clicked: analytics.hwpWordBatchDownload,
  },
  'word-hwpx': {
    id: 'word-hwpx-batch-file', limitsId: 'word-hwpx-batch-limits',
    input: 'Word', target: 'HWPX', form: 'Word 일괄 HWPX 변환',
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document', inputMb: 16,
    zip: 'MDView-HWPX.zip', issue: hancomIssues,
    recovery: '그림·복잡한 표 등 옮길 수 없는 내용이나 본문 한도가 있는 파일은 HWPX 대신 읽어낸 마크다운으로 제공합니다.',
    ready: analytics.wordHwpxBatchReady, clicked: analytics.wordHwpxBatchDownload,
  },
  'pdf-word': {
    id: 'pdf-word-batch-file', limitsId: 'pdf-word-batch-limits',
    input: 'PDF', target: 'Word', form: 'PDF 일괄 Word 변환',
    accept: '.pdf,application/pdf', inputMb: 25,
    zip: 'MDView-PDF-Word.zip', issue: { ...pdfIssues, failed: wordIssues.failed },
    recovery: '일부 페이지만 읽었거나 Word로 만들 수 없는 파일은 복구 마크다운으로 제공합니다. 원본과 비교해 주세요.',
    ready: analytics.pdfWordBatchReady, clicked: analytics.pdfWordBatchDownload,
  },
  'docx-markdown': {
    id: 'docx-markdown-batch-file', limitsId: 'docx-markdown-batch-limits',
    input: 'Word', target: '마크다운', form: 'Word 일괄 마크다운 변환',
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document', inputMb: 16,
    zip: 'MDView-Word-Markdown.zip', issue: { ...hancomIssues, failed: '마크다운 파일을 만들지 못했습니다.' },
    recovery: '일부 추출 파일에는 그대로 옮기지 못한 표나 본문 요소가 있습니다. 원본과 비교해 주세요.',
    ready: analytics.docxMarkdownBatchReady, clicked: analytics.docxMarkdownBatchDownload,
  },
  'mixed-markdown': {
    id: 'mixed-markdown-batch-file', limitsId: 'mixed-markdown-batch-limits',
    input: '한글·PDF·Word·Writer·PPTX·엑셀·CSV·TSV·TXT·HTML·마크다운', target: '마크다운', form: '여러 형식을 함께 마크다운으로 변환',
    accept: MIXED_MARKDOWN_ACCEPT, inputMb: 25,
    zip: 'MDView-Mixed-Markdown.zip',
    issue: { ...pdfIssues, format: '한글 HWP·HWPX, PDF, Word DOCX, Writer ODT, Calc ODS, PowerPoint PPTX, 엑셀 XLSX, CSV·TSV·TXT·HTML, 마크다운 .md·.markdown을 선택할 수 있습니다.',
      size: '비어 있거나 파일당 한도(한글 20 MiB, PDF 25 MiB, Word·ODT·PPTX 16 MiB, XLSX·ODS 8 MiB, CSV·TSV·TXT·HTML 256 KiB, 마크다운 1 MiB)를 초과했습니다.',
      unreadable: '파일을 읽지 못했습니다. 암호, 손상 또는 PDF 최대 200페이지 한도를 확인하세요.',
      limit: '본문이나 문서 구조가 한도를 초과했습니다. PowerPoint 100장, 엑셀 표시된 워크시트 12개·결과 1 MiB 한도를 확인하세요.',
      failed: '마크다운 파일을 만들지 못했습니다.' },
    recovery: '일부 추출 파일은 페이지나 본문 요소를 모두 옮기지 못했습니다. 원본과 비교해 주세요.',
    ready: analytics.mixedMarkdownBatchReady, clicked: analytics.mixedMarkdownBatchDownload,
  },
  'pdf-markdown': {
    id: 'pdf-markdown-batch-file', limitsId: 'pdf-markdown-batch-limits',
    input: 'PDF', target: '마크다운', form: 'PDF 일괄 마크다운 변환',
    accept: '.pdf,application/pdf', inputMb: 25,
    zip: 'MDView-PDF-Markdown.zip', issue: pdfIssues,
    recovery: '일부 추출 파일에는 읽지 못한 페이지가 있습니다. 전체 결과가 아니므로 원본과 비교해 주세요.',
    ready: analytics.pdfMarkdownBatchReady, clicked: analytics.pdfMarkdownBatchDownload,
  },
  'pdf-hwpx': {
    id: 'pdf-hwpx-batch-file', limitsId: 'pdf-hwpx-batch-limits',
    input: 'PDF', target: 'HWPX', form: 'PDF 일괄 HWPX 변환',
    accept: '.pdf,application/pdf', inputMb: 25,
    zip: 'MDView-PDF-HWPX.zip', issue: pdfIssues,
    recovery: '일부 페이지만 읽었거나 한글로 만들 수 없는 파일은 복구 마크다운으로 제공합니다. 원본과 비교해 주세요.',
    ready: analytics.pdfHwpxBatchReady, clicked: analytics.pdfHwpxBatchDownload,
  },
} as const;
type Direction = keyof typeof profiles;
type ResultKind = 'docx' | 'hwpx' | 'markdown';
type BatchItems = LocalDocumentBatchItem<ResultKind>[];

async function runFiles(direction: Direction, files: File[], signal: AbortSignal,
  onProgress: (done: number, total: number) => void, locale: ToolLocale): Promise<BatchItems> {
  if (direction === 'hwp-word') {
    const [{ convertHwpWordBatch }, { parseBatchHwpFile }, { buildHwpWord }] = await Promise.all([
      import('@/lib/hwp-word-batch'), import('@/lib/hwp-batch-browser'), import('@/lib/hwp-word-browser'),
    ]);
    signal.throwIfAborted();
    return convertHwpWordBatch(files, {
      parse: parseBatchHwpFile, write: (source, sourceSignal) => buildHwpWord(source, sourceSignal, locale), signal, onProgress,
    });
  }
  if (direction === 'mixed-markdown') {
    const [{ convertMixedMarkdownBatch }, { convertDirectPdf }, { convertDocxFile }, { parseMixedBatchHwpFile }] = await Promise.all([
      import('@/lib/mixed-markdown-batch'), import('@/lib/pdf-direct'), import('@/lib/docx-to-markdown'), import('@/lib/hwp-batch-browser'),
    ]);
    signal.throwIfAborted();
    return convertMixedMarkdownBatch(files, {
      readMarkdown: file => file.arrayBuffer(),
      readTable: file => file.arrayBuffer(),
      readPlainText: file => file.arrayBuffer(),
      readHtml: async (file, sourceSignal) => {
        const [{ readHtmlSourceFile }, { htmlSourceToMarkdown }] = await Promise.all([
          import('@/lib/html-source-file'), import('@/lib/html-source-to-markdown'),
        ]);
        sourceSignal.throwIfAborted();
        const source = await readHtmlSourceFile(file);
        sourceSignal.throwIfAborted();
        return htmlSourceToMarkdown(source);
      },
      readPdf: (file, sourceSignal) => convertDirectPdf(file, { signal: sourceSignal, locale, onProgress() {} }),
      readDocx: (file, sourceSignal) => convertDocxFile(file, sourceSignal, { strictContent: true, preserveSimpleDecimalLists: true, joinTableCellParagraphs: true, preserveSingleRowTables: true, headerLocale: locale }),
      readOds: async (file, sourceSignal) => {
        const [{ openOdsFile }, { odsWorkbookToMarkdown }] = await Promise.all([
          import('@/lib/ods-to-markdown'), import('@/lib/ods-workbook-markdown'),
        ]);
        return odsWorkbookToMarkdown(await openOdsFile(file, sourceSignal), sourceSignal, locale,
          () => new Promise<void>(resolve => setTimeout(resolve, 0)));
      },
      readOdt: async (file, sourceSignal) => (await import('@/lib/odt-to-markdown')).convertOdtFile(file, sourceSignal, locale),
      readHwp: parseMixedBatchHwpFile,
      readPptx: async (file, sourceSignal) => (await import('@/lib/pptx-to-markdown')).pptxToMarkdown(file, sourceSignal, locale),
      readXlsx: async (file, sourceSignal) => {
        const [{ openXlsxFile }, { workbookToMarkdown }] = await Promise.all([
          import('@/lib/xlsx-to-markdown'), import('@/lib/xlsx-workbook-markdown'),
        ]);
        return workbookToMarkdown(await openXlsxFile(file, sourceSignal), true, sourceSignal, locale);
      },
      signal, onProgress, locale,
    });
  }
  if (direction === 'docx-markdown') {
    const [{ convertDocxMarkdownBatch }, { convertDocxFile }] = await Promise.all([
      import('@/lib/docx-markdown-batch'), import('@/lib/docx-to-markdown'),
    ]);
    signal.throwIfAborted();
    return convertDocxMarkdownBatch(files, {
      read: (file, sourceSignal) => convertDocxFile(file, sourceSignal, { strictContent: true, preserveSimpleDecimalLists: true, joinTableCellParagraphs: true, preserveSingleRowTables: true, headerLocale: locale }),
      signal, onProgress, locale,
    });
  }
  if (direction === 'pdf-markdown') {
    const [{ convertPdfDocumentBatch }, { convertDirectPdf }] = await Promise.all([
      import('@/lib/pdf-document-batch'), import('@/lib/pdf-direct'),
    ]);
    signal.throwIfAborted();
    return convertPdfDocumentBatch(files, 'markdown', {
      read: (file, sourceSignal) => convertDirectPdf(file, { signal: sourceSignal, locale, onProgress() {} }),
      signal, locale, onProgress,
    });
  }
  if (direction === 'pdf-hwpx' || direction === 'pdf-word') {
    const format = direction === 'pdf-word' ? 'docx' : 'hwpx';
    const [{ convertPdfDocumentBatch }, { convertDirectPdf }, write] = await Promise.all([
      import('@/lib/pdf-document-batch'), import('@/lib/pdf-direct'),
      format === 'docx'
        ? import('@/lib/hwp-word-browser').then(module => (markdown: string, sourceSignal: AbortSignal) => module.buildHwpWord(markdown, sourceSignal, locale))
        : import('@/lib/pdf-hwpx-browser').then(module => module.buildPdfHwpx),
    ]);
    signal.throwIfAborted();
    return convertPdfDocumentBatch(files, format, {
      read: (file, sourceSignal) => convertDirectPdf(file, { signal: sourceSignal, locale, onProgress() {} }),
      write, signal, locale, onProgress,
    });
  }
  const [{ convertWordHwpxBatch }, { convertWordToHwpx }] = await Promise.all([
    import('@/lib/word-hwpx-batch'), import('@/lib/word-to-hwpx'),
  ]);
  signal.throwIfAborted();
  return convertWordHwpxBatch(files, { convert: convertWordToHwpx, signal, onProgress });
}

type Row = { file: string; error: HwpWordBatchError }
  | { file: string; kind: ResultKind; name: string; url: string; warning: boolean; coverage?: string; advisory?: string };
const BUNDLE_FILENAME = 'MDView-Markdown-Bundle.md';
type EditorTarget = 'files' | 'bundle';
type Output = { rows: Row[]; archive?: string; bundle?: string; bundleText?: string; bundleTooLarge?: boolean; nativeCount: number; hasConversion: boolean; recovered: number; editorFiles: File[]; editorBundle?: File; sample: boolean };

export function LocalDocumentBatchConverter({ direction, locale = 'ko', droppedFiles, favorite }: {
  direction: Direction; locale?: ToolLocale; droppedFiles?: readonly File[]; favorite?: ReactNode;
}) {
  const hwpWord = direction === 'hwp-word';
  const hwpWordEn = locale === 'en' && hwpWord;
  const pdfWordEn = locale === 'en' && direction === 'pdf-word';
  const wordHwpxEn = locale === 'en' && direction === 'word-hwpx';
  const pdfHwpxEn = locale === 'en' && direction === 'pdf-hwpx';
  const pdfNativeEn = pdfWordEn || pdfHwpxEn;
  const nativeEn = hwpWordEn || pdfNativeEn || wordHwpxEn;
  const pdfMarkdown = direction === 'pdf-markdown';
  const pdfMarkdownEn = locale === 'en' && pdfMarkdown;
  const docxMarkdown = direction === 'docx-markdown';
  const docxMarkdownEn = locale === 'en' && docxMarkdown;
  const en = nativeEn || pdfMarkdownEn || docxMarkdownEn || (locale === 'en' && direction === 'mixed-markdown');
  const ui = (english: string, korean: string) => en ? english : korean;
  const profile = hwpWordEn ? { ...profiles['hwp-word'], input: 'Hancom', form: 'Convert Hancom files to Word',
    issue: hwpWordIssuesEn, recovery: 'Complex tables could not be converted to Word. Extracted text is available as recovery Markdown.',
  } : pdfWordEn ? { ...profiles['pdf-word'], form: 'Convert multiple PDFs to Word',
    issue: pdfWordIssuesEn, recovery: 'PDFs that could not be fully read or converted to Word are provided as recovery Markdown. Compare the result with the original.',
  } : pdfHwpxEn ? { ...profiles['pdf-hwpx'], form: 'Convert multiple PDFs to HWPX',
    issue: { ...pdfMarkdownIssuesEn, failed: 'Could not produce an editable HWPX file.' },
    recovery: 'PDFs that could not be fully read or converted to HWPX are provided as recovery Markdown when possible. Compare the result with the original.',
  } : pdfMarkdownEn ? { ...profiles['pdf-markdown'], target: 'Markdown', form: 'Convert multiple PDFs to Markdown',
    issue: pdfMarkdownIssuesEn, recovery: 'Partial results omit some pages. Compare them with the original PDFs.',
  } : wordHwpxEn ? { ...profiles['word-hwpx'], form: 'Convert multiple Word files to HWPX',
    issue: wordHwpxIssuesEn, recovery: 'Files with unsupported content or content limits are provided as recovery Markdown when possible. Compare them with the originals.',
  } : docxMarkdownEn ? { ...profiles['docx-markdown'], target: 'Markdown', form: 'Convert multiple Word files to Markdown',
    issue: docxMarkdownIssuesEn, recovery: 'Partial results omit some content. Compare them with the original Word files.',
  } : en ? { ...profiles['mixed-markdown'], input: 'Hancom, PDF, Office, Writer ODT, Calc ODS, CSV, TSV, or Markdown',
    target: 'Markdown', form: 'Convert meeting files to Markdown', issue: mixedIssuesEn,
    recovery: 'Partial results may omit content. Compare them with the originals.',
  } : profiles[direction];
  const archiveHelpId = `${profile.id}-archive-help`;
  const extractArchive = ui('Extract the ZIP on your device, then choose the individual .hwp or .hwpx files.', 'ZIP 압축을 푼 뒤 안에 있는 .hwp 또는 .hwpx 파일을 선택하세요.');
  const mixedMarkdown = direction === 'mixed-markdown';
  const pdfBatch = pdfMarkdown || direction === 'pdf-word' || direction === 'pdf-hwpx';
  const acceptsDrop = mixedMarkdown || pdfBatch;
  const dropHelpId = mixedMarkdown ? 'mixed-batch-drop-help' : `${profile.id}-drop-help`;
  const markdown = pdfMarkdown || docxMarkdown || mixedMarkdown;
  const partialZip = mixedMarkdown ? 'MDView-Mixed-Partial-Markdown.zip' : docxMarkdown ? 'MDView-Word-Partial-Markdown.zip'
    : pdfMarkdown ? 'MDView-PDF-Partial-Markdown.zip' : 'MDView-Recovered-Markdown.zip';
  const recoveryLabel = ui(nativeEn ? 'Recovery Markdown' : 'Partial Markdown', markdown ? '일부 추출 마크다운' : '복구 마크다운');
  const [dragging, setDragging] = useState(false);
  const dropZone = useRef<HTMLDivElement | null>(null);
  const appendInput = useRef<HTMLInputElement>(null);
  const convertButton = useRef<HTMLButtonElement>(null);
  // The home drop zone validates the batch before opening this modal.
  const stagedDrop = mixedMarkdown && droppedFiles !== undefined;
  const [files, setFiles] = useState<File[]>(() => stagedDrop ? [...(droppedFiles ?? [])] : []);
  const stagedSingle = stagedDrop && files.length === 1;
  const canReplaceSource = mixedMarkdown && !stagedSingle;
  const singlePdfPath = (direction === 'pdf-word' ? localePaths.pdfToWord
    : direction === 'pdf-hwpx' ? localePaths.pdfToHancom : localePaths.pdfToMarkdown)[locale];
  const [busy, setBusy] = useState(false);
  const [stopRequested, setStopRequested] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [output, setOutput] = useState<Output>();
  const exampleId = hwpWordEn ? 'hancom-word-example' : 'mixed-batch-example';
  const pdfBatchScanNote = pdfMarkdown && output && output.nativeCount > 0
    ? profile.id + '-scan-note' : undefined;
  const [editorSavingTarget, setEditorSavingTarget] = useState<EditorTarget | null>(null);
  const editorSaving = editorSavingTarget !== null;
  const [editorSaved, setEditorSaved] = useState<Partial<Record<EditorTarget, true>>>({});
  const [editorError, setEditorError] = useState('');
  const editorJob = useRef<AbortController | null>(null);
  const savedEditorOutputs = useRef<Partial<Record<EditorTarget, Output>>>({});
  const editorNote = profile.id + '-editor-note';
  const job = useRef<AbortController | null>(null);
  const urls = useRef<string[]>([]);
  const archiveClicked = useRef(false);

  useEffect(() => () => {
    job.current?.abort();
    job.current = null;
    editorJob.current?.abort();
    editorJob.current = null;
    for (const url of urls.current) URL.revokeObjectURL(url);
    urls.current = [];
  }, []);

  useEffect(() => {
    if (!acceptsDrop) return;
    function resetDrag() { setDragging(false); }
    function preventNavigation(event: globalThis.DragEvent) {
      const { dataTransfer, target } = event;
      if (!dataTransfer || !hasLocalFiles(dataTransfer)) return;
      event.preventDefault();
      if (event.type === 'drop') resetDrag();
      else if (job.current || editorJob.current || !(target instanceof Node) || !dropZone.current?.contains(target)) {
        dataTransfer.dropEffect = 'none';
      }
    }
    window.addEventListener('dragover', preventNavigation);
    window.addEventListener('drop', preventNavigation);
    window.addEventListener('dragend', resetDrag);
    window.addEventListener('blur', resetDrag);
    return () => {
      window.removeEventListener('dragover', preventNavigation);
      window.removeEventListener('drop', preventNavigation);
      window.removeEventListener('dragend', resetDrag);
      window.removeEventListener('blur', resetDrag);
    };
  }, [acceptsDrop]);

  function clearOutput() {
    for (const url of urls.current) URL.revokeObjectURL(url);
    urls.current = [];
    archiveClicked.current = false;
    setOutput(undefined);
    savedEditorOutputs.current = {};
    setEditorSaved({});
    setEditorError('');
  }

  function choose(event: ChangeEvent<HTMLInputElement>, append = false) {
    const next = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    selectFiles(next, append);
  }

  function dragOver(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    const available = !job.current && !editorJob.current;
    event.dataTransfer.dropEffect = available ? 'copy' : 'none';
    setDragging(available);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    setDragging(false);
    if (job.current || editorJob.current) return;
    const result = readLocalFileDrop(event.dataTransfer);
    if (result.kind !== 'files') {
      setError(result.kind === 'directory'
        ? ui('Drop the files themselves, not a folder. Your selection is unchanged.', '폴더 대신 폴더 안의 문서 파일을 놓아 주세요. 기존 선택은 유지했습니다.')
        : ui('Could not read the dropped files. Use the file picker.', '파일을 가져오지 못했습니다. 파일 선택 버튼을 이용해 주세요.'));
      return;
    }
    selectFiles(result.files);
  }

  function selectFiles(next: File[], append = false) {
    if (!next.length || job.current || editorJob.current) return;
    if (hwpWord && next.every(file => /\.zip$/i.test(file.name))) {
      setError(`${extractArchive} ${ui('Your selection is unchanged.', '기존 선택은 유지했습니다.')}`);
      return;
    }
    const selection = append ? [...files, ...next] : next;
    try {
      validateHwpBatch(selection);
    } catch (problem) {
      setError(problem instanceof HwpBatchLimitError && problem.code === 'count'
        ? ui('Choose at most 10 files. Your selection is unchanged.', '한 번에 최대 10개까지 선택할 수 있습니다. 기존 선택은 유지했습니다.')
        : ui('Keep the total under 50 MiB. Your selection is unchanged.', '파일 합계는 50 MB 이하로 선택하세요. 기존 선택은 유지했습니다.'));
      return;
    }
    if (pdfBatch && !next.some(file => isPdfFileName(file.name) && file.size > 0 && file.size <= profile.inputMb * 1024 * 1024)) {
      setError(ui('Choose at least one non-empty .pdf file up to 25 MiB. Your selection and results are unchanged.',
        '비어 있지 않은 25 MiB 이하의 PDF 파일을 한 개 이상 선택하세요. 기존 선택과 변환 결과는 유지했습니다.'));
      return;
    }
    if (mixedMarkdown && !next.some(file => isMixedMarkdownSource(file.name) || isMixedMarkdownConvertible(file.name))) {
      setError(ui('Choose at least one supported file. Your selection is unchanged.', '한글(.hwp·.hwpx), PDF, Word(.docx), Writer(.odt), PowerPoint(.pptx), 엑셀(.xlsx), CSV·TSV·TXT·HTML 또는 마크다운(.md·.markdown) 파일을 하나 이상 넣어 주세요. 기존 선택은 유지했습니다.'));
      return;
    }
    clearOutput();
    setFiles(selection);
    setNotice(append
      ? ui(`Added ${next.length} files. Selected: ${selection.length}. Convert to get new results.`, `${next.length}개를 추가해 총 ${selection.length}개를 선택했습니다. 새 결과를 받으려면 다시 변환하세요.`)
      : ui(`Files selected: ${selection.length}.`, `${selection.length}개 파일을 선택했습니다.`));
    setError('');
  }

  async function replaceSource(event: ChangeEvent<HTMLInputElement>, index: number, source: 'pdf' | 'spreadsheet') {
    const replacement = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!replacement || !canReplaceSource || !output || output.sample ||
      job.current || editorJob.current || output.rows[index]?.file !== files[index]?.name) return;

    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setStopRequested(false);
    setError('');
    setNotice(ui('Checking the replacement Markdown…', '교체할 마크다운 파일을 확인하는 중입니다.'));
    try {
      const next = await replaceMixedSource(files, index, replacement, controller.signal, source);
      if (job.current !== controller || controller.signal.aborted) return;
      clearOutput();
      setFiles(next);
      setNotice(source === 'spreadsheet' ? ui('Replaced only that workbook in the selection. Convert again to get the updated downloads.',
        '선택 목록에서 해당 스프레드시트만 교체했습니다. 새 결과를 받으려면 다시 변환하세요.') : ui('Replaced only that PDF in the selection. Convert again to get the updated downloads.',
        '선택 목록에서 해당 PDF만 교체했습니다. 새 결과를 받으려면 다시 변환하세요.'));
      requestAnimationFrame(() => convertButton.current?.focus());
    } catch (problem) {
      if (job.current === controller && !controller.signal.aborted) {
        setNotice('');
        setError(problem instanceof HwpBatchLimitError
          ? ui('Keep the batch under 50 MiB. Your selection and previous results are unchanged.',
            '파일 합계는 50 MiB 이하여야 합니다. 선택과 이전 결과는 그대로입니다.')
          : ui('Choose a non-empty UTF-8 Markdown file (.md or .markdown) up to 1 MiB. Your selection and previous results are unchanged.',
            'UTF-8로 저장한 1 MiB 이하의 비어 있지 않은 .md 또는 .markdown 파일을 선택하세요. 선택과 이전 결과는 그대로입니다.'));
      }
    } finally {
      if (job.current === controller) {
        job.current = null;
        setBusy(false);
        setStopRequested(false);
      }
    }
  }

  function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void convertSelection(false);
  }

  async function convertSelection(sample: boolean) {
    if (job.current || editorJob.current || (sample ? (!mixedMarkdown && !hwpWordEn) || files.length > 0 : !files.length)) return;
    const controller = new AbortController();
    job.current = controller;
    const signal = controller.signal;
    const current = () => job.current === controller && !signal.aborted;
    function makeUrl(blob: Blob) {
      const next = URL.createObjectURL(blob);
      urls.current.push(next);
      return next;
    }
    clearOutput();
    setBusy(true);
    setStopRequested(false);
    setNotice(sample ? ui(hwpWordEn ? 'Loading the public HWPX example…' : 'Loading two public example files…', '공개 한글·PDF 예제를 불러오는 중입니다.') : ui('Reading your files…', `${profile.input} 파일을 읽는 중입니다.`));
    setError('');
    try {
      let inputs = files;
      if (sample) {
        const { loadMixedMarkdownSamples, loadHancomWordSample } = await import('@/lib/mixed-markdown-samples');
        signal.throwIfAborted();
        inputs = hwpWordEn ? await loadHancomWordSample(signal) : await loadMixedMarkdownSamples(signal, fetch, en ? 'en' : 'ko');
        if (!current()) return;
        setNotice(ui(hwpWordEn ? 'Converting the HWPX example to Word…' : 'Converting the Hancom and PDF examples…', '한글·PDF 예제를 변환하는 중입니다.'));
      }
      const items = await runFiles(direction, inputs, signal,
        (done, total) => { if (current()) setNotice(ui(`Processed ${done} of ${total} files.`, `${total}개 중 ${done}개를 처리했습니다.`)); }, en ? 'en' : 'ko');
      if (!current()) return;
      const complete = items.filter(item => 'output' in item &&
        (markdown ? !item.output.warning : item.output.kind !== 'markdown'));
      const nativeCount = complete.length;
      // Bundling existing Markdown is useful, but is not a newly completed conversion.
      const hasConversion = complete.some(item => !mixedMarkdown || !isMixedMarkdownSource(item.file));
      const recovered = items.filter(item => 'output' in item && item.output.kind === 'markdown' &&
        (!markdown || item.output.warning)).length;
      let archiveBlob: Blob | undefined;
      if (!stagedSingle && nativeCount + recovered > 0) {
        setNotice(ui('Preparing the ZIP…', '결과 ZIP을 만드는 중입니다.'));
        try {
          const { zipHwpWordBatch } = await import('@/lib/hwp-word-batch');
          archiveBlob = await zipHwpWordBatch(items, signal);
        } catch {
          if (current()) setError(ui('Could not create the ZIP. Download individual files below.', 'ZIP을 만들지 못했습니다. 아래에서 파일을 하나씩 받을 수 있습니다.'));
        }
      }
      if (!current()) return;
      const editorFiles: File[] = [];
      const rows: Row[] = items.map(item => {
        if ('error' in item) return item;
        const { bytes, ...entry } = item.output;
        const type = entry.kind === 'docx' ? DOCX_MIME : entry.kind === 'hwpx' ? 'application/hwp+zip' : 'text/markdown;charset=utf-8';
        const editable = !stagedDrop && !en && markdown && !entry.warning && entry.kind === 'markdown' &&
          !(mixedMarkdown && isMixedMarkdownSource(item.file));
        const blob = editable ? new File([bytes], entry.name, { type }) : new Blob([bytes], { type });
        if (blob instanceof File) editorFiles.push(blob);
        return { file: item.file, ...entry, url: makeUrl(blob) };
      });
      const failed = inputs.length - nativeCount - recovered;
      const archive = archiveBlob && makeUrl(archiveBlob);
      // The optional bundle must not take away ZIP/individual downloads.
      let bundle: string | undefined;
      let bundleText: string | undefined;
      let editorBundle: File | undefined;
      let bundleTooLarge = false;
      if (markdown && nativeCount > 1) {
        try {
          // Word and mixed batches offer explicit clipboard copy of the same bounded bundle.
          const result = makeLocalMarkdownBundle(items, mixedMarkdown || docxMarkdown, en ? 'en' : 'ko');
          if (result.kind === 'ready') {
            bundle = makeUrl(result.blob);
            bundleText = result.text;
            if (!en && mixedMarkdown && !sample && hasConversion && canSaveConvertedBatch([result.blob])) {
              editorBundle = new File([result.blob], BUNDLE_FILENAME, { type: result.blob.type });
            }
          }
          if (result.kind === 'size') bundleTooLarge = true;
        } catch { /* Individual outputs are already available. */ }
      }
      setOutput({ rows, archive, bundle, bundleText, bundleTooLarge, nativeCount, hasConversion, recovered, editorFiles: sample ? [] : editorFiles, editorBundle, sample });
      setNotice(nativeCount || recovered
        ? ui(nativeEn ? `${profile.target} files: ${nativeCount}. Markdown recoveries: ${recovered}. Failed: ${failed}.` : `Ready: ${nativeCount}. Partial: ${recovered}. Failed: ${failed}.`, `${profile.target} ${nativeCount}개 · ${recoveryLabel} ${recovered}개 · 변환 실패 ${failed}개`)
        : ui(nativeEn ? `No ${profile.target} or Markdown files produced. Check the ${failed} failed files below.` : `No Markdown produced. Check the ${failed} failed files below.`, `${profile.target} 또는 ${recoveryLabel}을 만들지 못했습니다. ${failed}개 파일의 상태를 확인하세요.`));
      if (!sample && archive && hasConversion) profile.ready();
    } catch {
      if (current()) {
        clearOutput();
        setError(sample ? ui('Could not load or convert the example. Retry or choose your own files.', '예제를 불러오거나 변환하지 못했습니다. 다시 시도하거나 내 파일을 선택해 주세요.')
          : ui('Could not finish converting. Retry with the same selection or fewer files.', '변환을 마치지 못했습니다. 같은 파일을 다시 선택하거나 파일 수를 줄여 보세요.'));
        setNotice('');
      }
    } finally {
      if (job.current === controller) {
        job.current = null;
        setBusy(false);
        setStopRequested(false);
      }
    }
  }

  async function saveInEditor(target: EditorTarget) {
    if (!output || output.sample || !markdown || job.current || editorJob.current ||
      savedEditorOutputs.current[target] === output) return;
    const selection = target === 'files' ? output.editorFiles : output.editorBundle ? [output.editorBundle] : [];
    if (!canSaveConvertedBatch(selection)) return;
    const controller = new AbortController();
    editorJob.current = controller;
    setEditorSavingTarget(target);
    setEditorError('');
    try {
      const [{ saveMarkdownBatch }, entries] = await Promise.all([
        import('@/db/markdown-batch-import'), prepareMarkdownBatch(selection, controller.signal),
      ]);
      controller.signal.throwIfAborted();
      await saveMarkdownBatch(entries);
      savedEditorOutputs.current[target] = output;
      if (target === 'files' && output.hasConversion) analytics.convertedBatchSavedToEditor(mixedMarkdown ? 'mixed' : pdfMarkdown ? 'pdf' : 'docx');
      if (editorJob.current === controller) setEditorSaved(saved => ({ ...saved, [target]: true }));
    } catch {
      if (editorJob.current === controller) {
        setEditorError('변환 결과를 문서 목록에 추가하지 못했습니다. 다시 시도하거나 파일을 다운로드하세요.');
      }
    } finally {
      if (editorJob.current === controller) {
        editorJob.current = null;
        setEditorSavingTarget(null);
      }
    }
  }

  return (
    <form className="guide-section grid min-w-0 gap-4" aria-label={profile.form} onSubmit={convert}>
      <div {...(acceptsDrop ? {
        ref: dropZone,
        'data-dragging': dragging && !busy && !editorSaving,
        className: 'guide-batch-drop rounded-lg border-2 border-dashed border-[var(--color-border)] p-3',
        onDragEnter: dragOver,
        onDragOver: dragOver,
        onDragLeave: (event: DragEvent<HTMLDivElement>) => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        },
        onDrop: drop,
      } : {})}>
        <label htmlFor={profile.id} className="mb-2 block font-semibold">{ui('Choose files to convert', '변환할 ' + profile.input + ' 파일 선택')}</label>
        {acceptsDrop && <p id={dropHelpId} className="mb-2 text-sm">
          {pdfBatch
            ? ui('Drop PDF files here or use the picker, then start conversion. A new selection replaces the previous results.',
              'PDF 파일을 이곳에 끌어놓거나 선택한 뒤 변환을 시작하세요. 새 파일을 선택하면 이전 결과를 바꿉니다.')
            : ui('Drop files here or use the picker. Choosing new files replaces the previous selection and results.', '파일을 이곳에 끌어놓거나 선택하세요. 새 파일로 바꾸면 이전 선택과 변환 결과가 바뀝니다.')}
        </p>}
        <input id={profile.id} type="file" multiple
          accept={profile.accept} disabled={busy || editorSaving}
          onChange={event => choose(event)} aria-describedby={profile.limitsId + (hwpWord ? ` ${archiveHelpId}` : acceptsDrop ? ` ${dropHelpId}` : '')}
          className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
        <p id={profile.limitsId} className="mt-2 text-sm">{ui(hwpWordEn ? 'Up to 10 files, 20 MiB per file, and 50 MiB total. Output up to 16 MiB.' : (pdfNativeEn || pdfMarkdownEn) ? 'Up to 10 PDFs, 25 MiB and 200 pages per file, and 50 MiB total. Output up to 16 MiB.' : (docxMarkdownEn || wordHwpxEn) ? 'Up to 10 Word files, 16 MiB per file, and 50 MiB total. Output up to 16 MiB.' : 'Up to 10 files and 50 MiB total. Per file: Hancom 20 MiB, PDF 25 MiB, Word/ODT/PPTX 16 MiB, XLSX·ODS 8 MiB, CSV/TSV/TXT/HTML 256 KiB, Markdown 1 MiB. Output up to 16 MiB.', '최대 10개 · ' + (mixedMarkdown ? '한글 20 MiB/파일 · PDF 25 MiB/파일 · Word·ODT·PPTX 16 MiB/파일 · XLSX·ODS 8 MiB/파일 · CSV·TSV·TXT·HTML 256 KiB/파일 · 마크다운 1 MiB/파일' : '파일당 ' + profile.inputMb + ' MB') + ' · 전체 50 MB · 결과 합계 16 MiB')}</p>
        {mixedMarkdown && files.length > 0 && <div className="mt-3 grid gap-2">
          <input ref={appendInput} type="file" multiple hidden accept={profile.accept}
            disabled={busy || editorSaving} onChange={event => choose(event, true)} />
          <button type="button" aria-describedby="mixed-batch-append-help"
            disabled={busy || editorSaving} onClick={() => appendInput.current?.click()}
            className="guide-button guide-button-secondary justify-self-start disabled:opacity-50">
            {ui('Add more files', '파일 더 추가')}
          </button>
          <p id="mixed-batch-append-help" className="text-sm">
            {ui('Use this to add files from another folder without changing the existing selection. Download any results you want to keep before adding files.', '다른 폴더의 파일도 기존 선택에 더할 수 있습니다. 이미 변환한 결과가 필요하면 파일을 추가하기 전에 다운로드하세요.')}
          </p>
        </div>}
        {hwpWord && <p id={archiveHelpId} className="mt-2 text-sm">
          {ui('Did Hancom Docs download your files as a ZIP? ', '한컴 저장소(한컴독스·한컴오피스 클라우드)에서 받은 파일이 ZIP인가요? ')}
          {extractArchive}{' '}
          <a className="guide-editor-link" href="https://support.hancomdocs.com/789a9734-673f-4d32-af9d-f45dd4dcf83e" hrefLang="ko">
            {ui('Hancom download help (Korean)', '한컴 다운로드 도움말')}
          </a>
        </p>}
      </div>
      {files.length > 0 && !output && <ul className="list-disc space-y-1 pl-5" aria-label={ui('Selected files', '선택한 파일')}>
        {files.map((file, i) => <li key={i} className="break-all"><bdi>{file.name}</bdi></li>)}
      </ul>}
      <div className="flex flex-wrap gap-2">
        <button ref={convertButton} type="submit" className="guide-button guide-button-primary disabled:opacity-50" disabled={!files.length || busy || editorSaving}>{stagedSingle ? '마크다운으로 변환' : ui(`Convert files to ${profile.target}`, profile.target + ' 일괄 변환')}</button>
        {busy && <button type="button" className="guide-button guide-button-secondary" disabled={stopRequested}
          onClick={() => {
            job.current?.abort();
            setStopRequested(true);
            setNotice(files.length ? ui('Cancelled. You can retry with the same files.', '변환을 취소했습니다. 선택한 파일로 다시 시도할 수 있습니다.')
              : ui('Example cancelled. Retry or choose your own files.', '예제 변환을 취소했습니다. 다시 시도하거나 내 파일을 선택할 수 있습니다.'));
          }}>{ui('Cancel', '취소')}</button>}
      </div>
      {(mixedMarkdown || hwpWordEn) && !files.length && <div id={exampleId} tabIndex={-1} className="grid gap-2">
        <button type="button" aria-describedby={exampleId + '-help'} onClick={() => void convertSelection(true)}
          className="guide-button guide-button-secondary justify-self-start disabled:opacity-50" disabled={busy || editorSaving}>
          {ui(hwpWordEn ? 'Try a sample HWPX file' : 'Try with sample files', '예제로 변환해 보기')}
        </button>
        <p id={exampleId + '-help'} className="text-sm">{ui(hwpWordEn ? 'Convert a public HWPX document to editable Word without choosing one of your own files.' : 'Test the converter with two public Hancom and PDF files.', '내 파일을 고르기 전에 공개 한글·PDF 예제 두 개로 시험해 볼 수 있습니다.')}</p>
      </div>}
      <p role="status">{notice}</p>
      {error && <p role="alert" className="guide-note">{error}</p>}
      {output && <section aria-label={ui('Per-file results', '파일별 일괄 변환 결과')} className="grid min-w-0 gap-3">
        {output.sample && <p className="guide-note">{ui('These are sample results. Selecting your own files clears the example. Nothing was saved to the editor.', '예제 변환 결과입니다. 내 파일을 선택하면 예제 결과를 지우고 새 변환을 시작할 수 있습니다. 예제는 문서 목록에 저장하지 않습니다.')}</p>}
        {pdfBatchScanNote && <p id={pdfBatchScanNote} className="guide-note text-sm">
          {ui('A scanned page can have a selectable header or number even when its body is an image. Compare the extracted text with the original before using it. For missing text, open ',
            '스캔 페이지에서 머리말이나 쪽 번호만 추출되고 본문이 빠질 수 있습니다. 결과를 쓰기 전에 원본과 비교하세요. 빠진 글자는 ')}
          <Link href={localePaths.scannedPdfToMarkdown[locale]} prefetch={false}
            className="guide-editor-link" target="_blank" rel="noopener noreferrer">{ui('scanned PDF OCR (new tab)', '스캔 PDF 글자 인식 (새 탭)')}</Link>
          {ui('. To combine reviewed OCR Markdown with other files, use the ', '에서 확인할 수 있습니다. 검토한 OCR 마크다운을 다른 파일과 합치려면 ')}
          <Link href={localePaths.mixedToMarkdown[locale]} prefetch={false}
            className="guide-editor-link" target="_blank" rel="noopener noreferrer">{ui('mixed-file converter (new tab)', '혼합 파일 변환 (새 탭)')}</Link>
          {ui('.', '을 이용하세요.')}
        </p>}
        {output.archive && <a href={output.archive} aria-describedby={pdfBatchScanNote} className="guide-button guide-button-primary justify-self-start"
          download={output.sample ? (hwpWordEn ? 'MDView-Example-Word.zip' : 'MDView-Example-Markdown.zip') : output.nativeCount ? profile.zip : partialZip}
          onClick={() => {
            if (output.sample || !output.hasConversion || archiveClicked.current) return;
            archiveClicked.current = true;
            profile.clicked();
          }}>{output.nativeCount ? ui('Download results ZIP', '변환 결과 ZIP 다운로드') : ui(nativeEn ? 'Download recovery ZIP' : 'Download partial results ZIP', recoveryLabel + ' ZIP 다운로드')}</a>}
        {output.bundle && <div className="grid gap-2">
          <a href={output.bundle} download={output.sample ? 'MDView-Example-Bundle.md' : BUNDLE_FILENAME} aria-describedby={[profile.id + '-bundle-note', pdfBatchScanNote].filter(Boolean).join(' ')}
            className="guide-button guide-button-secondary justify-self-start">{ui('Download one Markdown bundle (.md)', '변환 결과를 .md 파일 하나로 받기')}</a>
          <p id={profile.id + '-bundle-note'} className="text-sm">
            {ui(`Includes the original names and Markdown of ${output.nativeCount} files in selection order. Results with detected omissions and failed files are excluded.`, `${output.nativeCount}개 파일의 원본 이름과 마크다운을 선택한 순서대로 담습니다. 누락이 감지되거나 변환에 실패한 파일은 제외합니다.`)}
            {mixedMarkdown && output.rows.some(row => !('error' in row) && !row.warning && /\.pdf$/i.test(row.file)) && (
              <> {ui('Even without a warning, a PDF result can omit scanned text. Check the original before using the bundle.',
                '경고가 없어도 PDF 결과에서 스캔 본문이 빠질 수 있습니다. 묶음을 쓰기 전에 원본과 비교하세요.')}</>
            )}
          </p>
          {output.bundleText && <CopyMarkdownResult key={output.bundle} markdown={output.bundleText}
            locale={en ? 'en' : 'ko'} label={ui('Copy Markdown bundle', '마크다운 묶음 복사')} disabled={busy || editorSaving} />}
        </div>}
        {output.bundleTooLarge && <p className="text-sm">{ui('The bundle would exceed 2 MiB. Download the ZIP or individual files instead.', '한 파일로 묶을 수 있는 2 MiB를 넘었습니다. ZIP이나 개별 파일로 받으세요.')}</p>}
        {!en && !stagedDrop && output.editorFiles.length > 0 && <div className="grid gap-2">
          <p id={editorNote} className="text-sm">
            누락이 감지되지 않은 변환 결과만 이 브라우저의 문서 목록에 새 문서로 추가합니다. 현재 편집 중인 문서는 바뀌지 않습니다.
            {output.editorBundle && ' 파일별로 추가하거나 다운로드와 동일한 묶음을 문서 하나로 추가할 수 있습니다.'}
            {output.recovered > 0 && ' 일부 추출 파일은 다운로드에서 받을 수 있습니다.'}
          </p>
          <div className="flex flex-wrap gap-2">
            {canSaveConvertedBatch(output.editorFiles) && (
              <button type="button" aria-describedby={editorNote} onClick={() => void saveInEditor('files')}
                className="guide-button guide-button-secondary disabled:opacity-50" disabled={editorSaving || editorSaved.files}>
                {editorSavingTarget === 'files' ? '문서 목록에 추가하는 중…' : editorSaved.files ? '문서 목록에 추가했습니다' : '문서 목록에 ' + output.editorFiles.length + '개 추가'}
              </button>
            )}
            {output.editorBundle && (
              <button type="button" aria-describedby={editorNote} onClick={() => void saveInEditor('bundle')}
                className="guide-button guide-button-secondary disabled:opacity-50" disabled={editorSaving || editorSaved.bundle}>
                {editorSavingTarget === 'bundle' ? '묶음 문서를 추가하는 중…' : editorSaved.bundle ? '묶음 문서 1개를 추가했습니다' : '문서 목록에 묶음 1개 추가'}
              </button>
            )}
          </div>
          {!canSaveConvertedBatch(output.editorFiles) && <p className="guide-note">문서 목록에 한 번에 추가할 수 있는 용량(파일당 1 MiB, 전체 8 MiB)을 넘었습니다. ZIP 또는 개별 파일로 받으세요.</p>}
          {mixedMarkdown && output.bundle && !output.editorBundle &&
            <p className="text-sm">묶음이 문서 하나에 저장할 수 있는 1 MiB를 넘었습니다. 묶음 다운로드와 복사는 계속 이용할 수 있습니다.</p>}
          {(editorSaved.files || editorSaved.bundle) && <p role="status"><Link href={OPEN_DOCUMENTS_HREF} prefetch={false} className="guide-editor-link">편집기 문서 목록 열기</Link></p>}
          {editorError && <p role="alert" className="guide-note">{editorError}</p>}
        </div>}
        {pdfNativeEn && output.nativeCount > 0 && <p className="text-sm">Even without a warning, a scanned page can have a selectable header or page number and an image-only body. Compare the {profile.target} file with the original.</p>}
        {output.recovered > 0 && <p className="guide-note">{profile.recovery}</p>}
        {(direction === 'pdf-hwpx' || direction === 'pdf-word' || pdfMarkdown) && (output.recovered > 0 ||
          output.rows.some(row => 'error' in row && row.error === 'no-text')) && (
          (pdfNativeEn || pdfMarkdownEn) ? <p>For pages with missing text, use <Link href={localePaths.scannedPdfToMarkdown.en} prefetch={false}
            className="guide-editor-link" target="_blank" rel="noopener noreferrer">scanned PDF OCR (new tab)</Link> and choose the original PDF again. This batch stays here.</p>
          : <p>이미지 페이지는 <Link href="/tools/scanned-pdf-to-markdown" prefetch={false}
            className="guide-editor-link">스캔 PDF 글자 인식</Link>에서 처리할 수 있습니다.</p>
        )}
        <ol className="grid min-w-0 gap-3">
          {output.rows.map((row, i) => <li key={i} className="grid min-w-0 gap-2 rounded-lg border border-[var(--color-border)] p-3">
            <p className="break-all font-semibold"><bdi>{row.file}</bdi></p>
            {'error' in row ? <p>{ui('Failed: ', '변환 실패: ')}{mixedMarkdown && isMixedMarkdownSource(row.file) && ['size', 'unreadable', 'empty'].includes(row.error)
              ? ui('Choose a non-empty UTF-8 Markdown file up to 1 MiB.', 'UTF-8로 저장된 1 MiB 이하의 비어 있지 않은 마크다운 파일을 선택하세요.')
              : mixedMarkdown && /\.txt$/i.test(row.file) && ['size', 'unreadable', 'empty'].includes(row.error)
              ? ui('Choose a non-empty TXT file up to 256 KiB saved as UTF-8 or BOM-marked UTF-16.',
                'UTF-8 또는 BOM이 있는 UTF-16으로 저장된 256 KiB 이하의 비어 있지 않은 .txt 파일을 선택하세요.')
              : mixedMarkdown && /\.(?:csv|tsv)$/i.test(row.file) && row.error !== 'output-limit'
              ? ui('Use a non-empty, consistent table up to 256 KiB, 501 records and 50 columns. Save as UTF-8 or BOM-marked UTF-16, or try the CSV & TSV tool below.',
                '256 KiB, 501행, 50열 이하의 비어 있지 않고 행마다 열 수가 같은 표를 선택하세요. UTF-8 또는 BOM이 있는 UTF-16으로 저장하거나 아래 CSV·TSV 도구를 이용하세요.')
              : hwpWord && row.error === 'format' && /\.zip$/i.test(row.file)
              ? extractArchive
              : mixedMarkdown && row.error === 'odt-writer-web'
              ? ui(mixedIssuesEn['odt-writer-web'], wordIssues['odt-writer-web'])
              : mixedMarkdown && /\.(?:odt|oth)$/i.test(row.file) && row.error === 'unreadable'
              ? ui('Could not read this Writer file. Check for damage, password protection, tracked changes, or hidden text styles.', 'Writer 파일을 읽지 못했습니다. 파일 손상, 암호, 변경 내용 추적 또는 숨김 글자 서식을 확인하세요.')
              : mixedMarkdown && /\.(?:odt|oth)$/i.test(row.file) && row.error === 'limit'
              ? ui('This ODT exceeds a text or structure limit. Save a smaller copy in Writer and retry.', 'ODT 본문이나 문서 구조가 한도를 넘었습니다. Writer에서 필요한 부분만 새 파일로 저장해 다시 시도하세요.')
              : mixedMarkdown && /\.xlsx$/i.test(row.file) && row.error === 'unreadable'
              ? ui('Could not read the workbook. Check for hidden rows or columns, password protection, or damage.', '파일을 읽지 못했습니다. 엑셀에서 숨긴 행·열, 암호 또는 파일 손상 여부를 확인하세요.')
              : profile.issue[row.error]}</p> : <>
              <p className="break-all">{row.kind !== 'markdown' || (markdown && !row.warning) ? profile.target : recoveryLabel}: <bdi>{row.name}</bdi></p>
              {row.warning && <p className="text-sm">{en ? (wordHwpxEn ? 'Some formatting may differ. Compare the result with the original Word file.' : hwpWordEn ? 'Some images, layout or formatting may not be present. Compare the result with the original.' : pdfNativeEn ? 'Some PDF pages had no selectable text or could not be read. Compare the recovered text with the original.' : pdfMarkdownEn ? row.coverage ?? 'Some pages had no selectable text and were not extracted.' : docxMarkdownEn ? row.coverage ?? profile.recovery : row.coverage ?? mixedNotesEn(row.file)) : row.coverage ?? '옮기지 못한 서식이나 내용이 있을 수 있습니다. 원본과 비교해 주세요.'}</p>}
              {mixedMarkdown && isMixedMarkdownSource(row.file) && <p className="text-sm">
                {ui('Original Markdown included without conversion.', '기존 마크다운의 내용은 변환하지 않고 포함했습니다.')}
              </p>}
              {row.advisory && (!en || docxMarkdownEn || mixedMarkdown) && <p className="text-sm">{row.advisory}</p>}
              <a href={row.url} download={row.name} className={`guide-button ${stagedSingle ? "guide-button-primary" : "guide-button-secondary"} justify-self-start`}
                aria-label={ui(`Download ${row.name}`, `${row.name} 받기`)}>{(row.kind !== 'markdown' || (markdown && !row.warning) ? profile.target : recoveryLabel) + ui(' download', ' 받기')}</a>
            </>}
            {'error' in row && (row.error === 'pdf-password' || row.error === 'pdf-range') && (
              <p className="text-sm">
                <Link href={singlePdfPath} prefetch={false} className="guide-editor-link" target="_blank" rel="noopener noreferrer">
                  {ui('Open the single-PDF converter (new tab)', 'PDF 단일 변환 열기 (새 탭)')}
                </Link>
                {row.error === 'pdf-password'
                  ? ui('. Select this PDF again and enter its known opening password. This batch stays here.',
                    '에서 이 PDF를 다시 선택하고 알고 있는 열기 암호를 입력하세요. 이 탭의 일괄 결과는 그대로 유지됩니다.')
                  : ui('. Select this PDF again and choose a smaller page range. This batch stays here.',
                    '에서 이 PDF를 다시 선택하고 더 작은 페이지 범위를 지정하세요. 이 탭의 일괄 결과는 그대로 유지됩니다.')}
              </p>
            )}
            {mixedMarkdown && 'error' in row && row.error === 'odt-writer-web' && (
              <Link href={localePaths.wordToMarkdown[locale]} prefetch={false} target="_blank" rel="noopener noreferrer" className="guide-editor-link w-fit">
                {ui('Open Word to Markdown in a new tab', '새 탭에서 Word → 마크다운 열기')}
              </Link>
            )}
            {mixedMarkdown && /\.pdf$/i.test(row.file) && (!('error' in row) || row.error === 'no-text') && (
              <div className="grid gap-2 text-sm">
                <p>{ui('If a scanned page is missing text or only its header or page number was extracted, open the ',
                  '스캔 페이지의 본문이 빠지고 머리말이나 페이지 번호만 남았다면 ')}
                <Link href={localePaths.scannedPdfToMarkdown[locale]} prefetch={false}
                  className="guide-editor-link" target="_blank" rel="noopener noreferrer">{ui('scanned PDF OCR tool (new tab)', '스캔 PDF 글자 인식 (새 탭)')}</Link>
                {ui('. It reads English and Korean. Choose the original PDF again and select full-page OCR for the affected pages. This result stays here.',
                  '에서 원본 PDF를 다시 선택한 뒤 해당 페이지에 전체 페이지 인식을 실행하세요. 이 탭의 결과는 그대로 유지됩니다.')}</p>
              </div>
            )}
            {canReplaceSource && !output.sample && /\.pdf$/i.test(row.file) &&
              (!('error' in row) || row.error === 'no-text' || row.error === 'pdf-password' || row.error === 'pdf-range') && (
                <div className="grid gap-2 text-sm">
                  <p id={profile.id + '-replace-help-' + i}>{ui(
                    'Check the Markdown against the entire PDF before replacing it. This replaces the whole PDF in the batch, not just some pages. Download any results you want to keep first.',
                    '교체하기 전에 마크다운을 PDF 전체와 비교하세요. 일부 페이지가 아니라 이 PDF 전체를 대신합니다. 필요한 기존 결과는 먼저 다운로드하세요.',
                  )}</p>
                  <label className="grid gap-1 font-semibold">{ui('Replace this PDF with reviewed Markdown', '이 PDF를 검토한 마크다운으로 교체')}
                    <input type="file" accept=".md,.markdown" data-mixed-pdf-replacement
                      aria-describedby={profile.id + '-replace-help-' + i} disabled={busy || editorSaving}
                      className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-2 text-base"
                      onChange={event => { void replaceSource(event, i, 'pdf'); }} />
                  </label>
                </div>
              )}
            {mixedMarkdown && /\.(?:csv|tsv)$/i.test(row.file) && ('error' in row || row.warning) && (
              <p className="text-sm">{ui('For more delimiter, encoding, and header options, use the ', '구분자·인코딩·제목 행을 직접 설정하려면 ')}
                <Link href={localePaths.csvToMarkdown[locale]} prefetch={false} className="guide-editor-link"
                  target="_blank" rel="noopener noreferrer">{ui('CSV & TSV to Markdown tool (new tab)', 'CSV·TSV 변환 (새 탭)')}</Link>{ui('.', '을 이용하세요.')}</p>
            )}
            {mixedMarkdown && /\.ods$/i.test(row.file) && ('error' in row || row.warning) && (
              <p className="text-sm">{ui('To try visible worksheets individually, open the ', '표시된 시트별로 확인하려면 ')}
                <Link href={localePaths.odsToMarkdown[locale]} prefetch={false} className="guide-editor-link"
                  target="_blank" rel="noopener noreferrer">{ui('Calc ODS to Markdown tool (new tab)', 'Calc ODS 변환 (새 탭)')}</Link>
                {ui(' and choose the original workbook again.', '에서 원본을 다시 선택하세요.')}</p>
            )}
            {mixedMarkdown && /\.xlsx$/i.test(row.file) && ('error' in row || row.warning) && (
              <p className="text-sm">{ui('To try worksheets one at a time, use the ', '워크시트별로 확인하려면 ')}<Link href={en ? localePaths.xlsxToMarkdown.en : localePaths.xlsxToMarkdown.ko} prefetch={false}
                className="guide-editor-link" target="_blank" rel="noopener noreferrer">{ui('Excel to Markdown tool (new tab)', '엑셀 시트 변환 (새 탭)')}</Link>{ui(' and choose the original workbook again.', '에서 원본을 다시 선택하세요.')}</p>
            )}
            {canReplaceSource && !output.sample && /\.(?:ods|xlsx)$/i.test(row.file) && ('error' in row || row.warning) && (
              <div className="grid gap-2 text-sm">
                <p id={profile.id + '-workbook-replace-help-' + i}>{ui(
                  'Save the sheets you need as one Markdown file and review it first. This replaces the entire workbook in the batch, not just one sheet. Download any earlier results you want to keep first.',
                  '필요한 시트를 마크다운 파일 하나로 저장한 뒤 내용을 검토하세요. 일부 시트가 아니라 일괄 목록의 스프레드시트 전체를 교체합니다. 필요한 기존 결과는 먼저 다운로드하세요.',
                )}</p>
                <label className="grid gap-1 font-semibold">{ui('Replace this workbook with reviewed Markdown', '이 스프레드시트를 검토한 마크다운으로 교체')}
                  <input type="file" accept=".md,.markdown" data-mixed-workbook-replacement
                    aria-describedby={profile.id + '-workbook-replace-help-' + i} disabled={busy || editorSaving}
                    className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-2 text-base"
                    onChange={event => { void replaceSource(event, i, 'spreadsheet'); }} />
                </label>
              </div>
            )}
          </li>)}
        </ol>
        {mixedMarkdown && !stagedSingle && output.nativeCount > 0 && <CopyMixedToolLink locale={locale} />}
        {!output.sample && output.hasConversion && !busy && favorite}
      </section>}
    </form>
  );
}
