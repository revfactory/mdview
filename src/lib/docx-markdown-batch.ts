import { DOCX_MAX_BYTES } from './docx-package';
import type { DocxMarkdownResult } from './docx-to-markdown';
import { reservePortableBatchName, validateHwpBatch } from './hwp-batch';
import { HWP_WORD_BATCH_OUTPUT_MAX, type HwpWordBatchError, type LocalDocumentBatchItem } from './hwp-word-batch';

type Input = Pick<File, 'name' | 'size'>;
type Options<F extends Input> = {
  read: (file: F, signal: AbortSignal) => Promise<DocxMarkdownResult>;
  signal: AbortSignal;
  locale?: 'ko' | 'en';
  onProgress?: (complete: number, total: number) => void;
};

/** Sequential browser extraction: failures are local to one file; abort discards the batch. */
export async function convertDocxMarkdownBatch<F extends Input>(
  files: readonly F[], { read, signal, onProgress, locale = 'ko' }: Options<F>,
): Promise<LocalDocumentBatchItem<'markdown'>[]> {
  signal.throwIfAborted();
  validateHwpBatch(files);
  const en = locale === 'en';
  const items: LocalDocumentBatchItem<'markdown'>[] = [];
  const names = new Set<string>();
  const encoder = new TextEncoder();
  let remaining = HWP_WORD_BATCH_OUTPUT_MAX;

  async function one(file: F): Promise<LocalDocumentBatchItem<'markdown'>> {
    const fail = (error: HwpWordBatchError) => ({ file: file.name, error });
    if (!/\.docx$/i.test(file.name)) return fail('format');
    if (!file.size || file.size > DOCX_MAX_BYTES) return fail('size');
    let result: DocxMarkdownResult;
    try {
      result = await read(file, signal);
    } catch (e) {
      signal.throwIfAborted();
      const code = e instanceof Error ? e.message : '';
      return fail(code === 'DOCX_EMPTY' ? 'empty' : code === 'DOCX_SIZE' ? 'limit' : 'unreadable');
    }
    signal.throwIfAborted();
    if (!result.markdown.trim()) return fail('empty');
    if (result.markdown.length > remaining) return fail('output-limit');
    const bytes = encoder.encode(result.markdown);
    if (bytes.length > remaining) return fail('output-limit');

    const coverage = [
      result.omitted.includes('table') ? (en ? 'Complex table structure could not be preserved.' : '복잡한 표의 구조를 옮기지 못했습니다.') : '',
      result.omitted.includes('objects') ? (en ? 'Some content such as images or footnotes could not be extracted.' : '이미지·각주 등 일부 본문 요소를 옮기지 못했습니다.') : '',
      result.omitted.includes('revision') ? (en ? 'Tracked changes could not be extracted.' : '추적된 변경 내용을 옮기지 못했습니다.') : '',
    ].filter(Boolean).join(' ');
    const advisory = [
      result.omitted.includes('format') ? (en ? 'Some formatting or link destinations were omitted.' : '일부 서식 또는 링크 주소를 생략했습니다.') : '',
      result.addedTableHeaders ? (en ? 'Column labels were added to tables without a header.' : '머리글이 없는 표에 열 이름을 추가했습니다.') : '',
    ].filter(Boolean).join(' ');
    const warning = Boolean(coverage);
    const name = reservePortableBatchName(file.name, names, warning ? 'docx-to-partial-md' : 'docx-to-md');
    remaining -= bytes.length;
    return { file: file.name, output: { name, kind: 'markdown', bytes, warning, coverage: coverage || undefined, advisory: advisory || undefined } };
  }

  onProgress?.(0, files.length);
  for (const file of files) {
    signal.throwIfAborted();
    const item = await one(file);
    signal.throwIfAborted();
    items.push(item);
    onProgress?.(items.length, files.length);
  }
  signal.throwIfAborted();
  return items;
}
