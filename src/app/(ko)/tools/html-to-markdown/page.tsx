import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { HtmlSourceConverter } from '@/components/growth/html-source-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../guides/guides.css';

const title = 'HTML 소스를 마크다운으로 변환 | MDView';
const description = 'HTML 파일을 선택하거나 코드를 붙여넣어 제목, 목록, 기본 표를 마크다운으로 변환하세요. 브라우저에서 바로 복사하거나 .md로 받습니다. 업로드 없이 이용할 수 있습니다.';
const alternates = localizedAlternates('htmlToMarkdown', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function KoreanHtmlToMarkdownPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#html-main">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link href="/tools" className="guide-editor-link">변환 도구</Link>
            <a href={localePaths.htmlToMarkdown.en} hrefLang="en" lang="en" className="guide-editor-link">English</a>
          </div>
        </nav>
      </header>
      <main id="html-main" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">브라우저에서 변환 · 파일 업로드 없음</p>
          <h1>HTML → 마크다운 변환</h1>
          <p className="guide-lead">HTML 파일을 선택하거나 블로그·문서의 HTML 코드를 붙여넣어 Markdown으로 복사하거나 .md 파일로 받으세요. 웹 주소를 가져오는 기능은 아닙니다.</p>
        </header>
        <HtmlSourceConverter locale="ko" />
        <section className="guide-section mt-9">
          <h2>어떤 내용이 남나요?</h2>
          <p>제목, 목록, 인용, 코드와 단순 표를 옮깁니다. 링크는 표시 글자만 남기며 이미지, 폼, 스크립트, 스타일은 옮기지 않습니다. 이미지를 불러오거나 HTML을 화면에 실행하지 않습니다.</p>
          <p>결과의 모양을 확인하려면 <Link href={localePaths.markdownViewer.ko} className="guide-editor-link">마크다운 뷰어</Link>에 복사해 붙여넣으세요. 이 페이지의 결과는 자동으로 넘어가지 않습니다.</p>
        </section>
        <ToolNotes tool="html-to-markdown" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
