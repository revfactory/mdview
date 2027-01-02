import { DocxLimitError } from '../lib/docx-input';
import { HwpWordInputError, prepareHwpWordSource } from '../lib/hwp-word-input';
import { UnsupportedHwpWordTable } from '../lib/hwp-docx-table-grid';
import { markdownToDocx } from '../lib/markdown-to-docx';
import type { HwpWordWorkerResult } from '../lib/hwp-word-result';

function publish(result: HwpWordWorkerResult) {
  if (result.kind === 'ready') self.postMessage(result, { transfer: [result.bytes] });
  else self.postMessage(result);
}

self.onmessage = async (event: MessageEvent<unknown>) => {
  if (!event.isTrusted || event.origin !== '' || event.source !== null) return;
  const data = event.data;
  const english = !!data && typeof data === 'object' && 'locale' in data && data.locale === 'en'
    && 'source' in data && typeof data.source === 'string';
  const source = typeof data === 'string' ? data : english ? data.source : undefined;
  if (typeof source !== 'string') return;
  try {
    const { markdown } = prepareHwpWordSource(source);
    publish({ kind: 'ready', ...await markdownToDocx(markdown, { hwpTables: true, proofingLocale: english ? 'en' : 'ko' }) });
  } catch (error) {
    if (error instanceof UnsupportedHwpWordTable) publish({ kind: 'complex-table' });
    else if (error instanceof DocxLimitError) publish({ kind: 'limit' });
    else if ((error instanceof HwpWordInputError && error.code === 'empty') ||
      (error instanceof Error && error.message === 'empty')) publish({ kind: 'empty' });
    else publish({ kind: 'failed' });
  }
};
