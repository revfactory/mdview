import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { MarkdownWordBatchConverter } from '@/components/growth/markdown-word-batch-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../guides/guides.css';

const title = '여러 마크다운 파일을 Word(.docx)로 일괄 변환 | MDView';
const description = 'Obsidian 노트 등 마크다운 파일을 한 번에 최대 10개까지 편집 가능한 Word 문서로 변환하세요. 파일마다 별도의 .docx 또는 ZIP으로 받고, 원본은 서버에 보내지 않습니다.';
const alternates = localizedAlternates('markdownBatchToWord', 'ko');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function MarkdownWordBatchPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#markdown-word-batch-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link className="guide-brand" href="/">MDView</Link>
          <Link className="guide-editor-link" href="/tools">전체 변환 도구</Link>
          <Link className="guide-editor-link" href={localePaths.markdownBatchToWord.en} hrefLang="en" lang="en">English</Link>
        </nav>
      </header>
      <main id="markdown-word-batch-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·업로드 없이 · 최대 10개</p>
          <h1>여러 마크다운 파일을 Word로 변환</h1>
          <p className="guide-lead">회의록이나 보고서 초안을 각각 편집 가능한 .docx로 바꿉니다. 성공한 파일을 하나씩 또는 ZIP으로 받으세요. 한 파일이 실패해도 다른 파일은 계속 변환합니다.</p>
        </header>
        <MarkdownWordBatchConverter locale="ko" />
        <section className="guide-section mt-9">
          <h2>여러 파일이 하나로 합쳐지나요?</h2>
          <p>아니요. 선택한 파일 하나당 Word 문서 하나를 만듭니다. 제목, 목록과 기본 표를 옮기며 옵션을 켜면 지원되는 HTTPS 링크를 클릭할 수 있고, 기본 설정에서는 링크의 표시 글자만 남습니다. 이미지와 HTML은 텍스트로 표시됩니다. 수식, 각주와 복잡한 레이아웃은 결과를 확인하세요.</p>
          <h2>Obsidian 노트도 가능한가요?</h2>
          <p>파일 탐색기나 Finder에서 보관함 폴더를 연 뒤, 공유할 노트의 .md 파일만 골라 위에서 변환하세요. 보관함 폴더나 ZIP 자체는 선택하지 않습니다. 노트 사이 링크, 첨부 파일, 플러그인 출력은 Word로 옮겨지지 않습니다. 필요한 그림이나 내부 링크는 Word에서 다시 추가하세요.</p>
          <p>한 파일을 바꾸거나 원문을 붙여넣으려면 <Link href={localePaths.markdownToWord.ko} className="guide-editor-link">마크다운 → Word 단일 변환</Link>을 이용하세요.</p>
        </section>
        <ToolNotes tool="markdown-batch-to-docx" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
