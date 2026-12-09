import type { Metadata } from 'next';
import { ResultToolFavorite } from '@/components/growth/result-tool-favorite';
import Link from 'next/link';
import { DelimitedXlsxConverter } from '@/components/growth/delimited-xlsx-converter';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'CSV to Excel Converter (.csv to .xlsx) | MDView';
const description = 'Convert CSV and TSV to an Excel workbook without uploading files. Keep leading zeros and line breaks inside cells by storing values as text.';
const alternates = localizedAlternates('csvToXlsx', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishCsvToXlsxPage() {
  return (
    <EnglishToolShell koHref={localePaths.csvToXlsx.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No file uploads</p>
        <h1>Convert CSV or TSV to Excel</h1>
        <p className="guide-lead">Turn a comma-, semicolon-, or tab-separated file into a single Excel worksheet. Every cell stays as text so codes like 00123 and dates are not reinterpreted.</p>
      </header>
      <DelimitedXlsxConverter locale="en" favorite={<ResultToolFavorite tool="csvToXlsx" locale="en" />} />
      <section className="guide-section mt-9">
        <h2>Keep leading zeros and in-cell line breaks</h2>
        <p>Keep the first row, empty cells and quoted line breaks. Even a value starting with = is stored as text, not a formula. If a record has the wrong number of columns, the converter points to the record instead of shifting or filling cells.</p>
        <p>If an older Korean or Japanese file cannot be read as UTF-8, choose CP949 or Shift_JIS and check the text before converting. The converter cannot restore zeros or formulas already lost in your source file.</p>
        <p>For a pasted range or Markdown output, use <Link href={localePaths.csvToMarkdown.en} className="guide-editor-link">CSV to Markdown</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
