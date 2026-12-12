import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { MarkdownTableToXlsxConverter } from '@/components/growth/markdown-table-to-xlsx-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Markdown Table to Excel Converter (.md to .xlsx) | MDView';
const description = 'Paste Markdown tables or open a file and download an editable Excel workbook. Download all sheets or just the previewed sheet, with no account or file upload.';
const alternates = localizedAlternates('markdownTableToXlsx', 'en');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishMarkdownTableToXlsx() {
  return (
    <EnglishToolShell koHref={localePaths.markdownTableToXlsx.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No file uploads</p>
        <h1>Convert Markdown tables to Excel</h1>
        <p className="guide-lead">Paste Markdown tables from a README, report or chat, or open a Markdown file saved as UTF-8 or UTF-16 with a byte-order mark (BOM). Download one editable Excel sheet per table, or save only the sheet you previewed.</p>
      </header>
      <MarkdownTableToXlsxConverter locale="en" />
      <section className="guide-section mt-9">
        <h2>What goes into the workbook?</h2>
        <p>Only Markdown tables in the document body, in their original order. HTML tables and tables inside quotes or code examples are not converted. If the entire input is one block tagged md or markdown, you can explicitly convert the tables inside without editing the original. Links and images keep their visible text or description, not the target.</p>
        <p>Every cell is stored as text, so leading zeros and date strings are preserved rather than turned into numbers or dates. Formula-looking cells stay as text. Fonts, alignment and colors are not copied.</p>
        <p>Going the other way? <Link href={localePaths.xlsxToMarkdown.en} className="guide-editor-link">Convert Excel to Markdown</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
