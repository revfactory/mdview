import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localizedAlternates, sitePaths } from '@/lib/locale-paths';
import { ISSUES_URL, SECURITY_REPORT_URL, siteInfo } from '@/lib/site-info';

const title = 'Contact MDView: Report a Problem or Suggest a Feature';
const description = 'How to report a conversion problem or suggest a feature, how to do it without exposing your document, and where to report a security issue privately.';
const alternates = localizedAlternates('contact', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishContactPage() {
  return (
    <EnglishToolShell koHref={sitePaths.contact.ko}>
      <div className="guide-prose">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">About this site</p>
          <h1>Contact</h1>
          <p className="guide-lead">If a conversion went wrong or a feature is missing, open an issue on GitHub. English is fine. You need a GitHub account to post.</p>
          <div className="guide-actions mt-6">
            <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer" className="guide-button">Open an issue on GitHub (new tab)</a>
          </div>
        </header>
        <section className="guide-section">
          <h2>Remove document contents first</h2>
          <p>GitHub issues are public. Do not post real documents, screenshots with personal information, or file names that contain people or company names. The safest attachment is a short made-up document that shows the same problem.</p>
        </section>
        <section className="guide-section">
          <h2>Details that help</h2>
          <ul className="guide-bullets">
            <li>The page where it happened, for example “Word to Hancom HWPX”</li>
            <li>Whether the address was mdview.kr or www.mdview.kr</li>
            <li>Your browser and device, for example Chrome on Windows or Safari on iPhone</li>
            <li>The file type, its approximate size and any message on the screen</li>
            <li>What you expected and what you got</li>
          </ul>
        </section>
        <section className="guide-section">
          <h2>If a saved document is missing</h2>
          <p>Do not clear your browser data. mdview.kr and www.mdview.kr have separate storage, so the list can look empty at the other address. Try both addresses in the browser and profile you used before. Documents exist only in your browser, so the operator cannot look them up.</p>
        </section>
        <section className="guide-section">
          <h2>Report security issues privately</h2>
          <p>Do not post vulnerabilities in a public issue. Use <a href={SECURITY_REPORT_URL} target="_blank" rel="noopener noreferrer" className="guide-editor-link">GitHub private reporting (new tab)</a>.</p>
        </section>
        <section className="guide-section">
          <h2>No GitHub account, or a private question</h2>
          <p>Email: <a href={`mailto:${siteInfo.contactEmail.en}`} className="guide-editor-link">{siteInfo.contactEmail.en}</a><br />Operator: {siteInfo.operator.en}</p>
          <p>Privacy requests go to the same address. The <Link href={sitePaths.privacy.en} className="guide-editor-link">privacy policy</Link> lists what is processed.</p>
        </section>
      </div>
    </EnglishToolShell>
  );
}
