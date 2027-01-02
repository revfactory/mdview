import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localizedAlternates, sitePaths } from '@/lib/locale-paths';
import { REPOSITORY_URL, siteInfo } from '@/lib/site-info';

const title = 'About MDView: Document Tools That Run in Your Browser';
const description = 'What MDView does, how it converts Hancom, Word, PDF and Markdown files without uploading them, what conversions leave out, and who runs it.';
const alternates = localizedAlternates('about', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishAboutPage() {
  return (
    <EnglishToolShell koHref={sitePaths.about.ko}>
      <div className="guide-prose">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">About this site</p>
          <h1>About MDView</h1>
          <p className="guide-lead">MDView opens and converts Hancom (HWP and HWPX), Word, PDF, Excel, PowerPoint and Markdown files in your browser. There is nothing to install, no account and no charge.</p>
        </header>
        <section className="guide-section">
          <h2>What you can do here</h2>
          <ul className="guide-bullets">
            <li><strong><Link href="/en" className="guide-editor-link">Converters in English</Link></strong>: change one file or a batch and download the result without saving it in an editor.</li>
            <li><strong>Markdown editor</strong>: write text, tables and lists without memorizing syntax. The <Link href="/" hrefLang="ko" prefetch={false} className="guide-editor-link">editor</Link> and the usage guides are in Korean.</li>
          </ul>
        </section>
        <section className="guide-section">
          <h2>Why files are not uploaded</h2>
          <p>Meeting notes and reports often contain things that should not leave a computer. MDView sends the conversion program to your browser along with the page, and the file is read only there. Text recognition for images works the same way: the recognizer is downloaded and runs on your device.</p>
          <p>Saving also happens in the browser, so download your documents before switching devices or clearing browser data. The <Link href={sitePaths.privacy.en} className="guide-editor-link">privacy policy</Link> lists the connection details that outside services do receive.</p>
        </section>
        <section className="guide-section">
          <h2>What it is good at, and what it is not</h2>
          <p>MDView suits work where you carry text, headings, lists and basic tables into another format and keep editing. It does not reproduce fonts, page breaks, shapes or signature boxes. Save official forms from the original program.</p>
          <p>It reads both HWP and HWPX but writes only HWPX. Each tool leaves out different things, and each page lists them. After converting, compare the numbers in tables and the last paragraph with the original.</p>
        </section>
        <section className="guide-section">
          <h2>How it is built and run</h2>
          <p>The source code is public under the Apache-2.0 license in the <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer" className="guide-editor-link">GitHub repository (new tab)</a>, so anyone can check how files are handled. Changes are recorded by version in the <a href={`${REPOSITORY_URL}/blob/main/CHANGELOG.md`} target="_blank" rel="noopener noreferrer" className="guide-editor-link">changelog (new tab)</a>.</p>
          <p>Ads appear only on the Korean guide articles. The editor and the converters contain no ad code.</p>
          <p>MDView is not an official tool of Hancom, Microsoft or Google.</p>
          <p>Operator: {siteInfo.operator.en}<br />Questions: <Link href={sitePaths.contact.en} className="guide-editor-link">how to get in touch</Link></p>
        </section>
      </div>
    </EnglishToolShell>
  );
}
