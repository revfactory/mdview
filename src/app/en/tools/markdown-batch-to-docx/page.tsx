import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { MarkdownWordBatchConverter } from '@/components/growth/markdown-word-batch-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Batch Markdown to Word Converter (.md to .docx) | MDView';
const description = 'Convert up to ten Markdown files, including Obsidian notes, into separate editable Word files. Download individual .docx files or a ZIP without uploading your notes.';
const alternates = localizedAlternates('markdownBatchToWord', 'en');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishMarkdownWordBatchPage() {
  return (
    <EnglishToolShell koHref={localePaths.markdownBatchToWord.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">No uploads, account, or installation</p>
        <h1>Convert multiple Markdown files to Word</h1>
        <p className="guide-lead">Convert up to ten notes or drafts to separate editable .docx files. Download them individually or as a ZIP. If one file fails, the other files can still convert.</p>
      </header>
      <MarkdownWordBatchConverter locale="en" />
      <section className="guide-section mt-9">
        <h2>Does the converter combine the files?</h2>
        <p>No. You get one Word document per successful file. Headings, lists and simple tables carry over. Eligible HTTPS links stay clickable only if you turn on the option. Otherwise, only link labels carry over. Images and HTML are shown as text. Review equations, footnotes and complex layouts.</p>
        <h2>Can I convert Obsidian notes?</h2>
        <p>Open your vault folder in Finder or File Explorer and choose only the .md notes you want to share. Select the notes, not the whole vault or a ZIP. Links between notes, attachments, and plugin output do not carry over. Add any internal links or images you need in Word.</p>
        <p>For a single file or pasted text, use <Link href={localePaths.markdownToWord.en} className="guide-editor-link">Markdown to Word</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
