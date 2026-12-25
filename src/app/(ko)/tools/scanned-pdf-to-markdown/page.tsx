import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { ScanConverter } from './converter';
import '../../guides/guides.css';

const title = '스캔 PDF OCR → 한글 HWPX·Word·마크다운 | MDView';
const description = '스캔 PDF에서 한글·영어를 인식해 TXT·마크다운이나 편집 가능한 한글 HWPX·Word로 받으세요. 선택 가능한 글자와 스캔 이미지가 섞여 있어도 페이지 전체를 인식할 수 있습니다. 가입이나 문서 업로드 없이 브라우저에서 처리합니다.';
const alternates = localizedAlternates('scannedPdfToMarkdown', 'ko');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function ScannedPdfPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#scan-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <Link href="/tools/pdf-to-markdown" className="guide-editor-link">일반 PDF 변환</Link>
          <a href={localePaths.scannedPdfToMarkdown.en} hrefLang="en" lang="en" className="guide-editor-link">English</a>
        </nav>
      </header>
      <main id="scan-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">한글·영어 OCR · 문서를 서버에 올리지 않음</p>
          <h1>스캔 PDF에서 글자 인식하기</h1>
          <p className="guide-lead">이미지로 저장된 PDF에서 글자를 읽어 마크다운으로 복사하거나 .md 파일로 받습니다. 인식 상태를 확인한 내 파일은 편집 가능한 한글(.hwpx)이나 Word(.docx)로도 받을 수 있습니다. 원본 25 MB·2,000페이지 이하, 한 번에 1~5페이지를 처리하고 버튼으로 다음 범위를 이어서 인식할 수 있습니다.</p>
          <p>처음 이미지 페이지를 처리할 때 인식 도구와 언어 파일을 사이트에서 내려받으므로 시간이 걸릴 수 있습니다. 원본 PDF와 변환 결과는 서버에 보내거나 문서 목록에 저장하지 않습니다.</p>
        </header>
        <ScanConverter />
        <section className="guide-section">
          <h2>정확도와 지원 범위</h2>
          <p>원본이 사진이나 스크린샷이라면 <Link href="/tools/image-to-text" className="guide-editor-link">이미지 글자 추출</Link>에서 PDF로 바꾸지 않고 바로 인식할 수 있습니다.</p>
          <p>흐린 인쇄, 필기, 표나 여러 단은 빠지거나 순서가 달라질 수 있습니다. 숫자와 중요한 문구는 원본과 비교하세요. 결과는 페이지별 일반 텍스트로 저장되며 원래 서식은 복원하지 않습니다.</p>
          <p>확인이 필요한 페이지만 다시 인식할 수 있습니다. 기본은 선택 가능한 PDF 글자를 우선 읽습니다. 페이지 번호나 머리말만 복사되고 본문이 이미지라면 ‘텍스트가 있어도 페이지 전체 OCR’을 켜세요. 선택한 페이지를 이미지로 다시 읽으며, 기존 텍스트와 OCR 결과를 합쳐 중복시키지 않습니다.</p>
        </section>
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
