import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { DocxImportConverter } from './converter';
import '../../guides/guides.css';

const title = 'Word 마크다운 변환 (.docx → .md) | MDView';
const description = 'Word .docx 문서의 제목, 본문, 굵게·기울임·취소선과 간단한 표를 마크다운(.md)으로 변환합니다. 가입이나 파일 업로드 없이 .md로 받거나 편집기에서 바로 열 수 있습니다.';
const alternates = localizedAlternates('wordToMarkdown', 'ko');
const url = alternates.canonical;
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function DocxImportPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#docx-import-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <div className="flex flex-wrap gap-2">
            <Link href="/guides" className="guide-editor-link">다른 변환 도구 ↗</Link>
            <Link href={localePaths.wordToMarkdown.en} hrefLang="en" lang="en" className="guide-editor-link">English</Link>
          </div>
        </nav>
      </header>
      <main id="docx-import-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·파일 업로드 없이 브라우저에서 변환</p>
          <h1>Word를 마크다운으로 변환</h1>
          <p className="guide-lead">회의록이나 보고서의 Word 파일(.docx)을 골라 .md로 받거나 편집을 이어가세요.
            변환만 할 때는 원본이나 결과를 문서 목록에 저장하지 않습니다.</p>
        </header>
        <DocxImportConverter />
        <section className="guide-section mt-9">
          <h2>어떤 서식이 옮겨지나요?</h2>
          <p>본문, 기본 제목, 직접 적용한 굵게·기울임·취소선과 병합이 없는 단순 표를 옮깁니다. 제목 행이 없는 표는 열 이름을 추가하고 원래 첫 행을 데이터로 보존합니다.
            단순한 텍스트 각주·미주는 본문에 번호를 붙이고 맨 아래에 모아 표시합니다. 원래 번호와 쪽 배치, 이미지, 목록 번호, 변경 내용 추적은 유지하지 않습니다. 연결된 주소나 외부 파일은 불러오지 않습니다.</p>
          <p>Word 양식의 일반 텍스트 입력란에 채운 값은 글자로 옮깁니다. 비어 있는 입력란의 안내 문구나 날짜 선택 등 다른 양식 기능은 옮기지 않습니다.</p>
          <p>파일이 여러 개라면 <Link href="/tools/docx-batch-to-markdown" prefetch={false} className="guide-editor-link">Word 일괄 마크다운 변환</Link>에서 ZIP으로 받을 수 있습니다.</p>
          <p>한글 파일이 필요하면 <Link href="/tools/docx-to-hwpx" className="guide-editor-link">Word → 한글 HWPX 변환</Link>을 이용하세요.</p>
          <p>반대로 Word 파일을 만들려면 <Link href="/tools/markdown-to-docx" className="guide-editor-link">마크다운 → Word 변환</Link>을 이용하세요.</p>
        </section>
        <ToolNotes tool="docx-to-markdown" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
