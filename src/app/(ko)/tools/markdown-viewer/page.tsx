import type { Metadata } from 'next';
import Link from 'next/link';
import { MarkdownPrintConverter } from '@/components/growth/markdown-print-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../guides/guides.css';
import '../markdown-to-pdf/print.css';

const title = '마크다운 뷰어: .md 파일 미리보기 | MDView';
const description = '마크다운 파일(.md)을 열거나 텍스트를 붙여넣어 제목, 표, 목록, 코드를 미리 보고 인쇄하거나 오프라인용 HTML·PDF로 저장하세요. 문서를 업로드하지 않습니다.';
const alternates = localizedAlternates('markdownViewer', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function MarkdownViewerPage() {
  return (
    <div className="guide-shell md-print-shell">
      <a className="guide-skip md-print-screen" href="#markdown-viewer-content">본문으로 이동</a>
      <header className="guide-header md-print-screen">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <a href={localePaths.markdownViewer.en} hrefLang="en" lang="en" className="guide-editor-link">English</a>
        </nav>
      </header>
      <main id="markdown-viewer-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero md-print-screen">
          <p className="guide-eyebrow">설치·가입·문서 업로드 없이</p>
          <h1>마크다운 파일 미리보기</h1>
          <p className="guide-lead">.md 파일을 열거나 마크다운을 붙여넣어 제목, 표, 목록과 코드를 확인하고 같은 화면에서 인쇄하거나 오프라인에서 열 수 있는 HTML로 저장하세요. 파일을 바꾸거나 편집기에 저장하지 않습니다.</p>
        </header>
        <div className="md-view-shell"><MarkdownPrintConverter mode="view" /></div>
        <section className="guide-section mt-9 md-print-screen">
          <h2>미리보기에서 볼 수 있는 내용</h2>
          <p>이미지는 대체 글자로 표시하고 링크와 HTML은 실행하지 않습니다. 수식과 각주는 조판하지 않습니다. 탭을 닫으면 입력과 미리보기가 사라집니다.</p>
          <p>내용을 수정하려면 <Link href="/?action=import-markdown" className="guide-editor-link">마크다운 편집기에서 파일 열기</Link>를 사용하세요. 편집기로 파일을 자동 전달하지 않습니다.</p>
        </section>
      </main>
    </div>
  );
}
