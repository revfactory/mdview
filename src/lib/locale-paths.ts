export const SITE_ORIGIN = 'https://www.mdview.kr';

export const localePaths = {
  home: { ko: '/', en: '/en' },
  markdownToWord: { ko: '/tools/markdown-to-docx', en: '/en/tools/markdown-to-docx' },
} as const;

type Page = keyof typeof localePaths;
export function localizedAlternates(page: Page, locale: 'ko' | 'en') {
  const paths = localePaths[page];
  const ko = new URL(paths.ko, SITE_ORIGIN).href;
  const en = new URL(paths.en, SITE_ORIGIN).href;
  return { canonical: locale === 'ko' ? ko : en, languages: { ko, en, 'x-default': ko } };
}
