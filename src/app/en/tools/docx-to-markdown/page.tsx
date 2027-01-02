import type { Metadata } from 'next';
import Link from 'next/link';
import { DocxExample } from '@/components/growth/docx-example';
import { DocxImportConverter } from '@/components/growth/docx-import-converter';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Word to Markdown Converter (.docx to .md) | MDView';
const description = 'Convert a Word .docx file to Markdown in your browser. Preview, copy or download headings, text and simple tables without uploads. Try a sample without your own file.';
const alternates = localizedAlternates('wordToMarkdown', 'en');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishWordToMarkdown() {
  return (
    <EnglishToolShell koHref={localePaths.wordToMarkdown.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No file uploads</p>
        <h1>Convert Word to Markdown</h1>
        <p className="guide-lead">Choose a .docx file and preview its Markdown. Copy the text, download a .md file, or open a local copy in the Korean editor. No account or installation required.</p>
        <a href="#word-to-markdown-example" className="guide-editor-link">Try with a sample Word file</a>
      </header>
      <DocxImportConverter locale="en" />
      <DocxExample />
      <section className="guide-section mt-9">
        <h2>What carries over?</h2>
        <p>Body text, standard headings, direct bold, italics, and strikethrough, and simple tables. Simple text footnotes and endnotes are renumbered in the body and listed at the end. Complex notes, formatting, images, list numbering, or tracked changes may be missing. The converter does not fetch linked files.</p>
        <p>In a Word form, supported plain-text fields carry over as entered text, not interactive controls. Empty placeholders and other control types do not carry over.</p>
        <p>Have more than one file? <Link href={localePaths.wordBatchToMarkdown.en} className="guide-editor-link">Convert multiple Word files to Markdown</Link>.</p>
        <p>Need an editable Word file again? <Link href={localePaths.markdownToWord.en} className="guide-editor-link">Convert Markdown to Word</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
