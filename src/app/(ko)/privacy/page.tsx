import type { Metadata } from 'next';
import Link from 'next/link';
import { KoreanSitePageShell } from '@/components/growth/site-page-shell';
import { localizedAlternates, sitePaths } from '@/lib/locale-paths';
import { siteInfo } from '@/lib/site-info';
import '../guides/guides.css';

const title = '개인정보처리방침 | MDView';
const description = 'MDView에서 문서가 저장되는 곳, 접속할 때 Vercel·Google·jsDelivr로 전달되는 정보, 쿠키와 광고 설정을 바꾸는 방법을 설명합니다.';
const alternates = localizedAlternates('privacy', 'ko');
export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary_large_image', title, description, images: ['/banner.png'] },
};

function External({ href, children }: { href: string; children: React.ReactNode }) {
  return <a href={href} target="_blank" rel="noopener noreferrer" className="guide-editor-link">{children} (새 탭)</a>;
}

export default function PrivacyPage() {
  return (
    <KoreanSitePageShell enHref={sitePaths.privacy.en}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">MDView 사이트 정보</p>
        <h1>개인정보처리방침</h1>
        <p className="guide-lead">MDView(mdview.kr, www.mdview.kr)를 이용할 때 어떤 정보가 어디에 남고 어디로 전달되는지 설명합니다.</p>
        <p className="guide-outcome">시행일: {siteInfo.privacyEffectiveDate.ko}</p>
      </header>
      <section className="guide-section">
        <h2>먼저 요약하면</h2>
        <ul className="guide-bullets">
          <li>열거나 변환하는 문서의 내용은 MDView 서버로 보내지 않습니다. 변환은 이용자의 브라우저에서 실행됩니다.</li>
          <li>회원가입이 없습니다. 이름, 이메일 주소, 비밀번호, 결제 정보를 받지 않습니다.</li>
          <li>페이지를 보여 주고 이용 통계를 내고 광고를 싣는 과정에서 IP 주소와 브라우저 정보 같은 접속 정보는 아래의 외부 서비스로 전달됩니다.</li>
        </ul>
      </section>
      <section className="guide-section">
        <h2>1. 문서와 설정은 브라우저에 저장됩니다</h2>
        <p>편집기에서 만든 문서와 폴더, 편집기로 연 PDF 원본은 이용자 브라우저의 저장소(IndexedDB)에 들어갑니다. 화면 테마, 사이드바 상태, 보기 방식과 즐겨찾기한 도구는 같은 브라우저의 로컬 저장소에 남습니다. 운영자는 이 저장소를 볼 수 없고, 지워진 문서를 되살릴 수도 없습니다.</p>
        <p>변환 도구 페이지에서 만든 결과는 ‘편집기에서 열기’나 ‘편집용 사본 저장’처럼 저장하는 버튼을 눌렀을 때만 이 저장소에 추가됩니다.</p>
        <p>문서는 이용자가 지우거나 브라우저의 사이트 데이터를 지울 때까지 남습니다. mdview.kr과 www.mdview.kr은 저장소가 서로 다르고, 다른 기기나 브라우저로 옮겨지지 않습니다.</p>
      </section>
      <section className="guide-section">
        <h2>2. 접속할 때 외부 서비스로 전달되는 정보</h2>
        <div className="guide-table-scroll" role="region" tabIndex={0} aria-label="외부 서비스별 전달 정보">
          <table className="guide-table">
            <thead><tr><th scope="col">서비스</th><th scope="col">쓰는 이유</th><th scope="col">전달되는 정보</th></tr></thead>
            <tbody>
              <tr><th scope="row">Vercel</th><td>사이트 호스팅. 페이지와 파일을 전달합니다.</td><td>IP 주소, 요청한 페이지 주소, 브라우저와 기기 정보</td></tr>
              <tr><th scope="row">Google Analytics</th><td>방문 수와 기능 이용 횟수를 셉니다.</td><td>방문한 페이지의 주소와 제목, 이전 페이지, 화면 크기, 언어, 브라우저와 운영체제, 스크롤이나 ‘변환 완료’ 같은 동작의 종류, IP 주소에서 추정한 대략적인 지역. 방문을 구분하려고 쿠키(_ga, _ga_로 시작하는 쿠키)를 저장합니다.</td></tr>
              <tr><th scope="row">Google 애드센스</th><td>사용 가이드 글에 광고를 싣습니다. 다른 화면에서는 불러오지 않습니다.</td><td>IP 주소, 페이지 주소, 브라우저 정보, 쿠키와 광고용 식별자. 아래 ‘광고와 쿠키’에서 설명합니다.</td></tr>
              <tr><th scope="row">jsDelivr</th><td>한국어 화면의 글꼴(Pretendard)을 불러옵니다.</td><td>IP 주소, 브라우저 정보, 글꼴을 요청한 사이트 주소</td></tr>
            </tbody>
          </table>
        </div>
        <p>MDView가 Google Analytics로 보내는 이용 기록에는 문서 본문과 파일 이름을 넣지 않습니다. 다만 편집기에서 인쇄하거나 PDF로 저장하는 동안에는 브라우저 탭 제목이 문서 제목으로 잠시 바뀝니다. 그 순간 통계가 전송되면 문서 제목이 페이지 제목으로 함께 기록될 수 있습니다.</p>
        <p>문서에 다른 사이트의 이미지 주소가 들어 있으면 편집기가 그림을 보여 주려고 그 사이트에 이미지를 요청합니다. 이때 해당 사이트에 IP 주소와 브라우저 정보가 전달됩니다.</p>
        <p>이 서비스들은 한국 밖의 서버에서 정보를 처리할 수 있습니다. 각 서비스의 처리 방식은 <External href="https://vercel.com/legal/privacy-notice">Vercel 개인정보 고지</External>, <External href="https://policies.google.com/privacy?hl=ko">Google 개인정보처리방침</External>, <External href="https://www.jsdelivr.com/terms/privacy-policy">jsDelivr 개인정보처리방침</External>에서 확인할 수 있습니다.</p>
      </section>
      <section className="guide-section" id="ads">
        <h2>3. 광고와 쿠키</h2>
        <p>사용 가이드의 본문 페이지는 Google 애드센스 코드를 불러옵니다. 그 페이지를 열면 광고가 보이지 않더라도 Google에 IP 주소, 페이지 주소, 브라우저 정보가 전달될 수 있습니다.</p>
        <ul className="guide-bullets">
          <li>Google을 비롯한 제3자 광고 사업자는 쿠키를 사용해, 이용자가 이 사이트나 다른 사이트를 방문한 기록을 바탕으로 광고를 보여 줍니다.</li>
          <li>Google은 광고 쿠키를 이용해 Google과 파트너가 이 사이트와 인터넷의 다른 사이트 방문 기록에 맞는 광고를 보여 줄 수 있게 합니다.</li>
          <li>광고를 보여 주고 효과를 재고 부정 클릭을 막는 과정에서 쿠키, 웹 비콘, IP 주소, 그 밖의 식별자가 사용될 수 있습니다.</li>
          <li>편집기와 변환 도구 화면에는 광고 코드를 넣지 않습니다. 문서의 내용을 광고에 이용하지 않습니다.</li>
        </ul>
        <p>자세한 내용은 <External href="https://policies.google.com/technologies/partner-sites?hl=ko">Google이 파트너 사이트에서 정보를 사용하는 방법</External>과 <External href="https://policies.google.com/technologies/ads?hl=ko">Google의 광고 기술 안내</External>에 있습니다.</p>
      </section>
      <section className="guide-section">
        <h2>4. 이용자가 직접 바꿀 수 있는 것</h2>
        <ul className="guide-bullets">
          <li><strong>맞춤 광고 끄기:</strong> <External href="https://adssettings.google.com/?hl=ko">Google 광고 설정</External>에서 끌 수 있습니다. 꺼도 광고 자체는 보일 수 있습니다. 다른 광고 사업자의 맞춤 광고는 <External href="https://optout.aboutads.info/">aboutads.info</External>에서 거부할 수 있습니다.</li>
          <li><strong>방문 통계 거부:</strong> <External href="https://tools.google.com/dlpage/gaoptout?hl=ko">Google Analytics 차단 부가기능</External>을 설치하세요. 통계를 막아도 편집과 변환은 그대로 됩니다.</li>
          <li><strong>쿠키 삭제와 차단:</strong> 브라우저 설정에서 할 수 있습니다. ‘사이트 데이터 삭제’는 쿠키와 함께 이 브라우저에 저장한 문서도 지웁니다. 먼저 편집기의 ‘문서 백업’으로 내려받으세요.</li>
          <li><strong>문서 삭제:</strong> 편집기의 문서 목록에서 지우면 이 브라우저의 저장소에서 삭제됩니다.</li>
        </ul>
      </section>
      <section className="guide-section">
        <h2>5. 보관 기간</h2>
        <p>브라우저에 저장된 문서와 설정은 이용자가 지울 때까지 남습니다. Google Analytics 쿠키는 브라우저에 따라 최장 2년 동안 남습니다. Google Analytics에 쌓인 이용 기록의 보관 기간은 {siteInfo.analyticsRetention.ko}입니다. Vercel과 jsDelivr의 접속 기록은 각 회사의 방침에 따라 보관됩니다.</p>
      </section>
      <section className="guide-section">
        <h2>6. 문의와 방침 변경</h2>
        <p>운영자 및 개인정보 문의 담당: {siteInfo.operator.ko}<br />개인정보 문의 이메일: <a href={`mailto:${siteInfo.contactEmail.ko}`} className="guide-editor-link">{siteInfo.contactEmail.ko}</a></p>
        <p>정보의 열람, 삭제, 처리 정지를 요청하거나 이 방침에 대해 물어볼 때 위 연락처를 이용하세요. MDView는 회원 정보가 없어 요청한 분의 기록을 찾지 못할 수 있습니다. 일반 문의는 <Link href={sitePaths.contact.ko} className="guide-editor-link">문의 페이지</Link>를 참고하세요.</p>
        <p>사용하는 서비스나 전달되는 정보가 달라지면 이 페이지를 고치고 시행일을 바꿉니다.</p>
      </section>
    </KoreanSitePageShell>
  );
}
