import Link from 'next/link';
import { sitePaths, type ToolLocale } from '@/lib/locale-paths';

const labels = {
  ko: { nav: '사이트 정보', about: '소개', privacy: '개인정보처리방침', contact: '문의' },
  en: { nav: 'About this site', about: 'About', privacy: 'Privacy policy', contact: 'Contact' },
} as const;

/** newTab keeps the editor and its open document in place. */
export function SiteInfoLinks({ locale, className, linkClassName, newTab = false }: {
  locale: ToolLocale; className?: string; linkClassName?: string; newTab?: boolean;
}) {
  const text = labels[locale];
  return (
    <nav aria-label={text.nav} className={className}>
      {(['about', 'privacy', 'contact'] as const).map((page) => (
        <Link key={page} href={sitePaths[page][locale]} prefetch={false} className={linkClassName}
          {...(newTab ? { target: '_blank', rel: 'noopener noreferrer', 'aria-label': `${text[page]} (새 탭)` } : {})}>
          {text[page]}
        </Link>
      ))}
    </nav>
  );
}

export function SiteFooter({ locale }: { locale: ToolLocale }) {
  return (
    <footer className="guide-container guide-footer">
      <p>{locale === 'ko' ? 'MDView · 브라우저에서 처리하는 문서 도구' : 'MDView · Document tools that run in your browser'}</p>
      <SiteInfoLinks locale={locale} className="guide-footer-links" />
    </footer>
  );
}
