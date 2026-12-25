import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { ImageTextConverter } from './converter';
import '../../guides/guides.css';

const title = '이미지 글자 추출 · 한글 OCR (PNG, JPG, WebP) | MDView';
const description = 'PNG·JPG·정지 WebP 사진과 스크린샷 속 한글과 영어를 복사하거나 TXT·마크다운 파일로 받으세요. 가입이나 이미지 업로드 없이 브라우저에서 처리합니다.';
const alternates = localizedAlternates('imageToText', 'ko');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function ImageTextPage() {
  return <div className="guide-shell">
    <a className="guide-skip" href="#image-content">본문으로 이동</a>
    <header className="guide-header">
      <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
        <Link href="/" className="guide-brand">MDView</Link>
        <div className="flex flex-wrap items-center gap-3">
          <Link href={localePaths.imageToText.en} hrefLang="en" lang="en" className="guide-editor-link">English</Link>
          <Link href="/guides" className="guide-editor-link">변환 도구</Link>
        </div>
      </nav>
    </header>
    <main id="image-content" className="guide-container guide-main">
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">한글·영어 OCR · 이미지 업로드 없음</p>
        <h1>이미지에서 글자 추출하기</h1>
        <p className="guide-lead">사진을 선택하거나 스크린샷을 붙여넣어 글자를 인식하세요. 필요한 부분을 바로 수정하고 복사하거나 일반 텍스트(.txt) 또는 마크다운(.md)으로 받으세요. 인식 신뢰도가 충분하면 편집 가능한 Word 파일로도 받을 수 있습니다.</p>
        <p>PNG·JPG·정지 WebP, 12 MB 이하, 최대 1,600만 화소(가로·세로 각각 8,192픽셀)를 지원합니다. 첫 변환 때 인식 도구를 내려받지만 이미지와 글자를 서버에 보내지 않습니다. 편집기에서 열기를 누를 때만 인식한 글자를 이 브라우저의 문서로 저장합니다.</p>
      </header>
      <ImageTextConverter />
      <section className="guide-section">
        <h2>정확도가 아쉬울 때</h2>
        <p>글자가 있는 부분만 잘라 수평으로 맞춰 보세요. 손글씨, 흐린 사진, 여러 단과 표는 누락되거나 순서가 바뀔 수 있습니다. 중요한 숫자는 원본과 비교하세요.</p>
        <p>움직이는 WebP는 글자가 있는 장면을 정지 이미지로 저장한 뒤 인식해 보세요.</p>
        <p>원본이 PDF라면 <Link href="/tools/scanned-pdf-to-markdown" className="guide-editor-link">스캔 PDF 글자 인식</Link>을 쓰세요.</p>
      </section>
      <ToolNotes tool="image-to-text" />
    </main>
    <SiteFooter locale="ko" />
  </div>;
}
