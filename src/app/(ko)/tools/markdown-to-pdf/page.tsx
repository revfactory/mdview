import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { MarkdownPrintConverter } from '@/components/growth/markdown-print-converter';
import '../../guides/guides.css';
import './print.css';

const title = '마크다운 PDF 변환 (.md → PDF) | MDView';
const description = '마크다운을 붙여넣거나 .md 파일을 선택해 PDF로 저장하세요. 제목, 목록, 표와 코드를 미리 보고 브라우저 인쇄 창에서 저장합니다. 설치, 가입, 문서 업로드 없이 이용할 수 있습니다.';
const alternates = localizedAlternates('markdownToPdf', 'ko');
const url = alternates.canonical;
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function MarkdownPdfPage() {
  return (
    <div className="guide-shell md-print-shell">
      <a className="guide-skip md-print-screen" href="#markdown-pdf-content">본문으로 이동</a>
      <header className="guide-header md-print-screen">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <div className="flex flex-wrap gap-3">
            <Link href="/guides/markdown-to-pdf" className="guide-editor-link">PDF 저장 방법 ↗</Link>
            <a href={localePaths.markdownToPdf.en} hrefLang="en" lang="en" className="guide-editor-link">English</a>
          </div>
        </nav>
      </header>
      <main id="markdown-pdf-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero md-print-screen">
          <p className="guide-eyebrow">설치·가입·문서 업로드 없이</p>
          <h1>마크다운을 PDF로 저장</h1>
          <p className="guide-lead">마크다운 파일이나 AI 답변을 불러와 제목, 목록, 표와 코드가 들어간 인쇄용 문서를 만드세요.
            편집기에 저장하지 않고 바로 미리 볼 수 있습니다.</p>
        </header>
        <MarkdownPrintConverter />
        <section className="guide-section mt-9 md-print-screen">
          <h2>인쇄 창에서 PDF로 저장하세요</h2>
          <p>미리보기 아래 내용이 인쇄됩니다. 페이지 나눔, 방향과 여백은 브라우저의 인쇄 창에서 확인하세요.
            브라우저나 기기에서 PDF 저장 메뉴가 보이지 않으면 데스크톱 브라우저를 이용해 주세요.</p>
          <p>외부 이미지의 원본을 가져오지 않습니다. 이미지 대체 글자와 링크 제목은 보이지만 클릭할 수 없고,
            수식·각주·복잡한 HTML은 조판하지 않습니다.</p>
          <p>편집 가능한 파일이 필요하면 <Link href="/tools/markdown-to-docx" className="guide-editor-link">Word 변환</Link>,
            PDF에서 글자를 가져오려면 <Link href="/tools/pdf-to-markdown" className="guide-editor-link">PDF → 마크다운 변환</Link>을 이용하세요.</p>
        </section>
        <ToolNotes tool="markdown-to-pdf" className="md-print-screen" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
