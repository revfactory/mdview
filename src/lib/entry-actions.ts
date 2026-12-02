/** Only fixed product actions and sources may enter analytics. Never forward query text. */
export const ENTRY_ACTIONS = ['new', 'sample', 'import-hwp', 'import-markdown', 'import-markdown-batch', 'import-pdf', 'paste-markdown', 'open-documents'] as const;
export type EntryAction = (typeof ENTRY_ACTIONS)[number];
export const ENTRY_SOURCES = ['home', 'direct', 'hwp-to-markdown', 'hwp-to-pdf', 'markdown-to-hwpx', 'markdown-to-pdf', 'markdown-editor', 'markdown-cheatsheet', 'markdown-batch-import', 'pdf-to-markdown'] as const;
export type EntrySource = (typeof ENTRY_SOURCES)[number];
export const OPEN_DOCUMENTS_HREF = '/?action=open-documents';
export function readEntryAction(params: URLSearchParams): { action: EntryAction; source: EntrySource } | null {
  const action = params.get('action');
  if (!ENTRY_ACTIONS.some((value) => value === action)) return null;
  const source = params.get('source');
  return { action: action as EntryAction, source: ENTRY_SOURCES.some((value) => value === source) ? source as EntrySource : 'direct' };
}

/** The print guides promise the visual print path, not a preference change on other imports. */
export function shouldOpenPrintImportVisually(
  action: 'import-hwp' | 'import-markdown',
  source: EntrySource | null,
  chunkCount: number | null,
): boolean {
  return chunkCount === null && (
    (action === 'import-hwp' && source === 'hwp-to-pdf') ||
    (action === 'import-markdown' && source === 'markdown-to-pdf')
  );
}
