import type { Metadata } from 'next';
import Link from 'next/link';
import { ResultToolFavorite } from '@/components/growth/result-tool-favorite';
import { HwpxPasteConverter } from '@/components/growth/hwpx-paste-converter';
import { HwpxBatchConverter } from '@/app/(ko)/tools/markdown-to-hwpx-batch/converter';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Convert Markdown to Hancom HWPX in batches | MDView';
const description = 'Paste Markdown or convert up to 10 files to editable Hancom HWPX. Download them individually or in one ZIP. No uploads, installation, or registration.';
const alternates = localizedAlternates('markdownBatchToHancom', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishMarkdownToHwpxBatchPage() {
  return (
    <EnglishToolShell koHref={localePaths.markdownBatchToHancom.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Up to 10 files · No account, installation, or upload</p>
        <h1>Convert Markdown files to Hancom HWPX</h1>
        <p className="guide-lead">Choose one or more .md or .markdown files. Download the successful conversions individually or as a ZIP, even if another file fails. Files stay in your browser and are not added to the editor.</p>
        <a href="#paste-markdown" className="guide-button guide-button-secondary">Paste Markdown</a>
      </header>
      <HwpxBatchConverter locale="en" />
      <HwpxPasteConverter locale="en" favorite={<ResultToolFavorite tool="markdownBatchToHancom" locale="en" />} />
      <section className="guide-section mt-9">
        <h2>What carries over?</h2>
        <p>Headings, body text, lists, and basic tables become editable content in an A4 HWPX document. Remote and relative image links are not imported. Review the layout before submitting the result. This tool does not produce the older .hwp format.</p>
        <p>To go the other way, <Link href={localePaths.hancomBatchToMarkdown.en} className="guide-editor-link">convert HWP or HWPX to Markdown</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
