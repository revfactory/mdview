import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { MarkdownPptxConverter } from '@/components/growth/markdown-pptx-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Markdown to PowerPoint Converter (.md to .pptx) | MDView';
const description = 'Paste a Markdown outline or open a .md file and download an editable PowerPoint. Headings become slides. Runs in your browser, with no upload.';
const alternates = localizedAlternates('markdownToPptx', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/logo.png'] },
  twitter: { card: 'summary', title, description, images: ['/logo.png'] },
};

export default function EnglishMarkdownPptx() {
  return (
    <EnglishToolShell koHref={localePaths.markdownToPptx.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">Runs in your browser · No file uploads</p>
        <h1>Convert Markdown to PowerPoint</h1>
        <p className="guide-lead">Paste an AI response or a presentation outline. Download a 16:9 <code>.pptx</code> with text you can edit in PowerPoint. The source stays in your browser.</p>
      </header>
      <MarkdownPptxConverter locale="en" />
      <section className="guide-section mt-9">
        <h2>How are slides split?</h2>
        <p>Top-level <code>#</code> or <code>##</code> headings start a new slide. Smaller headings and lists remain in the body. If the outline already has slide breaks, choose the separator mode and put <code>---</code> on its own line with a blank line on both sides. Long sections continue onto the next slide in either mode. Supports UTF-8 Markdown and UTF-16 Markdown with a byte-order mark (BOM). The source file and the decoded text as UTF-8 must each fit within 96 KiB, with up to 64 output slides.</p>
        <pre className="my-4 overflow-auto rounded-lg bg-[var(--color-bg-secondary)] p-3"><code>{'# The problem\n\n- First-time visitors miss the main task.\n\n## The proposal\n\n- Name the task directly on the first button.'}</code></pre>
        <p>Starting from a Marp draft? Open its Markdown file and choose the Marp draft settings when the leading YAML is detected. This keeps the slide separators, but does not import Marp themes or layouts.</p>
        <p>This makes a simple slide draft. Tables, code and HTML stay as text. Images and link destinations aren’t embedded. Original styling, inline emphasis and speaker notes aren’t recreated.</p>
        <p>Already have a slide deck? <Link href={localePaths.pptxToMarkdown.en} className="guide-editor-link">Convert PowerPoint to Markdown</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
