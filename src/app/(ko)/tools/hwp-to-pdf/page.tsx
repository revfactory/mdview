import type { Metadata } from 'next';
import Link from 'next/link';
import { SiteFooter } from '@/components/growth/site-footer';
import { ResultToolFavorite } from '@/components/growth/result-tool-favorite';
import { HancomPrintConverter } from '@/components/growth/hancom-print-converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';
import '../../guides/guides.css';
import '../markdown-to-pdf/print.css';

const title = '한글 HWP·HWPX 뷰어 및 PDF 저장 | MDView';
const description = '한글 HWP·HWPX 파일을 브라우저에서 열고 본문과 기본 표를 읽으세요. 설치·업로드 없이 열고 필요한 경우에만 PDF로 저장할 수 있습니다.';
const alternates = localizedAlternates('hancomToPdf', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function HancomPrintPage() {
  return <div className="guide-shell md-print-shell">
    <a className="guide-skip md-print-screen" href="#hancom-pdf-content">본문으로 이동</a>
    <header className="guide-header md-print-screen">
      <nav className="guide-container guide-navigation" aria-label="주요 메뉴">
        <Link href="/" className="guide-brand">MDView</Link>
        <a href={localePaths.hancomToPdf.en} className="guide-editor-link" hrefLang="en" lang="en">English</a>
        <Link href="/tools" className="guide-editor-link">전체 변환 도구</Link>
        <Link href="/guides/hwp-to-pdf" className="guide-editor-link">편집해서 저장하는 방법</Link>
      </nav>
    </header>
    <main id="hancom-pdf-content" className="guide-container guide-main">
      <header className="guide-hero guide-article-hero md-print-screen">
        <p className="guide-eyebrow">설치·가입·문서 업로드 없이</p>
        <h1>한글 HWP·HWPX 뷰어 및 PDF 저장</h1>
        <p className="guide-lead">한글 파일을 열어 본문과 기본 표를 읽고, 필요한 단어를 찾아보세요. PDF 저장은 선택 사항입니다.
          편집기에 등록하거나 문서를 서버로 보내지 않으며, 원본 서식을 그대로 재현하는 뷰어는 아닙니다.</p>
        <a href="#iris-hwpx" className="guide-editor-link">IRIS 연구과제 제출용 한글 파일 안내</a>
      </header>
      <HancomPrintConverter locale="ko" favorite={<ResultToolFavorite tool="hancomToPdf" locale="ko" />} readingGuide={{
        id: 'iris-hwpx',
        title: 'IRIS에서 HWP 파일을 제출하려면?',
        action: 'HWP·HWPX 파일 열어 읽기',
        content: <>
          <p><a href="https://www.iris.go.kr/main.do" className="guide-editor-link">IRIS 홈페이지의 폐쇄형 문서 사용 제한 공지</a>에
            따르면 2026년 12월 23일부터 IRIS에서 HWP·DOC·XLS·PPT 파일을 새로 올릴 수 없습니다. 이 변경은 IRIS 신규 업로드에 대한 안내입니다.</p>
          <p><strong>내용만 확인할 때:</strong> 이 페이지에서 HWP·HWPX를 열고 본문과 표를 읽을 수 있습니다.</p>
          <p><strong>제출할 때:</strong> 해당 공고의 공식 양식을 사용하세요. 기존 HWP를 바꿔야 한다면{' '}
            <a href="https://help.hancom.com/docs/ko-KR/mergedProjects/hoffice_hwp/topics/hancomoffice/hwp/file/save_as/save_as.htm" className="guide-editor-link">한/글의 ‘다른 이름으로 저장’</a>에서
            HWPX 형식을 선택하세요. 확장자만 바꾸면 변환되지 않습니다. 저장한 파일을 다시 열어 표, 쪽 나눔, 필수 입력란과 날인을 확인하세요.
            PDF는 해당 제출 항목에서 허용할 때만 사용하세요.</p>
          <p>MDView 미리보기와 PDF 저장은 원본 서식을 그대로 재현하지 않으며 제출 가능 여부를 확인하지 않습니다.</p>
        </>,
      }} />
      <section className="guide-section mt-9 md-print-screen">
        <h2>원본과 같은 모양으로 저장되나요?</h2>
        <p>본문과 기본 표를 다시 배치해 인쇄합니다. 그림, 도형, 글꼴, 머리말, 원본 쪽 나눔은 보존되지 않습니다.
          원본 모양이나 복잡한 표를 그대로 유지해야 하면 한컴오피스에서 PDF를 내보내세요.</p>
        <p>편집하려면 <Link href="/guides/hwp-to-pdf" className="guide-editor-link">편집기에서 인쇄하는 방법</Link> 또는{' '}
          <Link href="/tools/hwp-to-docx" className="guide-editor-link">한글 → Word 변환</Link>을 이용하세요.
          기기에 ‘PDF로 저장’ 메뉴가 없으면 데스크톱 브라우저를 이용해 주세요.</p>
      </section>
    </main>
    <SiteFooter locale="ko" />
  </div>;
}
