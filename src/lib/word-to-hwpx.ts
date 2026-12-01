import { Marked } from 'marked';
import { convertDocxFile } from './docx-to-markdown';
import { HWPX_BATCH_MAX_FILE_BYTES, HWPX_BATCH_MAX_OUTPUT_BYTES } from './hwpx-batch';
import { generateBatchHwpx } from './hwpx-batch-browser';
import { wordHwpxDetails } from './word-to-hwpx-input';

export type WordHwpxResult =
  | { kind: 'hwpx'; bytes: ArrayBuffer; hasFormattingLimits: boolean }
  | { kind: 'markdown'; markdown: string; reason: 'unsupported' | 'size' };

const inline = new Marked({ gfm: true, async: false });

export function renderRectangularWordTable(rows: readonly (readonly string[])[], hasHeader: boolean): string {
  // The DOCX extractor escapes user text before generating this inline Markdown.
  // Write actual source rows instead of a synthetic Markdown heading row.
  return '<table>' + rows.map((row, n) => {
    const tag = hasHeader && n === 0 ? 'th' : 'td';
    return '<tr>' + row.map(value => '<' + tag + '>' +
      inline.parseInline(value, { async: false }) + '</' + tag + '>').join('') + '</tr>';
  }).join('') + '</table>';
}

export async function convertWordToHwpx(file: File, signal: AbortSignal): Promise<WordHwpxResult> {
  wordHwpxDetails(file);
  const { markdown, omitted } = await convertDocxFile(file, signal, { strictContent: true, renderRectangularTable: renderRectangularWordTable });
  signal.throwIfAborted();
  if (omitted.some(kind => kind === 'objects' || kind === 'revision' || kind === 'table')) {
    return { kind: 'markdown', reason: 'unsupported', markdown };
  }
  if (markdown.length > HWPX_BATCH_MAX_FILE_BYTES || new TextEncoder().encode(markdown).length > HWPX_BATCH_MAX_FILE_BYTES) {
    return { kind: 'markdown', reason: 'size', markdown };
  }
  const bytes = await generateBatchHwpx(markdown, signal);
  signal.throwIfAborted();
  if (!bytes.byteLength || bytes.byteLength > HWPX_BATCH_MAX_OUTPUT_BYTES) throw new Error('HWPX_SIZE');
  return { kind: 'hwpx', bytes, hasFormattingLimits: omitted.includes('format') };
}
