import type { Metadata } from 'next';
import Link from 'next/link';
import { GUIDE_SITE_URL } from '@/lib/guides';
import { TableConverter } from './converter';
import '../../guides/guides.css';

const title = 'CSV·엑셀 표 마크다운 변환 | MDView';
const description = '엑셀이나 Google Sheets에서 복사한 표 또는 CSV·TSV 또는 탭 구분 TXT를 GitHub에서 쓸 수 있는 마크다운 표로 바꾸세요. 파일 업로드 없이 복사하거나 .md로 다운로드할 수 있습니다.';
const url = GUIDE_SITE_URL + '/tools/csv-to-markdown';
export const metadata: Metadata = {
  title, description, alternates: { canonical: url },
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
          <Link href="/guides" className="guide-editor-link">다른 변환 도구 ↗</Link>
        </nav>
      </header>
      <main id="table-tool-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·파일 업로드 없이 브라우저에서 변환</p>
          <h1>CSV·엑셀 표를 마크다운으로 변환</h1>
          <p className="guide-lead">엑셀이나 Google Sheets의 셀을 복사해 붙여넣거나 CSV·TSV 또는 탭 구분 TXT를 선택하세요. 변환한 표를 GitHub 이슈나 문서에 붙여넣고 .md 파일로도 받을 수 있습니다.</p>
        </header>
        <TableConverter />
        <section className="guide-section mt-9">
          <h2>스프레드시트에서 가져오는 방법</h2>
          <p>셀 범위를 복사해 붙일 때는 탭(TSV)을, 쉼표로 구분된 CSV 텍스트를 붙일 때는 쉼표(CSV)를 고르세요. 제목까지 복사하지 않았다면 첫 행을 제목으로 사용 옵션을 끄면 됩니다.</p>
          <p>엑셀에서 탭으로 구분된 텍스트(.txt)로 저장한 파일도 바로 열 수 있습니다. TXT와 TSV는 기본값이 탭입니다. .xlsx 파일 전체는 <Link href="/tools/xlsx-to-markdown" className="guide-editor-link">엑셀 파일 변환</Link>에서 시트를 골라 바꿀 수 있습니다. 수식과 셀 서식은 계산하거나 재현하지 않습니다. 파일과 텍스트는 서버나 MDView 문서 목록에 저장하지 않습니다.</p>
          <p>변환한 표를 편집하려면 <Link href="/?action=import-markdown" className="guide-editor-link">MDView에서 .md 열기</Link>를 이용하세요.</p>
        </section>
      </main>
    </div>
  );
}
