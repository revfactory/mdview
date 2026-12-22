import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { JsonTableConverter } from '@/components/growth/json-table-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'JSON to Markdown Table Converter | MDView';
const description = 'Paste a JSON object, array or API response, or open .json, JSONL or NDJSON. Keep large numbers and leading zeros intact, then copy a GitHub Markdown table or download .md without uploads.';
const alternates = localizedAlternates('jsonToMarkdown', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishJsonToMarkdownPage() {
  return <EnglishToolShell koHref={localePaths.jsonToMarkdown.ko}>
    <header className="guide-hero guide-article-hero">
      <p className="guide-eyebrow">Runs in your browser · No uploads</p>
      <h1>Convert JSON to a Markdown table</h1>
      <p className="guide-lead">Paste a JSON object, array or API response or open a .json file. Copy the resulting GitHub-flavored Markdown table into your docs or download a .md file.</p>
    </header>
    <JsonTableConverter locale="en" />
    <section className="guide-section mt-9">
      <h2>What carries over?</h2>
      <p>Each object becomes a row. A single object does not need array brackets. Fields become columns in first-seen order. Missing fields stay blank; explicit nulls display as null. Numeric values keep their original spelling, and text such as 00123 keeps its leading zeros. Nested objects and arrays appear as compact JSON in a single cell.</p>
      <p>You can paste an entire API response. If an object wraps one or more record lists, choose Convert to Markdown table, then select the list you want. Duplicate field names are reported instead of silently overwritten.</p>
      <p>For JSON Lines exports, open a .jsonl or .ndjson file, or choose JSON Lines before pasting. Each nonblank line must contain one JSON object.</p>
      <p>For CSV or copied spreadsheet cells, use the <Link href={localePaths.csvToMarkdown.en} className="guide-editor-link">CSV to Markdown converter</Link>.</p>
    </section>
  </EnglishToolShell>;
}
