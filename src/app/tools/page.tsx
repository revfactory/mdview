import type { Metadata } from 'next';
import Link from 'next/link';
import { GUIDE_SITE_URL } from '@/lib/guides';
import { ToolFinder } from './tool-finder';
import '../guides/guides.css';

const title = '무료 문서 변환 도구: 한글·Word·PDF·마크다운 | MDView';
const description = '가지고 있는 문서 형식을 고르고 가능한 변환을 찾으세요. 한글 HWP·HWPX, Word, PDF, 마크다운과 엑셀을 설치나 업로드 없이 브라우저에서 변환합니다.';
const url = `${GUIDE_SITE_URL}/tools`;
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
          <Link className="guide-editor-link" href="/guides">전체 사용법 ↗</Link>
        </nav>
      </header>
      <main id="tools-main" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·업로드 없이 브라우저에서</p>
          <h1>문서 변환 도구</h1>
          <p className="guide-lead">가지고 있는 파일을 고르면 바꿀 수 있는 형식과 알맞은 도구를 보여 드립니다.</p>
        </header>
        <ToolFinder />
      </main>
    </div>
  );
}
