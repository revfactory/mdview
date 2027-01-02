import type { Metadata } from 'next';
import { ResultToolFavorite } from '@/components/growth/result-tool-favorite';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { GUIDE_SITE_URL } from '@/lib/guides';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { DocxConverter } from '@/components/growth/docx-converter';
import '../../guides/guides.css';

const title = '마크다운 Word 변환 (.md → .docx) | MDView';
const description = 'AI 답변이나 마크다운 파일을 편집 가능한 Word 문서(.docx)로 바꾸세요. 제목, 목록과 표를 옮길 수 있으며 설치, 가입, 파일 업로드가 필요 없습니다.';
const url = `${GUIDE_SITE_URL}/tools/markdown-to-docx`;
export const metadata: Metadata = {
  title, description, alternates: localizedAlternates('markdownToWord', 'ko'),
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function DocxPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#docx-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link href="/guides" className="guide-editor-link">전체 사용법 ↗</Link>
            <a href={localePaths.markdownToWord.en} hrefLang="en" lang="en" className="guide-editor-link">English</a>
          </div>
        </nav>
      </header>
      <main id="docx-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치나 가입 없이 · 브라우저에서 변환</p>
          <h1>마크다운을 Word로 변환</h1>
          <p className="guide-lead">ChatGPT 답변, 회의록, 보고서 초안을 붙여넣거나 .md 파일을 여세요.
            Word에서 제목, 표와 본문을 계속 편집할 수 있는 .docx 파일로 받습니다. 원문은 서버로 보내지 않습니다.</p>
        </header>
        <DocxConverter locale="ko" favorite={<ResultToolFavorite tool="markdownToWord" locale="ko" />} />
        <section className="guide-section mt-9">
          <h2>어떤 서식이 유지되나요?</h2>
          <p>제목, 굵게·기울임, 번호·글머리 목록, 기본 표, 인용, 코드 블록을 옮깁니다. HTTPS 링크는 옵션을 켜면 클릭할 수 있게 옮깁니다. 그 외 링크와 이미지는 글자로 표시하고 HTML은 실행하지 않습니다.
            수식이나 복잡한 레이아웃은 변환 결과를 직접 확인해 주세요.</p>
          <p>본문에서 한 번 인용한 한 줄짜리 각주는 Word 각주로 바뀝니다. 각주 안의 URL은 글자로 남으며, 여러 줄이거나 인용이 반복된 각주는 본문에서 텍스트로 확인할 수 있습니다.</p>
          <p>한글 파일이 있다면, 마크다운을 거치지 않고 <Link href="/tools/hwp-to-docx" className="guide-editor-link">HWP·HWPX → Word 변환</Link>을 이용할 수 있습니다.</p>
          <p>Obsidian 노트도 .md 파일로 열 수 있습니다. 파일 탐색기나 Finder에서 보관함 폴더를 찾아 노트 파일만 선택하세요. 보관함 내부 링크와 첨부 파일은 연결되지 않습니다.</p>
          <p>파일이 여러 개라면 <Link href={localePaths.markdownBatchToWord.ko} className="guide-editor-link">마크다운 → Word 일괄 변환</Link>을 이용하세요.</p>
          <p>반대로 Word 문서를 .md로 바꾸려면 <Link href="/tools/docx-to-markdown" className="guide-editor-link">Word → 마크다운 변환</Link>을 이용하세요.</p>
          <p>한컴오피스용 .hwpx가 필요하면 <Link href="/guides/markdown-to-hwpx" className="guide-editor-link">마크다운 → 한글 변환</Link>을 이용하세요.</p>
        </section>
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
