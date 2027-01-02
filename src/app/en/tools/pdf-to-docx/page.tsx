import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { PdfRangeExample } from '@/components/growth/pdf-range-example';
import { PdfDocumentConverter } from '@/components/growth/pdf-document-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'PDF to Word Converter (.pdf to .docx) | MDView';
const description = 'Convert selectable PDF text and supported tables to editable Word. Choose pages and download a .docx without uploading your PDF or creating an account.';
const alternates = localizedAlternates('pdfToWord', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishPdfWordPage() {
  return (
    <EnglishToolShell koHref={localePaths.pdfToWord.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No uploads</p>
        <h1>Convert PDF to editable Word</h1>
        <p className="guide-lead">Choose a PDF with selectable text. Download a .docx for the whole PDF or selected pages without uploading or saving the original to your document list.</p>
      </header>
      <PdfRangeExample format="docx" />
      <PdfDocumentConverter format="docx" locale="en" />
      <p className="mt-4 text-sm">PDFs with a known opening password can be converted if copying is allowed. The download does not keep the original PDF password.</p>
      <section className="guide-section mt-9">
        <h2>What does the Word file preserve?</h2>
        <p>The converter estimates headings and lists and preserves supported simple tables with explicit cell structure. It does not preserve the original fonts, images, columns, or page layout. Compare the result with the original.</p>
        <h2>Can I convert a scanned or mixed PDF?</h2>
        <p>Only selectable text is converted. Some scans contain selectable page numbers or headers even when the body is an image. For missing text, try <Link href={localePaths.scannedPdfToMarkdown.en} prefetch={false} className="guide-editor-link">scanned PDF OCR</Link> to recognize and download the text as Word if no pages are flagged for review. Use the Markdown result to inspect incomplete scans.</p>
        <h2>Can I convert several PDFs together?</h2>
        <p>Use <Link href={localePaths.pdfBatchToWord.en} prefetch={false} className="guide-editor-link">batch PDF to Word</Link> for up to ten text PDFs and a ZIP download.</p>
        <h2>Can I convert just one page?</h2>
        <p>Enable the page range and leave the last page blank. The PDF can be up to 25 MB and 2,000 pages, with up to 200 pages per conversion. Large or complex results may need a smaller range. For a .md download instead, use <Link href={localePaths.pdfToMarkdown.en} className="guide-editor-link">PDF to Markdown</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
