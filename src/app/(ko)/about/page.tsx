import type { Metadata } from 'next';
import Link from 'next/link';
import { KoreanSitePageShell } from '@/components/growth/site-page-shell';
import { localizedAlternates, sitePaths } from '@/lib/locale-paths';
import { REPOSITORY_URL, siteInfo } from '@/lib/site-info';
import '../guides/guides.css';

const title = 'MDView 소개: 브라우저에서 쓰는 한글·마크다운 문서 도구';
const description = 'MDView가 하는 일, 문서를 서버로 보내지 않고 처리하는 방식, 변환할 때 유지되지 않는 것과 운영 방식을 소개합니다.';
const alternates = localizedAlternates('about', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function AboutPage() {
  return (
    <KoreanSitePageShell enHref={sitePaths.about.en}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">MDView 사이트 정보</p>
        <h1>MDView 소개</h1>
        <p className="guide-lead">MDView는 한글(HWP·HWPX), Word, PDF, 엑셀, 파워포인트와 마크다운 문서를 브라우저에서 열고 서로 바꾸는 도구입니다. 설치와 회원가입, 결제 없이 쓸 수 있습니다.</p>
      </header>
      <section className="guide-section">
        <h2>무엇을 할 수 있나요?</h2>
        <ul className="guide-bullets">
          <li><strong><Link href="/" className="guide-editor-link">마크다운 편집기</Link></strong>: 문법을 외우지 않고 글, 표, 목록을 편집합니다. 한글 파일과 PDF를 불러오고 HWPX나 마크다운으로 내보냅니다.</li>
          <li><strong><Link href="/tools" className="guide-editor-link">변환 도구</Link></strong>: 파일 하나를 바로 바꾸거나 여러 파일을 한 번에 바꿉니다. 편집기에 저장하지 않고 결과만 받을 수 있습니다.</li>
          <li><strong><Link href="/guides" className="guide-editor-link">사용 가이드</Link></strong>: 작업 순서와 변환 뒤에 확인할 점을 형식별로 정리했습니다.</li>
        </ul>
      </section>
      <section className="guide-section">
        <h2>문서를 서버로 보내지 않는 이유와 방식</h2>
        <p>회의록이나 보고서에는 밖으로 내보내기 어려운 내용이 많습니다. MDView의 변환 프로그램은 페이지와 함께 브라우저로 내려오고, 파일은 그 안에서만 읽습니다. 이미지 글자 인식도 인식 프로그램을 내려받아 이용자의 기기에서 실행합니다.</p>
        <p>그래서 저장도 브라우저에 합니다. 다른 기기에서 이어 쓰거나 브라우저 데이터를 지우기 전에는 문서를 파일로 내려받아야 합니다. 접속할 때 외부 서비스로 전달되는 정보는 <Link href={sitePaths.privacy.ko} className="guide-editor-link">개인정보처리방침</Link>에 따로 적었습니다.</p>
      </section>
      <section className="guide-section">
        <h2>잘 맞는 작업과 맞지 않는 작업</h2>
        <p>글과 제목, 목록, 기본 표를 다른 형식에서 이어 편집하는 일에 맞습니다. 원본의 글꼴, 쪽 나눔, 도형, 결재란을 똑같이 재현하는 일에는 맞지 않습니다. 제출용 양식은 원본 프로그램에서 저장하세요.</p>
        <p>한글 파일은 HWP와 HWPX를 읽지만 저장은 HWPX로만 합니다. 도구마다 옮기지 못하는 내용이 다르므로 각 페이지에 한계를 적어 두었습니다. 변환한 뒤에는 표의 숫자와 마지막 문단을 원본과 비교하세요.</p>
      </section>
      <section className="guide-section">
        <h2>어떻게 만들고 운영하나요?</h2>
        <p>프로그램 코드는 Apache-2.0 라이선스로 <a href={REPOSITORY_URL} target="_blank" rel="noopener noreferrer" className="guide-editor-link">GitHub 저장소(새 탭)</a>에 공개되어 있습니다. 누구나 문서를 어떻게 처리하는지 확인할 수 있고, 바뀐 내용은 버전별 <a href={`${REPOSITORY_URL}/blob/main/CHANGELOG.md`} target="_blank" rel="noopener noreferrer" className="guide-editor-link">변경 기록(새 탭)</a>에 남깁니다.</p>
        <p>광고는 사용 가이드의 본문 페이지에만 싣습니다. 편집기와 변환 도구 화면에는 광고 코드를 넣지 않습니다.</p>
        <p>MDView는 한컴오피스, Microsoft Office, Google Docs의 공식 도구가 아닙니다.</p>
        <p>운영자: {siteInfo.operator.ko}<br />문의: <Link href={sitePaths.contact.ko} className="guide-editor-link">문의 방법 보기</Link></p>
      </section>
    </KoreanSitePageShell>
  );
}
