import type { Metadata } from 'next';
import { ResultToolFavorite } from '@/components/growth/result-tool-favorite';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ToolNotes } from '@/components/growth/tool-notes';
import { DelimitedXlsxConverter } from '@/components/growth/delimited-xlsx-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../guides/guides.css';

const title = 'CSV·TSV를 엑셀로 변환 (.csv → .xlsx) | MDView';
const description = 'CSV·TSV 파일, 붙여넣은 표, TXT 목록을 엑셀 XLSX로 변환합니다. TXT 목록은 줄마다 셀 하나로 저장하고 00123 같은 앞자리 0을 보존합니다. 파일 업로드가 필요 없습니다.';
const alternates = localizedAlternates('csvToXlsx', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function CsvToXlsxPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#csv-xlsx-main">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link href="/" className="guide-brand">MDView</Link>
          <div className="flex flex-wrap gap-3">
            <Link href="/tools" className="guide-editor-link">다른 변환 도구</Link>
            <Link href={localePaths.csvToXlsx.en} hrefLang="en" lang="en" className="guide-editor-link">English</Link>
          </div>
        </nav>
      </header>
      <main id="csv-xlsx-main" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">파일 업로드 없이 브라우저에서 변환</p>
          <h1>CSV·TSV를 엑셀로 변환</h1>
          <p className="guide-lead">CSV·TSV 파일을 열거나 복사한 표를 붙여넣어 엑셀 워크시트 하나로 받으세요. 00123 같은 코드와 날짜 문자열이 바뀌지 않도록 모든 셀을 텍스트로 저장합니다.</p>
        </header>
        <DelimitedXlsxConverter locale="ko" favorite={<ResultToolFavorite tool="csvToXlsx" locale="ko" />} />
        <section className="guide-section mt-9">
          <h2>앞자리 0과 셀 안의 줄바꿈을 보존합니다</h2>
          <p>첫 행도 원래 자리에 남습니다. 큰따옴표 안의 줄바꿈과 빈 셀을 보존하고, =로 시작하는 값도 수식이 아닌 글자로 저장합니다. 행마다 열 수가 다르면 임의로 셀을 밀거나 채우지 않고 확인할 레코드를 알려드립니다.</p>
          <h2>텍스트 목록을 엑셀 한 열로 옮기기</h2>
          <p>TXT 파일을 열거나 목록을 붙여넣고 구분 방식에서 ‘줄마다 값 하나’를 선택하세요. 쉼표가 들어 있는 항목도 나뉘지 않고, 제목 행을 추가하지 않습니다.</p>
          <p>예전 한글·일본어 파일이 UTF-8로 읽히지 않으면 CP949 또는 Shift_JIS를 고르고 미리보기를 확인하세요. 이미 엑셀에서 사라진 앞자리 0이나 원래 수식은 복원하지 못합니다.</p>
          <p>마크다운 표로 받을 때는 <Link href={localePaths.csvToMarkdown.ko} className="guide-editor-link">CSV·엑셀 표 → 마크다운</Link>을 이용하세요.</p>
        </section>
        <ToolNotes tool="csv-to-xlsx" />
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
