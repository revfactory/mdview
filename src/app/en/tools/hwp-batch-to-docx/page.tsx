import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { LocalDocumentBatchConverter } from '@/components/growth/local-document-batch';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Batch convert HWP and HWPX to Word (.docx) | MDView';
const description = 'Open up to ten Korean Hancom HWP and HWPX files as editable Word documents. Get separate DOCX files or a ZIP without uploading your originals.';
const alternates = localizedAlternates('hancomBatchToWord', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishHwpWordBatchPage() {
  return (
    <EnglishToolShell koHref={localePaths.hancomBatchToWord.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Up to 10 files · No account, installation, or upload</p>
        <h1>Convert HWP and HWPX files to Word in batches</h1>
        <p className="guide-lead">Received several Korean Hancom documents? Select HWP and HWPX together to turn supported text and tables into editable .docx files. Download individual results or a ZIP.</p>
      </header>
      <LocalDocumentBatchConverter direction="hwp-word" locale="en" />
      <section className="guide-section mt-9">
        <h2>What the converter keeps</h2>
        <p>Have one file? <Link href={localePaths.hancomToWord.en} className="guide-editor-link">Convert one HWP or HWPX file to Word</Link>.</p>
        <p>It reads HWP 5.x and HWPX text and supported tables, including supported merged cells. Pictures, shapes, fonts and the original page layout may not carry over.</p>
        <p>If a complex table cannot be converted to Word, the extracted text may be offered as a Markdown recovery file instead. You can download successful files even if other files fail. The ZIP may contain recovery Markdown as well as Word documents.</p>
        <p>Need Markdown from a combination of Hancom, PDF and Office files? <Link href={localePaths.mixedToMarkdown.en} prefetch={false} className="guide-editor-link">Use the mixed meeting-file converter</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
