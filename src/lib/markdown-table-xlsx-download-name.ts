/** Name a workbook after the converted file, not a later selection. */
export function markdownTableXlsxDownloadName(sourceName?: string, sheet?: number) {
  const original = (sourceName ?? '').replace(/\.(md|markdown|txt)$/i, '').normalize('NFC')
    .replace(/[\p{C}<>:"/\\|?*]/gu, '_').replace(/^[. ]+|[. ]+$/g, '');
  // 44 code points use at most 176 UTF-8 bytes, leaving room for the suffix.
  const stem = Array.from(original).slice(0, 44).join('').replace(/[. ]+$/g, '') || 'markdown-table';
  const suffix = sheet === undefined ? '' : `-sheet-${sheet}`;
  const name = stem + suffix;
  const safe = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³]|conin\$|conout\$)(?:\.|$)/i.test(name) ? '_' + name : name;
  return safe + '.xlsx';
}
