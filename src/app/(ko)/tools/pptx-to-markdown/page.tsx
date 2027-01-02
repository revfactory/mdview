import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { PptxImportConverter } from '@/components/growth/pptx-import-converter';
import '../../guides/guides.css';

const title = '파워포인트 슬라이드 글자·표를 마크다운으로 변환 (.pptx → .md) | MDView';
const description = '설치나 업로드 없이 파워포인트 .pptx의 제목, 본문 텍스트, 표와 선택한 발표자 노트를 슬라이드 순서대로 마크다운으로 저장하세요.';
const alternates = localizedAlternates('pptxToMarkdown', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function PptxToMarkdownPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#pptx-main">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <div className="flex flex-wrap gap-3">
            <Link href="/guides" className="guide-editor-link">다른 변환 도구 ↗</Link>
            <Link href={localePaths.pptxToMarkdown.en} hrefLang="en" lang="en" className="guide-editor-link">English</Link>
          </div>
        </nav>
      </header>
      <main id="pptx-main" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·파일 업로드 없이 브라우저에서 변환</p>
          <h1>파워포인트 슬라이드 글자·표를 마크다운으로 변환</h1>
          <p className="guide-lead">발표 자료를 글로 검토하거나 다시 쓰기 좋게, .pptx에서 슬라이드 제목·본문·표와 필요한 경우 발표자 노트를 뽑아 한 .md 파일로 받으세요.</p>
        </header>
        <PptxImportConverter />
        <p className="mt-4">슬라이드나 다른 문서가 여러 개라면 <Link href="/tools/mixed-batch-to-markdown" prefetch={false}
          className="guide-editor-link">PPTX·한글·PDF·Word 일괄 변환</Link>을 이용하세요.</p>
        <section className="guide-section mt-9">
          <h2>어떤 내용이 옮겨지나요?</h2>
          <p>파일을 나누지 않고 연속 범위를 지정하거나 2, 5–7처럼 떨어진 슬라이드를 고를 수 있습니다. 원본 순서를 유지하고 숨긴 슬라이드는 제외합니다.</p>
          <p>슬라이드 번호와 제목을 표시하고, 텍스트 상자는 파일에 저장된 순서대로 옮깁니다. 화면의 위치와 서식, 하이퍼링크 주소, 차트·그림, 숨긴 슬라이드와 숨김으로 표시된 도형은 포함하지 않습니다.</p>
          <p>텍스트 상자에 직접 지정된 글머리 기호는 마크다운 목록으로 옮깁니다. 번호 목록, 그림 글머리 기호, 슬라이드 마스터에서만 지정된 글머리 기호는 본문만 옮깁니다.</p>
          <p>발표자 노트는 기본으로 제외합니다. 파일을 고른 다음 ‘발표자 노트 포함’을 켜고 다시 변환하면, 보이는 슬라이드 아래에 노트가 붙습니다. 숨긴 슬라이드의 노트는 포함하지 않습니다.</p>
          <p>표는 원래 행·열 순서대로 옮깁니다. 구조를 확인할 수 있는 병합 표는 병합 영역의 왼쪽 위에 글자를 한 번만 두고 나머지 칸을 비웁니다. 병합 표와 제목 행이 없는 표에는 임시 열 이름을 붙여 첫 행을 데이터로 보존합니다. 한 셀에 여러 줄로 들어 있는 내용은 같은 셀 안에서 줄을 나눠 옮깁니다. 구조가 불분명하거나 비어 있는 표, 100행·20열·1,000셀 중 한도를 넘는 표는 건너뜁니다.</p>
          <p>반대로 발표 개요에서 슬라이드를 만들려면 <Link href={localePaths.markdownToPptx.ko} className="guide-editor-link">마크다운 → PowerPoint</Link>를 이용하세요.</p>
          <p>이미지 속 글자가 필요하다면 <Link href="/tools/image-to-text" className="guide-editor-link">이미지 글자 추출 도구</Link>를 이용하세요. 이 도구는 파일을 서버로 보내지 않으며 내려받기만 할 때는 편집기 문서를 만들지 않습니다.</p>
        </section>
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
