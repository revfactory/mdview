import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { LocalDocumentBatchConverter } from '@/components/growth/local-document-batch';
import { ResultToolFavorite } from '@/components/growth/result-tool-favorite';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Convert mixed meeting files to Markdown | MDView';
const description = 'Combine Hancom HWP/HWPX, PDF, Word, LibreOffice Writer ODT, Calc ODS, PowerPoint, Excel, CSV, TSV, TXT, and HTML files into Markdown for review or AI. Include existing Markdown notes. Nothing is uploaded. Try with two public files.';
const alternates = localizedAlternates('mixedToMarkdown', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishMixedMarkdownPage() {
  return (
    <EnglishToolShell koHref={localePaths.mixedToMarkdown.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Up to 10 files · No account, installation, or upload</p>
        <h1>Turn mixed meeting files into Markdown</h1>
        <p className="guide-lead">Choose Hancom HWP/HWPX, text PDF, Word DOCX, Writer ODT, Calc ODS, PowerPoint PPTX, Excel XLSX, CSV, TSV, plain-text TXT, or HTML (.html/.htm) files together.
          Add existing Markdown notes, then download a ZIP or one combined file. Your source files stay in this browser.</p>
      </header>
      <LocalDocumentBatchConverter direction="mixed-markdown" locale="en" favorite={<ResultToolFavorite tool="mixedToMarkdown" locale="en" />} />
      <section className="guide-section mt-9">
        <p>Only Hancom files? <Link href={localePaths.hancomBatchToMarkdown.en} className="guide-editor-link">Batch convert HWP or HWPX to Markdown</Link>.</p>
        <h2>Check what was extracted before sharing</h2>
        <p>Results are text and supported tables, not a replica of the original layout. Partial results and failures are marked per file, and left out of the combined Markdown. The ZIP can contain partial results.</p>
        <ul className="list-disc space-y-2 pl-5">
          <li><strong>Hancom and Word:</strong> Text and supported tables. Complex layouts, images, and notes may be omitted.</li>
          <li><strong>LibreOffice Writer ODT:</strong> Body text, headings, single-level bulleted lists and simple tables. Review partial downloads if formatting or content could not be preserved.</li>
          <li><strong>LibreOffice Calc ODS:</strong> Up to 10 visible sheets and 1 MiB of Markdown per workbook. Each workbook produces one .md. Hidden sheets are excluded, formulas are not exported, and unsupported sheets are flagged.</li>
          <li><strong>PDF:</strong> Up to 200 pages per file. This tool does not run OCR; image-only pages require text recognition first.</li>
          <li><strong>PowerPoint:</strong> Up to 100 slides. Only visible slide text and supported tables; no speaker notes or text inside images.</li>
          <li><strong>Markdown:</strong> UTF-8 .md and .markdown, up to 1 MiB each. Individual results preserve the file bytes. In the combined file, notes are shown as literal text.</li>
          <li><strong>Plain text (.txt):</strong> UTF-8 or BOM-marked UTF-16, up to 256 KiB per file. Markdown punctuation and links stay as literal text rather than formatting.</li>
          <li><strong>HTML:</strong> UTF-8 or BOM-marked UTF-16, up to 256 KiB per .html or .htm file. Converts headings, text, lists and basic tables without fetching images or external pages.</li>
          <li><strong>CSV and TSV:</strong> UTF-8 or BOM-marked UTF-16, up to 256 KiB, 501 records and 50 columns per file. The first record supplies the headers; for a single-record file, headers are added so the record stays as data. Line breaks or tabs within cells are marked as partial extraction when flattened.</li>
          <li><strong>Excel:</strong> Up to 12 visible worksheets and 1 MiB of Markdown per workbook. Hidden sheets and blank sheets are skipped; a visible sheet with hidden rows or columns causes the file to fail. Formulas use stored values, not recalculation.</li>
        </ul>
        <p>If you send the output to another service, review the content first. MDView does not send it for you.</p>
      </section>
    </EnglishToolShell>
  );
}
