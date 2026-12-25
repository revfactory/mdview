import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { HwpWordConverter } from './converter';
import '../../guides/guides.css';

const title = '한글 HWP·HWPX를 Word로 변환 (.docx) | MDView';
const description = '한글 HWP·HWPX 파일의 본문과 기본 표를 편집 가능한 Word 문서로 받으세요. 설치나 가입 없이 브라우저에서 변환하며 파일을 서버로 보내지 않습니다.';
const alternates = localizedAlternates('hancomToWord', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function HwpWordPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#hwp-word-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link className="guide-brand" href="/">MDView</Link>
          <div className="flex flex-wrap gap-3">
            <Link className="guide-editor-link" href="/guides">전체 사용법 ↗</Link>
            <Link className="guide-editor-link" href={localePaths.hancomToWord.en} hrefLang="en" lang="en">English</Link>
          </div>
        </nav>
      </header>
      <main id="hwp-word-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치나 가입 없이 · 브라우저에서 변환</p>
          <h1>한글 HWP·HWPX를 Word로 변환</h1>
          <p className="guide-lead">한글 파일에서 읽어낸 본문과 표를 Word에서 편집할 수 있는 .docx로 받으세요.
            파일을 서버로 보내지 않으므로 원본은 사용 중인 기기에 그대로 남습니다.</p>
        </header>
        <p className="mb-4 text-sm">파일이 여러 개라면 <Link href="/tools/hwp-batch-to-docx" prefetch={false} className="guide-editor-link">한글 → Word 일괄 변환</Link>을 이용하세요.</p>
        <HwpWordConverter />
        <section className="guide-section mt-9">
          <h2>어디까지 변환되나요?</h2>
          <p>한글 5.0 계열 .hwp와 .hwpx의 본문과 표를 옮깁니다. 가로·세로 병합이 있는 표도 변환할 수 있습니다. 그림, 도형, 글꼴, 머리말과 원본 페이지 배치는 유지되지 않을 수 있습니다.
            중첩된 표나 변환하기 어려운 표는 Word로 바꾸지 않고 읽어낸 마크다운을 제공합니다. 원본과 결과를 꼭 비교해 주세요.</p>
          <p>Word 파일을 한글로 바꾸려면 <Link href="/tools/docx-to-hwpx" className="guide-editor-link">Word → 한글 HWPX 변환</Link>을 이용하세요.</p>
          <p>여러 파일을 한꺼번에 읽으려면 <Link href="/tools/hwp-batch" className="guide-editor-link">한글 일괄 마크다운 변환</Link>을 이용하세요.
            이미 마크다운이 있다면 <Link href="/tools/markdown-to-docx" className="guide-editor-link">마크다운 → Word</Link>로 바꿀 수 있습니다.</p>
        </section>
        <ToolNotes tool="hwp-to-docx" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
