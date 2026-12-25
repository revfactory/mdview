import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { JsonTableConverter } from '@/components/growth/json-table-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../guides/guides.css';

const title = 'JSON 마크다운 표 변환 | MDView';
const description = 'JSON 객체·배열이나 API 응답을 붙여넣거나 .json·.jsonl·.ndjson 파일을 열어 GitHub용 마크다운 표로 바꾸세요. 긴 숫자와 앞자리 0을 보존합니다. 업로드 없이 복사하거나 .md로 저장합니다.';
const alternates = localizedAlternates('jsonToMarkdown', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function JsonToMarkdownPage() {
  return <div className="guide-shell">
    <a className="guide-skip" href="#json-tool-main">본문으로 이동</a>
    <header className="guide-header">
      <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
        <Link href="/" className="guide-brand">MDView</Link>
        <div className="flex gap-3">
          <Link href="/tools" className="guide-editor-link">다른 변환 도구</Link>
          <a href={localePaths.jsonToMarkdown.en} hrefLang="en" lang="en" className="guide-editor-link">English</a>
        </div>
      </nav>
    </header>
    <main id="json-tool-main" className="guide-container guide-main">
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">설치·가입·파일 업로드 없이</p>
        <h1>JSON을 마크다운 표로 변환</h1>
        <p className="guide-lead">JSON 객체 하나, 객체 배열 또는 API 응답을 붙여넣거나 .json 파일을 여세요. 결과를 GitHub 문서에 붙여넣거나 .md 파일로 받을 수 있습니다.</p>
      </header>
      <JsonTableConverter locale="ko" />
      <section className="guide-section mt-9">
        <h2>어떤 JSON을 넣을 수 있나요?</h2>
        <p>객체 하나가 표의 한 행이 됩니다. 단일 객체를 배열로 감쌀 필요는 없습니다. 필드는 처음 등장한 순서로 열을 만들고, 없는 필드는 빈 칸으로 남깁니다. null은 글자 그대로 표시하고, 긴 숫자나 문자열 앞자리 0은 입력대로 유지합니다. 중첩 값은 한 칸 안에 JSON 텍스트로 표시합니다.</p>
        <p>API 응답 전체를 붙여넣어도 됩니다. 객체에 배열이 감싸여 있다면 ‘마크다운 표로 변환’을 누른 뒤 변환할 배열을 직접 고르세요. 같은 객체 안의 중복 필드는 조용히 덮어쓰지 않고 알려 드립니다.</p>
        <p>JSON Lines는 .jsonl·.ndjson 파일을 열거나 입력 형식에서 직접 선택한 뒤 붙여넣으세요. 빈 줄을 제외하고 한 줄에 JSON 객체 하나가 있어야 합니다.</p>
        <p>이미 CSV나 스프레드시트라면 <Link href={localePaths.csvToMarkdown.ko} className="guide-editor-link">CSV·엑셀 표 변환</Link>으로 바로 바꿀 수 있습니다.</p>
      </section>
      <ToolNotes tool="json-to-markdown" />
    </main>
    <SiteFooter locale="ko" />
  </div>;
}
