import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { PdfDocumentConverter } from '@/components/growth/pdf-document-converter';
import '../../guides/guides.css';

const title = 'PDF를 한글 HWPX로 변환 (.pdf → .hwpx) | MDView';
const description = '텍스트 PDF의 본문과 지원되는 표를 편집 가능한 한컴오피스 한글 파일로 받으세요. 필요한 페이지만 골라 설치, 가입, 파일 업로드 없이 변환합니다.';
const alternates = localizedAlternates('pdfToHancom', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function PdfHwpxPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#pdf-hwpx-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link className="guide-brand" href="/">MDView</Link>
          <Link className="guide-editor-link" href="/tools">다른 변환 도구 ↗</Link>
          <a className="guide-editor-link" href={localePaths.pdfToHancom.en} hrefLang="en">English</a>
        </nav>
      </header>
      <main id="pdf-hwpx-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·서버 업로드 없이 브라우저에서 변환</p>
          <h1>PDF를 편집 가능한 한글 HWPX로 변환</h1>
          <p className="guide-lead">글자를 선택할 수 있는 PDF에서 본문과 지원되는 표를 옮겨 .hwpx로 받습니다. 파일과 변환 결과는 서버로 보내거나 문서 목록에 저장하지 않습니다.</p>
        </header>
        <PdfDocumentConverter format="hwpx" />
        <p className="mt-4 text-sm">열기 암호를 알고 있고 텍스트 복사가 허용된 PDF도 변환할 수 있습니다. 다운로드에는 원본 암호가 적용되지 않습니다.</p>
        <p className="mt-4 text-sm">PDF가 여러 개라면 <Link href="/tools/pdf-batch-to-hwpx" prefetch={false}
          className="guide-editor-link">여러 PDF를 한글로 일괄 변환</Link>할 수 있습니다.</p>
        <section className="guide-section mt-9">
          <h2>한글 문서로 어디까지 옮길 수 있나요?</h2>
          <p>한컴오피스 한글에서 편집할 수 있는 .hwpx 파일을 만듭니다. 예전 .hwp 형식은 만들지 않습니다. 표 구조가 표시된 단순한 PDF 표는 편집 가능한 표로 옮기지만, 그림이나 원본 글꼴, 단 나누기와 페이지 배치는 유지하지 않습니다. 결과를 원본과 비교해 주세요.</p>
          <h2>글자를 선택할 수 없는 페이지가 있나요?</h2>
          <p>선택한 범위에 글자를 추출할 수 없는 페이지가 하나라도 있으면 한글 파일을 만들지 않습니다. 글자가 있는 페이지만 지정하거나 <Link href="/tools/scanned-pdf-to-markdown" className="guide-editor-link">스캔 PDF 글자 인식 (OCR)</Link>을 이용하세요.</p>
          <p>원본은 25 MB·2,000페이지 이하, 한 번에 변환하는 범위는 최대 200페이지입니다. 다른 파일이 필요하면 <Link href="/tools/pdf-to-docx" prefetch={false} className="guide-editor-link">PDF → Word</Link> 또는 <Link href="/tools/pdf-to-markdown" prefetch={false} className="guide-editor-link">PDF → 마크다운</Link>을 이용하세요.</p>
        </section>
        <ToolNotes tool="pdf-to-hwpx" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
