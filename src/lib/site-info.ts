/** Facts about the operator shown on the privacy, about and contact pages. Only the operator can change them; never guess. */
export const UNCONFIRMED = { ko: '[확인 필요]', en: '[To be confirmed]' } as const;

type Localized = { ko: string; en: string };
export const siteInfo: Record<'operator' | 'contactEmail' | 'privacyEffectiveDate' | 'analyticsRetention', Localized> = {
  /** Name shown as the operator and the person responsible for privacy requests; same as the maker card in the sidebar. */
  operator: { ko: '황민호', en: 'Minho Hwang' },
  /** For people without a GitHub account and for privacy requests; same as the maker card in the sidebar. */
  contactEmail: { ko: 'revfactory@gmail.com', en: 'revfactory@gmail.com' },
  /** Change this date whenever the policy text changes. */
  privacyEffectiveDate: { ko: '2026년 12월 26일', en: 'December 26, 2026' },
  /** Google Analytics > Admin > Data retention. */
  analyticsRetention: UNCONFIRMED,
};

export const REPOSITORY_URL = 'https://github.com/revfactory/mdview';
export const ISSUES_URL = `${REPOSITORY_URL}/issues/new/choose`;
export const SECURITY_REPORT_URL = `${REPOSITORY_URL}/security/advisories/new`;
