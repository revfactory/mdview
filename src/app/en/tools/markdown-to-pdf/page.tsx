import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { MarkdownPrintConverter } from '@/components/growth/markdown-print-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../../(ko)/tools/markdown-to-pdf/print.css';

const title = 'Markdown to PDF Converter | MDView';
const description = 'Open a Markdown file or paste Markdown. Preview headings, lists, tables, and code, then save as PDF through your browser’s print dialog without uploading your document.';
const alternates = localizedAlternates('markdownToPdf', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishMarkdownPdfPage() {
  return (
    <EnglishToolShell koHref={localePaths.markdownToPdf.ko} print>
      <header className="guide-hero guide-article-hero md-print-screen">
        <p className="guide-eyebrow">Runs in your browser · No uploads</p>
        <h1>Convert Markdown to PDF</h1>
        <p className="guide-lead">Open a Markdown file or paste notes or an AI response. Preview the formatted document, then print or save a PDF. No account or installation required.</p>
      </header>
      <MarkdownPrintConverter locale="en" />
      <section className="guide-section mt-9 md-print-screen">
        <h2>Save from the print dialog</h2>
        <p>Check the page breaks, orientation, and margins in your browser’s print dialog. If your device doesn’t offer a Save as PDF option, try a desktop browser.</p>
        <p>The preview supports headings, lists, tables, and code. It doesn’t load images or activate links. Equations, footnotes, and rich HTML aren’t formatted for print.</p>
        <p>To keep editing the result in Word, use <Link href={localePaths.markdownToWord.en} className="guide-editor-link">Markdown to Word</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
