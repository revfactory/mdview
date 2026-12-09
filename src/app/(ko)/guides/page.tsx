import type { Metadata } from 'next';
import Link from 'next/link';
import { guides, GUIDE_SITE_URL } from '@/lib/guides';
const title = '마크다운·HWP 변환 사용 가이드 | MDView';
const description = 'HWP를 마크다운으로, 마크다운을 HWPX와 PDF로. MDView의 실제 사용 순서, 형식별 차이와 변환 후 검토할 항목을 살펴보세요.';
export const metadata: Metadata = {
  title, description,
  alternates: { canonical: `${GUIDE_SITE_URL}/guides` },
  openGraph: { title, description, url: `${GUIDE_SITE_URL}/guides`, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};
export default function GuidesPage() {
  return (
    <>
      <section className="guide-hero"><p className="guide-eyebrow">MDView 사용 가이드</p><h1>문서 형식은 바꾸고,<br />중요한 내용은 이어가세요.</h1><p className="guide-lead">처음 쓰는 마크다운부터 한글 문서 변환, PDF 저장까지. 작업에 맞는 순서와 놓치기 쉬운 제한을 함께 안내합니다.</p></section>
      <Link className="guide-button guide-button-secondary mb-6" href="/tools">파일 형식으로 변환 도구 찾기 ↗</Link>
      <section aria-labelledby="choose-guide"><h2 id="choose-guide" className="guide-index-heading">어떤 작업을 하시나요?</h2><div className="guide-grid">
        {guides.map((guide, index) => <Link key={guide.slug} href={`/guides/${guide.slug}`} className="guide-card"><span className="guide-card-number">0{index + 1} / {guide.eyebrow}</span><h3>{guide.title}</h3><p>{guide.description}</p><span className="guide-card-action">사용 방법 보기 <span aria-hidden="true">↗</span></span></Link>)}
        <Link href="/tools/markdown-table-to-xlsx" className="guide-card"><span className="guide-card-number">도구 / 엑셀 내보내기</span><h3>마크다운 표를 엑셀로</h3><p>GitHub나 ChatGPT의 마크다운 표를 편집 가능한 .xlsx로 내려받기.</p><span className="guide-card-action">변환 도구 열기 <span aria-hidden="true">↗</span></span></Link>
        <Link href="/tools/pptx-to-markdown" className="guide-card"><span className="guide-card-number">도구 / 파워포인트</span><h3>파워포인트 슬라이드를 마크다운으로</h3><p>.pptx의 제목·본문·병합 없는 표를 슬라이드 순서로 내려받기.</p><span className="guide-card-action">변환 도구 열기 <span aria-hidden="true">↗</span></span></Link>
        <Link href="/tools/xlsx-to-markdown" className="guide-card"><span className="guide-card-number">도구 / 엑셀 파일</span><h3>엑셀 .xlsx를 마크다운으로</h3><p>파일을 열고 원하는 시트를 마크다운 표로 내려받기.</p><span className="guide-card-action">변환 도구 열기 <span aria-hidden="true">↗</span></span></Link>
        <Link href="/tools/csv-to-markdown" className="guide-card"><span className="guide-card-number">도구 / 스프레드시트 표</span><h3>CSV·엑셀 표를 마크다운으로</h3><p>복사한 셀 또는 CSV·TSV로 마크다운 표 만들기.</p><span className="guide-card-action">변환 도구 열기 <span aria-hidden="true">↗</span></span></Link>
        <Link href="/tools/csv-to-xlsx" className="guide-card"><span className="guide-card-number">도구 / CSV·TSV</span><h3>CSV·TSV를 엑셀로</h3><p>앞자리 0과 셀 안 줄바꿈을 유지한 .xlsx를 내려받습니다.</p><span className="guide-card-action">변환 도구 열기 <span aria-hidden="true">↗</span></span></Link>
        <Link href="/tools/docx-to-markdown" className="guide-card"><span className="guide-card-number">도구 / Word에서 가져오기</span><h3>Word에서 마크다운 받기</h3><p>Word .docx를 .md로 받거나 편집기에서 바로 열기.</p><span className="guide-card-action">변환 도구 열기 <span aria-hidden="true">↗</span></span></Link>
        <Link href="/tools/docx-to-hwpx" className="guide-card"><span className="guide-card-number">도구 / Word에서 한글</span><h3>Word를 한글로 변환</h3><p>워드 .docx 본문과 표를 편집 가능한 .hwpx로 받기.</p><span className="guide-card-action">변환 도구 열기 <span aria-hidden="true">↗</span></span></Link>
        <Link href="/tools/hwp-to-docx" className="guide-card"><span className="guide-card-number">도구 / 한글에서 Word</span><h3>한글을 Word로 변환</h3><p>HWP·HWPX 본문과 기본 표를 편집 가능한 .docx로 받기.</p><span className="guide-card-action">변환 도구 열기 <span aria-hidden="true">↗</span></span></Link>
        <Link href="/tools/markdown-to-docx" className="guide-card"><span className="guide-card-number">도구 / Word 변환</span><h3>마크다운을 Word로 변환</h3><p>붙여넣기나 파일 선택으로 편집 가능한 .docx 받기.</p><span className="guide-card-action">변환 도구 열기 <span aria-hidden="true">↗</span></span></Link>
        <Link href="/tools/markdown-to-pdf" className="guide-card"><span className="guide-card-number">도구 / PDF 저장</span><h3>마크다운을 PDF로 저장</h3><p>마크다운을 붙여넣거나 .md 파일을 열어 인쇄 창에서 PDF로 저장하기.</p><span className="guide-card-action">변환 도구 열기 <span aria-hidden="true">↗</span></span></Link>
        <Link href="/tools/image-to-text" className="guide-card"><span className="guide-card-number">도구 / 이미지 OCR</span><h3>이미지 글자 추출</h3><p>사진·스크린샷 속 한글과 영어를 복사하거나 .md로 받기.</p><span className="guide-card-action">변환 도구 열기 <span aria-hidden="true">↗</span></span></Link>
        <Link href="/tools/scanned-pdf-to-markdown" className="guide-card"><span className="guide-card-number">도구 / 스캔 PDF</span><h3>스캔 PDF 글자 인식</h3><p>스캔 이미지의 한국어·영어를 읽어 한글·Word·마크다운으로 받기.</p><span className="guide-card-action">변환 도구 열기 <span aria-hidden="true">↗</span></span></Link>
        <Link href="/tools/pdf-to-markdown" className="guide-card"><span className="guide-card-number">도구 / PDF 바로 변환</span><h3>PDF에서 마크다운 받기</h3><p>편집기를 열지 않고 PDF를 골라 .md 파일로 받기.</p><span className="guide-card-action">변환 도구 열기 <span aria-hidden="true">↗</span></span></Link>
      </div></section>
      <section className="guide-note guide-index-note"><h2>내용을 옮길 때와 모양을 보존할 때</h2><p>마크다운은 내용과 구조를 정리하기 좋고, HWPX는 한글 프로그램에서 편집하기 좋습니다. PDF는 배포용 결과물에 적합합니다. 어떤 형식이든 변환 후 표, 그림, 마지막 문단을 확인하고 원본을 별도로 보관하세요.</p></section>
    </>
  );
}
