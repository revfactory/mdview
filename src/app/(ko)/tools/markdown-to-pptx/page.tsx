import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { MarkdownPptxConverter } from '@/components/growth/markdown-pptx-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../guides/guides.css';

const title = '마크다운을 파워포인트 PPTX로 변환 | MDView';
const description = '마크다운 발표 초안을 붙여넣거나 .md 파일을 열어 편집 가능한 PowerPoint로 받으세요. 제목마다 슬라이드를 나누고 파일은 서버로 보내지 않습니다.';
const alternates = localizedAlternates('markdownToPptx', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function MarkdownPptxPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#pptx-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link href="/tools" className="guide-editor-link">변환 도구</Link>
            <a href={localePaths.markdownToPptx.en} hrefLang="en" lang="en" className="guide-editor-link">English</a>
          </div>
        </nav>
      </header>
      <main id="pptx-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·업로드 없이 브라우저에서 변환</p>
          <h1>마크다운을 파워포인트로 변환</h1>
          <p className="guide-lead">AI 답변이나 발표 개요를 붙여넣고 PowerPoint에서 글자를 수정할 수 있는 16:9 <code>.pptx</code>를 받으세요. 원문은 서버로 보내지 않습니다.</p>
        </header>
        <MarkdownPptxConverter locale="ko" />
        <section className="guide-section mt-9">
          <h2>슬라이드를 어떻게 나누나요?</h2>
          <p>최상위 <code>#</code> 또는 <code>##</code> 제목마다 새 슬라이드를 시작합니다. 하위 제목과 목록은 본문에 남습니다. 미리 나눈 초안이라면 구분선 방식을 골라, 앞뒤에 빈 줄을 둔 한 줄짜리 <code>---</code>로 새 슬라이드를 시작하세요. 긴 내용은 어느 방식에서나 다음 장으로 이어집니다. UTF-8 또는 BOM이 있는 UTF-16 마크다운을 열 수 있습니다. 원본 파일과 읽은 텍스트의 UTF-8 크기가 각각 96 KiB 이하여야 하며, 결과는 64장까지 지원합니다.</p>
          <pre className="my-4 overflow-auto rounded-lg bg-[var(--color-bg-secondary)] p-3"><code>{'# 문제\n\n- 사용자가 첫 화면에서 할 일을 찾기 어렵다.\n\n## 제안\n\n- 첫 버튼에 실제 작업 이름을 쓴다.'}</code></pre>
          <p>Marp 초안이라면 마크다운 파일을 열고 YAML 설정이 감지됐을 때 ‘Marp 초안 설정’을 누르세요. 구분선을 따라 슬라이드를 나누지만 Marp 테마나 배치는 가져오지 않습니다.</p>
          <p>단순한 발표 초안을 만드는 도구입니다. 표·코드·HTML은 글자로 옮기고, 이미지와 링크 주소는 넣지 않습니다. 원래 디자인, 인라인 강조, 발표자 노트는 복원하지 않습니다.</p>
          <p>이미 PowerPoint 파일이 있다면 <Link href={localePaths.pptxToMarkdown.ko} className="guide-editor-link">PowerPoint → 마크다운</Link> 도구를 이용하세요.</p>
        </section>
        <ToolNotes tool="markdown-to-pptx" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
