import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { localizedAlternates, sitePaths } from '@/lib/locale-paths';
import { siteInfo } from '@/lib/site-info';

const title = 'Privacy Policy | MDView';
const description = 'Where MDView keeps your documents, what Vercel, Google and jsDelivr receive when you visit, and how to change cookie and ad settings.';
const alternates = localizedAlternates('privacy', 'en');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

function External({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="guide-editor-link">{children} (new tab)</a>;
}

export default function EnglishPrivacyPage() {
  return (
    <EnglishToolShell koHref={sitePaths.privacy.ko}>
      <div className="guide-prose">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">About this site</p>
          <h1>Privacy policy</h1>
          <p className="guide-lead">What stays on your device and what is sent elsewhere when you use MDView (mdview.kr and www.mdview.kr).</p>
          <p className="guide-outcome">Effective date: {siteInfo.privacyEffectiveDate.en}</p>
        </header>
        <section className="guide-section">
          <h2>The short version</h2>
          <ul className="guide-bullets">
            <li>The contents of documents you open or convert are not sent to an MDView server. Conversions run in your browser.</li>
            <li>There are no accounts. MDView does not ask for your name, email address, password or payment details.</li>
            <li>Connection details such as your IP address and browser type do reach the outside services listed below, which deliver the pages, count visits and show ads.</li>
          </ul>
        </section>
        <section className="guide-section">
          <h2>1. Documents and settings stay in your browser</h2>
          <p>Documents and folders you create in the editor, and PDFs you open there, are stored in your browser (IndexedDB). Your theme, sidebar and view choices and favorite tools are kept in the same browser’s local storage. The operator cannot see this storage and cannot restore a deleted document.</p>
          <p>Results from the converter pages are added to that storage only when you press a button that saves them, such as opening the result in the editor.</p>
          <p>Documents remain until you delete them or clear the site’s data. mdview.kr and www.mdview.kr have separate storage, and nothing syncs to other devices or browsers.</p>
        </section>
        <section className="guide-section">
          <h2>2. What outside services receive</h2>
          <div className="guide-table-scroll" role="region" tabIndex={0} aria-label="Information received by each service">
            <table className="guide-table">
              <thead><tr><th scope="col">Service</th><th scope="col">Purpose</th><th scope="col">Information received</th></tr></thead>
              <tbody>
                <tr><th scope="row">Vercel</th><td>Hosting. Delivers pages and files.</td><td>IP address, requested page address, browser and device details</td></tr>
                <tr><th scope="row">Google Analytics</th><td>Counts visits and feature use.</td><td>Page address and title, referring page, screen size, language, browser and operating system, device type and model, types of actions such as scrolling or a completed conversion, and an approximate location derived from the IP address, which can be as specific as your city. It stores cookies (_ga and cookies starting with _ga_) to tell visits apart.</td></tr>
                <tr><th scope="row">Google AdSense</th><td>Shows ads on the Korean guide articles. No other page loads it.</td><td>IP address, page address, browser details, cookies and advertising identifiers. See “Advertising and cookies” below.</td></tr>
                <tr><th scope="row">jsDelivr</th><td>Delivers the Pretendard font on Korean pages.</td><td>IP address, browser details, and the site that requested the font. English pages do not load this font.</td></tr>
              </tbody>
            </table>
          </div>
          <p>The usage events MDView sends to Google Analytics do not include document text or file names. While you print or save a PDF from the editor, however, the browser tab title briefly changes to the document’s title. If a usage event is sent at that moment, the title may be recorded as the page title.</p>
          <p>If a document contains an image address on another website, the editor requests that image so it can show it. That website then receives your IP address and browser details.</p>
          <p>These services may process information outside your country. See the <External href="https://vercel.com/legal/privacy-notice">Vercel privacy notice</External>, <External href="https://policies.google.com/privacy?hl=en">Google privacy policy</External> and <External href="https://www.jsdelivr.com/terms/privacy-policy">jsDelivr privacy policy</External>.</p>
        </section>
        <section className="guide-section" id="ads">
          <h2>3. Advertising and cookies</h2>
          <p>The Korean guide articles load Google AdSense code. Opening one may send your IP address, the page address and browser details to Google even if no ad appears.</p>
          <ul className="guide-bullets">
            <li>Third-party vendors, including Google, use cookies to serve ads based on your prior visits to this website or other websites.</li>
            <li>Google’s use of advertising cookies enables it and its partners to serve ads based on your visits to this site and other sites on the internet.</li>
            <li>Cookies, web beacons, IP addresses and other identifiers may be used to show ads, measure them and prevent invalid clicks.</li>
            <li>The editor, the converter pages and the English pages do not contain ad code. Document contents are not used for advertising.</li>
          </ul>
          <p>Read <External href="https://policies.google.com/technologies/partner-sites?hl=en">how Google uses information from sites that use its services</External> and <External href="https://policies.google.com/technologies/ads?hl=en">how Google uses cookies in advertising</External>.</p>
        </section>
        <section className="guide-section">
          <h2>4. Choices you can make</h2>
          <ul className="guide-bullets">
            <li><strong>Turn off personalized ads</strong> in <External href="https://adssettings.google.com/?hl=en">Google Ads Settings</External>. You may still see ads. For other vendors, use <External href="https://optout.aboutads.info/">aboutads.info</External>.</li>
            <li><strong>Opt out of visit statistics</strong> with the <External href="https://tools.google.com/dlpage/gaoptout?hl=en">Google Analytics opt-out add-on</External>. Editing and conversion keep working.</li>
            <li><strong>Delete or block cookies</strong> in your browser settings. Clearing all site data also deletes documents saved in this browser, so download them first.</li>
            <li><strong>Delete a document</strong> from the editor’s document list to remove it from this browser’s storage.</li>
          </ul>
        </section>
        <section className="guide-section">
          <h2>5. How long information is kept</h2>
          <p>Documents and settings in your browser stay until you delete them. Google Analytics cookies last up to two years, depending on the browser. {siteInfo.analyticsRetention.en} Vercel and jsDelivr keep connection records under their own policies.</p>
        </section>
        <section className="guide-section">
          <h2>6. Contact and changes</h2>
          <p>Operator and privacy contact: {siteInfo.operator.en}<br />Privacy email: <a href={`mailto:${siteInfo.contactEmail.en}`} className="guide-editor-link">{siteInfo.contactEmail.en}</a></p>
          <p>Use this contact to ask about access, deletion or an objection to processing. MDView has no member records, so it may not be possible to find entries that belong to you. For everything else, see the <Link href={sitePaths.contact.en} className="guide-editor-link">contact page</Link>.</p>
          <p>If the services or the information they receive change, this page and its effective date will be updated.</p>
        </section>
      </div>
    </EnglishToolShell>
  );
}
