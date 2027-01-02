import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { OdtImportConverter } from '@/components/growth/odt-import-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'ODT to Markdown Converter (LibreOffice .odt to .md) | MDView';
const description = 'Convert a LibreOffice Writer or OpenOffice .odt document to Markdown. Preview, copy, or download body text, headings and simple tables without uploading a file.';
const alternates = localizedAlternates('odtToMarkdown', 'en');
export const metadata: Metadata = { title, description, alternates, openGraph: {
  title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'],
}, twitter: { card: 'summary', title, description, images: ['/logo.png'] } };

export default function EnglishOdtToMarkdown() {
  return <EnglishToolShell koHref={localePaths.odtToMarkdown.ko}>
    <header className="guide-hero guide-article-hero">
      <p className="guide-eyebrow">Runs in your browser · No uploads</p>
      <h1>Convert LibreOffice ODT to Markdown</h1>
      <p className="guide-lead">Choose an OpenDocument Text file from LibreOffice or OpenOffice Writer. Preview, download, or open the result in the Korean Markdown editor without exporting to Word first.</p>
    </header>
    <OdtImportConverter locale="en" />
    <section className="guide-section mt-9">
      <h2>What carries over?</h2>
      <p>Body text, simple headings, single-level bullets and single-level decimal lists with a set starting number, and basic unmerged tables. Continued numbering and nested lists become plain text. Heading numbering, images, footnotes, conditional content and page layout are not preserved. Compare complex tables and forms with the original. No linked files or external addresses are fetched.</p>
      <p>Files with passwords or tracked changes are not supported. Finalize any changes in a copy in Writer before converting.</p>
      <p>Have a .docx instead? Use <Link href={localePaths.wordToMarkdown.en} className="guide-editor-link">Word to Markdown</Link>.</p>
    </section>
  </EnglishToolShell>;
}
