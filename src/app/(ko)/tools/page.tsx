import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { GUIDE_SITE_URL } from '@/lib/guides';
import { toolCatalogPaths } from '@/lib/locale-paths';
import { ToolFinder } from './tool-finder';
import '../guides/guides.css';

const title = '무료 문서 변환 도구: 한글·Word·PDF·마크다운 | MDView';
const description = '가지고 있는 문서 형식을 고르고 가능한 변환을 찾으세요. 한글 HWP·HWPX, Word, PDF, 마크다운과 엑셀을 설치나 업로드 없이 브라우저에서 변환합니다.';
const url = GUIDE_SITE_URL + toolCatalogPaths.ko;
export const metadata: Metadata = {
  title, description, alternates: { canonical: url },
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function ToolsPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#tools-main">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link className="guide-brand" href="/">MDView</Link>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <Link className="guide-editor-link" href="/guides">전체 사용법 ↗</Link>
            <a className="guide-editor-link" href={toolCatalogPaths.en} hrefLang="en" lang="en">English</a>
          </div>
        </nav>
      </header>
      <main id="tools-main" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·업로드 없이 브라우저에서</p>
          <h1>문서 변환 도구</h1>
          <p className="guide-lead">하려는 작업을 검색하거나, 가지고 있는 파일과 받고 싶은 형식을 골라 보세요.</p>
          <Link href="/tools/hwp-to-pdf#hancom-print-file" prefetch={false} className="guide-button guide-button-secondary">한글 파일 바로 읽기</Link>
        </header>
        <ToolFinder />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
