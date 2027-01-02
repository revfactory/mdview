import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { PdfRangeExample } from '@/components/growth/pdf-range-example';
import { PdfDirectConverter } from '@/components/growth/pdf-direct-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'PDF to Markdown Converter | MDView';
const description = 'Convert a text PDF or selected pages to Markdown. Copy the result or download a .md file. Try a selected-page sample without a file. No sign-up or upload.';
const alternates = localizedAlternates('pdfToMarkdown', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishPdfMarkdownPage() {
  return (
    <EnglishToolShell koHref={localePaths.pdfToMarkdown.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No uploads</p>
        <h1>Convert PDF to Markdown</h1>
        <p className="guide-lead">Extract text from a PDF and copy it as Markdown or download a .md file. Your file and result aren’t uploaded or added to your saved documents.</p>
      </header>
      <PdfDirectConverter locale="en" />
      <PdfRangeExample />
      <section className="guide-section mt-9">
        <h2>Convert only the pages you need</h2>
        <p>Turn on “Choose a page range” and enter the first and last pages in the order they appear in the file. You can convert up to 200 pages at a time from a PDF up to 25 MB and 2,000 pages.</p>
        <p>Choose “Add original PDF page headings” to label extracted text with its original file position, even when converting a page range.</p>
        <h2>What gets converted?</h2>
        <p>The converter extracts existing text, estimates headings and lists, and can preserve simple tables with explicit cell structure. It does not read text inside images or preserve complex layouts.</p>
        <p>Need an editable .docx instead of .md? <Link href={localePaths.pdfToWord.en} className="guide-editor-link">Convert PDF to Word</Link>.</p>
        <p>Have several PDFs? <Link href={localePaths.pdfBatchToMarkdown.en} className="guide-editor-link">Batch convert PDFs to Markdown</Link>. If you also have other office documents, try the <Link href={localePaths.mixedToMarkdown.en} className="guide-editor-link">mixed-file Markdown converter</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
