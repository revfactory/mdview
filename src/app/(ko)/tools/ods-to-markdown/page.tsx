import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { OdsConverter } from '@/components/growth/ods-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../guides/guides.css';

const title = 'LibreOffice Calc ODS 마크다운 변환 (.ods → .md) | MDView';
const description = 'LibreOffice Calc와 OpenOffice의 .ods 파일에서 시트를 골라 마크다운 표로 바꾸세요. 한 시트는 .md, 여러 시트는 ZIP으로 받습니다. 설치·가입·업로드가 필요 없습니다.';
const alternates = localizedAlternates('odsToMarkdown', 'ko');
export const metadata: Metadata = { title, description, alternates, openGraph: {
  title, description, url: alternates.canonical, type: 'website', siteName: 'MDView', locale: 'ko_KR', images: ['/banner.png'],
}, twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] } };

export default function KoreanOdsToMarkdown() {
  return <div className="guide-shell">
    <a className="guide-skip" href="#ods-main">본문으로 이동</a>
    <header className="guide-header">
      <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
        <Link href="/" className="guide-brand">MDView</Link>
        <Link href="/tools" className="guide-editor-link">전체 도구</Link>
        <a href={localePaths.odsToMarkdown.en} className="guide-editor-link" hrefLang="en" lang="en">English</a>
      </nav>
    </header>
    <main id="ods-main" className="guide-container guide-main">
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">설치·가입·파일 업로드 없이</p>
        <h1>LibreOffice Calc ODS를 마크다운 표로 변환</h1>
        <p className="guide-lead">Calc에서 만든 .ods 파일을 선택하고 필요한 시트를 고르세요. Excel로 먼저 저장하지 않아도 한 시트는 .md로, 여러 시트는 ZIP으로 받을 수 있습니다.</p>
      </header>
      <OdsConverter locale="ko" />
      <section className="guide-section mt-9">
        <h2>어떤 셀 값이 변환되나요?</h2>
        <p>표 미리보기에서 셀을 확인한 뒤 변환 결과 전체를 복사하거나 다운로드할 수 있습니다.</p>
        <p>표시된 시트에서 저장된 셀 텍스트를 옮깁니다. 수식을 실행하거나 외부 주소를 불러오지 않습니다. 저장된 계산 결과는 최신 값이 아닐 수 있습니다. 차트, 메모와 셀 서식은 옮기지 않습니다.</p>
        <p>숨긴 시트는 표시하지 않으며, 암호 파일, 병합 셀, 숨김·그룹 행이나 열, 연결 시트는 지원하지 않습니다. 필요한 셀만 새 시트로 옮기면 다시 시도할 수 있습니다.</p>
        <p>Excel 파일은 <Link className="guide-editor-link" href={localePaths.xlsxToMarkdown.ko}>엑셀 → 마크다운</Link>을 이용하세요.</p>
      </section>
      <ToolNotes tool="ods-to-markdown" />
    </main>
    <SiteFooter locale="ko" />
  </div>;
}
