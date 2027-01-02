import Link from 'next/link';
import { localePaths } from '@/lib/locale-paths';
import { SiteFooter } from './site-footer';

export function EnglishToolShell({ koHref, children, print = false }: { koHref: string; children: React.ReactNode; print?: boolean }) {
  return (
    <div className={print ? "guide-shell md-print-shell" : "guide-shell"}>
      <a className={print ? "guide-skip md-print-screen" : "guide-skip"} href="#main-content">Skip to content</a>
      <header className={print ? "guide-header md-print-screen" : "guide-header"}>
        <nav className="guide-container guide-navigation" aria-label="Main navigation">
          <Link href={localePaths.home.en} className="guide-brand">MDView</Link>
          <a href={koHref} className="guide-editor-link" hrefLang="ko">Korean <span lang="ko">(한국어)</span></a>
        </nav>
      </header>
      <main id="main-content" className="guide-container guide-main">{children}</main>
      <SiteFooter locale="en" />
    </div>
  );
}
