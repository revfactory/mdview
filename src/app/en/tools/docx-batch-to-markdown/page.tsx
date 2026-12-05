import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { LocalDocumentBatchConverter } from '@/components/growth/local-document-batch';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Batch Word to Markdown Converter (.docx to .md) | MDView';
const description = 'Convert up to ten Word documents to Markdown in your browser. Download individual .md files or a single ZIP without uploading your files.';
const alternates = localizedAlternates('wordBatchToMarkdown', 'en');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishWordMarkdownBatchPage() {
  return (
    <EnglishToolShell koHref={localePaths.wordBatchToMarkdown.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">No uploads, account, or installation</p>
        <h1>Convert multiple Word files to Markdown</h1>
        <p className="guide-lead">Turn up to ten .docx files into individual .md downloads or one ZIP. You can also copy or download one Markdown bundle containing the original filenames. Results with detected omissions are excluded from the bundle.</p>
      </header>
      <LocalDocumentBatchConverter direction="docx-markdown" locale="en" />
      <section className="guide-section mt-9">
        <h2>What carries over?</h2>
        <p>The converter reads body text, standard headings, direct bold and italics, and simple tables. It does not preserve headers, footers, or page layout. Detected omissions such as complex tables, images, or tracked changes are marked partial. A damaged file will not stop the other files. For older .doc files, first save a .docx copy in Word.</p>
        <p>Want to try it without a file? <Link href={localePaths.wordToMarkdown.en + '#word-to-markdown-example'} className="guide-editor-link">Try the single-file Word sample</Link>. Have PDF, Excel, or other files too? <Link href={localePaths.mixedToMarkdown.en} className="guide-editor-link">Convert mixed files to Markdown</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
