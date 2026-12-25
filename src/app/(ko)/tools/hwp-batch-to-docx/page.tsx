import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { HwpWordBatchConverter } from './converter';
import '../../guides/guides.css';

const title = '한글 HWP·HWPX 여러 파일을 Word로 일괄 변환 | MDView';
const description = 'HWP·HWPX를 최대 10개까지 편집 가능한 Word .docx로 변환하고 ZIP으로 받으세요. 가입과 설치, 문서 업로드 없이 브라우저에서 처리합니다.';
const alternates = localizedAlternates('hancomBatchToWord', 'ko');
const url = alternates.canonical;

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function HwpWordBatchPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#hwp-word-batch-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link className="guide-brand" href="/">MDView</Link>
          <div className="flex flex-wrap gap-2"><Link className="guide-editor-link" href="/tools">전체 변환 도구</Link>
            <Link className="guide-editor-link" href={localePaths.hancomBatchToWord.en} hrefLang="en" lang="en">English</Link></div>
        </nav>
      </header>
      <main id="hwp-word-batch-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·업로드 없이 · 한 번에 최대 10개</p>
          <h1>한글 HWP·HWPX를 Word로 일괄 변환</h1>
          <p className="guide-lead">여러 한글 문서의 본문과 표를 편집 가능한 .docx로 변환해 ZIP으로 받으세요.
            HWP와 HWPX를 함께 선택할 수 있고, 한 파일이 실패해도 나머지 변환은 계속됩니다.</p>
        </header>
        <HwpWordBatchConverter />
        <section className="guide-section mt-9">
          <h2>변환 전에 알아두세요</h2>
          <p>한글 5.0 계열 .hwp와 .hwpx의 본문과 일반 표, 가로·세로 병합 표를 옮깁니다. 그림, 도형, 글꼴과 원본 페이지 배치는 유지되지 않을 수 있습니다.</p>
          <p>중첩된 표처럼 Word로 옮길 수 없는 경우에는 읽어낸 본문을 복구용 .md로 따로 제공합니다. 각 문서의 결과를 원본과 비교해 주세요.</p>
          <p>파일 하나만 바꾸려면 <Link href="/tools/hwp-to-docx" prefetch={false} className="guide-editor-link">한글 → Word 단일 변환</Link>을,
            본문만 필요하면 <Link href="/tools/hwp-batch" prefetch={false} className="guide-editor-link">한글 일괄 마크다운 변환</Link>을 이용하세요.</p>
        </section>
        <ToolNotes tool="hwp-batch-to-docx" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
