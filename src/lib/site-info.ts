/**
 * Facts only the operator can supply. The pages show the marker until it is replaced here;
 * do not fill these from commit metadata or guess them.
 */
export const UNCONFIRMED = { ko: '[확인 필요]', en: '[To be confirmed]' } as const;

type Localized = { ko: string; en: string };
export const siteInfo: Record<'operator' | 'contactEmail' | 'privacyEffectiveDate' | 'analyticsRetention', Localized> = {
  /** Name shown as the operator and the person responsible for privacy requests. */
  operator: UNCONFIRMED,
  /** Private contact for people without a GitHub account and for privacy requests. */
  contactEmail: UNCONFIRMED,
  privacyEffectiveDate: UNCONFIRMED,
  /** Google Analytics > Admin > Data retention. */
  analyticsRetention: UNCONFIRMED,
};

export const REPOSITORY_URL = 'https://github.com/revfactory/mdview';
export const ISSUES_URL = `${REPOSITORY_URL}/issues/new/choose`;
export const SECURITY_REPORT_URL = `${REPOSITORY_URL}/security/advisories/new`;
