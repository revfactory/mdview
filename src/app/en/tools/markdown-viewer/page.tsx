import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { MarkdownPrintConverter } from '@/components/growth/markdown-print-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../../(ko)/tools/markdown-to-pdf/print.css';

const title = 'Online Markdown Viewer: Preview .md Files | MDView';
const description = 'Open a .md file or paste Markdown to preview headings, tables, lists and code. Download standalone HTML or save the preview as a PDF, without signing up or uploading your document.';
const alternates = localizedAlternates('markdownViewer', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishMarkdownViewerPage() {
  return (
    <EnglishToolShell koHref={localePaths.markdownViewer.ko} print>
      <header className="guide-hero guide-article-hero md-print-screen">
        <p className="guide-eyebrow">Runs in your browser · No uploads</p>
        <h1>Online Markdown viewer</h1>
        <p className="guide-lead">Open a .md file or paste Markdown to read and print its headings, tables, lists and code. Download a standalone HTML copy to read offline. Previewing does not change the original file or save anything to the editor.</p>
      </header>
      <div className="md-view-shell"><MarkdownPrintConverter mode="view" locale="en" /></div>
      <section className="guide-section mt-9 md-print-screen">
        <h2>What the preview shows</h2>
        <p>Images are shown as alternative text without being loaded. Links and HTML are inactive. Equations and footnotes are not typeset. Closing the tab clears the input and preview. To edit later, you can explicitly save a copy in the document list in this browser. The editor uses a Korean interface.</p>
        <p>In a long document, use Find in document to highlight matching text and move between results.</p>
        <p>Need an editable Word file? Use <Link href={localePaths.markdownToWord.en} className="guide-editor-link">Markdown to Word</Link>. Your file is not transferred automatically.</p>
      </section>
    </EnglishToolShell>
  );
}
