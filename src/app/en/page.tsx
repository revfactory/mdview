import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'MDView English | Private Markdown conversion';
const description = 'Turn Markdown into an editable Word document right in your browser. No sign-up, installation, or file uploads. Try a sample or convert your own file.';
const alternates = { canonical: localizedAlternates('home', 'en').canonical };

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'en_US', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishHome() {
  return (
    <EnglishToolShell koHref={localePaths.home.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">MDView in English</p>
        <h1>Convert Markdown without uploading your files</h1>
        <p className="guide-lead">Turn notes, README drafts, or AI-generated Markdown into an editable Word document. No account or installation required.</p>
        <Link href={localePaths.markdownToWord.en} className="guide-button guide-button-primary w-fit">Open Markdown to Word converter</Link>
      </header>
      <section className="guide-section mt-9" aria-label="Available tools">
        <h2>Available in English</h2>
        <p>Paste Markdown or open a .md file, then download a Word document. You can test the converter with sample meeting notes before using your own file.</p>
        <p>The main editor and other converters are currently in Korean.</p>
      </section>
    </EnglishToolShell>
  );
}
