import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolSearch } from '@/components/growth/english-tool-search';
import type { EnglishToolSearchEntry } from '@/lib/english-tool-search';
import { EnglishHomeMarkdownPreview } from '@/components/growth/english-home-markdown-preview';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { ToolFavoriteButton, ToolFavoritesPanel, ToolFavoritesProvider } from '@/components/growth/tool-favorites';
import { localePaths, localizedAlternates, toolCatalogPaths, toolSectionPaths } from '@/lib/locale-paths';

import '../(ko)/tools/markdown-to-pdf/print.css';

const title = 'MDView English | Private Markdown conversion';
const description = 'Convert PDF, Word, Excel, and meeting files to Markdown, or turn Markdown into Excel, Word or PDF. Try sample files without uploading documents or creating an account.';
const alternates = { canonical: localizedAlternates('home', 'en').canonical };

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

const tools = [
  {
    id: 'to-markdown',
    title: 'Get Markdown from your files',
    items: [
      [localePaths.pdfToMarkdown.en, 'PDF to Markdown', 'Choose all or selected pages from a text PDF.'],
      [localePaths.pdfBatchToMarkdown.en, 'Batch PDF to Markdown', 'Convert up to ten text PDFs and download their Markdown files in one ZIP.'],
      [localePaths.imageToText.en, 'Screenshot or photo to editable text', 'Open a PNG, JPG, or still WebP, then copy recognized text or download TXT, Markdown, or Word.'],
      [localePaths.scannedPdfToMarkdown.en, 'Scanned PDF OCR to Markdown, Word or HWPX', 'Recognize scanned text and download Markdown, editable Word, or Hancom HWPX without uploading the PDF.'],
      [localePaths.odtToMarkdown.en, 'ODT to Markdown', 'Convert a LibreOffice or OpenOffice Writer document to .md without uploading it.'],
      [localePaths.odsToMarkdown.en, 'Calc ODS to Markdown', 'Download one LibreOffice or OpenOffice sheet as a Markdown table, or several as a ZIP.'],
      [localePaths.jsonToMarkdown.en, 'JSON to Markdown table', 'Paste an array of objects or open a JSON file to copy a table or download Markdown.'],
      [localePaths.htmlToMarkdown.en, 'HTML to Markdown', 'Paste HTML code and copy Markdown or download a .md without loading a web page.'],
      [localePaths.wordToMarkdown.en, 'Word to Markdown', 'Extract text and simple tables from a .docx file, or try a sample.'],
      [localePaths.wordBatchToMarkdown.en, 'Batch Word to Markdown', 'Convert up to ten .docx files and download their Markdown files in one ZIP.'],
      [localePaths.xlsxToMarkdown.en, 'Excel to Markdown', 'Convert one worksheet or bundle several visible sheets.'],
      [localePaths.csvToMarkdown.en, 'CSV or copied cells to Markdown', 'Open a CSV or TSV, or paste cells from Excel or Google Sheets.'],
      [localePaths.pptxToMarkdown.en, 'PowerPoint to Markdown', 'Extract visible slide text, supported tables, and optional speaker notes from a .pptx file.'],
      [localePaths.hancomBatchToMarkdown.en, 'HWP or HWPX to Markdown', 'Convert Hancom files and download separate .md files or one source bundle.'],
      [localePaths.mixedToMarkdown.en, 'Mixed files to Markdown', 'Combine Hancom, PDF, Office, Writer ODT, CSV, TSV, and plain-text TXT files with existing Markdown notes.'],
    ],
  },
  {
    id: 'from-markdown',
    title: 'Read or export Markdown',
    items: [
      [localePaths.markdownViewer.en, 'Markdown viewer', 'Open or paste Markdown to preview it or download HTML to read offline.'],
      [localePaths.markdownTableToXlsx.en, 'Markdown tables to Excel', 'Paste Markdown tables and download a workbook with one sheet per table.'],
      [localePaths.markdownToText.en, 'Markdown to plain text', 'Paste a copied Markdown answer or open an .md file to copy plain text or download a .txt.'],
      [toolSectionPaths.markdownTextBatch.en, 'Batch Markdown to TXT', 'Convert up to ten Markdown files to individual TXT files or a ZIP without uploading them.'],
      [localePaths.markdownToPptx.en, 'Markdown to PowerPoint', 'Paste a Markdown outline and download a 16:9 editable .pptx.'],
      [localePaths.markdownToWord.en, 'Markdown to Word', 'Paste Markdown or open a .md file. Download an editable .docx with optional clickable HTTPS links.'],
      [localePaths.markdownBatchToHancom.en, 'Markdown to Hancom HWPX', 'Paste Markdown or convert up to ten files to editable HWPX.'],
      [localePaths.markdownBatchToWord.en, 'Batch Markdown to Word', 'Convert up to ten Markdown files into individual editable .docx files or one ZIP.'],
      [localePaths.markdownToPdf.en, 'Markdown to PDF', 'Preview formatted Markdown and save as PDF from your browser’s print dialog.'],
    ],
  },
  {
    id: 'hancom-to-word',
    title: 'Convert office and table files',
    items: [
      [localePaths.csvToXlsx.en, 'CSV or TSV to Excel', 'Open a CSV or TSV file or paste a copied table. Keep leading zeros and in-cell line breaks in .xlsx.'],
      [localePaths.pdfBatchToHancom.en, 'Batch PDF to Hancom HWPX', 'Convert up to ten text PDFs to editable HWPX and download a ZIP.'],
      [localePaths.pdfToHancom.en, 'PDF to Hancom HWPX', 'Convert selected pages of a text PDF to an editable .hwpx for Hancom Office.'],
      [localePaths.pdfToWord.en, 'PDF to Word', 'Convert selected pages of a text PDF to an editable .docx.'],
      [localePaths.pdfBatchToWord.en, 'Batch PDF to Word', 'Convert up to ten PDFs with selectable text to editable .docx files in one ZIP.'],
      [localePaths.hancomToPdf.en, 'HWP and HWPX viewer · Save as PDF', 'Read text and basic tables from one Hancom document. Save as PDF only if needed.'],
      [localePaths.wordToHancom.en, 'Word to Hancom HWPX', 'Convert one Word .docx to editable HWPX for Hancom Office.' ],
      [localePaths.wordBatchToHancom.en, 'Batch Word to Hancom HWPX', 'Convert up to ten .docx files to editable HWPX and download a ZIP.'],
      [localePaths.hancomToWord.en, 'HWP or HWPX to Word', 'Convert one Hancom file to an editable .docx.'],
      [localePaths.hancomBatchToWord.en, 'Batch HWP or HWPX to Word', 'Convert up to ten Hancom files to editable .docx files.'],
    ],
  },
] as const;

const searchCatalog = tools.flatMap<EnglishToolSearchEntry>(group => group.items.map(([route, title, description]) => ({ route, title, description })));
const favoritesCatalog = searchCatalog.map(({ route, title }) => ({ route, title }));

export default function EnglishHome() {
  return (
    <EnglishToolShell koHref={toolCatalogPaths.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">MDView in English</p>
        <h1>Convert Markdown and office files without uploading them</h1>
        <p className="guide-lead">Choose what you want to make. Your files stay in your browser, and there’s no account or installation required.</p>
        <nav aria-label="Jump to a conversion type" className="flex flex-wrap gap-2">
          <a href="#to-markdown" className="guide-button guide-button-primary">Get Markdown</a>
          <a href="#from-markdown" className="guide-button guide-button-secondary">Export Markdown</a>
          <a href="#hancom-to-word" className="guide-button guide-button-secondary">Open PDF or Hancom files</a>
          <Link href={localePaths.hancomToPdf.en + '#hancom-print-file'} prefetch={false} className="guide-button guide-button-secondary">Read an HWP or HWPX file</Link>
        </nav>
      </header>
      <EnglishHomeMarkdownPreview />
      <ToolFavoritesProvider locale="en" entries={favoritesCatalog}>
        <ToolFavoritesPanel show="saved" />
        <EnglishToolSearch entries={searchCatalog} />
        <aside aria-labelledby="english-try-a-sample" className="guide-section guide-note grid gap-2">
          <h2 id="english-try-a-sample" className="!mb-0">Try it without a file</h2>
          <p>See how MDView turns a sample Hancom file and a text PDF into one Markdown document.</p>
          <a href={localePaths.mixedToMarkdown.en + '#mixed-batch-example'} className="guide-button guide-button-secondary w-fit">Open the sample converter</a>
        </aside>
        <ToolFavoritesPanel show="empty" />
        {tools.map(({ id, title, items }) => (
          <section key={id} id={id} tabIndex={-1} aria-labelledby={id + '-title'} className="guide-section">
            <h2 id={id + '-title'}>{title}</h2>
            <ul className="grid gap-3 sm:grid-cols-2">
              {items.map(([href, name, detail]) => (
                <li key={href} className="grid min-w-0 gap-2 [grid-template-rows:1fr_auto]">
                  <Link href={href} className="guide-card h-full !p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]">
                    <h3>{name}</h3>
                    <p className="!m-0">{detail}</p>
                  </Link>
                  <ToolFavoriteButton route={href} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </ToolFavoritesProvider>
      <p>The <Link href={localePaths.home.ko} hrefLang="ko" prefetch={false} className="guide-editor-link">main editor</Link> and other tools are currently in Korean.</p>
    </EnglishToolShell>
  );
}
