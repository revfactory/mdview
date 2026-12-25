import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { LocalDocumentBatchConverter } from '@/components/growth/local-document-batch';
import '../../guides/guides.css';

const title = '여러 PDF를 Word(.docx)로 일괄 변환 | MDView';
const description = '글자가 선택되는 PDF를 최대 10개까지 편집 가능한 Word(.docx)로 변환하고 ZIP으로 받으세요. 설치나 파일 업로드 없이 브라우저에서 처리합니다.';
const alternates = localizedAlternates('pdfBatchToWord', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function PdfWordBatchPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#pdf-word-batch-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link className="guide-brand" href="/">MDView</Link>
          <Link className="guide-editor-link" href="/tools">전체 변환 도구</Link>
          <Link className="guide-editor-link" href={localePaths.pdfBatchToWord.en} hrefLang="en" lang="en">English</Link>
        </nav>
      </header>
      <main id="pdf-word-batch-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·업로드 없이 · 한 번에 최대 10개</p>
          <h1>여러 PDF를 편집 가능한 Word(.docx)로 변환</h1>
          <p className="guide-lead">글자를 선택할 수 있는 PDF 여러 개의 본문과 지원되는 표를 Word 파일로 바꾸고 ZIP으로 받으세요.
            한 파일이 실패해도 다른 파일은 계속 변환합니다.</p>
        </header>
        <LocalDocumentBatchConverter direction="pdf-word" />
        <section className="guide-section mt-9">
          <h2>어떤 PDF를 변환할 수 있나요?</h2>
          <p>파일당 전체 200페이지까지 변환합니다. 스캔 페이지나 읽을 글자가 없는 페이지가 섞여 있으면 해당 파일은 Word로 만들지 않습니다.
            일부 글자만 가져올 수 있으면 별도의 마크다운(.md)으로 제공합니다.</p>
          <p>원본 글꼴·그림·쪽 배치를 그대로 복원하지는 않습니다. Word 파일은 글자와 지원되는 표를 다시 편집하는 데 적합합니다. 잠긴 파일이나 손상된 파일의 경우 원본을 먼저 확인해 주세요.</p>
          <p>필요한 페이지만 고르려면 <Link href="/tools/pdf-to-docx" prefetch={false} className="guide-editor-link">PDF → Word 단일 변환</Link>,
            이미지에서 글자를 읽으려면 <Link href="/tools/scanned-pdf-to-markdown" prefetch={false} className="guide-editor-link">스캔 PDF 글자 인식</Link>을 이용하세요.</p>
        </section>
        <ToolNotes tool="pdf-batch-to-docx" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
