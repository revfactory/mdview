import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'MDView English | Private Markdown conversion';
const description = 'Convert Word and Markdown in both directions, Excel and PDF to Markdown, or mixed meeting files to one Markdown bundle. No sign-up, installation, or file uploads.';
const alternates = { canonical: localizedAlternates('home', 'en').canonical };

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishHome() {
  return (
    <EnglishToolShell koHref={localePaths.home.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">MDView in English</p>
        <h1>Convert Markdown without uploading your files</h1>
        <p className="guide-lead">Turn notes into editable Word files, Excel sheets into Markdown tables, or mixed meeting files into one bundle. No account or installation required.</p>
        <div className="flex flex-wrap gap-2">
          <Link href={localePaths.hancomBatchToWord.en} className="guide-button guide-button-secondary w-fit">Convert Hancom files to Word</Link>
          <Link href={localePaths.mixedToMarkdown.en} className="guide-button guide-button-secondary w-fit">Convert mixed meeting files</Link>
          <Link href={localePaths.markdownToWord.en} className="guide-button guide-button-primary w-fit">Open Markdown to Word converter</Link>
          <Link href={localePaths.pdfToMarkdown.en} className="guide-button guide-button-secondary w-fit">Convert PDF pages to Markdown</Link>
          <Link href={localePaths.markdownToPdf.en} className="guide-button guide-button-secondary w-fit">Preview and save Markdown as PDF</Link>
          <Link href={localePaths.wordToMarkdown.en} className="guide-button guide-button-secondary w-fit">Convert Word to Markdown</Link>
          <Link href={localePaths.xlsxToMarkdown.en} className="guide-button guide-button-secondary w-fit">Open Excel to Markdown converter</Link>
          <Link href={localePaths.csvToMarkdown.en} className="guide-button guide-button-secondary w-fit">Paste spreadsheet cells or convert CSV</Link>
        </div>
      </header>
      <section className="guide-section mt-9" aria-label="Available tools">
        <h2>Available in English</h2>
        <p>Paste Markdown or open a .md file, then download a Word document. You can test the converter with sample meeting notes before using your own file.</p>
        <p>You can also convert an Excel workbook without first exporting to CSV. The main editor and the remaining converters are currently in Korean.</p>
      </section>
    </EnglishToolShell>
  );
}
