import { HancomMarkdownBatchExample } from '@/components/growth/hancom-markdown-batch-example';
import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { HwpBatchConverter } from './converter';
import '../../guides/guides.css';

const title = '한글 HWP·HWPX 여러 파일을 마크다운으로 일괄 변환 | MDView';
const description = '설치나 회원가입 없이 브라우저에서 한글 HWP·HWPX 파일을 최대 10개까지 변환하고 .md 파일을 하나씩, ZIP으로, 또는 출처가 나뉜 본문 묶음으로 받으세요.';
const alternates = localizedAlternates('hancomBatchToMarkdown', 'ko');
const url = alternates.canonical;
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function HwpBatchPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#batch-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <Link href="/guides/hwp-to-markdown" className="guide-editor-link">한 파일만 편집하기 ↗</Link>
          <a href={localePaths.hancomBatchToMarkdown.en} hrefLang="en" lang="en" className="guide-editor-link">English</a>
        </nav>
      </header>
      <main id="batch-content" className="guide-container guide-main">
        <section className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치 없는 한글 문서 일괄 변환</p>
          <h1>HWP·HWPX 여러 파일을 마크다운으로 변환</h1>
          <p className="guide-lead">한글 문서를 여러 개 고르면 성공한 결과를 .md 파일로 하나씩 받거나 ZIP으로 한꺼번에 받을 수 있습니다. 파일은 내 브라우저에서 처리하며, MDView 문서 목록에 자동으로 추가하지 않습니다.</p>
          <a href="#hancom-batch-example" className="guide-editor-link">파일 없이 예제 먼저 체험하기</a>
        </section>
        <p className="guide-section">PDF·Word·PowerPoint가 섞여 있나요? <Link href="/tools/mixed-batch-to-markdown" prefetch={false} className="guide-editor-link">다른 형식과 함께 변환</Link></p>
        <HwpBatchConverter />
        <HancomMarkdownBatchExample />
        <section className="guide-section mt-9">
          <h2>변환 후 확인할 점</h2>
          <p>경고 없이 변환된 1 MiB 이하의 결과는 ‘편집용 사본 저장’을 눌러 이 브라우저의 문서 목록에 추가할 수 있습니다. 원본 파일과 다운로드는 그대로입니다.</p>
          <p>본문과 표를 옮기는 용도입니다. 속도와 메모리 사용량을 위해 그림은 제외하며, 복잡한 표와 원본 페이지 배치는 달라질 수 있습니다. 검토 전에는 원본을 지우지 마세요.</p>
          <p>여러 문서의 내용을 함께 읽거나 비교할 때는 본문 묶음 .md를 받으세요. 변환된 파일이 2개 이상이면 각 본문을 텍스트 블록으로 나누고 원본 파일명을 표시합니다. 다른 서비스에 넣기 전에는 문서와 파일명에 민감한 정보가 없는지 확인하세요.</p>
          <h3>옵시디언에서 문서마다 개별 노트로 열기</h3>
          <p>결과 ZIP을 풀고 개별 .md 파일을 옵시디언 보관함 안의 새 폴더로 옮기세요. ZIP을 받을 수 없다면 .md 파일을 하나씩 받으면 됩니다. 문서마다 노트 하나를 만들려면 본문 묶음 대신 개별 파일을 사용하세요.</p>
          <p>MDView는 보관함에 접근하지 않습니다. 옮기는 방법은 <a href="https://obsidian.md/help/import/markdown" className="guide-editor-link">옵시디언 공식 가이드(영문)</a>에서 확인할 수 있습니다.</p>
          <p>구형 HWPML은 파일명이 .hwp여도 이 도구에서 변환할 수 없습니다. 한/글에서 열리면 ‘다른 이름으로 저장’에서 HWPX 형식을 선택하세요. 확장자만 바꿔서는 변환되지 않습니다.</p>
          <p>일부 파일이 실패해도 성공한 파일은 받을 수 있습니다. 암호가 있거나 큰 문서, 그림을 함께 확인하려는 문서는 <Link href="/guides/hwp-to-markdown" className="guide-editor-link">개별 변환 안내</Link>를 참고하세요.</p>
          <p>반대로 변환하려면 <Link href="/tools/markdown-to-hwpx-batch" className="guide-editor-link">마크다운 → 한글 HWPX 일괄 변환</Link>을 이용하세요.</p>
        </section>
        <p className="guide-section">한글 파일 한 개를 Word로 바꾸려면 <Link href="/tools/hwp-to-docx" className="guide-editor-link">한글 → Word 변환</Link>을 이용하세요.</p>
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
