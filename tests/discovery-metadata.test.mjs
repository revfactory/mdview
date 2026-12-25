import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { test } from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';
import JSZip from 'jszip';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');
function load(path, overrides = {}) {
  const compiled = ts.transpileModule(read(path), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
    jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true,
  } }).outputText;
  const context = { exports: {}, URL, require: name => name in overrides ? overrides[name] : require(name) };
  vm.runInNewContext(compiled, context, { filename: path });
  return context.exports;
}

// Execute the real metadata/route functions. Unrelated layout components and
// CSS are inert: these tests do not simulate Next's head rendering or a crawl.
const guideModule = load('../src/lib/guides.ts');
const localeModule = load('../src/lib/locale-paths.ts');
const hancomMarkdownExample = load('../src/components/growth/hancom-markdown-batch-example.tsx');
const siteFooter = load('../src/components/growth/site-footer.tsx', { '@/lib/locale-paths': localeModule, 'next/link': 'a' });
const guideImports = { '@/components/growth/site-footer': siteFooter, './site-footer': siteFooter, '@/components/growth/tool-notes': { ToolNotes: 'aside' }, '@/lib/locale-paths': localeModule, '@/lib/guides': guideModule, 'next/link': 'a',
  '@/components/growth/result-tool-favorite': { ResultToolFavorite: 'aside' },
  '@/components/growth/hancom-markdown-batch-example': hancomMarkdownExample,
  '@/components/growth/hwpx-paste-converter': { HwpxPasteConverter: 'section' }, };
const notFound = new Error('not found');
const { PdfGuideExample } = load('../src/app/(ko)/guides/pdf-guide-example.tsx', {
  '@/lib/analytics': { analytics: { pdfExampleComplete() { throw new Error('static rendering must not emit a completion'); } } },
});
const detail = load('../src/app/(ko-guide)/guides/[slug]/page.tsx', {
  ...guideImports, '@/components/growth/adsense-script': { AdsenseScript: () => null }, '@/app/(ko)/guides/hwpx-guide-example': load('../src/app/(ko)/guides/hwpx-guide-example.tsx'), '@/app/(ko)/guides/pdf-guide-example': { PdfGuideExample }, 'next/navigation': { notFound() { throw notFound; } },
});
const index = load('../src/app/(ko)/guides/page.tsx', guideImports);
const batch = load('../src/app/(ko)/tools/hwp-batch/page.tsx', {
  ...guideImports, './converter': { HwpBatchConverter: 'section' }, '../../guides/guides.css': {},
});
const reverseBatch = load('../src/app/(ko)/tools/markdown-to-hwpx-batch/page.tsx', {
  ...guideImports, './converter': { HwpxBatchConverter: 'section' }, '../../guides/guides.css': {},
});
const docx = load('../src/app/(ko)/tools/markdown-to-docx/page.tsx', {
  ...guideImports, '@/components/growth/docx-converter': { DocxConverter: 'section' }, '../../guides/guides.css': {},
});
const enHancomPrint = load('../src/app/en/tools/hwp-to-pdf/page.tsx', {
  ...guideImports, '@/components/growth/english-tool-shell': { EnglishToolShell: 'main' },
  '@/components/growth/hancom-print-converter': { HancomPrintConverter: 'section' },
  '../../../(ko)/tools/markdown-to-pdf/print.css': {},
});
const hancomPrint = load('../src/app/(ko)/tools/hwp-to-pdf/page.tsx', {
  ...guideImports, '@/components/growth/hancom-print-converter': { HancomPrintConverter: 'section' },
  '../../guides/guides.css': {}, '../markdown-to-pdf/print.css': {},
});
const hwpWord = load('../src/app/(ko)/tools/hwp-to-docx/page.tsx', {
  ...guideImports, './converter': { HwpWordConverter: 'section' }, '../../guides/guides.css': {},
});
const hwpWordBatch = load('../src/app/(ko)/tools/hwp-batch-to-docx/page.tsx', {
  ...guideImports, './converter': { HwpWordBatchConverter: 'section' }, '../../guides/guides.css': {},
});
const tools = load('../src/app/(ko)/tools/page.tsx', {
  ...guideImports, './tool-finder': { ToolFinder: 'section' }, '../guides/guides.css': {},
});
const wordHwpxBatch = load('../src/app/(ko)/tools/docx-batch-to-hwpx/page.tsx', {
  ...guideImports, '@/components/growth/local-document-batch': { LocalDocumentBatchConverter: 'section' }, '../../guides/guides.css': {},
});
const enWordHwpxBatch = load('../src/app/en/tools/docx-batch-to-hwpx/page.tsx', {
  ...guideImports, '@/components/growth/english-tool-shell': { EnglishToolShell: 'main' }, '@/components/growth/local-document-batch': { LocalDocumentBatchConverter: 'section' },
});
const wordHwpx = load('../src/app/(ko)/tools/docx-to-hwpx/page.tsx', {
  ...guideImports, './converter': { WordHwpxConverter: 'section' }, '../../guides/guides.css': {},
});
const enWordHwpx = load('../src/app/en/tools/docx-to-hwpx/page.tsx', {
  ...guideImports, '@/app/(ko)/tools/docx-to-hwpx/converter': { WordHwpxConverter: 'section' },
  '@/components/growth/english-tool-shell': { EnglishToolShell: 'main' },
});
const docxMarkdownBatch = load('../src/app/(ko)/tools/docx-batch-to-markdown/page.tsx', {
  ...guideImports, '@/components/growth/local-document-batch': { LocalDocumentBatchConverter: 'section' }, '../../guides/guides.css': {},
});
const docxImport = load('../src/app/(ko)/tools/docx-to-markdown/page.tsx', {
  ...guideImports, './converter': { DocxImportConverter: 'section' }, '../../guides/guides.css': {},
});
const tableTools = load('../src/app/(ko)/tools/csv-to-markdown/page.tsx', {
  ...guideImports, '@/components/growth/delimited-table-converter': { TableConverter: 'section' }, '../../guides/guides.css': {},
});
const pptx = load('../src/app/(ko)/tools/pptx-to-markdown/page.tsx', {
  ...guideImports, '@/components/growth/pptx-import-converter': { PptxImportConverter: 'section' }, '../../guides/guides.css': {},
});
const xlsx = load('../src/app/(ko)/tools/xlsx-to-markdown/page.tsx', {
  ...guideImports, '@/components/growth/xlsx-converter': { XlsxTableConverter: 'section' }, '../../guides/guides.css': {},
});
const csvXlsx = load('../src/app/(ko)/tools/csv-to-xlsx/page.tsx', {
  ...guideImports, '@/components/growth/delimited-xlsx-converter': { DelimitedXlsxConverter: 'section' }, '../../guides/guides.css': {},
});
const markdownXlsx = load('../src/app/(ko)/tools/markdown-table-to-xlsx/page.tsx', {
  ...guideImports, '@/components/growth/markdown-table-to-xlsx-converter': { MarkdownTableToXlsxConverter: 'section' }, '../../guides/guides.css': {},
});
const { PdfRangeExample } = load('../src/components/growth/pdf-range-example.tsx', {
  './copy-markdown-result': { CopyMarkdownResult: 'button' },
  '@/lib/pdf-range-example': load('../src/lib/pdf-range-example.ts'),
});
const quickPdf = load('../src/app/(ko)/tools/pdf-to-markdown/page.tsx', {
  ...guideImports, '@/components/growth/pdf-direct-converter': { PdfDirectConverter: 'form' }, '@/components/growth/pdf-range-example': { PdfRangeExample }, '../../guides/guides.css': {},
});
const pdfWord = load('../src/app/(ko)/tools/pdf-to-docx/page.tsx', {
  ...guideImports, '@/components/growth/pdf-document-converter': { PdfDocumentConverter: 'section' }, '../../guides/guides.css': {},
});
const pdfHwpx = load('../src/app/(ko)/tools/pdf-to-hwpx/page.tsx', {
  ...guideImports, '@/lib/locale-paths': localeModule, '@/components/growth/pdf-document-converter': { PdfDocumentConverter: 'section' }, '../../guides/guides.css': {},
});
const pdfHwpxBatch = load('../src/app/(ko)/tools/pdf-batch-to-hwpx/page.tsx', {
  ...guideImports, '@/lib/locale-paths': localeModule, '@/components/growth/local-document-batch': { LocalDocumentBatchConverter: 'section' }, '../../guides/guides.css': {},
});
const mixedMarkdownBatch = load('../src/app/(ko)/tools/mixed-batch-to-markdown/page.tsx', {
  ...guideImports, '@/components/growth/local-document-batch': { LocalDocumentBatchConverter: 'section' }, '../../guides/guides.css': {},
});
const pdfMarkdownBatch = load('../src/app/(ko)/tools/pdf-batch-to-markdown/page.tsx', {
  ...guideImports, '@/components/growth/local-document-batch': { LocalDocumentBatchConverter: 'section' }, '../../guides/guides.css': {},
});
const pdfWordBatch = load('../src/app/(ko)/tools/pdf-batch-to-docx/page.tsx', {
  ...guideImports, '@/components/growth/local-document-batch': { LocalDocumentBatchConverter: 'section' }, '../../guides/guides.css': {},
});
const imageOcr = load('../src/app/(ko)/tools/image-to-text/page.tsx', {
  ...guideImports, './converter': { ImageTextConverter: 'section' }, '../../guides/guides.css': {},
});
const scanPdf = load('../src/app/(ko)/tools/scanned-pdf-to-markdown/page.tsx', {
  ...guideImports, './converter': { ScanConverter: 'section' }, '../../guides/guides.css': {},
});
const markdownPrint = load('../src/app/(ko)/tools/markdown-to-pdf/page.tsx', {
  ...guideImports, '@/components/growth/markdown-print-converter': { MarkdownPrintConverter: 'section' }, '../../guides/guides.css': {}, './print.css': {},
});
const markdownViewer = load('../src/app/(ko)/tools/markdown-viewer/page.tsx', {
  ...guideImports, '@/components/growth/markdown-print-converter': { MarkdownPrintConverter: 'section' }, '../../guides/guides.css': {}, '../markdown-to-pdf/print.css': {},
});
const root = load('../src/app/(ko)/layout.tsx', {
  'next/script': 'script',
  sonner: { Toaster: 'aside' },
  '@/components/ui/error-boundary': { ErrorBoundary: 'div' },
  '@/components/layout/theme-sync': { ThemeSync: 'span' },
  '@/lib/theme': load('../src/lib/theme.ts'),
  '@/lib/analytics-bootstrap': load('../src/lib/analytics-bootstrap.ts'),
  '../globals.css': {}, '@/styles/editor.css': {}, '@/styles/pdf-viewer.css': {}, 'katex/dist/katex.min.css': {},
});
const englishPageImports = { ...guideImports, '@/components/growth/local-document-batch': { LocalDocumentBatchConverter: 'section' }, '@/components/growth/docx-converter': { DocxConverter: 'section' },
  '@/components/growth/english-tool-shell': { EnglishToolShell: 'main' }, '@/components/growth/xlsx-converter': { XlsxTableConverter: 'section' } };
englishPageImports['@/components/growth/docx-import-converter'] = { DocxImportConverter: 'section' };
englishPageImports['@/components/growth/docx-example'] = { DocxExample: 'section' };
const enWordMarkdownBatch = load('../src/app/en/tools/docx-batch-to-markdown/page.tsx', englishPageImports);
const odtImports = { '@/components/growth/odt-import-converter': { OdtImportConverter: 'section' } };
const koOdt = load('../src/app/(ko)/tools/odt-to-markdown/page.tsx', {
  ...guideImports, ...odtImports, '../../guides/guides.css': {},
});
const enOdt = load('../src/app/en/tools/odt-to-markdown/page.tsx', { ...englishPageImports, ...odtImports });
const odsImports = { '@/components/growth/ods-converter': { OdsConverter: 'section' } };
const koOds = load('../src/app/(ko)/tools/ods-to-markdown/page.tsx', {
  ...guideImports, ...odsImports, '../../guides/guides.css': {},
});
const enOds = load('../src/app/en/tools/ods-to-markdown/page.tsx', { ...englishPageImports, ...odsImports });
const enWordToMarkdown = load('../src/app/en/tools/docx-to-markdown/page.tsx', englishPageImports);
const englishHomePreview = load('../src/components/growth/english-home-markdown-preview.tsx', {
  '@/lib/locale-paths': localeModule,
});
const enHome = load('../src/app/en/page.tsx', {
  ...englishPageImports,
  '@/components/growth/tool-favorites': { ToolFavoriteButton: 'button', ToolFavoritesPanel: 'aside', ToolFavoritesProvider: 'div' },
  '@/components/growth/english-tool-search': { EnglishToolSearch: 'div' },
  '@/components/growth/english-home-markdown-preview': englishHomePreview,
  '../(ko)/tools/markdown-to-pdf/print.css': {},
});
const enDocx = load('../src/app/en/tools/markdown-to-docx/page.tsx', englishPageImports);
const pptxExportImports = { '@/components/growth/markdown-pptx-converter': { MarkdownPptxConverter: 'section' } };
const koPptxExport = load('../src/app/(ko)/tools/markdown-to-pptx/page.tsx', {
  ...guideImports, ...pptxExportImports, '../../guides/guides.css': {},
});
const enPptxExport = load('../src/app/en/tools/markdown-to-pptx/page.tsx', { ...englishPageImports, ...pptxExportImports });
const textExportImports = { '@/components/growth/markdown-text-converter': { MarkdownTextConverter:'section' },
  '@/components/growth/markdown-text-batch-converter': { MarkdownTextBatchConverter: 'section' } };
const koTextExport = load('../src/app/(ko)/tools/markdown-to-text/page.tsx', {
  ...guideImports, ...textExportImports, '../../guides/guides.css': {},
});
const enTextExport = load('../src/app/en/tools/markdown-to-text/page.tsx', { ...englishPageImports, ...textExportImports });

const htmlImport = { '@/components/growth/html-source-converter': { HtmlSourceConverter: 'section' } };
const koHtml = load('../src/app/(ko)/tools/html-to-markdown/page.tsx', {
  ...guideImports, ...htmlImport, '../../guides/guides.css': {},
});
const enHtml = load('../src/app/en/tools/html-to-markdown/page.tsx', { ...englishPageImports, ...htmlImport });
const jsonTableImport = { '@/components/growth/json-table-converter': { JsonTableConverter: 'section' } };
const koJsonTable = load('../src/app/(ko)/tools/json-to-markdown/page.tsx', {
  ...guideImports, ...jsonTableImport, '../../guides/guides.css': {},
});
const enJsonTable = load('../src/app/en/tools/json-to-markdown/page.tsx', { ...englishPageImports, ...jsonTableImport });




const enHancomSingle = load('../src/app/en/tools/hwp-to-docx/page.tsx', {
  ...englishPageImports, '@/app/(ko)/tools/hwp-to-docx/converter': { HwpWordConverter: 'form' },
});
const enHancom = load('../src/app/en/tools/hwp-batch-to-docx/page.tsx', englishPageImports);
const enHancomMarkdown = load('../src/app/en/tools/hwp-batch-to-markdown/page.tsx', {
  ...englishPageImports, '@/app/(ko)/tools/hwp-batch/converter': { HwpBatchConverter: 'section' },
});
const enMarkdownHwpxBatch = load('../src/app/en/tools/markdown-batch-to-hwpx/page.tsx', {
  ...englishPageImports, '@/app/(ko)/tools/markdown-to-hwpx-batch/converter': { HwpxBatchConverter: 'section' },
});
const enMixed = load('../src/app/en/tools/mixed-batch-to-markdown/page.tsx', englishPageImports);
const enViewer = load('../src/app/en/tools/markdown-viewer/page.tsx', { ...englishPageImports, '@/components/growth/markdown-print-converter': { MarkdownPrintConverter: 'section' }, '../../../(ko)/tools/markdown-to-pdf/print.css': {} });
const enPdf = load('../src/app/en/tools/markdown-to-pdf/page.tsx', { ...englishPageImports, '@/components/growth/markdown-print-converter': { MarkdownPrintConverter: 'section' }, '../../../(ko)/tools/markdown-to-pdf/print.css': {} });
const enPptxMarkdown = load('../src/app/en/tools/pptx-to-markdown/page.tsx', { ...englishPageImports, '@/components/growth/pptx-import-converter': { PptxImportConverter: () => null } });
const enPdfWordBatch = load('../src/app/en/tools/pdf-batch-to-docx/page.tsx', englishPageImports);
const markdownWordBatchImports = {
  '@/components/growth/markdown-word-batch-converter': { MarkdownWordBatchConverter: 'section' },
};
const markdownWordBatch = load('../src/app/(ko)/tools/markdown-batch-to-docx/page.tsx', {
  ...guideImports, ...markdownWordBatchImports, '../../guides/guides.css': {},
});
const enMarkdownWordBatch = load('../src/app/en/tools/markdown-batch-to-docx/page.tsx', {
  ...englishPageImports, ...markdownWordBatchImports,
});
const enPdfMarkdownBatch = load('../src/app/en/tools/pdf-batch-to-markdown/page.tsx', englishPageImports);
const enPdfHwpx = load('../src/app/en/tools/pdf-to-hwpx/page.tsx', {
  ...englishPageImports, '@/components/growth/pdf-document-converter': { PdfDocumentConverter: 'section' },
});
const enPdfHwpxBatch = load('../src/app/en/tools/pdf-batch-to-hwpx/page.tsx', {
  ...englishPageImports, '@/components/growth/local-document-batch': { LocalDocumentBatchConverter: 'section' },
});
const enPdfWord = load('../src/app/en/tools/pdf-to-docx/page.tsx', { ...englishPageImports, '@/components/growth/pdf-document-converter': { PdfDocumentConverter: 'section' }, '@/components/growth/pdf-range-example': { PdfRangeExample: 'aside' } });
const enPdfMarkdown = load('../src/app/en/tools/pdf-to-markdown/page.tsx', { ...englishPageImports, '@/components/growth/pdf-range-example': { PdfRangeExample: 'aside' }, '@/components/growth/pdf-direct-converter': { PdfDirectConverter: 'form' } });
const enImageOcr = load('../src/app/en/tools/image-to-text/page.tsx', {
  ...englishPageImports, '@/app/(ko)/tools/image-to-text/converter': { ImageTextConverter: 'section' },
});
const enScannedPdf = load('../src/app/en/tools/scanned-pdf-to-markdown/page.tsx', {
  ...englishPageImports, '@/app/(ko)/tools/scanned-pdf-to-markdown/converter': { ScanConverter: 'section' },
});
const enCsv = load('../src/app/en/tools/csv-to-markdown/page.tsx', { ...englishPageImports, '@/components/growth/delimited-table-converter': { TableConverter: 'section' } });
const enCsvXlsx = load('../src/app/en/tools/csv-to-xlsx/page.tsx', {
  ...englishPageImports, '@/components/growth/delimited-xlsx-converter': { DelimitedXlsxConverter: 'section' },
});
const enMarkdownXlsx = load('../src/app/en/tools/markdown-table-to-xlsx/page.tsx', {
  ...englishPageImports, '@/components/growth/markdown-table-to-xlsx-converter': { MarkdownTableToXlsxConverter: 'section' },
});
const enXlsx = load('../src/app/en/tools/xlsx-to-markdown/page.tsx', englishPageImports);
const sitePageImports = { ...guideImports, '../guides/guides.css': {}, '@/lib/site-info': load('../src/lib/site-info.ts'),
  '@/components/growth/site-page-shell': { KoreanSitePageShell: 'main' }, '@/components/growth/english-tool-shell': { EnglishToolShell: 'main' } };
const sitePages = ['about', 'contact', 'privacy'].flatMap(name => [
  { path: `/${name}`, metadata: load(`../src/app/(ko)/${name}/page.tsx`, sitePageImports).metadata },
  { path: `/en/${name}`, metadata: load(`../src/app/en/${name}/page.tsx`, sitePageImports).metadata },
]);
const sitemap = load('../src/app/sitemap.ts', guideImports).default();
const robots = load('../src/app/robots.ts').default();
const site = 'https://www.mdview.kr';
const params = slug => ({ params: Promise.resolve({ slug }) });
const pages = [
  { path: '/', metadata: root.metadata },
  { path: '/en', metadata: enHome.metadata },
  ...sitePages,
  { path: '/en/tools/hwp-to-docx', metadata: enHancomSingle.metadata },
  { path: '/en/tools/hwp-batch-to-docx', metadata: enHancom.metadata },
  { path: '/en/tools/hwp-batch-to-markdown', metadata: enHancomMarkdown.metadata },
  { path: '/en/tools/mixed-batch-to-markdown', metadata: enMixed.metadata },
  { path: '/en/tools/pptx-to-markdown', metadata: enPptxMarkdown.metadata },
  { path: '/en/tools/pdf-to-markdown', metadata: enPdfMarkdown.metadata },
  { path: '/en/tools/docx-batch-to-markdown', metadata: enWordMarkdownBatch.metadata },
  { path: '/en/tools/pdf-batch-to-docx', metadata: enPdfWordBatch.metadata },
  { path: '/en/tools/pdf-batch-to-markdown', metadata: enPdfMarkdownBatch.metadata },
  { path: '/en/tools/pdf-to-docx', metadata: enPdfWord.metadata },
  { path: '/en/tools/pdf-to-hwpx', metadata: enPdfHwpx.metadata },
  { path: '/en/tools/pdf-batch-to-hwpx', metadata: enPdfHwpxBatch.metadata },
  { path: '/en/tools/markdown-viewer', metadata: enViewer.metadata },
  { path: '/en/tools/markdown-to-pdf', metadata: enPdf.metadata },
  { path: '/en/tools/csv-to-markdown', metadata: enCsv.metadata },
  { path: '/en/tools/csv-to-xlsx', metadata: enCsvXlsx.metadata },
  { path: '/en/tools/markdown-table-to-xlsx', metadata: enMarkdownXlsx.metadata },
  { path: '/en/tools/xlsx-to-markdown', metadata: enXlsx.metadata },
  { path: '/en/tools/markdown-to-docx', metadata: enDocx.metadata },
  { path: '/tools/markdown-to-text', metadata: koTextExport.metadata },
  { path: '/en/tools/markdown-to-text', metadata: enTextExport.metadata },
  { path: '/tools/html-to-markdown', metadata: koHtml.metadata },
  { path: '/en/tools/html-to-markdown', metadata: enHtml.metadata },
  { path: '/tools/json-to-markdown', metadata: koJsonTable.metadata },
  { path: '/en/tools/json-to-markdown', metadata: enJsonTable.metadata },

  { path: '/tools/markdown-to-pptx', metadata: koPptxExport.metadata },
  { path: '/en/tools/markdown-to-pptx', metadata: enPptxExport.metadata },
  { path: '/en/tools/markdown-batch-to-docx', metadata: enMarkdownWordBatch.metadata },
  { path: '/guides', metadata: index.metadata },
  { path: '/tools', metadata: tools.metadata },
  { path: '/tools/hwp-batch', metadata: batch.metadata },
  { path: '/tools/markdown-to-hwpx-batch', metadata: reverseBatch.metadata },
  { path: '/en/tools/markdown-batch-to-hwpx', metadata: enMarkdownHwpxBatch.metadata },
  { path: '/tools/markdown-to-docx', metadata: docx.metadata },
  { path: '/tools/markdown-batch-to-docx', metadata: markdownWordBatch.metadata },
  { path: '/tools/hwp-to-pdf', metadata: hancomPrint.metadata },
  { path: '/en/tools/hwp-to-pdf', metadata: enHancomPrint.metadata },
  { path: '/tools/hwp-to-docx', metadata: hwpWord.metadata },
  { path: '/tools/hwp-batch-to-docx', metadata: hwpWordBatch.metadata },
  { path: '/tools/docx-to-hwpx', metadata: wordHwpx.metadata },
  { path: '/en/tools/docx-to-hwpx', metadata: enWordHwpx.metadata },
  { path: '/tools/docx-batch-to-hwpx', metadata: wordHwpxBatch.metadata },
  { path: '/en/tools/docx-batch-to-hwpx', metadata: enWordHwpxBatch.metadata },
  { path: '/tools/markdown-viewer', metadata: markdownViewer.metadata },
  { path: '/tools/markdown-to-pdf', metadata: markdownPrint.metadata },
  { path: '/tools/pptx-to-markdown', metadata: pptx.metadata },
  { path: '/tools/xlsx-to-markdown', metadata: xlsx.metadata },
  { path: '/tools/markdown-table-to-xlsx', metadata: markdownXlsx.metadata },
  { path: '/tools/csv-to-markdown', metadata: tableTools.metadata },
  { path: '/tools/csv-to-xlsx', metadata: csvXlsx.metadata },
  { path: '/tools/odt-to-markdown', metadata: koOdt.metadata },
  { path: '/en/tools/odt-to-markdown', metadata: enOdt.metadata },
  { path: '/tools/ods-to-markdown', metadata: koOds.metadata },
  { path: '/en/tools/ods-to-markdown', metadata: enOds.metadata },
  { path: '/tools/docx-to-markdown', metadata: docxImport.metadata },
  { path: '/en/tools/docx-to-markdown', metadata: enWordToMarkdown.metadata },
  { path: '/tools/docx-batch-to-markdown', metadata: docxMarkdownBatch.metadata },
  { path: '/tools/pdf-to-hwpx', metadata: pdfHwpx.metadata },
  { path: '/tools/pdf-batch-to-markdown', metadata: pdfMarkdownBatch.metadata },
  { path: '/tools/mixed-batch-to-markdown', metadata: mixedMarkdownBatch.metadata },
  { path: '/tools/pdf-batch-to-docx', metadata: pdfWordBatch.metadata },
  { path: '/tools/pdf-batch-to-hwpx', metadata: pdfHwpxBatch.metadata },
  { path: '/tools/pdf-to-docx', metadata: pdfWord.metadata },
  { path: '/tools/pdf-to-markdown', metadata: quickPdf.metadata },
  { path: '/tools/image-to-text', metadata: imageOcr.metadata },
  { path: '/tools/scanned-pdf-to-markdown', metadata: scanPdf.metadata },
  { path: '/en/tools/image-to-text', metadata: enImageOcr.metadata },
  { path: '/en/tools/scanned-pdf-to-markdown', metadata: enScannedPdf.metadata },
  ...await Promise.all(guideModule.guides.map(async guide => ({
    path: `/guides/${guide.slug}`, metadata: await detail.generateMetadata(params(guide.slug)),
  }))),
];
const absolute = value => new URL(value, site).href;
function* elements(node) {
  if (Array.isArray(node)) { for (const child of node) yield* elements(child); }
  else if (node && typeof node === 'object' && node.props) {
    yield node;
    yield* elements(node.props.children);
  }
}
function structuredData(tree) {
  return [...elements(tree)].filter(node => node.type === 'script' && node.props.type === 'application/ld+json')
    .map(node => JSON.parse(node.props.dangerouslySetInnerHTML.__html));
}
function asset(path) {
  assert.match(path, /^\/(?!\/)/, `asset must be site-relative: ${path}`);
  assert.equal(new URL(path, site).search, '');
  assert.equal(new URL(path, site).hash, '');
  return readFileSync(new URL(`../public${path}`, import.meta.url));
}
function pngSize(path) {
  const bytes = asset(path);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${path} must be PNG`);
  assert.equal(bytes.subarray(12, 16).toString(), 'IHDR');
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
}

test('static guide routes, sitemap and canonical URLs cover the same public pages', () => {
  assert.equal(detail.dynamicParams, false);
  assert.deepEqual(Array.from(detail.generateStaticParams(), ({ slug }) => slug).sort(),
    Array.from(guideModule.guides, ({ slug }) => slug).sort());
  const expected = pages.map(page => absolute(page.path)).sort();
  const listed = Array.from(sitemap, entry => absolute(entry.url)).sort();
  assert.equal(new Set(listed).size, listed.length);
  assert.deepEqual(listed, expected);
  assert.deepEqual(pages.map(page => absolute(page.metadata.alternates.canonical)).sort(), expected);
  for (const page of pages) assert.equal(absolute(page.metadata.alternates.canonical), absolute(page.path));
});

test('each public page has distinct search text and matching canonical/Open Graph destinations', () => {
  for (const key of ['title', 'description']) {
    for (const page of pages) assert.ok(typeof page.metadata[key] === 'string' && page.metadata[key].trim(), `${page.path}: ${key}`);
    assert.equal(new Set(pages.map(page => page.metadata[key])).size, pages.length);
  }
  for (const { path, metadata } of pages) {
    assert.equal(absolute(metadata.openGraph.url), absolute(path));
    assert.equal(new URL(metadata.openGraph.url).origin, site);
    assert.equal(metadata.openGraph.locale, path.startsWith('/en') ? 'en_US' : 'ko_KR');
    assert.ok(metadata.openGraph.title && metadata.openGraph.description);
    assert.ok(metadata.twitter.title && metadata.twitter.description);
    assert.equal(metadata.twitter.card, path.startsWith('/en') ? 'summary' : 'summary_large_image');
    assert.notEqual(metadata.robots?.index, false);
  }
});

test('social preview images exist and declared PNG dimensions match their bytes', () => {
  for (const { metadata } of pages) {
    assert.ok(metadata.openGraph.images.length > 0, 'Open Graph needs a preview image');
    assert.ok(metadata.twitter.images.length > 0, 'Twitter needs a preview image');
    for (const image of [...metadata.openGraph.images, ...metadata.twitter.images]) {
      const path = typeof image === 'string' ? image : image.url;
      const size = pngSize(path);
      if (typeof image === 'object') {
        if (image.width !== undefined) assert.equal(image.width, size.width);
        if (image.height !== undefined) assert.equal(image.height, size.height);
      }
    }
  }
  assert.ok(asset(root.metadata.icons.icon).length);
  assert.ok(asset(root.metadata.icons.apple).length);
});

test('robots allows public pages and advertises the same canonical sitemap', () => {
  assert.equal(robots.rules.userAgent, '*');
  assert.equal(robots.rules.allow, '/');
  assert.ok(!robots.rules.disallow || robots.rules.disallow.length === 0);
  assert.equal(robots.sitemap, `${site}/sitemap.xml`);
  assert.equal(root.metadata.metadataBase.href, absolute('/'));
});

test('guide breadcrumbs use contiguous positions and the page canonical URL', async () => {
  for (const guide of guideModule.guides) {
    const data = structuredData(await detail.default(params(guide.slug)));
    assert.equal(data.length, 1);
    assert.equal(data[0]['@type'], 'BreadcrumbList');
    assert.deepEqual(data[0].itemListElement.map(item => item.position), [1, 2, 3]);
    assert.deepEqual(data[0].itemListElement.map(item => absolute(item.item)),
      [absolute('/'), absolute('/guides'), absolute(`/guides/${guide.slug}`)]);
    assert.equal(data[0].itemListElement[2].name, guide.title);
  }
});

test('unknown guide URLs reject both content and metadata instead of reusing another guide', async () => {
  for (const slug of ['missing-guide', 'constructor', '']) {
    await assert.rejects(detail.generateMetadata(params(slug)), error => error === notFound);
    await assert.rejects(detail.default(params(slug)), error => error === notFound);
  }
});

test('root structured data identifies the same free web app without requiring a browser', () => {
  const data = structuredData(root.default({ children: null }));
  assert.equal(data.length, 1);
  assert.equal(data[0]['@type'], 'WebApplication');
  assert.equal(absolute(data[0].url), absolute('/'));
  assert.equal(data[0].name, root.metadata.applicationName);
  assert.equal(data[0].isAccessibleForFree, true);
  assert.equal(data[0].offers.price, '0');
});

test('linked web manifest uses existing square icons with accurate declared dimensions', () => {
  const tree = root.default({ children: null });
  const links = [...elements(tree)].filter(node => node.type === 'link' && node.props.rel === 'manifest');
  assert.equal(links.length, 1);
  const manifest = JSON.parse(asset(links[0].props.href));
  assert.equal(manifest.start_url, '/');
  assert.equal(manifest.name, root.metadata.applicationName);
  assert.ok(manifest.icons.length > 0);
  for (const icon of manifest.icons) {
    const { width, height } = pngSize(icon.src);
    assert.equal(icon.type, 'image/png');
    assert.equal(width, height);
    assert.equal(icon.sizes, `${width}x${height}`, `${icon.src}: inaccurate manifest size`);
  }
});

test('only the PDF guide exposes the interactive sample while its original static comparison remains in HTML', async () => {
  const pdf = renderToStaticMarkup(await detail.default(params('pdf-to-markdown')));
  assert.match(pdf, /id="conversion-example"/);
  assert.match(pdf, /검토한 초안을 금요일 오후까지 공유합니다/);
  assert.match(pdf, /예제 PDF 변환해 보기/);
  assert.match(pdf, /role="status"/);
  assert.equal((pdf.match(/href="\/\?action=import-pdf(?:&amp;|&)source=pdf-to-markdown"/g) ?? []).length, 3);
  assert.equal(asset('/examples/pdf-to-markdown-sample.pdf').subarray(0, 5).toString('ascii'), '%PDF-');
  for (const { slug } of guideModule.guides.filter(guide => guide.slug !== 'pdf-to-markdown')) {
    assert.doesNotMatch(renderToStaticMarkup(await detail.default(params(slug))), /예제 PDF 변환해 보기/);
  }
});

test('the HWPX guide has a static downloadable example beside the personal workflow', async () => {
  const markup = renderToStaticMarkup(await detail.default(params('markdown-to-hwpx')));
  assert.match(markup, /href="#chatgpt-to-hwpx"/);
  assert.match(markup, /id="chatgpt-to-hwpx"[\s\S]*?href="\/examples\/mdview-meeting-sample\.hwpx" download=""[\s\S]*?href="\/\?action=paste-markdown&amp;source=markdown-to-hwpx"/);
  const zip = await JSZip.loadAsync(asset('/examples/mdview-meeting-sample.hwpx'), { checkCRC32: true });
  assert.equal((await zip.file('mimetype').async('string')).trim(), 'application/hwp+zip');
  const hpf = await zip.file('Contents/content.hpf').async('string');
  assert.match(hpf, /href="Contents\/section0\.xml" media-type="application\/xml"/);
  const body = await zip.file('Contents/section0.xml').async('string');
  assert.match(body, /<hp:tbl [^>]*rowCnt="2" colCnt="2"/);
  assert.deepEqual([...body.matchAll(/<hp:cellAddr colAddr="(\d+)" rowAddr="(\d+)"\/>/g)]
    .map(([, col, row]) => [Number(row), Number(col)]), [[0, 0], [0, 1], [1, 0], [1, 1]]);
  for (const value of ['주간 회의록', '결정 사항', '초안 검토 후 공유', '할 일', '기한', '초안 정리', '금요일']) {
    assert.ok(body.includes(value), `expected sample text: ${value}`);
  }
  for (const { slug } of guideModule.guides.filter(guide => guide.slug !== 'markdown-to-hwpx')) {
    assert.doesNotMatch(renderToStaticMarkup(await detail.default(params(slug))), /mdview-meeting-sample\.hwpx/);
  }
});

test('homepage site name is consistent with canonical metadata, without a second site name on guides', async () => {
  const { SiteName } = load('../src/components/growth/site-name.tsx');
  const data = structuredData(SiteName());
  assert.equal(data.length, 1);
  assert.equal(data[0]['@type'], 'WebSite');
  assert.equal(data[0].name, root.metadata.openGraph.siteName);
  assert.equal(data[0].name, root.metadata.applicationName);
  assert.equal(data[0].url, absolute(root.metadata.alternates.canonical));
  assert.equal(data[0].alternateName, new URL(data[0].url).hostname.replace(/^www\./, ''));
  assert.match(read('../src/app/(ko)/page.tsx'), /<SiteName \/>/);
  assert.equal(structuredData(root.default({ children: index.default() })).some(item => item['@type'] === 'WebSite'), false);
  for (const { slug } of guideModule.guides) {
    assert.equal(structuredData(await detail.default(params(slug))).some(item => item['@type'] === 'WebSite'), false);
  }
});

test('static HWPX comparison mirrors the checked-in sample and only links to the actual-file action', async () => {
  const html = renderToStaticMarkup(await detail.default(params('hwp-to-markdown')));
  assert.match(html, /href="#hwpx-conversion-example"/);
  const example = html.split('<section id="hwpx-conversion-example"')[1].split('</section>')[0];
  const sample = await JSZip.loadAsync(asset('/examples/mdview-meeting-sample.hwpx'));
  const xml = await sample.file('Contents/section0.xml').async('string');
  const lines = Array.from(xml.matchAll(/<hp:t>([^<]+)<\/hp:t>/g), match => match[1]);
  assert.equal(lines.length, 7);
  for (const line of lines) assert.equal(example.split(`>${line}<`).length - 1, 2, line);
  assert.equal((example.match(/<th scope="col">/g) ?? []).length, 4);
  assert.match(example, /href="\/\?action=import-hwp&amp;source=hwp-to-markdown"/);
  assert.doesNotMatch(example, /<button|download=|<script/);
});


test('only equivalent localized converters advertise reciprocal language variants', () => {
  const expected = {
    ko: `${site}/tools/markdown-to-docx`,
    en: `${site}/en/tools/markdown-to-docx`,
    'x-default': `${site}/tools/markdown-to-docx`,
  };
  for (const page of [docx, enDocx]) assert.deepEqual({ ...page.metadata.alternates.languages }, expected);
  for (const page of [pptx, enPptxMarkdown]) assert.deepEqual({ ...page.metadata.alternates.languages }, {
    ko: `${site}/tools/pptx-to-markdown`, en: `${site}/en/tools/pptx-to-markdown`, 'x-default': `${site}/tools/pptx-to-markdown`,
  });
  assert.match(renderToStaticMarkup(enPdfWord.default()), /<aside format="docx"><\/aside>/);
  assert.doesNotMatch(renderToStaticMarkup(pdfWord.default()), /<aside format="docx">/);
  for (const page of [pdfWord, enPdfWord]) assert.deepEqual({ ...page.metadata.alternates.languages }, {
    ko: `${site}/tools/pdf-to-docx`, en: `${site}/en/tools/pdf-to-docx`, 'x-default': `${site}/tools/pdf-to-docx`,
  });
  for (const page of [pdfWordBatch, enPdfWordBatch]) assert.deepEqual({ ...page.metadata.alternates.languages }, {
    ko: `${site}/tools/pdf-batch-to-docx`, en: `${site}/en/tools/pdf-batch-to-docx`, 'x-default': `${site}/tools/pdf-batch-to-docx`,
  });
  assert.match(renderToStaticMarkup(enPdfWordBatch.default()), /<section direction="pdf-word" locale="en">/);
  assert.match(renderToStaticMarkup(enPdfWord.default()), /href="\/en\/tools\/pdf-batch-to-docx"/);
  for (const page of [pdfMarkdownBatch, enPdfMarkdownBatch]) assert.deepEqual({ ...page.metadata.alternates.languages }, {
    ko: `${site}/tools/pdf-batch-to-markdown`, en: `${site}/en/tools/pdf-batch-to-markdown`, 'x-default': `${site}/tools/pdf-batch-to-markdown`,
  });
  const englishBatch = renderToStaticMarkup(enPdfMarkdownBatch.default());
  assert.match(englishBatch, /<section direction="pdf-markdown" locale="en">/);
  assert.match(englishBatch, /results not flagged as partial/);
  assert.doesNotMatch(englishBatch, /fully extracted results/);
  for (const page of [quickPdf, enPdfMarkdown]) assert.deepEqual({ ...page.metadata.alternates.languages }, {
    ko: `${site}/tools/pdf-to-markdown`, en: `${site}/en/tools/pdf-to-markdown`, 'x-default': `${site}/tools/pdf-to-markdown`,
  });
  for (const page of [markdownPrint, enPdf]) assert.deepEqual({ ...page.metadata.alternates.languages }, {
    ko: `${site}/tools/markdown-to-pdf`, en: `${site}/en/tools/markdown-to-pdf`, 'x-default': `${site}/tools/markdown-to-pdf`,
  });
  for (const page of [tableTools, enCsv]) assert.deepEqual({ ...page.metadata.alternates.languages }, {
    ko: `${site}/tools/csv-to-markdown`, en: `${site}/en/tools/csv-to-markdown`, 'x-default': `${site}/tools/csv-to-markdown`,
  });
  for (const page of [xlsx, enXlsx]) assert.deepEqual({ ...page.metadata.alternates.languages }, {
    ko: `${site}/tools/xlsx-to-markdown`, en: `${site}/en/tools/xlsx-to-markdown`, 'x-default': `${site}/tools/xlsx-to-markdown`,
  });
  for (const page of [hwpWordBatch, enHancom]) assert.deepEqual({ ...page.metadata.alternates.languages }, {
    ko: `${site}/tools/hwp-batch-to-docx`, en: `${site}/en/tools/hwp-batch-to-docx`, 'x-default': `${site}/tools/hwp-batch-to-docx`,
  });
  for (const page of [batch, enHancomMarkdown]) assert.deepEqual({ ...page.metadata.alternates.languages }, {
    ko: `${site}/tools/hwp-batch`, en: `${site}/en/tools/hwp-batch-to-markdown`, 'x-default': `${site}/tools/hwp-batch`,
  });
  assert.equal(enHome.metadata.alternates.languages, undefined);
  assert.equal(root.metadata.alternates.languages, undefined);
});

test('mixed meeting conversions form a reciprocal language pair without changing the original URL', () => {
  const ko = pages.find(page => page.path === '/tools/mixed-batch-to-markdown').metadata.alternates;
  const en = enMixed.metadata.alternates;
  assert.deepEqual(JSON.parse(JSON.stringify(ko.languages)), JSON.parse(JSON.stringify(en.languages)));
  assert.equal(ko.languages.ko, absolute('/tools/mixed-batch-to-markdown'));
  assert.equal(en.languages.en, absolute('/en/tools/mixed-batch-to-markdown'));
  assert.equal(en.languages['x-default'], ko.canonical);
});

test('English home groups every English converter by intended output and links directly to the sample', () => {
  const content = [...elements(enHome.default())];
  const sections = content.filter(node => node.type === 'section');
  assert.deepEqual(sections.map(node => node.props.id), ['to-markdown', 'from-markdown', 'hancom-to-word']);
  const expectedPaths = Object.values({ ...localeModule.localePaths, ...localeModule.toolSectionPaths }).map(value => value.en).filter(path => path.startsWith('/en/tools/'));
  const toolPaths = sections.flatMap(node => [...elements(node)].map(n => n.props.href).filter(Boolean));
  const editorLink = content.find(node => node.props.href === localeModule.localePaths.home.ko && node.props.hrefLang === 'ko');
  assert.equal(editorLink.props.prefetch, false);
  assert.deepEqual(toolPaths.sort(), expectedPaths.sort());
  const favoriteRoutes = sections.flatMap(node => [...elements(node)].filter(n => n.type === 'button').map(n => n.props.route));
  assert.deepEqual(favoriteRoutes.sort(), expectedPaths.sort());
  const finder = content.find(node => node.props.entries?.[0]?.description);
  assert.deepEqual(Array.from(finder.props.entries, entry => entry.route).sort(), expectedPaths.sort());

  for (const section of sections) {
    assert.equal(section.props.tabIndex, -1);
    assert.ok(content.some(node => node.type === 'a' && node.props.href === '#' + section.props.id));
  }
  const sampleLink = localeModule.localePaths.mixedToMarkdown.en + '#mixed-batch-example';
  assert.ok(content.some(node => node.type === 'a' && node.props.href === sampleLink));
  const converter = read('../src/components/growth/local-document-batch.tsx');
  assert.match(converter, /const exampleId = hwpWordEn \? 'hancom-word-example' : 'mixed-batch-example'/);
  assert.match(converter, /id=\{exampleId\} tabIndex=\{-1\}/);
});

test('English homepage exposes a collapsed Markdown preview before the English converter list', () => {
  const content = [...elements(enHome.default())];
  const quick = content.find(n => n.type === englishHomePreview.EnglishHomeMarkdownPreview);
  assert.ok(quick);
  assert.ok(content.indexOf(quick) < content.findIndex(n => n.props.id === 'to-markdown'));
  const component = renderToStaticMarkup(quick);
  assert.match(component, /<details[^>]*><summary[^>]*>Preview your Markdown here/);
  assert.ok(!component.includes('<textarea'));
  assert.ok(component.includes(`href="${localeModule.localePaths.markdownViewer.en}"`));
});

test('the real English catalog sends explicit local Markdown reading tasks only to the viewer', () => {
  const finder = [...elements(enHome.default())].find(node => node.props.entries?.[0]?.description);
  const { searchEnglishTools } = load('../src/lib/english-tool-search.ts', { './locale-paths': localeModule });
  const routes = query => Array.from(searchEnglishTools(finder.props.entries, query), entry => entry.route);
  const { markdownViewer, markdownToPdf, markdownToWord, csvToMarkdown, pdfToMarkdown, pdfBatchToMarkdown, scannedPdfToMarkdown } = localeModule.localePaths;
  for (const query of [
    'open Markdown file in a browser', 'render Markdown online',
    'view .md file without storing it', 'preview Markdown without uploading',
    'Markdown to preview without saving', 'open a Markdown file without saving or uploading',
  ]) assert.deepEqual(routes(query), [markdownViewer.en], query);
  assert.deepEqual(routes('Markdown to PDF online'), [markdownToPdf.en]);
  assert.deepEqual(routes('print Markdown preview'), [markdownToPdf.en]);
  assert.deepEqual(routes('Markdown to Word'), [markdownToWord.en]);
  assert.deepEqual(routes('CSV to Markdown'), [csvToMarkdown.en]);
  assert.deepEqual(routes('PDF to Markdown').sort(), [pdfToMarkdown.en, pdfBatchToMarkdown.en, scannedPdfToMarkdown.en].sort());
  for (const query of [
    'Markdown viewer for PDF', 'preview Markdown with links', 'render Markdown with images',
    'preview to Markdown', 'Markdown viewer to Markdown',
  ]) assert.deepEqual(routes(query), [], query);
});

test('Markdown Word batch pages pair equivalent locales and remain discoverable through the one-file tool and actual catalog', () => {
  const { markdownBatchToWord, markdownToWord, wordToMarkdown, wordBatchToMarkdown } = localeModule.localePaths;
  for (const [page, locale] of [[markdownWordBatch, 'ko'], [enMarkdownWordBatch, 'en']]) {
    const href = absolute(markdownBatchToWord[locale]);
    assert.equal(page.metadata.alternates.canonical, href);
    const { languages } = page.metadata.alternates;
    assert.equal(languages.ko, absolute(markdownBatchToWord.ko));
    assert.equal(languages.en, absolute(markdownBatchToWord.en));
    assert.ok([...elements(page.default())].some(node => node.props.locale === locale));
  }
  assert.ok([...elements(docx.default())].some(node => node.props.href === markdownBatchToWord.ko));
  assert.ok([...elements(enDocx.default())].some(node => node.props.href === markdownBatchToWord.en));
  const finder = [...elements(enHome.default())].find(node => node.props.entries?.[0]?.description);
  const { searchEnglishTools } = load('../src/lib/english-tool-search.ts', { './locale-paths': localeModule });
  const paths = query => Array.from(searchEnglishTools(finder.props.entries, query), entry => entry.route);
  for (const query of ['batch Markdown to Word', 'multiple .md files to DOCX', 'Markdown into separate Word files without uploading', 'Markdown to DOCX ZIP']) {
    assert.deepEqual(paths(query), [markdownBatchToWord.en], query);
  }
  assert.deepEqual(paths('Markdown to Word'), [markdownToWord.en]);
  assert.deepEqual(paths('Word to Markdown').sort(), [wordToMarkdown.en, wordBatchToMarkdown.en].sort());
  for (const query of ['Markdown to ZIP', 'multiple Markdown files into one Word file', 'batch Markdown to TXT']) {
    assert.ok(!paths(query).includes(markdownBatchToWord.en), query);
  }
});

test('manual tool-link copy exposes only the matching public canonical URL', () => {
  const { CopyMixedToolLink } = load('../src/components/growth/copy-mixed-tool-link.tsx', {
    '@/lib/locale-paths': localeModule,
    react: { useId: () => 'copy-tool-link', useState: () => ['manual', () => {}] },
  });
  for (const [locale, path] of [['ko', '/tools/mixed-batch-to-markdown'], ['en', '/en/tools/mixed-batch-to-markdown']]) {
    const html = renderToStaticMarkup(CopyMixedToolLink({ locale }));
    assert.ok(html.includes('value="https://www.mdview.kr' + path + '"'));
    assert.match(html, /readonly/i);
    assert.match(html, /role="status"/);
    assert.doesNotMatch(html, /<a |<form /);
  }
});

test('scanned PDF tools expose reciprocal canonical locales and run the shared converter in English', () => {
  const ko = absolute('/tools/scanned-pdf-to-markdown');
  const en = absolute('/en/tools/scanned-pdf-to-markdown');
  assert.equal(scanPdf.metadata.alternates.canonical, ko);
  assert.equal(enScannedPdf.metadata.alternates.canonical, en);
  for (const page of [scanPdf, enScannedPdf]) assert.deepEqual({ ...page.metadata.alternates.languages }, { ko, en, 'x-default': ko });
  assert.ok([...elements(enScannedPdf.default())].some(node => node.props.locale === 'en'));
});

test('Markdown tables to Excel pairs only the equivalent Korean and English routes', () => {
  const ko = absolute('/tools/markdown-table-to-xlsx');
  const en = absolute('/en/tools/markdown-table-to-xlsx');
  assert.deepEqual({ ...markdownXlsx.metadata.alternates.languages }, { ko, en, 'x-default': ko });
  assert.deepEqual({ ...enMarkdownXlsx.metadata.alternates.languages }, { ko, en, 'x-default': ko });
  assert.equal(markdownXlsx.metadata.alternates.canonical, ko);
  assert.equal(enMarkdownXlsx.metadata.alternates.canonical, en);
});

test('image OCR pairs only the equivalent localized tool pages', () => {
  const ko = absolute('/tools/image-to-text');
  const en = absolute('/en/tools/image-to-text');
  assert.equal(imageOcr.metadata.alternates.canonical, ko);
  assert.equal(enImageOcr.metadata.alternates.canonical, en);
  for (const page of [imageOcr, enImageOcr]) assert.deepEqual({ ...page.metadata.alternates.languages }, { ko, en, 'x-default': ko });
  assert.ok([...elements(enImageOcr.default())].some(node => node.props.locale === 'en'));
  assert.ok([...elements(enScannedPdf.default())].some(node => node.props.href === '/en/tools/image-to-text'));
});

test('batch Word language variants have matching alternates and a native English conversion route', () => {
  const english = enWordMarkdownBatch;
  const pair = localeModule.localePaths.wordBatchToMarkdown;
  assert.equal(english.metadata.alternates.canonical, absolute(pair.en));
  assert.equal(docxMarkdownBatch.metadata.alternates.canonical, absolute(pair.ko));
  assert.deepEqual(JSON.parse(JSON.stringify(english.metadata.alternates.languages)), JSON.parse(JSON.stringify(docxMarkdownBatch.metadata.alternates.languages)));
  assert.ok([...elements(english.default())].some(node => node.props.direction === 'docx-markdown' && node.props.locale === 'en'));
  assert.ok([...elements(docxMarkdownBatch.default())].some(node => node.props.href === pair.en && node.props.hrefLang === 'en'));
});

test('viewer language pair uses the read-only variant and a distinct canonical from print', () => {
  const pair = localeModule.localePaths.markdownViewer;
  for (const [locale, route] of [['ko', markdownViewer], ['en', enViewer]]) {
    assert.equal(route.metadata.alternates.canonical, absolute(pair[locale]));
    assert.equal(route.metadata.alternates.languages.ko, absolute(pair.ko));
    assert.equal(route.metadata.alternates.languages.en, absolute(pair.en));
    assert.ok([...elements(route.default())].some(node => node.props.mode === 'view'));
  }
  assert.notEqual(enPdf.metadata.alternates.canonical, enViewer.metadata.alternates.canonical);
});

test('catalog language switches point to the other catalog, not the editor or a different task', () => {
  const ko = [...elements(tools.default())];
  const english = ko.find(node => node.type === 'a' && node.props.hrefLang === 'en');
  assert.equal(english?.props.href, '/en');
  assert.equal(english.props.lang, 'en');
  assert.equal(enHome.default().props.koHref, '/tools');
  assert.equal(enDocx.default().props.koHref, '/tools/markdown-to-docx');
  assert.equal(enHome.metadata.alternates.canonical, 'https://www.mdview.kr/en');
  assert.equal(tools.metadata.alternates.canonical, 'https://www.mdview.kr/tools');
});


test('PDF to Markdown puts the real converter before the sample and alternate workflows', () => {
  const korean = renderToStaticMarkup(quickPdf.default());
  const english = renderToStaticMarkup(enPdfMarkdown.default());
  assert.match(korean, /<form><\/form>[\s\S]*href="\/tools\/scanned-pdf-to-markdown"[\s\S]*href="\/tools\/pdf-to-docx"[\s\S]*href="\/tools\/pdf-batch-to-markdown"/);
  assert.match(english, /<form locale="en"><\/form>[\s\S]*<aside><\/aside>/);
});


test('single Hancom Word pairs equivalent languages and retains a distinct batch route', () => {
  const pair = localeModule.localePaths.hancomToWord;
  assert.deepEqual({ ...enHancomSingle.metadata.alternates.languages }, {
    ko: site + pair.ko, en: site + pair.en, 'x-default': site + pair.ko,
  });
  assert.deepEqual({ ...hwpWord.metadata.alternates.languages }, { ...enHancomSingle.metadata.alternates.languages });
  const tree = [...elements(enHancomSingle.default())];
  assert.ok(tree.some(node => node.props.koHref === pair.ko));
  assert.ok(tree.some(node => node.type === 'form' && node.props.locale === 'en'));
  assert.ok(tree.some(node => node.props.href === localeModule.localePaths.hancomBatchToWord.en));
  assert.ok([...elements(hwpWord.default())].some(node => node.props.href === pair.en && node.props.hrefLang === 'en'));
});

test('Hancom PDF has equivalent localized tools and links instead of an English placeholder', () => {
  const pair = localeModule.localePaths.hancomToPdf;
  assert.equal(enHancomPrint.metadata.alternates.canonical, site + pair.en);
  assert.equal(hancomPrint.metadata.alternates.canonical, site + pair.ko);
  for (const page of [hancomPrint, enHancomPrint]) {
    assert.deepEqual({ ...page.metadata.alternates.languages }, {
      ko: site + pair.ko, en: site + pair.en, 'x-default': site + pair.ko,
    });
  }
  assert.ok([...elements(hancomPrint.default())].some(node => node.props.href === pair.en && node.props.hrefLang === 'en'));
  assert.ok([...elements(enHancomPrint.default())].some(node => node.props.koHref === pair.ko && node.props.print === true));
  assert.ok([...elements(enHancomPrint.default())].some(node => node.type === 'section' && node.props.locale === 'en'));
});

test('the English tool language switch keeps a readable target label without Korean fonts', () => {
  const { EnglishToolShell } = load('../src/components/growth/english-tool-shell.tsx', guideImports);
  const path = localeModule.localePaths.hancomToPdf.ko;
  const link = [...elements(EnglishToolShell({ koHref: path, children: null, print: true }))]
    .find(node => node.type === 'a' && node.props.hrefLang === 'ko');
  assert.equal(link.props.href, path);
  const html = renderToStaticMarkup(link);
  assert.match(html, /Korean <span lang="ko">\(한국어\)<\/span>/);
});


test('Word to Hancom keeps the Korean canonical and adds the equivalent English tool', () => {
  const pair = localeModule.localePaths.wordToHancom;
  assert.equal(wordHwpx.metadata.alternates.canonical, site + pair.ko);
  assert.equal(enWordHwpx.metadata.alternates.canonical, site + pair.en);
  for (const page of [wordHwpx, enWordHwpx]) {
    assert.deepEqual({ ...page.metadata.alternates.languages }, {
      ko: site + pair.ko, en: site + pair.en, 'x-default': site + pair.ko,
    });
  }
  assert.ok([...elements(wordHwpx.default())].some(node => node.props.href === pair.en && node.props.hrefLang === 'en'));
  const en = [...elements(enWordHwpx.default())];
  assert.ok(en.some(node => node.props.koHref === pair.ko));
  assert.ok(en.some(node => node.type === 'section' && node.props.locale === 'en'));
  assert.ok(en.some(node => node.props.href === localeModule.localePaths.hancomToWord.en));
});

test('CSV-to-Excel canonicals are explicitly paired in both directions', () => {
  for (const page of [csvXlsx, enCsvXlsx]) {
    assert.deepEqual({ ...page.metadata.alternates.languages }, {
      ko: site + '/tools/csv-to-xlsx', en: site + '/en/tools/csv-to-xlsx',
      'x-default': site + '/tools/csv-to-xlsx',
    });
  }
});

test('direct-result favorites keep the complete allowed route collection in both languages', () => {
  for (const [locale, page] of [['ko', hancomPrint], ['en', enHancomPrint]]) {
    const reader = [...elements(page.default())].find(el => el.props.locale === locale && el.props.favorite);
    assert.equal(reader?.props.favorite.props.tool, 'hancomToPdf');
    assert.equal(reader?.props.favorite.props.locale, locale);
  }
  const conversionCatalog = load('../src/lib/conversion-catalog.ts');
  const { ResultToolFavorite } = load('../src/components/growth/result-tool-favorite.tsx', {
    ...guideImports, '@/lib/conversion-catalog': conversionCatalog,
    './tool-favorites': { ToolFavoritesProvider: 'div', ToolFavoriteShortcut: 'aside' },
  });
  const enCatalog = [...elements(enHome.default())].find(el => el.props.locale === 'en' && Array.isArray(el.props.entries));
  assert.ok(enCatalog);
  const expected = {
    en: Array.from(enCatalog.props.entries, el => el.route).sort(),
    ko: Array.from(conversionCatalog.conversionTools, el => el.route).sort(),
  };
  for (const locale of ['ko','en']) {
    for (const tool of ['csvToXlsx','markdownToWord','hancomToPdf']) {
      const { props } = ResultToolFavorite({ locale, tool });
      assert.deepEqual(Array.from(props.allowedRoutes).sort(), expected[locale]);
      assert.deepEqual(Array.from(props.entries, el => el.route), [localeModule.localePaths[tool][locale]]);
    }
  }
});

test('batch Word-to-HWPX is equivalent in both languages and linked from the single English converter', () => {
  const pair = localeModule.localePaths.wordBatchToHancom;
  for (const [locale, page] of [['ko', wordHwpxBatch], ['en', enWordHwpxBatch]]) {
    assert.equal(page.metadata.alternates.canonical, site + pair[locale]);
    assert.deepEqual({ ...page.metadata.alternates.languages }, { ko: site + pair.ko, en: site + pair.en, 'x-default': site + pair.ko });
  }
  assert.ok([...elements(enWordHwpxBatch.default())].some(node => node.props.direction === 'word-hwpx' && node.props.locale === 'en'));
  assert.ok([...elements(wordHwpxBatch.default())].some(node => node.props.href === pair.en && node.props.hrefLang === 'en'));
  assert.equal(enWordHwpxBatch.default().props.koHref, pair.ko);
  assert.ok([...elements(enWordHwpx.default())].some(node => node.props.href === pair.en));
});


test('Markdown-to-HWPX batch search finds the bilingual converter without promising HWP or ZIP input', () => {
  const { markdownBatchToHancom: pair, hancomBatchToMarkdown } = localeModule.localePaths;
  for (const [locale, page] of [['ko', reverseBatch], ['en', enMarkdownHwpxBatch]]) {
    assert.equal(page.metadata.alternates.canonical, absolute(pair[locale]));
    assert.deepEqual({ ...page.metadata.alternates.languages }, {
      ko: absolute(pair.ko), en: absolute(pair.en), 'x-default': absolute(pair.ko),
    });
    assert.ok([...elements(page.default())].some(node => node.props.locale === locale));
  }
  assert.ok([...elements(reverseBatch.default())].some(node => node.props.href === pair.en && node.props.hrefLang === 'en'));
  assert.equal(enMarkdownHwpxBatch.default().props.koHref, pair.ko);
  assert.ok([...elements(enHancomMarkdown.default())].some(node => node.props.href === pair.en));
  assert.ok([...elements(enMarkdownHwpxBatch.default())].some(node => node.props.href === hancomBatchToMarkdown.en));
  const finder = [...elements(enHome.default())].find(node => node.props.entries?.[0]?.description);
  const { searchEnglishTools } = load('../src/lib/english-tool-search.ts', { './locale-paths': localeModule });
  const routes = query => Array.from(searchEnglishTools(finder.props.entries, query), entry => entry.route);
  for (const q of ['Markdown to HWPX', 'paste Markdown text to HWPX', 'multiple .md files to Hancom HWPX ZIP', 'Markdown to editable HWPX without uploading']) {
    assert.deepEqual(routes(q), [pair.en], q);
  }
  for (const q of ['Markdown to HWP', 'ZIP to HWPX', 'Markdown to ZIP', 'TXT to HWPX', 'Markdown to PDF', 'HWPX to Markdown', 'merge Markdown into one HWPX', 'paste HTML to HWPX']) {
    assert.ok(!routes(q).includes(pair.en), q);
  }
});


test('both Markdown-to-HWPX pages link to a separate paste input without changing file mode', () => {
  for (const [page, locale] of [[reverseBatch, 'ko'], [enMarkdownHwpxBatch, 'en']]) {
    const nodes = [...elements(page.default())];
    assert.ok(nodes.some(node => node.props.href === '#paste-markdown'));
    assert.equal(nodes.filter(node => node.props.locale === locale && node.type !== siteFooter.SiteFooter).length, 2);
  }
  const { HwpxPasteConverter } = load('../src/components/growth/hwpx-paste-converter.tsx', {
    '@/lib/hwpx-batch': { HWPX_BATCH_MAX_FILE_BYTES: 256 * 1024 },
    '@/lib/hwpx-batch-browser': {},
    '@/lib/docx-input': load('../src/lib/docx-input.ts'),
  });
  for (const [locale, label] of [['ko', '붙여넣은 텍스트를 HWPX로 변환'], ['en', 'Convert pasted text to HWPX']]) {
    const out = renderToStaticMarkup(HwpxPasteConverterElement(locale));
    assert.ok(out.includes(label));
    assert.match(out, /<textarea[^>]*id="hwpx-paste-input"/);
    assert.match(out, /<button[^>]+disabled=""/);
    assert.doesNotMatch(out, /<a[^>]+download=/);
  }
  function HwpxPasteConverterElement(locale) {
    return require('react').createElement(HwpxPasteConverter, { locale });
  }
});

test('English PDF to editable Hancom HWPX is discoverable without advertising unsupported scan, batch or HWP output', () => {
  const pair = localeModule.localePaths.pdfToHancom;
  const newPage = enPdfHwpx;  for (const [page, locale] of [[newPage, 'en'], [pdfHwpx, 'ko']]) {
    assert.equal(page.metadata.alternates.canonical, site + pair[locale]);
    assert.deepEqual({ ...page.metadata.alternates.languages }, {
      ko: site + pair.ko, en: site + pair.en, 'x-default': site + pair.ko,
    });
  }
  const ko = [...elements(pdfHwpx.default())];
  assert.ok(ko.some(node => node.props.href === pair.en && node.props.hrefLang === 'en'));
  const en = [...elements(newPage.default())];
  assert.ok(en.some(node => node.props.koHref === pair.ko));
  assert.ok(en.some(node => node.type === 'section' && node.props.format === 'hwpx' && node.props.locale === 'en'));
  assert.ok(en.some(node => node.props.href === localeModule.localePaths.scannedPdfToMarkdown.en));
  const finder = [...elements(enHome.default())].find(node => node.props.entries?.[0]?.description);
  const { searchEnglishTools } = load('../src/lib/english-tool-search.ts', { './locale-paths': localeModule });
  const routes = query => Array.from(searchEnglishTools(finder.props.entries, query), entry => entry.route);
  for (const query of ['PDF to HWPX', 'PDF to editable Hancom HWPX without uploading', 'PDF to Korean Hangul HWPX']) {
    assert.deepEqual(routes(query), [pair.en], query);
  }
  for (const query of ['scan PDF to HWPX', 'PDF to HWP', 'batch PDF to HWPX', 'PDF to HWPX ZIP', 'Word to HWPX', 'PDF to Word']) {
    assert.ok(!routes(query).includes(pair.en), query);
  }
});

test('ODT routes expose reciprocal language links only for the completed localized flow', () => {
  const { odtToMarkdown } = localeModule.localePaths;
  for (const [page, lang] of [[koOdt, 'ko'], [enOdt, 'en']]) {
    assert.equal(page.metadata.alternates.languages.ko, absolute(odtToMarkdown.ko));
    assert.equal(page.metadata.alternates.languages.en, absolute(odtToMarkdown.en));
    assert.equal(page.metadata.alternates.languages['x-default'], absolute(odtToMarkdown.ko));
    assert.equal(page.metadata.alternates.canonical, absolute(odtToMarkdown[lang]));
    assert.match(renderToStaticMarkup(page.default()), /odt/i);
  }
});

test('ODS search and reciprocal alternates direct users to the actual Calc path', () => {
  const pair = localeModule.localePaths.odsToMarkdown;
  for (const [page, lang] of [[koOds, 'ko'], [enOds, 'en']]) {
    assert.equal(page.metadata.alternates.languages.ko, absolute(pair.ko));
    assert.equal(page.metadata.alternates.languages.en, absolute(pair.en));
    assert.equal(page.metadata.alternates.canonical, absolute(pair[lang]));
    assert.match(renderToStaticMarkup(page.default()), /LibreOffice Calc/);
  }
  const finder = [...elements(enHome.default())].find(node => node.props.entries?.[0]?.description);
  const { searchEnglishTools } = load('../src/lib/english-tool-search.ts', { './locale-paths': localeModule });
  for (const query of ['ODS to Markdown', 'LibreOffice Calc to Markdown table', 'OpenOffice Calc to md']) {
    assert.deepEqual(Array.from(searchEnglishTools(finder.props.entries, query), e => e.route), [pair.en]);
  }
});


test('editable PowerPoint export pairs same-function pages and links the reverse direction', () => {
  const { markdownToPptx, pptxToMarkdown } = localeModule.localePaths;
  const expected = { ko: absolute(markdownToPptx.ko), en: absolute(markdownToPptx.en), 'x-default': absolute(markdownToPptx.ko) };
  for (const tool of [koPptxExport, enPptxExport]) assert.deepEqual({ ...tool.metadata.alternates.languages }, expected);
  assert.equal(enPptxExport.default().props.koHref, markdownToPptx.ko);
  assert.ok([...elements(koPptxExport.default())].some(n => n.props.href === pptxToMarkdown.ko));
  assert.ok([...elements(enPptxExport.default())].some(n => n.props.href === pptxToMarkdown.en));
});


test('PDF batch HWPX exposes reciprocal canonical language alternates without moving Korean URLs', () => {
  const ko = 'https://www.mdview.kr/tools/pdf-batch-to-hwpx';
  const en = 'https://www.mdview.kr/en/tools/pdf-batch-to-hwpx';
  for (const [page, canonical] of [[pdfHwpxBatch, ko], [enPdfHwpxBatch, en]]) {
    assert.equal(page.metadata.alternates.canonical, canonical);
    assert.deepEqual({ ...page.metadata.alternates.languages }, { ko, en, 'x-default': ko });
  }
});

test('HTML source converter has reciprocal public language metadata and no URL fetching claim', () => {
  const ko = absolute('/tools/html-to-markdown'), en = absolute('/en/tools/html-to-markdown');
  for (const route of [koHtml, enHtml]) {
    assert.deepEqual({ ...route.metadata.alternates.languages }, { ko, en, 'x-default': ko });
  }
  assert.match(enHtml.metadata.description, /HTML file or paste source code/);
  assert.match(koHtml.metadata.description, /HTML 파일을 선택하거나 코드를 붙여넣어/);
});

test('the Korean PDF converter offers a separately localized opt-in sample after the real-file tool', () => {
  const html = renderToStaticMarkup(quickPdf.default());
  const action = html.indexOf('PDF 예제 2페이지만 변환');
  assert.ok(action > 0 && html.indexOf('<form') < action);
  assert.match(html, /영문 예제/);
  assert.match(html, /내 파일·페이지 범위·변환 결과는 바뀌지 않습니다/);
  assert.doesNotMatch(html, /Try page 2 of a sample PDF|download="mdview-sample-page-2/);
});


test('both Hancom batch pages link to a separate opt-in sample with no initial archive', () => {
  for (const [locale, page] of [['ko', batch], ['en', enHancomMarkdown]]) {
    const tree = [...elements(page.default())];
    assert.ok(tree.some(node => node.props.href === '#hancom-batch-example'));
    assert.ok(tree.some(node => node.type === hancomMarkdownExample.HancomMarkdownBatchExample &&
      (node.props.locale ?? 'ko') === locale));
    const html = renderToStaticMarkup(require('react').createElement(hancomMarkdownExample.HancomMarkdownBatchExample, { locale }));
    assert.match(html, /id="hancom-batch-example"/);
    assert.doesNotMatch(html, /download=/);
  }
});

test('the real English catalog finds batch Markdown TXT at the existing page section without changing its canonical', () => {
  const finder = [...elements(enHome.default())].find(node => node.props.entries?.[0]?.description);
  const { searchEnglishTools } = load('../src/lib/english-tool-search.ts', { './locale-paths': localeModule });
  const routes = query => Array.from(searchEnglishTools(finder.props.entries, query), item => item.route);
  const base = localeModule.localePaths.markdownToText.en;
  const batch = localeModule.toolSectionPaths.markdownTextBatch.en;
  assert.equal(batch, base + '#markdown-text-batch');
  for (const query of ['batch md to txt', 'bulk Markdown files to plain text', 'multiple Markdown files to TXT in one ZIP']) {
    assert.deepEqual(routes(query), [batch], query);
  }
  assert.deepEqual(routes('md to txt'), [base]);
  assert.ok(!routes('batch txt to md').includes(batch));
  assert.ok(!routes('batch md to txt with clickable links').includes(batch));
});

test('JSON table converter has reciprocal locale routes, including true JSON source intent', () => {
  const ko = absolute('/tools/json-to-markdown'), en = absolute('/en/tools/json-to-markdown');
  for (const [route, canonical] of [[koJsonTable, ko], [enJsonTable, en]]) {
    assert.equal(route.metadata.alternates.canonical, canonical);
    assert.deepEqual({ ...route.metadata.alternates.languages }, { ko, en, 'x-default': ko });
    assert.match(route.metadata.title, /JSON/);
  }
});
