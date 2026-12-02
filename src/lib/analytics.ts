import type { CatalogToolRoute } from './conversion-catalog';
import type { ImageInputSource } from './image-ocr-input';
import { ENTRY_SOURCES, type EntryAction, type EntrySource } from './entry-actions';

type GtagEvent = {
  action: string;
  category: string;
  label?: string;
  value?: number;
};

function gtag(...args: unknown[]) {
  if (typeof window === 'undefined') return;
  const analyticsWindow = window as Window & { gtag?: (...values: unknown[]) => void };
  try {
    if (typeof analyticsWindow.gtag === 'function') analyticsWindow.gtag(...args);
  } catch {
    // Optional tracking must never interrupt a successful product operation.
  }
}

export function trackEvent({ action, category, label, value }: GtagEvent) {
  gtag('event', action, {
    event_category: category,
    event_label: label,
    value,
  });
}

function trackFileAction(action: 'import' | 'convert', label: 'hwp' | 'markdown' | 'pdf', source?: EntrySource) {
  const params = { event_category: 'file', event_label: label };
  // Reject arbitrary values at the telemetry boundary; unknown sources remain unlabelled.
  gtag('event', action, source && ENTRY_SOURCES.includes(source)
    ? { ...params, entry_source: source }
    : params);
}

// Document
export const analytics = {
  // Fixed values only. Never include document names, contents, URLs, or raw search parameters.
  startAction: (action: EntryAction, source: EntrySource) =>
    gtag('event', 'editor_start', { entry_action: action, entry_source: source }),

  documentCreate: () =>
    trackEvent({ action: 'create', category: 'document' }),

  documentDelete: () =>
    trackEvent({ action: 'delete', category: 'document' }),

  documentDuplicate: () =>
    trackEvent({ action: 'duplicate', category: 'document' }),

  documentOpen: () =>
    trackEvent({ action: 'open', category: 'document' }),

  // Import / Export
  markdownBatchImportComplete: (source: EntrySource) =>
    gtag('event', 'markdown_batch_import_complete', { entry_source: ENTRY_SOURCES.includes(source) ? source : 'direct' }),

  importMarkdown: (source?: EntrySource) =>
    trackFileAction('import', 'markdown', source),

  pasteMarkdown: (source: EntrySource = 'home') =>
    gtag('event', 'markdown_paste_complete', { entry_source: ENTRY_SOURCES.includes(source) ? source : 'direct' }),

  importHwp: (source?: EntrySource) =>
    trackFileAction('import', 'hwp', source),

  importPdf: (source: EntrySource) =>
    trackFileAction('import', 'pdf', source),

  convertPdf: (source?: EntrySource) =>
    trackFileAction('convert', 'pdf', source),

  hwpBatchZipReady: () =>
    gtag('event', 'hwp_batch_zip_ready', {}),
  hwpBatchBundleDownload: () =>
    gtag('event', 'hwp_batch_bundle_download_click', {}),
  hwpxBatchZipReady: () =>
    gtag('event', 'hwpx_batch_zip_ready', {}),
  docxReady: () =>
    gtag('event', 'markdown_docx_ready', {}),
  toolCatalogOpen: () => gtag('event', 'tool_catalog_open', {}),
  toolCatalogChoose: (route: CatalogToolRoute) => gtag('event', 'tool_catalog_choose', { destination: route }),
  wordHwpxBatchReady: () => gtag('event', 'word_hwpx_batch_zip_ready', {}),
  wordHwpxBatchDownload: () => gtag('event', 'word_hwpx_batch_zip_download_click', {}),
  hwpWordBatchReady: () => gtag('event', 'hwp_word_batch_zip_ready', {}),
  hwpWordBatchDownload: () => gtag('event', 'hwp_word_batch_zip_download_click', {}),
  docxHwpxReady: () => gtag('event', 'docx_hwpx_ready', {}),
  docxHwpxDownload: () => gtag('event', 'docx_hwpx_download_click', {}),
  mixedMarkdownBatchReady: () => gtag('event', 'mixed_markdown_batch_zip_ready', {}),
  mixedMarkdownBatchDownload: () => gtag('event', 'mixed_markdown_batch_zip_download_click', {}),
  convertedBatchSavedToEditor: (source: 'pdf' | 'docx' | 'mixed') => {
    if (source === 'pdf' || source === 'docx' || source === 'mixed') gtag('event', 'converted_markdown_batch_saved_to_editor', { source });
  },
  docxMarkdownBatchReady: () => gtag('event', 'docx_markdown_batch_zip_ready', {}),
  docxMarkdownBatchDownload: () => gtag('event', 'docx_markdown_batch_zip_download_click', {}),
  pdfMarkdownBatchReady: () => gtag('event', 'pdf_markdown_batch_zip_ready', {}),
  pdfMarkdownBatchDownload: () => gtag('event', 'pdf_markdown_batch_zip_download_click', {}),

  pdfWordBatchReady: () => gtag('event', 'pdf_word_batch_zip_ready', {}),
  pdfWordBatchDownload: () => gtag('event', 'pdf_word_batch_zip_download_click', {}),
  pdfHwpxBatchReady: () => gtag('event', 'pdf_hwpx_batch_zip_ready', {}),
  pdfHwpxBatchDownload: () => gtag('event', 'pdf_hwpx_batch_zip_download_click', {}),
  pdfHwpxReady: () => gtag('event', 'pdf_hwpx_ready', {}),
  pdfHwpxDownload: () => gtag('event', 'pdf_hwpx_download_click', {}),
  pdfWordReady: () => gtag('event', 'pdf_docx_ready', {}),
  pdfWordDownload: () => gtag('event', 'pdf_docx_download_click', {}),
  hwpWordReady: (format: 'hwp' | 'hwpx') => {
    if (format === 'hwp' || format === 'hwpx') gtag('event', 'hwp_docx_ready', { format });
  },
  hwpWordDownload: (format: 'hwp' | 'hwpx') => {
    if (format === 'hwp' || format === 'hwpx') gtag('event', 'hwp_docx_download_click', { format });
  },
  officeMarkdownCopied: (format: 'docx' | 'pptx' | 'xlsx') => {
    if (format === 'docx' || format === 'pptx' || format === 'xlsx') {
      gtag('event', 'office_markdown_copy_complete', { format });
    }
  },
  pptxMarkdownReady: () =>
    gtag('event', 'pptx_markdown_ready', {}),

  pptxResultSaved: () =>
    gtag('event', 'pptx_markdown_saved_to_editor', {}),

  xlsxMarkdownReady: () =>
    gtag('event', 'xlsx_markdown_ready', {}),
  xlsxResultSaved: () =>
    gtag('event', 'xlsx_markdown_saved_to_editor', {}),
  markdownTableXlsxReady: () =>
    gtag('event', 'markdown_table_xlsx_ready', {}),
  tableMarkdownReady: () =>
    gtag('event', 'table_markdown_ready', {}),
  tableResultSaved: () =>
    gtag('event', 'table_markdown_saved_to_editor', {}),
  docxMarkdownReady: () =>
    gtag('event', 'docx_markdown_ready', {}),
  docxResultSaved: () =>
    gtag('event', 'docx_markdown_saved_to_editor', {}),
  pdfResultSaved: () =>
    gtag('event', 'pdf_markdown_saved_to_editor', {}),
  pdfMarkdownReady: (partial: boolean) =>
    gtag('event', 'pdf_markdown_ready', { coverage: partial ? 'partial' : 'text_on_every_page' }),

  homeOcrToolOpen: (format: 'image' | 'scanned_pdf') => {
    if (format === 'image' || format === 'scanned_pdf') gtag('event', 'home_ocr_tool_open', { format });
  },
  imageOcrReady: (source: ImageInputSource) =>
    gtag('event', 'image_ocr_text_ready', source === 'file' || source === 'paste' || source === 'drop'
      ? { input_source: source } : {}),
  scannedPdfWordReady: () => gtag('event', 'scanned_pdf_docx_ready', {}),
  scannedPdfWordDownload: () => gtag('event', 'scanned_pdf_docx_download_click', {}),
  scannedPdfRetryClick: () => gtag('event', 'scanned_pdf_retry_pages_click', {}),
  scannedPdfRetryReady: () => gtag('event', 'scanned_pdf_retry_pages_ready', {}),
  scannedPdfNextRange: () => gtag('event', 'scanned_pdf_next_range_click', {}),
  scannedPdfHwpxReady: () => gtag('event', 'scanned_pdf_hwpx_ready', {}),
  scannedPdfHwpxDownload: () => gtag('event', 'scanned_pdf_hwpx_download_click', {}),
  pdfScanReady: () =>
    gtag('event', 'scanned_pdf_markdown_ready', {}),
  pdfScanExampleReady: () =>
    gtag('event', 'scanned_pdf_example_ready', {}),

  markdownPrintReady: () =>
    gtag('event', 'markdown_print_ready', {}),
  markdownPrintClick: () =>
    gtag('event', 'markdown_print_dialog_click', {}),

  pdfExampleComplete: () =>
    gtag('event', 'pdf_example_complete', {}),

  exportMarkdown: () =>
    trackEvent({ action: 'export', category: 'file', label: 'markdown' }),

  exportHwp: () =>
    trackEvent({ action: 'export', category: 'file', label: 'hwp' }),

  // Editor
  viewModeChange: (mode: string) =>
    trackEvent({ action: 'view_mode', category: 'editor', label: mode }),

  formatUse: (format: string) =>
    trackEvent({ action: 'format', category: 'editor', label: format }),

  // Folder
  folderCreate: () =>
    trackEvent({ action: 'create', category: 'folder' }),

  folderDelete: () =>
    trackEvent({ action: 'delete', category: 'folder' }),

  // UI
  themeToggle: (theme: string) =>
    trackEvent({ action: 'theme', category: 'ui', label: theme }),

  tocToggle: () =>
    trackEvent({ action: 'toc_toggle', category: 'ui' }),

  quickOpen: () =>
    trackEvent({ action: 'quick_open', category: 'ui' }),
};
