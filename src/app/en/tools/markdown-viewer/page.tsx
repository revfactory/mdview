import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { MarkdownPrintConverter } from '@/components/growth/markdown-print-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../../(ko)/tools/markdown-to-pdf/print.css';

const title = 'Online Markdown Viewer: Preview .md Files | MDView';
const description = 'Open a .md file or paste Markdown to preview headings, tables, lists and code. View your Markdown locally without signing up, saving it, or uploading your document.';
const alternates = localizedAlternates('markdownViewer', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishMarkdownViewerPage() {
  return (
    <EnglishToolShell koHref={localePaths.markdownViewer.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No uploads</p>
        <h1>Online Markdown viewer</h1>
        <p className="guide-lead">Open a .md file or paste Markdown to read its headings, tables, lists and code. Nothing changes in the original file or gets saved to the editor.</p>
      </header>
      <div className="md-view-shell"><MarkdownPrintConverter mode="view" locale="en" /></div>
      <section className="guide-section mt-9">
        <h2>What the preview shows</h2>
        <p>Images are shown as alternative text without being loaded. Links and HTML are inactive. Equations and footnotes are not typeset. Closing the tab clears both the input and the preview.</p>
        <p>Need a PDF or an editable Word file? Use <Link href={localePaths.markdownToPdf.en} className="guide-editor-link">Markdown to PDF</Link> or <Link href={localePaths.markdownToWord.en} className="guide-editor-link">Markdown to Word</Link>. Your file is not transferred automatically.</p>
      </section>
    </EnglishToolShell>
  );
}
