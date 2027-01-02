import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { WordHwpxConverter } from './converter';
import '../../guides/guides.css';

const title = '워드 DOCX를 한글 HWPX로 변환 | MDView';
const description = 'Word .docx의 본문과 기본 표를 편집 가능한 한글 .hwpx로 받으세요. 가입이나 설치 없이, 파일을 올리지 않고 브라우저에서 변환합니다.';
const alternates = localizedAlternates('wordToHancom', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function WordHwpxPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#word-hwpx-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link className="guide-brand" href="/">MDView</Link>
          <div className="flex flex-wrap gap-3">
            <Link className="guide-editor-link" href="/guides">전체 사용법 ↗</Link>
            <Link className="guide-editor-link" href={localePaths.wordToHancom.en} hrefLang="en" lang="en">English</Link>
          </div>
        </nav>
      </header>
      <main id="word-hwpx-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·파일 업로드 없이 브라우저에서 변환</p>
          <h1>Word를 한글 HWPX로 변환</h1>
          <p className="guide-lead">워드 파일(.docx)의 본문과 기본 표를 한글에서 편집 가능한 .hwpx로 받으세요. 원본과 변환된 파일은 서버에 보내지 않습니다.</p>
        </header>
        <p className="mb-4 text-sm">파일이 여러 개라면 <Link href="/tools/docx-batch-to-hwpx" prefetch={false} className="guide-editor-link">Word → 한글 일괄 변환</Link>을 이용하세요.</p>
        <WordHwpxConverter />
        <section className="guide-section mt-9">
          <h2>어디까지 변환되나요?</h2>
          <p>본문, 기본 제목과 표를 옮깁니다. 일반적인 가로·세로 셀 병합도 유지합니다. 글꼴, 페이지 배치, 머리말, 링크 주소와 목록 번호는 원본과 다를 수 있습니다. 결과를 제출하기 전에 원본과 비교해 주세요.</p>
          <p>중첩 표, 한 행 전체가 다른 행의 셀로 덮인 표, 그림 또는 변경 내용 추적 등 옮기지 못하는 요소를 발견하면 HWPX 대신 읽어낸 마크다운을 제공합니다. 이 도구는 .hwpx를 만들며, 예전 .hwp로 저장하지는 않습니다.</p>
          <p>반대 방향은 <Link href="/tools/hwp-to-docx" className="guide-editor-link">한글 → Word</Link>, 텍스트만 필요하면 <Link href="/tools/docx-to-markdown" className="guide-editor-link">Word → 마크다운</Link>을 이용하세요.</p>
        </section>
        <ToolNotes tool="docx-to-hwpx" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
