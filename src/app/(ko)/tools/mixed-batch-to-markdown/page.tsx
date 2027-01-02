import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import { LocalDocumentBatchConverter } from '@/components/growth/local-document-batch';
import { ResultToolFavorite } from '@/components/growth/result-tool-favorite';
import '../../guides/guides.css';

const title = '한글·PDF·Word·PPTX·엑셀·CSV·HTML 일괄 마크다운 변환 | MDView';
const description = '한글 HWP·HWPX, 텍스트 PDF, Word DOCX, LibreOffice Writer ODT, Calc ODS, PowerPoint PPTX, 엑셀 XLSX, CSV·TSV·TXT·HTML을 섞어 최대 10개까지 마크다운으로 변환하세요. 작성해 둔 마크다운 메모도 함께 묶을 수 있습니다. 가입이나 업로드 없이 ZIP 또는 하나의 .md로 받거나 브라우저의 편집기에서 엽니다.';
const alternates = localizedAlternates('mixedToMarkdown', 'ko');
const url = alternates.canonical;
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function MixedMarkdownBatchPage() {
  return (
    <div className="guide-shell">
      <a className="guide-skip" href="#mixed-markdown-batch-content">본문으로 이동</a>
      <header className="guide-header">
        <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
          <Link className="guide-brand" href="/">MDView</Link>
          <div className="flex flex-wrap gap-2"><Link className="guide-editor-link" href="/tools">전체 변환 도구</Link>
            <Link className="guide-editor-link" href={localePaths.mixedToMarkdown.en} hrefLang="en" lang="en">English</Link></div>
        </nav>
      </header>
      <main id="mixed-markdown-batch-content" className="guide-container guide-main">
        <header className="guide-hero guide-article-hero">
          <p className="guide-eyebrow">설치·가입·업로드 없이 · 서로 다른 형식을 섞어 최대 10개</p>
          <h1>한글·PDF·Word·PowerPoint·엑셀을 한 번에 마크다운으로 변환</h1>
          <p className="guide-lead">한글(.hwp·.hwpx), 텍스트 PDF, Word(.docx), Writer(.odt), Calc(.ods), PowerPoint(.pptx), 엑셀(.xlsx), CSV·TSV·TXT·HTML을 함께 고르면 파일마다 .md를 만듭니다.
            작성해 둔 마크다운도 함께 골라 ZIP 또는 하나의 .md로 받거나, 변환을 완료한 파일은 이 브라우저의 문서 목록에 추가할 수 있습니다.</p>
        </header>
        <LocalDocumentBatchConverter direction="mixed-markdown" favorite={<ResultToolFavorite tool="mixedToMarkdown" locale="ko" />} />
        <section className="guide-section mt-9">
          <h2>어디까지 옮길 수 있나요?</h2>
          <p>회의록과 발표 자료를 한 문서나 AI 입력으로 정리한다면 <Link href="/guides/meeting-files-to-markdown" prefetch={false}
            className="guide-editor-link">회의·발표 자료 변환 가이드</Link>에서 공개 예제와 검토 순서를 확인하세요.</p>
          <p>한글 파일을 Gemini Notebook에 옮긴다면 <Link href="/guides/meeting-files-to-markdown#hancom-to-notebook" prefetch={false}
            className="guide-editor-link">문서별로 소스를 추가하는 방법</Link>을 확인하세요.</p>
          <p>한글은 본문과 지원되는 표를 읽습니다. 그림과 복잡한 표 등 그대로 옮기지 못한 내용이 확인되면 일부 추출로 표시합니다.</p>
          <p>PDF는 파일당 200페이지까지 선택 가능한 텍스트와 지원되는 표를 읽습니다. 글자가 없는 페이지는 일부 추출로 표시합니다.
            모두 이미지인 경우 <Link href="/tools/scanned-pdf-to-markdown" className="guide-editor-link">스캔 PDF 글자 인식</Link>을 이용하세요.</p>
          <p>Word는 본문·제목·단순 표를 옮깁니다. 복잡한 표나 이미지·각주 등 옮기지 못한 부분이 있으면 별도로 표시합니다.
            이전 Word 형식(.doc)은 지원하지 않습니다. 원본 파일은 서버에 올리지 않으며, 서로 다른 형식에서 파일 이름이 같아도 결과를 덮어쓰지 않습니다.</p>
          <p>LibreOffice Writer ODT는 본문·제목·한 단계 글머리 기호·단순 표를 읽습니다. 복잡한 목록이나 표, 그림 등은 다를 수 있습니다.
            일부 추출 파일은 개별 .md나 ZIP으로 확인하세요. 하나의 .md로 합칠 때는 제외됩니다.</p>
          <p>LibreOffice Calc ODS는 통합 문서당 표시된 시트 최대 10개를 1 MiB 이내의 .md 하나로 묶습니다. 숨긴 시트와 수식은 제외하며 지원하지 않는 시트는 결과에 표시합니다.</p>
          <p>PowerPoint는 파일당 최대 100장의 보이는 슬라이드에서 제목·본문·기본 표를 읽습니다.
            발표자 노트, 숨긴 슬라이드, 이미지 속 글자는 읽지 않으며, 병합 표와 알려진 시각 요소 누락은 일부 추출로 표시합니다.
            .ppt와 .pptm은 지원하지 않습니다.</p>
          <p>작성해 둔 마크다운은 파일당 1 MiB까지 UTF-8 .md·.markdown을 지원합니다. 개별 파일에는 원본 내용을 그대로 두고, 묶음에서는 서식이 서로 섞이지 않도록 일반 텍스트로 담습니다.</p>
          <p>일반 텍스트(.txt)는 파일당 256 KiB까지 읽습니다. UTF-8이나 BOM이 있는 UTF-16을 지원하며, 문서의 마크다운 기호와 링크는 서식으로 해석하지 않고 글자 그대로 옮깁니다.</p>
          <p>HTML(.html·.htm)은 파일당 256 KiB까지 지원합니다. UTF-8 또는 BOM이 있는 UTF-16의 제목·본문·목록·기본 표를 옮기며, 이미지나 외부 페이지를 불러오지 않습니다.</p>
          <p>CSV·TSV는 UTF-8과 BOM이 있는 UTF-16을 파일당 256 KiB, 501행, 50열까지 처리합니다. 첫 행을 제목으로 쓰고, 값이 한 행뿐이면 제목을 추가해 값을 보존합니다. 셀 안 줄바꿈·탭이 바뀐 파일은 일부 추출로 표시합니다.</p>
          <p>엑셀은 파일당 8 MiB, 표시된 워크시트 12개, 변환 결과 1 MiB까지 처리합니다.
            시트 순서를 지키고 첫 행을 표의 제목 행으로 씁니다. 값이 한 행뿐이면 제목을 만들어 값을 보존합니다.
            숨긴 시트와 빈 시트는 건너뛰며, 숨긴 행·열이 있는 워크시트가 있으면 해당 파일을 변환하지 않습니다.
            수식은 저장된 값만 읽습니다. 셀 서식과 차트는 옮기지 않습니다. .xls 및 .xlsm은 지원하지 않습니다.</p>
          <p>한 형식만 변환하려면 <Link href="/tools/hwp-batch" className="guide-editor-link">한글 일괄 변환</Link>,
            {' '}<Link href="/tools/pdf-batch-to-markdown" className="guide-editor-link">PDF 일괄 변환</Link> 또는
            {' '}<Link href="/tools/docx-batch-to-markdown" className="guide-editor-link">Word 일괄 변환</Link>,
            {' '}<Link href="/tools/pptx-to-markdown" className="guide-editor-link">PowerPoint 한 파일 변환</Link>과
            {' '}<Link href="/tools/xlsx-to-markdown" className="guide-editor-link">엑셀 시트 변환</Link>을 이용하세요.</p>
        </section>
      </main>
      <SiteFooter locale="ko" />
    </div>
  );
}
