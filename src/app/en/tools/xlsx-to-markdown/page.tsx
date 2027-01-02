import type { Metadata } from 'next';
import Link from 'next/link';
import { XlsxTableConverter } from '@/components/growth/xlsx-converter';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Excel to Markdown Converter (.xlsx to .md) | MDView';
const description = 'Convert an Excel worksheet or several visible sheets to Markdown tables. Copy or download the result without exporting to CSV or uploading your file.';
const alternates = localizedAlternates('xlsxToMarkdown', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishExcelToMarkdown() {
  return (
    <EnglishToolShell koHref={localePaths.xlsxToMarkdown.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No file uploads</p>
        <h1>Convert Excel to Markdown</h1>
        <p className="guide-lead">Open an .xlsx workbook and copy its tables into a README, a report, or an AI prompt. Choose one sheet or download several visible sheets as a single .md file. No CSV export or account required.</p>
      </header>
      <XlsxTableConverter locale="en" />
      <section className="guide-section mt-9">
        <h2>What gets converted?</h2>
        <p>Visible worksheets are listed in workbook order. Within each worksheet, the converter keeps blank cells inside the used range. Hidden sheets are excluded, and a worksheet with hidden rows or columns is not converted.</p>
        <p>Formula results are read from the workbook, not recalculated. Text codes retain their leading zeros. For numbers displayed with a simple format like 00000, turn on “Keep leading zeros in number codes.” Turn on “Convert date cells to YYYY-MM-DD” for supported date-only values. Other display formats, cell styling, and charts are not copied.</p>
        <p>Working with a specific range or need to keep the values as they appear on screen? <Link href={localePaths.csvToMarkdown.en} className="guide-editor-link">Paste copied cells instead</Link> and check the result before copying it.</p>
        <p>Need a workbook from Markdown tables? <Link href={localePaths.markdownTableToXlsx.en} className="guide-editor-link">Convert Markdown tables to Excel</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
