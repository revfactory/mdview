import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { MarkdownTextBatchConverter } from '@/components/growth/markdown-text-batch-converter';
import { MarkdownTextConverter } from '@/components/growth/markdown-text-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../guides/guides.css';

const title = '마크다운을 일반 텍스트로 변환 (.md → .txt) | MDView';
const description = '마크다운을 붙여넣거나 .md 파일을 열어 일반 텍스트로 복사하고 .txt로 받으세요. 제목, 목록, 표의 내용을 유지하며 파일을 업로드하지 않습니다. 여러 파일은 TXT ZIP으로 한 번에 받을 수 있습니다.';
const alternates = localizedAlternates('markdownToText', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function MarkdownTextPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#plain-text-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link href="/tools" className="guide-editor-link">변환 도구</Link>
            <a href={localePaths.markdownToText.en} hrefLang="en" lang="en" className="guide-editor-link">English</a>
          </div>
        </nav>
      </header>
      <main id="plain-text-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·업로드 없이 브라우저에서 변환</p>
          <h1>마크다운을 일반 텍스트로 변환</h1>
          <p className="guide-lead">AI 답변이나 마크다운 파일에서 제목·강조 같은 서식 표시를 걷어내고, 메일이나 메모에 붙여넣기 좋은 글을 만드세요. 복사하거나 <code>.txt</code>로 받을 수 있습니다.</p>
        </header>
        <p className="mb-4"><a className="guide-editor-link" href="#markdown-text-batch">여러 파일을 TXT로 일괄 변환</a></p>
        <MarkdownTextConverter locale="ko" />
        <MarkdownTextBatchConverter locale="ko" />
        <section className="guide-section mt-9">
          <h2>어떤 내용이 남나요?</h2>
          <p>제목과 본문, 목록의 순서, 코드 내용은 남습니다. 표의 각 열은 탭으로 나뉩니다. 기본값은 링크의 표시 글자만 남기며, 옵션을 켜면 웹 주소도 옮깁니다. 이미지는 대체 텍스트만 남깁니다. 원문에 직접 쓴 HTML은 실행하지 않고 글자로 표시합니다.</p>
          <p>서식을 유지하고 싶다면 <Link href={localePaths.markdownViewer.ko} className="guide-editor-link">마크다운 뷰어</Link>를 이용하세요.</p>
          <p>표의 셀을 직접 편집하려면 <Link href={localePaths.markdownBatchToHancom.ko + '#paste-markdown'} prefetch={false} className="guide-editor-link">한글 HWPX로 변환</Link>하세요. 이 페이지의 입력은 옮겨지지 않습니다.</p>
        </section>
        <ToolNotes tool="markdown-to-text" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
