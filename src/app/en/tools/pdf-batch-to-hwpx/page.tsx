import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { LocalDocumentBatchConverter } from '@/components/growth/local-document-batch';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Batch PDF to Hancom HWPX Converter | MDView';
const description = 'Convert up to ten PDFs with selectable text to editable Hancom HWPX files. Download a ZIP or individual .hwpx files without uploading your PDFs.';
const alternates = localizedAlternates('pdfBatchToHancom', 'en');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishPdfHwpxBatchPage() {
  return (
    <EnglishToolShell koHref={localePaths.pdfBatchToHancom.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">No uploads, account, or installation</p>
        <h1>Convert multiple PDFs to editable Hancom HWPX</h1>
        <p className="guide-lead">Choose up to ten PDFs with selectable text. Download individual .hwpx files or a ZIP. If one PDF fails, the other files can still convert.</p>
      </header>
      <LocalDocumentBatchConverter direction="pdf-hwpx" locale="en" />
      <section className="guide-section mt-9">
        <h2>What does the converter preserve?</h2>
        <p>HWPX files include selectable text and supported tables. Fonts, images, and the original page layout are not preserved. If only some pages are readable, the recovered text is available as Markdown rather than HWPX. Check the results against your originals.</p>
        <p>To convert selected pages of one file, use <Link href={localePaths.pdfToHancom.en} className="guide-editor-link">PDF to HWPX</Link>. For image-only text, use <Link href={localePaths.scannedPdfToMarkdown.en} className="guide-editor-link">scanned PDF OCR</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
