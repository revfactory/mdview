import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { LocalDocumentBatchConverter } from '@/components/growth/local-document-batch';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Batch convert Word DOCX to Hancom HWPX | MDView';
const description = 'Convert up to ten Word .docx files to editable Hancom HWPX. Download individual files or a ZIP. No file uploads, account, or installation.';
const alternates = localizedAlternates('wordBatchToHancom', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishWordHwpxBatchPage() {
  return (
    <EnglishToolShell koHref={localePaths.wordBatchToHancom.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Up to 10 files · No account, installation, or upload</p>
        <h1>Convert multiple Word files to Hancom HWPX</h1>
        <p className="guide-lead">Select Word .docx files and turn supported text and tables into editable .hwpx files for Hancom Office. Download individual results or a ZIP even if some files fail.</p>
      </header>
      <LocalDocumentBatchConverter direction="word-hwpx" locale="en" />
      <section className="guide-section mt-9">
        <h2>What carries over?</h2>
        <p>Body text, basic headings, and supported tables can carry over, including common merged cells. Fonts, page layout, headers, and list numbering may differ. This creates .hwpx, not the older .hwp format, and does not accept older .doc files.</p>
        <p>For images, nested tables, tracked changes, or content limits, you may get extracted Markdown instead of HWPX. The ZIP may include this recovery Markdown. Keep the originals and review the results before submitting them.</p>
        <p>Have one file? <Link href={localePaths.wordToHancom.en} className="guide-editor-link">Convert one Word file to HWPX</Link>. For the reverse direction, <Link href={localePaths.hancomBatchToWord.en} className="guide-editor-link">batch convert HWP or HWPX to Word</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
