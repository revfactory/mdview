import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { OdtImportConverter } from '@/components/growth/odt-import-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../guides/guides.css';

const title = 'LibreOffice ODT 마크다운 변환 (.odt → .md) | MDView';
const description = 'LibreOffice Writer와 OpenOffice의 .odt 문서에서 제목, 본문, 간단한 표를 마크다운으로 변환합니다. 설치, 가입, 파일 업로드 없이 복사하거나 .md로 받으세요.';
const alternates = localizedAlternates('odtToMarkdown', 'ko');
export const metadata: Metadata = { title, description, alternates, openGraph: {
  title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'ko_KR', images: ['/banner.png'],
}, twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] } };

export default function KoreanOdtToMarkdown() {
  return <div className="guide-shell">
    <a className="guide-skip" href="#main-content">본문으로 이동</a>
    <header className="guide-header">
      <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
        <Link href="/" className="guide-brand">MDView</Link>
        <Link href="/tools" className="guide-editor-link">전체 도구</Link>
        <a href={localePaths.odtToMarkdown.en} className="guide-editor-link" hrefLang="en" lang="en">English</a>
      </nav>
    </header>
    <main id="main-content" className="guide-container guide-main">
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">설치·가입·파일 업로드 없이</p>
        <h1>LibreOffice ODT를 마크다운으로 변환</h1>
        <p className="guide-lead">Writer에서 만든 OpenDocument 문서(.odt)를 선택해 제목, 본문과 간단한 표를 확인하고 .md로 받거나 편집기로 바로 여세요. Word로 먼저 변환할 필요가 없습니다.</p>
      </header>
      <OdtImportConverter locale="ko" />
      <section className="guide-section mt-9">
        <h2>어떤 내용이 변환되나요?</h2>
        <p>본문, 기본 제목, 한 단계 글머리 기호 목록과 시작 번호를 지정한 한 단계 숫자 목록, 병합 없는 간단한 표를 옮깁니다. 이어지는 번호나 여러 단계의 목록은 일반 텍스트로 옮기며, 제목의 자동 번호, 이미지, 각주, 조건부 문구, 쪽 서식은 유지하지 않습니다. 복잡한 표와 양식은 원본과 비교하세요. 파일을 서버에 보내거나 외부 주소를 불러오지 않습니다.</p>
        <p>암호나 변경 내용 추적이 있는 파일은 지원하지 않습니다. Writer에서 원본을 복사한 뒤 필요한 내용을 확정한 복사본을 변환하세요.</p>
        <p>Word 파일은 <Link className="guide-editor-link" href={localePaths.wordToMarkdown.ko}>Word → 마크다운 변환기</Link>에서 열 수 있습니다.</p>
      </section>
      <ToolNotes tool="odt-to-markdown" />
    </main>
    <SiteFooter locale="ko" />
  </div>;
}
