import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { OdsConverter } from '@/components/growth/ods-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'ODS to Markdown Table Converter (LibreOffice Calc) | MDView';
const description = 'Choose a visible sheet from a LibreOffice Calc or OpenOffice spreadsheet and copy or download its Markdown table without uploading the file.';
const alternates = localizedAlternates('odsToMarkdown', 'en');
export const metadata: Metadata = { title, description, alternates, openGraph: {
  title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'],
}, twitter: { card: 'summary', title, description, images: ['/logo.png'] } };

export default function EnglishOdsToMarkdown() {
  return <EnglishToolShell koHref={localePaths.odsToMarkdown.ko}>
    <header className="guide-hero guide-article-hero">
      <p className="guide-eyebrow">Runs in your browser · No uploads</p>
      <h1>Convert LibreOffice Calc ODS to Markdown</h1>
      <p className="guide-lead">Open an .ods spreadsheet, pick a sheet and check the table preview before you copy or download its Markdown. There is no need to export to Excel first.</p>
    </header>
    <OdsConverter locale="en" />
    <section className="guide-section mt-9">
      <h2>What carries over?</h2>
      <p>Stored cell text from a visible sheet. Formulas are not recalculated, and external addresses are not loaded. Cached results may be out of date. Charts, notes and cell formatting are not preserved.</p>
      <p>Hidden sheets are not listed. Password-protected files and sheets with merged cells, hidden or grouped rows or columns, or linked sheets are not supported. Copy the cells you need to a new sheet and try again.</p>
      <p>Have an Excel file instead? Use <Link href={localePaths.xlsxToMarkdown.en} className="guide-editor-link">Excel to Markdown</Link>.</p>
    </section>
  </EnglishToolShell>;
}
