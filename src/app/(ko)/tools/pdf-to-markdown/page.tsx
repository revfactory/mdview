import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { PdfRangeExample } from '@/components/growth/pdf-range-example';
import { PdfDirectConverter } from '@/components/growth/pdf-direct-converter';
import '../../guides/guides.css';

const title = 'PDF 마크다운 변환 (.pdf → .md) | MDView';
const description = 'PDF를 선택하면 브라우저에서 바로 마크다운(.md)으로 변환합니다. 전체 또는 필요한 페이지만 골라 서버 업로드 없이 .md로 받거나 편집기에서 바로 열 수 있습니다.';
const alternates = localizedAlternates('pdfToMarkdown', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function PdfDirectPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#pdf-direct-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <div className="flex flex-wrap items-center gap-3">
            <Link href="/guides/pdf-to-markdown" className="guide-editor-link">편집 방법 보기 ↗</Link>
            <Link href={localePaths.pdfToMarkdown.en} lang="en" hrefLang="en" className="guide-editor-link">English</Link>
          </div>
        </nav>
      </header>
      <main id="pdf-direct-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·서버 업로드 없이 브라우저에서 변환</p>
          <h1>PDF를 마크다운으로 바로 변환</h1>
          <p className="guide-lead">파일을 고르면 전체 변환을 시작합니다. 필요한 부분만 옮기려면 페이지 범위를 지정한 뒤 .md로 받거나 편집을 이어가세요. 변환만 할 때는 원본이나 결과를 문서 목록에 추가하지 않습니다.</p>
        </header>
        <PdfDirectConverter />
        <PdfRangeExample locale="ko" />
        <div className="guide-note grid gap-2 text-sm">
          <p>글자를 선택할 수 없는 이미지 PDF는 <Link href="/tools/scanned-pdf-to-markdown" className="guide-editor-link">스캔 PDF 글자 인식 (OCR)</Link>을 이용하세요.</p>
          <p>Word 파일이 필요하면 <Link href="/tools/pdf-to-docx" prefetch={false} className="guide-editor-link">텍스트 PDF → Word</Link>, 한컴오피스에서 편집하려면 <Link href="/tools/pdf-to-hwpx" prefetch={false} className="guide-editor-link">텍스트 PDF → 한글 HWPX</Link>를 이용하세요.</p>
          <p><Link href="/tools/pdf-batch-to-markdown" className="guide-editor-link">PDF 여러 개를 마크다운 ZIP으로 받기 ↗</Link></p>
        </div>
        <section className="guide-section mt-9">
          <h2>PDF에서 필요한 페이지만 변환하려면?</h2>
          <p>‘페이지 범위 지정’을 켜면 원본 순서 기준으로 5–12페이지처럼 필요한 부분만 변환할 수 있습니다. 원본은 25 MB·2,000페이지 이하, 한 번에 변환하는 범위는 200페이지 이하입니다.</p>
          <p>‘원본 PDF 페이지 번호를 제목으로 넣기’를 켜면 추출된 본문 앞에 ‘PDF 5페이지’처럼 파일 순서 기준 번호가 표시됩니다.</p>
          <h2>무엇을 옮길 수 있나요?</h2>
          <p>PDF에 들어 있는 텍스트를 추출하고 제목과 목록을 추정합니다. 셀 구조가 표시된 단순한 표는 마크다운 표로 옮길 수 있습니다.
            그림과 복잡한 레이아웃은 유지하지 않습니다.</p>
          <p>PDF를 보면서 내용을 편집하거나 더 큰 파일을 열려면 <Link href="/guides/pdf-to-markdown" className="guide-editor-link">MDView 편집 안내</Link>를 이용하세요.</p>
        </section>
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
