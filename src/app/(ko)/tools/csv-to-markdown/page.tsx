import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { TableConverter } from '@/components/growth/delimited-table-converter';
import '../../guides/guides.css';

const title = 'CSV·엑셀 표 마크다운 변환 | MDView';
const description = '엑셀이나 Google Sheets에서 복사한 표 또는 CSV(쉼표·세미콜론)·TSV·TXT를 GitHub에서 쓸 수 있는 마크다운 표로 바꾸세요. 파일 업로드 없이 복사하거나 .md로 내려받고, 편집기에서 바로 열 수 있습니다.';
const alternates = localizedAlternates('csvToMarkdown', 'ko');
const url = alternates.canonical;
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function TableConverterPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#table-tool-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <div className="flex flex-wrap gap-3">
            <Link href="/guides" className="guide-editor-link">다른 변환 도구 ↗</Link>
            <a href={localePaths.csvToMarkdown.en} hrefLang="en" lang="en" className="guide-editor-link">English</a>
          </div>
        </nav>
      </header>
      <main id="table-tool-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·파일 업로드 없이 브라우저에서 변환</p>
          <h1>CSV·엑셀 표를 마크다운으로 변환</h1>
          <p className="guide-lead">엑셀이나 Google Sheets의 셀을 복사해 붙여넣거나 CSV·TSV 또는 TXT를 선택하세요. 변환한 표를 GitHub 이슈나 문서에 붙여넣거나, MDView 편집기에서 새 문서로 바로 열 수 있습니다.</p>
        </header>
        <TableConverter />
        <section className="guide-section mt-9">
        <p>마크다운이 아니라 엑셀 워크북이 필요하면 <Link href={localePaths.csvToXlsx.ko} className="guide-editor-link">CSV·TSV → 엑셀</Link>을 이용하세요.</p>
          <h2>스프레드시트에서 가져오는 방법</h2>
          <p>붙여넣은 표와 TXT 파일은 탭·쉼표·세미콜론 중 하나로만 읽을 수 있을 때 자동으로 구분합니다. 여러 기호로 읽히면 원본과 같은 기호를 직접 고르세요. 선택한 .csv 파일에 유효한 sep=, 또는 sep=; 설정 줄이 있으면 그 기호를 먼저 적용하고 설정 줄은 표에서 뺍니다. 설정 줄이 없으면 세미콜론으로만 올바르게 나뉘는 파일에 세미콜론을 미리 선택합니다. 변환 전에 바꿀 수 있습니다. 제목까지 복사하지 않았다면 첫 행을 제목으로 사용 옵션을 끄면 됩니다. 한 행만 입력한 경우에는 그 행을 데이터로 유지하고 열 번호를 붙입니다.</p>
          <p>한 열짜리 CSV는 구분 기호에서 ‘CSV (1열 허용)’를 고르세요. 따옴표 안의 쉼표는 같은 셀에 남고, 셀 안 줄바꿈은 마크다운에서 공백으로 바뀝니다. CSV 따옴표 규칙이 없는 일반 목록에는 ‘줄마다 값 하나’를 사용하세요.</p>
          <p>엑셀에서 탭으로 구분된 텍스트(.txt)로 저장한 파일도 열 수 있습니다. .tsv는 탭, .txt는 자동 감지가 기본입니다. .xlsx 파일 전체는 <Link href="/tools/xlsx-to-markdown" className="guide-editor-link">엑셀 파일 변환</Link>에서 시트를 골라 바꿀 수 있습니다. 수식과 셀 서식은 계산하거나 재현하지 않습니다. 파일과 텍스트는 서버에 전송하지 않습니다. 편집기에서 열기를 선택한 경우에만 변환 결과를 현재 브라우저에 저장합니다.</p>
        </section>
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
