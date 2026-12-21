import { conversionTools } from '@/lib/conversion-catalog';
import { localePaths, toolSectionPaths, type ToolLocale } from '@/lib/locale-paths';
import { ToolFavoritesProvider, ToolFavoriteShortcut } from './tool-favorites';

const titles = {
  mixedToMarkdown: { ko: '여러 문서 → 마크다운', en: 'Mixed files to Markdown' },
  hancomToPdf: { ko: '한글 HWP·HWPX 뷰어', en: 'HWP and HWPX viewer' },
  csvToXlsx: { ko: 'CSV·TSV → 엑셀', en: 'CSV or TSV to Excel' },
  markdownBatchToHancom: { ko: '마크다운 → 한글', en: 'Markdown to Hancom HWPX' },
  markdownToWord: { ko: '마크다운 → Word', en: 'Markdown to Word' },
} as const;

export function ResultToolFavorite({ tool, locale }: {
  tool: keyof typeof titles;
  locale: ToolLocale;
}) {
  const route = localePaths[tool][locale];
  // Only routes (not catalog descriptions) are passed to the client. Use the
  // same complete allowlist as the catalog when preserving earlier choices.
  const allowedRoutes = locale === 'ko'
    ? conversionTools.map(value => value.route)
    : Object.values({ ...localePaths, ...toolSectionPaths }).flatMap(value => value.en === '/en' ? [] : [value.en]);
  return (
    <ToolFavoritesProvider locale={locale} entries={[{ route, title: titles[tool][locale] }]} allowedRoutes={allowedRoutes}>
      <ToolFavoriteShortcut route={route} />
    </ToolFavoritesProvider>
  );
}
