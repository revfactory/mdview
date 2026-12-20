import { HancomMarkdownBatchExample } from '@/components/growth/hancom-markdown-batch-example';
import type { Metadata } from 'next';
import Link from 'next/link';
import { HwpBatchConverter } from '@/app/(ko)/tools/hwp-batch/converter';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Batch Convert HWP and HWPX to Markdown | MDView';
const description = 'Convert up to 10 Hancom HWP or HWPX files to Markdown in your browser. Download individual .md files, a ZIP, or one source bundle. No file uploads.';
const alternates = localizedAlternates('hancomBatchToMarkdown', 'en');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishHancomBatchMarkdown() {
  return (
    <EnglishToolShell koHref={localePaths.hancomBatchToMarkdown.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">No account, installation, or file upload</p>
        <h1>Batch convert HWP and HWPX to Markdown</h1>
        <p className="guide-lead">Choose up to 10 Hancom Hangul files and download the results one by one or as a ZIP. If at least two files convert, you can also download one Markdown document with the sources labeled separately.</p>
        <a href="#hancom-batch-example" className="guide-editor-link">Try a sample batch first</a>
      </header>
      <HwpBatchConverter locale="en" />
      <HancomMarkdownBatchExample locale="en" />
      <section className="guide-section mt-9">
        <h2>Which download should I use?</h2>
        <p>To check text before sharing, open a preview. You can copy the whole Markdown result, not just the part shown in the preview. Results over 2 MiB are available as downloads.</p>
        <p>Choose the ZIP for separate .md files you can edit, search, or add as individual sources in a notebook. Choose the single .md bundle to read or compare files together; it labels the original filename above each text block.</p>
        <h3>Move each document into a separate Obsidian note</h3>
        <p>Download and unzip the results ZIP, then move the individual .md files into a new folder inside your Obsidian vault. If the ZIP is unavailable, download the .md files one by one. Use separate files, not the source bundle, to keep one note per document.</p>
        <p>MDView does not access your vault. For the manual move, see <a href="https://obsidian.md/help/import/markdown" className="guide-editor-link">Obsidian’s Markdown import guide</a>.</p>
        <p>The converter extracts body text and supported tables, not pictures or the original page layout. Review complex tables and other formatting against the originals before using the results. Files and results stay in this tab unless you download them; the converter does not add documents to the editor.</p>
        <p>Older HWPML files cannot be converted here, even if the filename ends in .hwp. If the file opens in Hancom Office, use Save As to make an HWPX copy. Changing only the extension does not convert the file.</p>
        <p>If your files came from Hancom cloud storage in a ZIP, unzip them on your device first and choose the individual .hwp or .hwpx files.</p>
        <p>Need to turn Markdown back into a Hancom document? <Link href={localePaths.markdownBatchToHancom.en} className="guide-editor-link">Convert Markdown to HWPX</Link>.</p>
        <p>Have PDFs or Office files too? <Link href={localePaths.mixedToMarkdown.en} className="guide-editor-link">Convert mixed file types</Link>. Need editable Word files? <Link href={localePaths.hancomBatchToWord.en} className="guide-editor-link">Convert HWP or HWPX to Word</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
