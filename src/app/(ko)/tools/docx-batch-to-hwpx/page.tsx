import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { LocalDocumentBatchConverter } from '@/components/growth/local-document-batch';
import '../../guides/guides.css';

const title = '여러 Word DOCX를 한글 HWPX로 일괄 변환 | MDView';
const description = 'Word .docx를 최대 10개까지 편집 가능한 한글 .hwpx로 변환해 ZIP으로 받으세요. 파일을 업로드하지 않고 브라우저에서 처리합니다.';
const alternates = localizedAlternates('wordBatchToHancom', 'ko');
const url = alternates.canonical;
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function WordHwpxBatchPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#word-hwpx-batch-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link className="guide-brand" href="/">MDView</Link>
          <Link className="guide-editor-link" href="/tools">전체 변환 도구</Link>
          <a href={localePaths.wordBatchToHancom.en} hrefLang="en" lang="en" className="guide-editor-link">English</a>
        </nav>
      </header>
      <main id="word-hwpx-batch-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·업로드 없이 · 한 번에 최대 10개</p>
          <h1>여러 Word 파일을 한글 HWPX로 일괄 변환</h1>
          <p className="guide-lead">Word .docx 여러 개의 본문과 표를 편집 가능한 한글 .hwpx로 받고, 변환된 파일만 ZIP으로 모으세요.
          한 파일이 실패해도 나머지 파일은 계속 변환합니다.</p>
        </header>
        <LocalDocumentBatchConverter direction="word-hwpx" />
        <section className="guide-section mt-9">
          <h2>어디까지 변환되나요?</h2>
          <p>본문, 기본 제목과 표를 옮기며 일반적인 가로·세로 셀 병합을 유지합니다. 글꼴, 쪽 배치, 머리말과 목록 번호는 원본과 다를 수 있습니다.</p>
          <p>중첩 표, 그림, 변경 추적 등 지원하지 않는 내용이나 본문 한도가 있는 문서는 HWPX 대신 읽어낸 마크다운을 받을 수 있습니다.
          원본을 보관하고 제출 전에 결과와 비교해 주세요. 예전 .doc 또는 .hwp 형식은 이 도구에서 지원하지 않습니다.</p>
          <p>파일 한 개는 <Link href="/tools/docx-to-hwpx" prefetch={false} className="guide-editor-link">Word → HWPX 단일 변환</Link>에서,
          반대 방향은 <Link href="/tools/hwp-batch-to-docx" prefetch={false} className="guide-editor-link">한글 → Word 일괄 변환</Link>에서 처리할 수 있습니다.</p>
        </section>
        <ToolNotes tool="docx-batch-to-hwpx" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
