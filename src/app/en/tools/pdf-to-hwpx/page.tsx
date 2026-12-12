import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { PdfDocumentConverter } from '@/components/growth/pdf-document-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'PDF to HWPX Converter for Hancom Office | MDView';
const description = 'Convert selectable text and supported tables from a PDF to editable HWPX for Hancom Office. Choose pages and download without uploading the PDF.';
const alternates = localizedAlternates('pdfToHancom', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishPdfHwpxPage() {
  return (
    <EnglishToolShell koHref={localePaths.pdfToHancom.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No file uploads</p>
        <h1>Convert PDF to editable Hancom HWPX</h1>
        <p className="guide-lead">Choose a PDF with selectable text, then download the whole document or selected pages as an editable .hwpx for Hancom Office. Nothing is saved to your document list.</p>
      </header>
      <PdfDocumentConverter format="hwpx" locale="en" />
      <p className="mt-4 text-sm">PDFs with a known opening password can be converted if copying is allowed. The download does not keep the original PDF password.</p>
      <section className="guide-section mt-9">
        <h2>What carries over to HWPX?</h2>
        <p>The result contains text and supported simple tables with explicit cell structure. It does not reproduce the PDF’s fonts, images, columns, or page layout. Compare the result with the original. The download is .hwpx, not the older .hwp format.</p>
        <h2>What if some pages are scanned?</h2>
        <p>If selected pages lack extractable text, MDView won’t create an HWPX. Choose a text-only range or try <Link href={localePaths.scannedPdfToMarkdown.en} prefetch={false} className="guide-editor-link">scanned PDF OCR</Link>. Some scans have selectable headers or page numbers but no selectable body text.</p>
        <h2>Can I convert just one page?</h2>
        <p>Enable the page range, enter the first page, and leave the last page blank. PDFs can be up to 25 MB and 2,000 pages, with up to 200 pages per conversion. Large results may need a smaller range. For a .docx instead, use <Link href={localePaths.pdfToWord.en} prefetch={false} className="guide-editor-link">PDF to Word</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
