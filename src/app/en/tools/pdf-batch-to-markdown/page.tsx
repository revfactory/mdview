import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { LocalDocumentBatchConverter } from '@/components/growth/local-document-batch';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Batch PDF to Markdown Converter | MDView';
const description = 'Convert up to 10 text PDFs to Markdown in your browser. Download separate .md files, one ZIP, or a combined Markdown document without uploading your PDFs.';
const alternates = localizedAlternates('pdfBatchToMarkdown', 'en');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishPdfMarkdownBatchPage() {
  return (
    <EnglishToolShell koHref={localePaths.pdfBatchToMarkdown.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">No uploads, account, or installation</p>
        <h1>Convert multiple PDFs to Markdown</h1>
        <p className="guide-lead">Choose up to ten PDFs with selectable text. Download one .md file per PDF, a ZIP, or combine results not flagged as partial into one Markdown file.</p>
      </header>
      <LocalDocumentBatchConverter direction="pdf-markdown" locale="en" />
      <section className="guide-section mt-9">
        <h2>What if some pages have no selectable text?</h2>
        <p>PDFs with some unreadable pages are marked partial. PDFs with no text produce no .md file. One failure does not stop other files. Images and the original page layout are not preserved. Compare text results with your originals, especially if scanned pages contain selectable headers or page numbers.</p>
        <p>Use <Link href={localePaths.scannedPdfToMarkdown.en} className="guide-editor-link">scanned PDF OCR</Link> for image-only pages, or <Link href={localePaths.pdfToMarkdown.en} className="guide-editor-link">convert selected pages of one PDF</Link>.</p>
        <p>Have Word, Excel, or other files too? <Link href={localePaths.mixedToMarkdown.en} className="guide-editor-link">Convert mixed files to Markdown</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
