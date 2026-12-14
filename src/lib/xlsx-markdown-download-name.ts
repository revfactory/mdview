// Keep the default local filename short and portable without losing the source or scope.
function namePart(value: string, fallback: string) {
  const cleaned = value.normalize('NFC')
    .replace(/[\p{C}<>:"/\\|?*]/gu, '_').replace(/^[. ]+|[. ]+$/g, '');
  return Array.from(cleaned).slice(0, 26).join('').replace(/[. ]+$/g, '') || fallback;
}

type DownloadScope = { sheet: string; range?: string } | { workbook: 'selected' | 'all'; converted: number };

export function xlsxMarkdownDownloadName(sourceName: string, scope: DownloadScope) {
  const source = namePart(sourceName.replace(/\.xlsx$/i, ''), 'workbook');
  const range = 'sheet' in scope && scope.range && /^[A-Z]{1,3}[1-9]\d{0,6}(?::[A-Z]{1,3}[1-9]\d{0,6})?$/.test(scope.range)
    ? '-' + scope.range.replace(':', '-') : '';
  const suffix = 'sheet' in scope
    ? namePart(scope.sheet, 'sheet') + range
    : scope.workbook === 'all' ? 'workbook' : `selected-${scope.converted}-sheets`;
  const stem = `${source}-${suffix}`;
  const portable = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)(?:\.|$)/i.test(stem)
    ? '_' + stem : stem;
  return portable + '.md';
}
