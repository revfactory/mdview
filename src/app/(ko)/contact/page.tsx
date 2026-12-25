import type { Metadata } from 'next';
import Link from 'next/link';
import { KoreanSitePageShell } from '@/components/growth/site-page-shell';
import { localizedAlternates, sitePaths } from '@/lib/locale-paths';
import { ISSUES_URL, SECURITY_REPORT_URL, siteInfo } from '@/lib/site-info';
import '../guides/guides.css';

const title = '문의하기: 오류 신고와 기능 제안 | MDView';
const description = 'MDView의 변환 오류를 알리거나 기능을 제안하는 방법, 문서 내용을 공개하지 않고 신고하는 방법과 보안 문제를 비공개로 알리는 곳을 안내합니다.';
const alternates = localizedAlternates('contact', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

export default function ContactPage() {
  return (
    <KoreanSitePageShell enHref={sitePaths.contact.en}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">MDView 사이트 정보</p>
        <h1>문의하기</h1>
        <p className="guide-lead">변환이 잘못됐거나 필요한 기능이 있으면 GitHub 이슈로 알려 주세요. 글을 쓰려면 GitHub 계정이 필요합니다.</p>
        <div className="guide-actions mt-6">
          <a href={ISSUES_URL} target="_blank" rel="noopener noreferrer" className="guide-button">GitHub에서 문의하기 (새 탭)</a>
        </div>
      </header>
      <section className="guide-section">
        <h2>올리기 전에 문서 내용을 지워 주세요</h2>
        <p>GitHub 이슈는 누구나 볼 수 있습니다. 실제 문서, 개인정보가 보이는 화면, 사람이나 회사 이름이 들어간 파일 이름을 올리지 마세요. 같은 문제가 생기는 짧은 가상 문서를 새로 만들어 첨부하면 가장 안전합니다.</p>
      </section>
      <section className="guide-section">
        <h2>이런 정보가 있으면 원인을 찾기 쉽습니다</h2>
        <ul className="guide-bullets">
          <li>문제가 생긴 페이지: 예를 들어 ‘Word → 한글 변환’</li>
          <li>접속한 주소가 mdview.kr인지 www.mdview.kr인지</li>
          <li>브라우저와 기기: 예를 들어 Windows의 Chrome, iPhone의 Safari</li>
          <li>파일 형식과 대략적인 크기, 화면에 나온 안내 문구</li>
          <li>기대한 결과와 실제 결과</li>
        </ul>
      </section>
      <section className="guide-section">
        <h2>저장한 문서가 보이지 않을 때</h2>
        <p>브라우저 데이터를 지우지 말고 먼저 <Link href="/guides/markdown-editor#document-storage" className="guide-editor-link">저장한 문서를 찾는 방법</Link>을 확인하세요. mdview.kr과 www.mdview.kr은 저장소가 달라서, 다른 주소로 접속하면 목록이 비어 보일 수 있습니다. 문서는 이용자의 브라우저에만 있으므로 운영자가 대신 찾아 드릴 수 없습니다.</p>
      </section>
      <section className="guide-section">
        <h2>보안 문제는 비공개로 알려 주세요</h2>
        <p>다른 이용자에게 피해를 줄 수 있는 취약점은 공개 이슈에 쓰지 말고 <a href={SECURITY_REPORT_URL} target="_blank" rel="noopener noreferrer" className="guide-editor-link">GitHub 비공개 신고(새 탭)</a>를 이용하세요.</p>
      </section>
      <section className="guide-section">
        <h2>GitHub 계정이 없거나 공개하기 어려운 문의</h2>
        <p>이메일: <a href={`mailto:${siteInfo.contactEmail.ko}`} className="guide-editor-link">{siteInfo.contactEmail.ko}</a><br />운영자: {siteInfo.operator.ko}</p>
        <p>개인정보와 관련된 문의도 이 연락처로 받습니다. 처리하는 정보의 종류는 <Link href={sitePaths.privacy.ko} className="guide-editor-link">개인정보처리방침</Link>에 있습니다.</p>
      </section>
    </KoreanSitePageShell>
  );
}
