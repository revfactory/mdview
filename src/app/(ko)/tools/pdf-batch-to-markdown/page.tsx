import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { LocalDocumentBatchConverter } from '@/components/growth/local-document-batch';
import '../../guides/guides.css';

const title = '여러 PDF를 마크다운(.md)으로 일괄 변환 | MDView';
const description = '글자를 선택할 수 있는 PDF를 최대 10개 골라 각각 .md로 변환하고 ZIP으로 받으세요. 브라우저에서 처리하며 PDF 파일을 서버에 올리지 않습니다.';
const alternates = localizedAlternates('pdfBatchToMarkdown', 'ko');
const url = alternates.canonical;
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function PdfMarkdownBatchPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#pdf-markdown-batch-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link className="guide-brand" href="/">MDView</Link>
          <Link className="guide-editor-link" href="/tools">전체 변환 도구</Link>
          <a className="guide-editor-link" href={localePaths.pdfBatchToMarkdown.en} hrefLang="en" lang="en">English</a>
        </nav>
      </header>
      <main id="pdf-markdown-batch-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·업로드 없이 · 한 번에 최대 10개</p>
          <h1>여러 PDF를 마크다운으로 한 번에 변환</h1>
          <p className="guide-lead">글자가 선택되는 PDF 여러 개에서 본문과 지원되는 표를 읽어 파일별 .md로 저장합니다.
            결과를 ZIP 하나로 받거나 필요한 파일만 내려받을 수 있습니다.</p>
        </header>
        <p className="guide-section">한글·Word·PowerPoint가 섞여 있나요? <Link href="/tools/mixed-batch-to-markdown" prefetch={false} className="guide-editor-link">다른 형식과 함께 변환</Link></p>
        <LocalDocumentBatchConverter direction="pdf-markdown" />
        <section className="guide-section mt-9">
          <h2>일부 페이지만 읽힌 파일은 어떻게 되나요?</h2>
          <p>이미지나 빈 페이지에서 글자를 읽지 못했다면 결과를 ‘일부 추출’로 표시하고 파일명에 -partial을 붙입니다.
            글자를 전혀 읽지 못한 파일은 결과에 넣지 않으며, 다른 파일은 계속 처리합니다. 그림과 원본 쪽 배치는 보존하지 않습니다.</p>
          <p>파일당 전체 200페이지까지 변환합니다. 범위를 골라야 하는 PDF는 <Link href="/tools/pdf-to-markdown" prefetch={false} className="guide-editor-link">단일 PDF 마크다운 변환</Link>,
            이미지로 된 PDF는 <Link href="/tools/scanned-pdf-to-markdown" prefetch={false} className="guide-editor-link">스캔 PDF 글자 인식</Link>으로 처리하세요.</p>
          <p>정상 변환 결과는 위에서 문서 목록에 바로 추가할 수 있습니다. ZIP을 풀어 여러 파일을 편집하려면 <Link href="/guides/markdown-batch-import" prefetch={false} className="guide-editor-link">마크다운 여러 파일 가져오기</Link>를 이용하세요.
            편집기의 파일 크기 및 합계 제한은 변환 도구와 다릅니다.</p>
        </section>
        <ToolNotes tool="pdf-batch-to-markdown" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
