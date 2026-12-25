import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { PdfDocumentConverter } from '@/components/growth/pdf-document-converter';
import '../../guides/guides.css';

const title = 'PDF를 Word로 변환 (.pdf → .docx) | MDView';
const description = '텍스트 PDF의 본문과 지원되는 표를 편집 가능한 Word 파일로 받으세요. 필요한 페이지만 고르고, 설치·가입·서버 업로드 없이 브라우저에서 변환합니다.';
const alternates = localizedAlternates('pdfToWord', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function PdfWordPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#pdf-word-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link className="guide-brand" href="/">MDView</Link>
          <Link className="guide-editor-link" href="/tools">다른 변환 도구 ↗</Link>
          <a href={localePaths.pdfToWord.en} hrefLang="en" lang="en" className="guide-editor-link">English</a>
        </nav>
      </header>
      <main id="pdf-word-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·서버 업로드 없이 브라우저에서 변환</p>
          <h1>PDF를 편집 가능한 Word로 변환</h1>
          <p className="guide-lead">글자를 선택할 수 있는 PDF에서 본문과 지원되는 표를 옮겨 .docx로 받습니다. 파일과 변환 결과는 서버로 보내거나 문서 목록에 저장하지 않습니다.</p>
        </header>
        <PdfDocumentConverter format="docx" />
        <p className="mt-4 text-sm">열기 암호를 알고 있고 텍스트 복사가 허용된 PDF도 변환할 수 있습니다. 다운로드에는 원본 암호가 적용되지 않습니다.</p>
        <p className="mt-4 text-sm">PDF가 여러 개라면 <Link href="/tools/pdf-batch-to-docx" prefetch={false}
          className="guide-editor-link">PDF → Word 일괄 변환</Link>에서 Word 파일을 ZIP으로 받으세요.</p>
        <section className="guide-section mt-9">
          <p>한컴오피스에서 편집하려면 <Link href="/tools/pdf-to-hwpx" prefetch={false} className="guide-editor-link">PDF → 한글 HWPX</Link>를 이용하세요.</p>
          <h2>어디까지 옮길 수 있나요?</h2>
          <p>제목과 목록은 추정해서 옮기며, 표 구조가 표시된 단순한 PDF 표는 편집 가능한 Word 표로 바꿉니다. 원본과 같은 글꼴, 그림, 단 나누기 및 페이지 배치를 유지하지 않습니다. 결과를 원본과 비교해 주세요.</p>
          <h2>문서에 빈 페이지나 스캔 이미지가 있다면?</h2>
          <p>선택한 범위에 글자를 추출할 수 없는 페이지가 있으면 Word 파일을 만들지 않습니다. 글자가 있는 페이지만 선택하거나, 이미지에서 글자를 찾으려면 <Link href="/tools/scanned-pdf-to-markdown" className="guide-editor-link">스캔 PDF 글자 인식 (OCR)</Link>을 이용하세요.</p>
          <p>원본은 25 MB·2,000페이지 이하, 한 번에 변환하는 범위는 최대 200페이지입니다. 마크다운으로 받거나 브라우저에서 편집하려면 <Link href="/tools/pdf-to-markdown" className="guide-editor-link">PDF → 마크다운</Link>을 이용하세요.</p>
        </section>
        <ToolNotes tool="pdf-to-docx" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
