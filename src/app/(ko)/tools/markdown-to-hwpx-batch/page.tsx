import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { ResultToolFavorite } from '@/components/growth/result-tool-favorite';
import { HwpxPasteConverter } from '@/components/growth/hwpx-paste-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { HwpxBatchConverter } from './converter';
import '../../guides/guides.css';

const title = '마크다운 여러 파일을 한글 HWPX로 일괄 변환 | MDView';
const description = '마크다운을 붙여넣거나 파일을 최대 10개 선택해 브라우저에서 한글 HWPX로 바꾸고 하나씩 또는 ZIP으로 받으세요.';
const alternates = localizedAlternates('markdownBatchToHancom', 'ko');
const url = alternates.canonical;
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function HwpxBatchPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#batch-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <Link href="/guides/markdown-to-hwpx" className="guide-editor-link">개별 변환 안내 ↗</Link>
          <a className="guide-editor-link" href={localePaths.markdownBatchToHancom.en} hrefLang="en" lang="en">English</a>
        </nav>
      </header>
      <main id="batch-content" className="guide-container guide-main">
        <section className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치나 가입 없이 문서 일괄 변환</p>
          <h1>마크다운 여러 파일을 한글 HWPX로 변환</h1>
          <p className="guide-lead">회의록이나 AI 답변을 .md로 저장해 여러 개 고르세요. 변환에 성공한 .hwpx 문서를 하나씩 받거나 ZIP으로 한꺼번에 받을 수 있습니다. 파일을 서버에 올리거나 MDView 문서 목록에 추가하지 않습니다.</p>
          <a href="#paste-markdown" className="guide-button guide-button-secondary">마크다운 붙여넣기</a>
        </section>
        <HwpxBatchConverter locale="ko" />
        <HwpxPasteConverter locale="ko" favorite={<ResultToolFavorite tool="markdownBatchToHancom" locale="ko" />} />
        <section className="guide-section mt-9">
          <h2>변환 후 확인할 점</h2>
          <p>제목, 본문, 목록, 기본 표를 A4 문서로 옮기는 용도입니다. 외부 주소나 상대 경로의 그림은 가져오지 않습니다. 복잡한 서식은 결과를 열어 확인하세요.</p>
          <p>문서 서식을 직접 조정하려면 <Link href="/guides/markdown-to-hwpx" className="guide-editor-link">개별 변환 안내</Link>를 이용하세요. 반대로 변환하려면 <Link href="/tools/hwp-batch" className="guide-editor-link">한글 → 마크다운 일괄 변환</Link>을 이용하세요.</p>
        </section>
        <ToolNotes tool="markdown-to-hwpx-batch" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
