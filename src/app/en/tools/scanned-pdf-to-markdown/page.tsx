import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { ScanConverter } from '@/app/(ko)/tools/scanned-pdf-to-markdown/converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Scanned PDF OCR to Markdown, Word or HWPX | MDView';
const description = 'Extract English or Korean text from scanned PDF pages. Download plain text or Markdown, or editable Word or Hancom HWPX for pages that pass review checks, without uploading your PDF.';
const alternates = localizedAlternates('scannedPdfToMarkdown', 'en');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishScannedPdfPage() {
  return (
    <EnglishToolShell koHref={localePaths.scannedPdfToMarkdown.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">English and Korean OCR · No document uploads</p>
        <h1>Turn scanned PDF pages into Markdown</h1>
        <p className="guide-lead">Recognize text in a scanned PDF, then copy it, download Markdown, or save editable Word (.docx) or Hancom Office (.hwpx) when no pages are flagged for review. Choose up to five consecutive pages at a time from a PDF up to 25 MB and 2,000 pages.</p>
        <p>The first image scan can take longer while your browser downloads the OCR tools and language data from MDView. Your PDF and output stay in this tab.</p>
      </header>
      <ScanConverter locale="en" />
      <section className="guide-section">
        <h2>Compare the result against the original</h2>
        <p>OCR can miss faint text, handwriting, tables, or the order of multiple columns. Review important numbers and wording. Results contain page-by-page text, not the original layout.</p>
        <p>Have a PNG or JPG instead? <Link href={localePaths.imageToText.en} className="guide-editor-link">Extract text from a screenshot or photo</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
