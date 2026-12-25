/** Facts about the operator shown on the privacy, about and contact pages. Only the operator can change them; never guess. */
type Localized = { ko: string; en: string };
export const siteInfo: Record<'operator' | 'contactEmail' | 'privacyEffectiveDate' | 'analyticsRetention', Localized> = {
  /** Name shown as the operator and the person responsible for privacy requests; same as the maker card in the sidebar. */
  operator: { ko: '황민호', en: 'Minho Hwang' },
  /** For people without a GitHub account and for privacy requests; same as the maker card in the sidebar. */
  contactEmail: { ko: 'revfactory@gmail.com', en: 'revfactory@gmail.com' },
  /** Change this date whenever the policy text changes. */
  privacyEffectiveDate: { ko: '2026년 12월 26일', en: 'December 26, 2026' },
  /** Follows Google Analytics > Admin > Data retention: event data 2 months, user data 14 months, reset on new activity. */
  analyticsRetention: {
    ko: 'Google Analytics에서 쿠키나 이용자 식별자와 연결된 기록은 이벤트 데이터 2개월, 사용자 데이터 14개월 동안 보관합니다. 사용자 데이터의 기간은 다시 방문하면 그때부터 새로 계산합니다. 방문 수처럼 합산한 통계는 이 기간이 지난 뒤에도 남을 수 있습니다.',
    en: 'In Google Analytics, records linked to cookies or user identifiers are kept for 2 months (event data) and 14 months (user data). The user data period restarts when you visit again. Aggregated statistics, such as visit counts, may remain after these periods.',
  },
};

export const REPOSITORY_URL = 'https://github.com/revfactory/mdview';
export const ISSUES_URL = `${REPOSITORY_URL}/issues/new/choose`;
export const SECURITY_REPORT_URL = `${REPOSITORY_URL}/security/advisories/new`;
