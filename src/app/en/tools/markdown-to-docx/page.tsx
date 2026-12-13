import type { Metadata } from 'next';
import { ResultToolFavorite } from '@/components/growth/result-tool-favorite';
import Link from 'next/link';
import { DocxConverter } from '@/components/growth/docx-converter';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Markdown to Word Converter (.md to .docx) | MDView';
const description = 'Convert Markdown to an editable Word document without uploading it. Paste text or open a .md file. Optionally keep clickable HTTPS links. No account required.';
const alternates = localizedAlternates('markdownToWord', 'en');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishMarkdownToWord() {
  return (
    <EnglishToolShell koHref={localePaths.markdownToWord.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No file uploads</p>
        <h1>Convert Markdown to Word</h1>
        <p className="guide-lead">Paste your Markdown or choose a file. Download an editable .docx with headings, lists, and tables you can keep working on in Word.</p>
      </header>
      <DocxConverter locale="en" favorite={<ResultToolFavorite tool="markdownToWord" locale="en" />} />
      <section className="guide-section mt-9">
        <h2>How do I keep links clickable in Word?</h2>
        <p>Paste the Markdown source (for example, <code>[Source](https://example.com)</code>), not just the visible link label. Select “Keep clickable HTTPS links” before converting a single document. The option is off by default.</p>
        <h2>What formatting carries over?</h2>
        <p>Headings, bold and italic text, numbered and bulleted lists, simple tables, quotes, and code blocks. Other links, images, and HTML stay as text, not embedded or run.</p>
        <p>A single reference with a matching one-line footnote becomes an editable Word footnote. Note text stays plain, including URLs. Repeated, unmatched, or multi-line notes stay in the document as text.</p>
        <p>Review math and complex layouts in the downloaded document. Your input text and file stay in your browser.</p>
        <p>For an Obsidian note, open your vault folder in Finder or File Explorer and select the note’s .md file. Vault links and attachments are not included.</p>
        <p>Have more than one Markdown file? Use <Link href={localePaths.markdownBatchToWord.en} className="guide-editor-link">batch Markdown to Word</Link>.</p>
        <p>Starting with a Word file? <Link href={localePaths.wordToMarkdown.en} className="guide-editor-link">Convert Word to Markdown</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
