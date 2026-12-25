import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { GUIDE_SITE_URL } from '@/lib/guides';
import { XlsxTableConverter } from '@/components/growth/xlsx-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../guides/guides.css';

const title = '엑셀 파일을 마크다운으로 변환 (.xlsx → .md) | MDView';
const description = '엑셀 .xlsx 파일을 열고 한 시트 또는 표시된 여러 시트를 한 마크다운 문서로 변환합니다. 설치·가입·파일 업로드 없이 결과를 .md로 내려받으세요.';
const url = GUIDE_SITE_URL + '/tools/xlsx-to-markdown';

export const metadata: Metadata = {
  title, description, alternates: localizedAlternates('xlsxToMarkdown', 'ko'),
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function XlsxTablePage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#xlsx-main">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <Link href="/guides" className="guide-editor-link">다른 변환 도구 ↗</Link>
            <a href={localePaths.xlsxToMarkdown.en} className="guide-editor-link" hrefLang="en" lang="en">English</a>
          </div>
        </nav>
      </header>
      <main id="xlsx-main" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·파일 업로드 없이 브라우저에서 변환</p>
          <h1>엑셀 파일을 마크다운 표로 변환</h1>
          <p className="guide-lead">CSV로 다시 저장하지 않아도 됩니다. .xlsx 파일에서 한 시트를 고르거나 여러 시트를 한 마크다운 문서로 받아 GitHub나 문서에 붙여넣으세요.</p>
        </header>
        <XlsxTableConverter />
        <section className="guide-section mt-9">
          <h2>어떤 내용이 옮겨지나요?</h2>
          <p>표시된 워크시트의 셀 값만 읽습니다. 숨긴 시트는 선택 목록에 나오지 않습니다. 숨긴 행이나 열이 있는 시트는 변환하지 않습니다. 데이터가 있는 가장 작은 사각형을 변환하고 그 안의 빈 칸은 유지합니다. 파일을 서버에 보내지 않습니다. 편집기에서 열기를 눌렀을 때만 변환한 마크다운이 브라우저에 새 문서로 저장됩니다.</p>
          <p>여러 시트를 변환하면 원래 순서대로 시트 이름이 각 표의 제목이 됩니다. 빈 시트는 건너뛰고, 숨긴 행이나 열이 있는 시트가 있으면 전체 변환을 중단합니다. 이때는 원하는 시트만 따로 변환할 수 있습니다.</p>
          <p>수식을 다시 계산하지 않고 파일에 저장된 결과만 읽습니다. 숫자의 00000 같은 단순 서식은 ‘숫자 코드의 앞자리 0 유지’를 켰을 때만 적용합니다. ‘날짜 셀을 YYYY-MM-DD로 변환’을 켜면 지원하는 날짜 전용 서식의 값이 2026-12-13처럼 표시됩니다. 시간과 다른 서식의 값은 엑셀 화면과 다를 수 있으며, 차트는 포함되지 않습니다.</p>
          <p>특정 셀 범위, CSV나 탭 구분 TXT는 <Link href="/tools/csv-to-markdown" className="guide-editor-link">셀 붙여넣기·CSV 변환</Link>을 이용하세요.</p>
          <p>엑셀을 한글·PDF·Word·PowerPoint와 함께 묶으려면 <Link href="/tools/mixed-batch-to-markdown" prefetch={false} className="guide-editor-link">회의 자료 혼합 변환</Link>을 이용하세요.</p>
          <p>반대 변환은 <Link href="/tools/markdown-table-to-xlsx" className="guide-editor-link">마크다운 표를 엑셀로</Link>에서 할 수 있습니다.</p>
        </section>
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
