import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { MarkdownTableToXlsxConverter } from '@/components/growth/markdown-table-to-xlsx-converter';
import '../../guides/guides.css';

const title = '마크다운 표를 엑셀로 변환 (.md → .xlsx) | MDView';
const description = 'GitHub·ChatGPT의 마크다운 표를 붙여넣거나 .md 파일을 열어 엑셀 .xlsx로 내려받으세요. 표가 여러 개면 전체 시트 또는 미리 본 시트 하나만 받을 수 있습니다. 가입이나 파일 업로드 없이 브라우저에서 변환합니다.';
const alternates = localizedAlternates('markdownTableToXlsx', 'ko');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function MarkdownTableToXlsxPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#markdown-xlsx-main">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <div className="flex flex-wrap items-center gap-3">
            <Link href={localePaths.markdownTableToXlsx.en} hrefLang="en" lang="en" className="guide-editor-link">English</Link>
            <Link href="/guides" className="guide-editor-link">다른 변환 도구 ↗</Link>
          </div>
        </nav>
      </header>
      <main id="markdown-xlsx-main" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·파일 업로드 없이 브라우저에서 변환</p>
          <h1>마크다운 표를 엑셀로 변환</h1>
          <p className="guide-lead">GitHub나 ChatGPT에서 복사한 마크다운 표를 편집 가능한 엑셀 파일(.xlsx)로 내려받으세요. 표마다 엑셀 시트 하나가 만들어집니다. 전체 시트를 받거나, 미리 본 시트 하나만 별도 파일로 받을 수 있습니다.</p>
        </header>
        <MarkdownTableToXlsxConverter />
        <section className="guide-section mt-9">
          <h2>어떤 내용이 옮겨지나요?</h2>
          <p>본문의 마크다운 표를 원래 순서대로 옮깁니다. 표가 여러 개면 ‘표 1’, ‘표 2’처럼 시트 이름을 붙입니다. 다른 문단이나 인용문은 포함하지 않으며, 이미지와 링크는 설명이나 표시 텍스트만 남깁니다. HTML 표나 코드 예시 안의 표는 일반 변환에서 제외합니다. 입력 전체가 md 또는 markdown으로 표시된 코드 블록 하나라면, 원문을 바꾸지 않고 블록 안의 표를 따로 변환할 수 있습니다.</p>
          <p>앞자리 0이 있는 코드와 날짜 문자열을 그대로 유지하기 위해 모든 셀을 텍스트로 저장합니다. 수식은 만들지 않으며 글꼴, 정렬, 색상은 옮기지 않습니다.</p>
          <p>반대 변환은 <Link href="/tools/xlsx-to-markdown" className="guide-editor-link">엑셀 파일을 마크다운으로</Link>에서 할 수 있습니다.</p>
        </section>
        <ToolNotes tool="markdown-table-to-xlsx" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
