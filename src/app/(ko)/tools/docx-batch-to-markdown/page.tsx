import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { LocalDocumentBatchConverter } from '@/components/growth/local-document-batch';
import '../../guides/guides.css';

const title = '여러 Word(.docx)를 마크다운(.md)으로 일괄 변환 | MDView';
const description = 'Word 문서(.docx) 최대 10개에서 본문과 단순 표를 읽어 각각 .md 또는 ZIP으로 받으세요. 설치·가입·업로드 없이 브라우저에서 변환합니다.';
const alternates = localizedAlternates('wordBatchToMarkdown', 'ko');
const url = alternates.canonical;
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function DocxMarkdownBatchPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#docx-markdown-batch-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link className="guide-brand" href="/">MDView</Link>
          <Link className="guide-editor-link" href="/tools">전체 변환 도구</Link>
          <a className="guide-editor-link" href={localePaths.wordBatchToMarkdown.en} hrefLang="en" lang="en">English</a>
        </nav>
      </header>
      <main id="docx-markdown-batch-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·업로드 없이 · 한 번에 최대 10개</p>
          <h1>여러 Word 문서를 마크다운으로 한 번에 변환</h1>
          <p className="guide-lead">회의록이나 보고서 등 Word 파일(.docx) 여러 개에서 본문, 제목과 단순 표를 읽어 파일별 .md로 저장합니다.
            ZIP이나 개별 파일로 받거나, 누락이 감지되지 않은 결과를 마크다운 묶음으로 복사할 수 있습니다.</p>
        </header>
        <p className="guide-section">한글·PDF·PowerPoint가 섞여 있나요? <Link href="/tools/mixed-batch-to-markdown" prefetch={false} className="guide-editor-link">다른 형식과 함께 변환</Link></p>
        <LocalDocumentBatchConverter direction="docx-markdown" />
        <section className="guide-section mt-9">
          <h2>변환 파일에서 확인할 내용</h2>
          <p>본문의 기본 제목과 직접 적용한 굵게·기울임을 옮깁니다. 병합된 표는 구조 대신 읽어낸 텍스트를 남깁니다.
            표 구조나 이미지·각주·변경 내용 등 본문 요소를 옮기지 못한 결과에는 ‘일부 추출’과 -partial 파일명을 표시합니다.</p>
          <p>머리글·바닥글, 원래 쪽 배치와 서식은 유지하지 않습니다. 파일 내용을 서버로 보내거나 편집기 문서 목록에 저장하지 않습니다.
            .doc 파일은 Word에서 .docx로 저장한 뒤 변환하세요. 손상된 파일이 있어도 나머지는 계속 처리합니다.</p>
          <p>문서 한 개를 변환해 바로 편집하려면 <Link href="/tools/docx-to-markdown" prefetch={false} className="guide-editor-link">단일 Word 마크다운 변환</Link>,
            정상 변환 결과는 위에서 문서 목록에 바로 추가할 수 있습니다. ZIP을 풀어 여러 결과를 편집하려면 <Link href="/guides/markdown-batch-import" prefetch={false} className="guide-editor-link">마크다운 여러 파일 가져오기</Link>를 이용하세요.
            편집기의 파일 크기 및 합계 제한은 변환 도구와 다릅니다.</p>
        </section>
        <ToolNotes tool="docx-batch-to-markdown" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
