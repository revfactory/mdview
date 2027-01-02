import Link from 'next/link';
import { SiteFooter } from './site-footer';

/** Korean chrome for the about, contact and privacy pages. English pages use EnglishToolShell. */
export function KoreanSitePageShell({ enHref, children }: { enHref: string; children: React.ReactNode }) {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#site-page-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link href="/tools" className="guide-editor-link">변환 도구</Link>
            <Link href="/guides" className="guide-editor-link">사용 가이드</Link>
            <a href={enHref} hrefLang="en" lang="en" className="guide-editor-link">English</a>
          </div>
        </nav>
      </header>
      <main id="site-page-content" className="guide-container guide-main guide-prose">{children}</main>
      <SiteFooter locale="ko" />
    </div>
  );
}
