import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { HancomPrintConverter } from '@/components/growth/hancom-print-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../../(ko)/tools/markdown-to-pdf/print.css';

const title = 'HWP and HWPX to PDF | MDView';
const description = 'Open a Korean Hancom HWP or HWPX document, preview the text and basic tables, and save as PDF from your browser’s print dialog. No upload or installation.';
const alternates = localizedAlternates('hancomToPdf', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishHancomPdfPage() {
  return (
    <EnglishToolShell koHref={localePaths.hancomToPdf.ko} print>
      <header className="guide-hero guide-article-hero md-print-screen">
        <p className="guide-eyebrow">Runs in your browser · No uploads</p>
        <h1>Convert HWP or HWPX to PDF</h1>
        <p className="guide-lead">Open a Korean Hancom document, check its text and basic tables, then choose Save as PDF in the print dialog. No account or software installation required.</p>
      </header>
      <HancomPrintConverter locale="en" />
      <section className="guide-section mt-9 md-print-screen">
        <h2>What carries over to the PDF?</h2>
        <p>The browser lays out the extracted text and basic tables again. It does not preserve the original layout, images, fonts, headers, or page breaks. For an exact copy or complex tables, export the original from Hancom Office.</p>
        <p>If your device does not offer Save as PDF, try a desktop browser. To edit the text instead, use <Link href={localePaths.hancomToWord.en} className="guide-editor-link">HWP or HWPX to Word</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
