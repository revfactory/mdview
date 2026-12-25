export type ToolLocale = 'ko' | 'en';

export const SITE_ORIGIN = 'https://www.mdview.kr';

// Same navigation purpose, not a promise of identical catalog coverage.
export const toolCatalogPaths = { ko: '/tools', en: '/en' } as const;

export const localePaths = {
  home: { ko: '/', en: '/en' },
  csvToMarkdown: { ko: '/tools/csv-to-markdown', en: '/en/tools/csv-to-markdown' },
  csvToXlsx: { ko: '/tools/csv-to-xlsx', en: '/en/tools/csv-to-xlsx' },
  markdownTableToXlsx: { ko: '/tools/markdown-table-to-xlsx', en: '/en/tools/markdown-table-to-xlsx' },
  xlsxToMarkdown: { ko: '/tools/xlsx-to-markdown', en: '/en/tools/xlsx-to-markdown' },
  hancomBatchToMarkdown: { ko: '/tools/hwp-batch', en: '/en/tools/hwp-batch-to-markdown' },
  hancomToPdf: { ko: '/tools/hwp-to-pdf', en: '/en/tools/hwp-to-pdf' },
  hancomToWord: { ko: '/tools/hwp-to-docx', en: '/en/tools/hwp-to-docx' },
  hancomBatchToWord: { ko: '/tools/hwp-batch-to-docx', en: '/en/tools/hwp-batch-to-docx' },
  mixedToMarkdown: { ko: '/tools/mixed-batch-to-markdown', en: '/en/tools/mixed-batch-to-markdown' },
  wordBatchToMarkdown: { ko: '/tools/docx-batch-to-markdown', en: '/en/tools/docx-batch-to-markdown' },
  wordBatchToHancom: { ko: '/tools/docx-batch-to-hwpx', en: '/en/tools/docx-batch-to-hwpx' },
  wordToHancom: { ko: '/tools/docx-to-hwpx', en: '/en/tools/docx-to-hwpx' },
  wordToMarkdown: { ko: '/tools/docx-to-markdown', en: '/en/tools/docx-to-markdown' },
  odtToMarkdown: { ko: '/tools/odt-to-markdown', en: '/en/tools/odt-to-markdown' },
  odsToMarkdown: { ko: '/tools/ods-to-markdown', en: '/en/tools/ods-to-markdown' },
  pptxToMarkdown: { ko: '/tools/pptx-to-markdown', en: '/en/tools/pptx-to-markdown' },
  imageToText: { ko: '/tools/image-to-text', en: '/en/tools/image-to-text' },
  scannedPdfToMarkdown: { ko: '/tools/scanned-pdf-to-markdown', en: '/en/tools/scanned-pdf-to-markdown' },
  pdfBatchToHancom: { ko: '/tools/pdf-batch-to-hwpx', en: '/en/tools/pdf-batch-to-hwpx' },
  pdfToHancom: { ko: '/tools/pdf-to-hwpx', en: '/en/tools/pdf-to-hwpx' },
  pdfToWord: { ko: '/tools/pdf-to-docx', en: '/en/tools/pdf-to-docx' },
  pdfBatchToWord: { ko: '/tools/pdf-batch-to-docx', en: '/en/tools/pdf-batch-to-docx' },
  pdfBatchToMarkdown: { ko: '/tools/pdf-batch-to-markdown', en: '/en/tools/pdf-batch-to-markdown' },
  pdfToMarkdown: { ko: '/tools/pdf-to-markdown', en: '/en/tools/pdf-to-markdown' },
  jsonToMarkdown: { ko: '/tools/json-to-markdown', en: '/en/tools/json-to-markdown' },
  htmlToMarkdown: { ko: '/tools/html-to-markdown', en: '/en/tools/html-to-markdown' },
  markdownViewer: { ko: '/tools/markdown-viewer', en: '/en/tools/markdown-viewer' },
  markdownToPdf: { ko: '/tools/markdown-to-pdf', en: '/en/tools/markdown-to-pdf' },
  markdownToText: { ko: '/tools/markdown-to-text', en: '/en/tools/markdown-to-text' },
  markdownToPptx: { ko: '/tools/markdown-to-pptx', en: '/en/tools/markdown-to-pptx' },
  markdownToWord: { ko: '/tools/markdown-to-docx', en: '/en/tools/markdown-to-docx' },
  markdownBatchToHancom: { ko: '/tools/markdown-to-hwpx-batch', en: '/en/tools/markdown-batch-to-hwpx' },
  markdownBatchToWord: { ko: '/tools/markdown-batch-to-docx', en: '/en/tools/markdown-batch-to-docx' },
} as const;

// In-page tools are discoverable and can be favorited without new canonical URLs.
export const toolSectionPaths = {
  markdownTextBatch: { ko: `${localePaths.markdownToText.ko}#markdown-text-batch`, en: `${localePaths.markdownToText.en}#markdown-text-batch` },
} as const;

// Pages about the service itself. Kept apart from the tool catalog.
export const sitePaths = {
  about: { ko: '/about', en: '/en/about' },
  contact: { ko: '/contact', en: '/en/contact' },
  privacy: { ko: '/privacy', en: '/en/privacy' },
} as const;

type Page = keyof typeof localePaths | keyof typeof sitePaths;
export function localizedAlternates(page: Page, locale: ToolLocale) {
  const paths = page in sitePaths
    ? sitePaths[page as keyof typeof sitePaths]
    : localePaths[page as keyof typeof localePaths];
  const ko = new URL(paths.ko, SITE_ORIGIN).href;
  const en = new URL(paths.en, SITE_ORIGIN).href;
  return { canonical: locale === 'ko' ? ko : en, languages: { ko, en, 'x-default': ko } };
}
