import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { MarkdownTextBatchConverter } from '@/components/growth/markdown-text-batch-converter';
import { MarkdownTextConverter } from '@/components/growth/markdown-text-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Markdown to Plain Text Converter (.md to .txt) | MDView';
const description = 'Paste Markdown or open a .md file to copy plain text or download a .txt file. Keep headings, lists, and table contents without uploading files. Convert multiple Markdown files to TXT in one ZIP.';
const alternates = localizedAlternates('markdownToText', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishMarkdownText() {
  return (
    <EnglishToolShell koHref={localePaths.markdownToText.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No file uploads</p>
        <h1>Convert Markdown to plain text</h1>
        <p className="guide-lead">Remove Markdown formatting from an AI response or a local file so you can paste the text into an email or note. Copy the result or download a <code>.txt</code> file.</p>
      </header>
      <p className="mb-4"><a className="guide-editor-link" href="#markdown-text-batch">Convert multiple files to TXT</a></p>
      <MarkdownTextConverter locale="en" />
      <MarkdownTextBatchConverter locale="en" />
      <section className="guide-section mt-9">
        <h2>What stays in the text?</h2>
        <p>Headings, paragraphs, list order and code content stay. Table columns are separated with tabs. Links keep their labels by default; turn on the option to keep their web addresses too. Images keep only their alt text. Source HTML remains literal text and never runs.</p>
        <p>Need to keep the formatting? Open the <Link href={localePaths.markdownViewer.en} className="guide-editor-link">Markdown viewer</Link>.</p>
        <p>Need editable table cells rather than tab-separated text? <Link href={localePaths.markdownBatchToHancom.en + '#paste-markdown'} prefetch={false} className="guide-editor-link">Convert to Hancom HWPX</Link>. This page does not transfer your input.</p>
      </section>
    </EnglishToolShell>
  );
}
