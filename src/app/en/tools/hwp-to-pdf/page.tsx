import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { ResultToolFavorite } from '@/components/growth/result-tool-favorite';
import { HancomPrintConverter } from '@/components/growth/hancom-print-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../../(ko)/tools/markdown-to-pdf/print.css';

const title = 'HWP and HWPX Viewer and PDF Export | MDView';
const description = 'Open a Korean HWP or HWPX file and read its text and basic tables in your browser. Save as PDF only if needed. No upload or installation.';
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
        <h1>HWP and HWPX viewer and PDF export</h1>
        <p className="guide-lead">Open a Korean Hancom document to read and search its text and basic tables. Saving as PDF is optional. No account or software installation required. The preview does not reproduce the original layout.</p>
      </header>
      <HancomPrintConverter locale="en" favorite={<ResultToolFavorite tool="hancomToPdf" locale="en" />} />
      <section className="guide-section mt-9 md-print-screen">
        <h2>What carries over to the PDF?</h2>
        <p>The browser lays out the extracted text and basic tables again. It does not preserve the original layout, images, fonts, headers, or page breaks. For an exact copy or complex tables, export the original from Hancom Office.</p>
        <p>If your device does not offer Save as PDF, try a desktop browser. To edit the text instead, use <Link href={localePaths.hancomToWord.en} className="guide-editor-link">HWP or HWPX to Word</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
