import type { Metadata } from 'next';
import Link from 'next/link';
import { GUIDE_SITE_URL } from '@/lib/guides';
import { PdfDirectConverter } from './converter';
import '../../guides/guides.css';

const title = 'PDF 마크다운 변환 (.pdf → .md) | MDView';
const description = 'PDF를 선택하면 브라우저에서 바로 마크다운(.md)으로 변환합니다. 파일을 서버에 올리거나 편집기에 저장하지 않고 결과를 내려받으세요.';
const url = `${GUIDE_SITE_URL}/tools/pdf-to-markdown`;
export const metadata: Metadata = {
  title, description, alternates: { canonical: url },
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function PdfDirectPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#pdf-direct-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <Link href="/guides/pdf-to-markdown" className="guide-editor-link">편집 방법 보기 ↗</Link>
        </nav>
      </header>
      <main id="pdf-direct-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·서버 업로드 없이 브라우저에서 변환</p>
          <h1>PDF를 마크다운으로 바로 변환</h1>
          <p className="guide-lead">파일을 고르면 변환을 시작합니다. 보고서나 문서의 텍스트를 복사하거나 .md로 받으세요.
            원본과 결과는 MDView 문서 목록에 추가하지 않습니다.</p>
        </header>
        <PdfDirectConverter />
        <section className="guide-section mt-9">
          <h2>무엇을 옮길 수 있나요?</h2>
          <p>PDF에 들어 있는 텍스트를 추출하고 제목과 목록을 추정합니다. 셀 구조가 표시된 단순한 표는 마크다운 표로 옮길 수 있습니다.
            그림과 복잡한 레이아웃은 유지하지 않으며, 스캔 이미지의 글자를 인식하는 OCR은 지원하지 않습니다.</p>
          <p>PDF를 보면서 내용을 편집하거나 더 큰 파일을 열려면 <Link href="/guides/pdf-to-markdown" className="guide-editor-link">MDView 편집 안내</Link>를 이용하세요.</p>
        </section>
      </main>
    </div>
  );
}
