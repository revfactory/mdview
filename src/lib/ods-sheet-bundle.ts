import type { OdsBook } from './ods-to-markdown';

export const ODS_BUNDLE_MAX_SHEETS = 10;
const ODS_BUNDLE_MAX_OUTPUT = 2 * 1024 * 1024;

type Skip = 'empty' | 'complex' | 'limit' | 'unreadable';
type SheetOutcome =
  | { index: number; label: string; filename: string; warnings: boolean; oneRowAsData?: true }
  | { index: number; label: string; skipped: Skip };

function skipReason(error: unknown): Skip {
  switch (error instanceof Error ? error.message : '') {
    case 'ODS_EMPTY': return 'empty';
    case 'ODS_COMPLEX': return 'complex';
    case 'ODS_LIMIT': return 'limit';
    default: return 'unreadable';
  }
}

export async function prepareOdsSheetBundle(
  book: OdsBook, indices: readonly number[], firstRowHeader: boolean, locale: 'ko' | 'en',
  signal?: AbortSignal, betweenSheets?: () => Promise<void>,
) {
  const selected = [...new Set(indices)].sort((a, b) => a - b);
  if (selected.length < 2 || selected.length > ODS_BUNDLE_MAX_SHEETS ||
      selected.some(i => !Number.isInteger(i) || i < 0 || i >= book.names.length)) {
    throw new Error('ODS_BUNDLE_SELECTION');
  }
  const outcomes: SheetOutcome[] = [];
  const entries: { filename: string; bytes: Uint8Array }[] = [];
  const encoder = new TextEncoder();
  let remaining = ODS_BUNDLE_MAX_OUTPUT;
  for (const index of selected) {
    await betweenSheets?.();
    signal?.throwIfAborted();
    const label = book.names[index];
    try {
      let result;
      let oneRowAsData = false;
      try {
        result = book.convert(index, firstRowHeader, locale, signal);
      } catch (error) {
        signal?.throwIfAborted();
        if (!firstRowHeader || !(error instanceof Error) || error.message !== 'ODS_HEADER') throw error;
        // Keep the only row as data; preserve the user's header setting for other sheets.
        result = book.convert(index, false, locale, signal);
        oneRowAsData = true;
      }
      signal?.throwIfAborted();
      const bytes = encoder.encode(result.markdown);
      if (bytes.byteLength > remaining) {
        outcomes.push({ index, label, skipped: 'limit' });
        continue;
      }
      remaining -= bytes.byteLength;
      // Visible ordinal prevents duplicate or case-insensitive collisions after sanitizing labels.
      const stem = Array.from(label.normalize('NFC').replace(/[\p{C}<>:"/\\|?*]/gu, '_')
        .replace(/^[. ]+|[. ]+$/g, '')).slice(0, 50).join('').replace(/[. ]+$/g, '');
      const filename = `sheet-${String(index + 1).padStart(2, '0')}${stem ? '-' + stem : ''}.md`;
      entries.push({ filename, bytes });
      outcomes.push({ index, label, filename, warnings: result.warnings, ...(oneRowAsData ? { oneRowAsData: true } : {}) });
    } catch (error) {
      signal?.throwIfAborted();
      outcomes.push({ index, label, skipped: skipReason(error) });
    }
  }
  return { entries, outcomes };
}
