import Link from 'next/link';
import { localePaths } from '@/lib/locale-paths';

export function EnglishToolShell({ koHref, children }: { koHref: string; children: React.ReactNode }) {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#main-content">Skip to content</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="Main navigation">
          <Link href={localePaths.home.en} className="guide-brand">MDView</Link>
          <a href={koHref} className="guide-editor-link" hrefLang="ko" lang="ko">한국어</a>
        </nav>
      </header>
      <main id="main-content" className="guide-container guide-main">{children}</main>
    </div>
  );
}
