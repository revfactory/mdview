import { marked } from 'marked';
import { checkDocxInput, docxFilename } from './docx-input';
import { HWP_BATCH_MAX_FILE_BYTES, reserveBatchOutputName } from './hwp-batch';

const EXTENSION = /\.(hwp|hwpx)$/i;

export class HwpWordInputError extends Error {
  constructor(readonly code: 'format' | 'size' | 'empty') {
    super(code);
    this.name = 'HwpWordInputError';
  }
}

export function hwpWordFileDetails(file: Pick<File, 'name' | 'size'>) {
  const format = EXTENSION.exec(file.name)?.[1].toLowerCase() as 'hwp' | 'hwpx' | undefined;
  if (!format) throw new HwpWordInputError('format');
  if (!Number.isSafeInteger(file.size) || file.size <= 0 || file.size > HWP_BATCH_MAX_FILE_BYTES) {
    throw new HwpWordInputError('size');
  }
  return {
    format,
    docxName: docxFilename(file.name.replace(EXTENSION, '')),
    markdownName: reserveBatchOutputName(file.name, new Set()),
  };
}

export function prepareHwpWordSource(markdown: string) {
  checkDocxInput(markdown);
  const tokens = marked.lexer(markdown.replace(/^\uFEFF/, ''), { gfm: true });
  if (!tokens.some(t => t.type !== 'space' && t.type !== 'def' && t.type !== 'hr')) {
    throw new HwpWordInputError('empty');
  }
  let hasComplexTable = false;
  marked.walkTokens(tokens, t => {
    // The HWP parser emits HTML for merged/nested tables. Do not pass
    // table tags to the DOCX exporter's literal unsupported-HTML path.
    if (t.type === 'html' && /<table(?:\s|>)/i.test(t.raw)) hasComplexTable = true;
  });
  return { markdown, hasComplexTable };
}
