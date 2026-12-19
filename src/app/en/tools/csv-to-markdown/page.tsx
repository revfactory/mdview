import type { Metadata } from 'next';
import Link from 'next/link';
import { TableConverter } from '@/components/growth/delimited-table-converter';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'CSV to Markdown Table Converter | MDView';
const description = 'Convert CSV, TSV, TXT, or cells copied from Excel or Google Sheets into a Markdown table. Copy it or download a .md file without uploading your data.';
const alternates = localizedAlternates('csvToMarkdown', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishCsvToMarkdown() {
  return (
    <EnglishToolShell koHref={localePaths.csvToMarkdown.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No file uploads</p>
        <h1>Convert CSV to a Markdown table</h1>
        <p className="guide-lead">Paste a range from Excel or Google Sheets, or open a CSV, TSV, or TXT file. Copy the result into a README, issue, or AI prompt, or download it as .md.</p>
      </header>
      <TableConverter locale="en" />
      <section className="guide-section mt-9">
        <p>If you need a workbook instead of Markdown, use <Link href={localePaths.csvToXlsx.en} className="guide-editor-link">CSV to Excel</Link>.</p>
        <h2>If your CSV will not open as UTF-8</h2>
        <p>For older Japanese exports, try Shift_JIS / Windows-31J. For Korean Windows exports, try CP949. For Western European Windows exports, try Windows-1252. Check the decoded text before converting. You can also re-export as UTF-8 or paste the original cells.</p>
        <h2>Convert only the cells you need</h2>
        <p>Copy the range in your spreadsheet and paste it above. This tool uses the text you paste, not the workbook’s formulas or formatting. Check dates and codes in the result before sharing.</p>
        <p>For pasted tables and TXT files, Auto-detect chooses tabs, commas, or semicolons. If several interpretations fit, select the delimiter yourself. If a CSV file starts with a valid sep=, or sep=; line, the converter uses that separator and leaves the setting out of the table. If the range has no header row, turn off the first-row option. If you provide only one row, it stays as data under numbered column headers.</p>
        <p>For a one-column CSV, choose “CSV (allow one column)” under Delimiter. Quoted commas stay in the same cell; within-cell line breaks become spaces in Markdown. For an ordinary list without CSV quoting, choose “One value per line”.</p>
        <p>To choose a whole worksheet instead, use <Link href={localePaths.xlsxToMarkdown.en} className="guide-editor-link">Excel to Markdown</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
