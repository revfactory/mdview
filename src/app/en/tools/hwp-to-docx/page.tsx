import type { Metadata } from 'next';
import Link from 'next/link';
import { HwpWordConverter } from '@/app/(ko)/tools/hwp-to-docx/converter';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Convert HWP or HWPX to Word (.docx) | MDView';
const description = 'Open one Korean Hancom HWP or HWPX file as an editable Word document in your browser. No account, installation, or document upload.';
const alternates = localizedAlternates('hancomToWord', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishHwpWordPage() {
  return (
    <EnglishToolShell koHref={localePaths.hancomToWord.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">One file · No account, installation, or upload</p>
        <h1>Convert HWP or HWPX to Word</h1>
        <p className="guide-lead">Received a Korean Hancom document? Turn its text and supported tables into an editable Word (.docx) file. The original stays on your device.</p>
      </header>
      <HwpWordConverter locale="en" />
      <section className="guide-section mt-9">
        <h2>What the converter keeps</h2>
        <p>It reads HWP 5.x and HWPX text and supported tables, including supported merged cells. Pictures, shapes, fonts, and the original page layout may not carry over.</p>
        <p>For some complex tables, you can download the extracted Markdown instead. Have more than one file? <Link href={localePaths.hancomBatchToWord.en} className="guide-editor-link">Convert up to ten files together</Link>.</p>
      </section>
      <p className="guide-section">Need the reverse? <Link href={localePaths.wordToHancom.en} className="guide-editor-link">Convert Word to Hancom HWPX</Link>.</p>
    </EnglishToolShell>
  );
}
