import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { HtmlSourceConverter } from '@/components/growth/html-source-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'HTML to Markdown Converter | MDView';
const description = 'Choose an HTML file or paste source code to convert headings, lists, code and simple tables to Markdown. Copy the result or download .md in your browser without uploading anything.';
const alternates = localizedAlternates('htmlToMarkdown', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishHtmlToMarkdownPage() {
  return (
    <EnglishToolShell koHref={localePaths.htmlToMarkdown.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No uploads</p>
        <h1>Convert HTML to Markdown</h1>
        <p className="guide-lead">Choose a local HTML file or paste HTML source from a blog or document, then copy the Markdown or download a .md file. This tool does not fetch a web address.</p>
      </header>
      <HtmlSourceConverter locale="en" />
      <section className="guide-section mt-9">
        <h2>What carries over?</h2>
        <p>Headings, lists, quotes, code and simple tables carry over. Links keep their readable labels only. Images, forms, scripts and styles are omitted. The converter does not load images or run the HTML as a page.</p>
        <p>To check formatting, copy your result to the <Link href={localePaths.markdownViewer.en} className="guide-editor-link">Markdown viewer</Link>. Nothing is transferred automatically.</p>
      </section>
    </EnglishToolShell>
  );
}
