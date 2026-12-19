import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { PptxImportConverter } from '@/components/growth/pptx-import-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'PowerPoint to Markdown Converter (.pptx to .md) | MDView';
const description = 'Extract visible slide text, tables, and optional speaker notes from PowerPoint. Copy or download Markdown in your browser, without uploading or creating an account.';
const alternates = localizedAlternates('pptxToMarkdown', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishPptxToMarkdown() {
  return (
    <EnglishToolShell koHref={localePaths.pptxToMarkdown.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No uploads</p>
        <h1>Convert PowerPoint to Markdown</h1>
        <p className="guide-lead">Open a PowerPoint .pptx file and extract slide titles, visible text, tables, and optional speaker notes. Preview, copy, or download Markdown, or open your result in the Korean editor. No account or installation required.</p>
      </header>
      <PptxImportConverter locale="en" />
      <section className="guide-section mt-9">
        <h2>What gets converted?</h2>
        <p>Select consecutive slides or enter separate numbers such as 2, 5–7. The download follows the original order, skips hidden slides, and needs no separate PowerPoint file.</p>
        <p>Slide numbers follow the original file. Text boxes follow their order in the file, not their position on the slide. Layout, styling, link destinations, charts, images, and items marked hidden are not carried over.</p>
        <p>Bullets set in the text box become Markdown lists. Numbered, picture, and slide-master-only bullets are extracted as text only.</p>
        <p>Speaker notes are off by default. After choosing a file, enable Include speaker notes and convert again to add the notes under each visible slide. Notes from hidden slides are never included.</p>
        <p>Tables retain row and column order, and multiline text stays on separate lines within its cell. For supported merged tables, the converter keeps the text once in the top-left cell of each merged area and leaves the covered cells blank. It adds column labels to flattened tables and tables without a usable header. Ambiguous or empty tables, and tables over 100 rows, 20 columns, or 1,000 cells, are skipped.</p>
        <p>Starting with an outline? <Link href={localePaths.markdownToPptx.en} className="guide-editor-link">Convert Markdown to PowerPoint</Link>.</p>
        <p>Have several slide decks or other documents to combine? Use the <Link href={localePaths.mixedToMarkdown.en} className="guide-editor-link">mixed-file Markdown converter</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
