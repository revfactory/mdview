import type { Metadata } from 'next';
import Link from 'next/link';
import { WordHwpxConverter } from '@/app/(ko)/tools/docx-to-hwpx/converter';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Word to Hancom HWPX Converter (.docx to .hwpx) | MDView';
const description = 'Convert one Word .docx file to editable Hancom HWPX. Keep body text and basic tables without installing software, creating an account, or uploading your file.';
const alternates = localizedAlternates('wordToHancom', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishWordToHwpxPage() {
  return (
    <EnglishToolShell koHref={localePaths.wordToHancom.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No file uploads</p>
        <h1>Convert Word to Hancom HWPX</h1>
        <p className="guide-lead">Choose one Word .docx file and download an editable .hwpx for Hancom Office. The original and the result stay on your device.</p>
      </header>
      <p className="mb-4 text-sm">Have several files? <Link href={localePaths.wordBatchToHancom.en} prefetch={false} className="guide-editor-link">Batch convert Word to HWPX</Link>.</p>
      <WordHwpxConverter locale="en" />
      <section className="guide-section mt-9">
        <h2>What carries over?</h2>
        <p>The converter keeps body text, basic headings, and supported tables, including common cell merges. Fonts, page layout, headers, link destinations, and list numbering may differ. Review the converted file before submitting it.</p>
        <p>If images, complex tables, or tracked changes prevent a complete conversion, you can download the extracted Markdown instead. This tool creates .hwpx, not the older .hwp format.</p>
        <p>Going the other way? <Link href={localePaths.hancomToWord.en} className="guide-editor-link">Convert HWP or HWPX to Word</Link>. For plain content, use <Link href={localePaths.wordToMarkdown.en} className="guide-editor-link">Word to Markdown</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
