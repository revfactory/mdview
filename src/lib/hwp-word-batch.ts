import { DOCX_MAX_INPUT } from './docx-input';
import { reservePortableBatchName, validateHwpBatch, HWP_BATCH_MAX_FILE_BYTES } from './hwp-batch';
import type { HwpWordWorkerResult } from './hwp-word-result';

export const HWP_WORD_BATCH_OUTPUT_MAX = 16 * 1024 * 1024;
const HWP_FORMAT = /\.(?:hwp|hwpx)$/i;

type Input = Pick<File, 'name' | 'size'>;
export type HwpWordBatchError = 'format' | 'size' | 'unreadable' | 'empty' | 'limit' | 'failed' | 'output-limit' | 'no-text' | 'timeout' | 'pdf-password' | 'pdf-range' | 'odt-writer-web';
type LocalDocumentBatchOutput<T extends 'docx' | 'hwpx' | 'markdown'> = { name: string; kind: T | 'markdown'; bytes: Uint8Array<ArrayBuffer>; warning: boolean; coverage?: string; advisory?: string };
export type LocalDocumentBatchItem<T extends 'docx' | 'hwpx' | 'markdown', E extends HwpWordBatchError = HwpWordBatchError> = { file: string; output: LocalDocumentBatchOutput<T> } | { file: string; error: E };
export type HwpWordBatchItem = LocalDocumentBatchItem<'docx'>;

type Dependencies<F extends Input> = {
  parse: (file: F, signal: AbortSignal) => Promise<{ content: string; warnings: string[]; hasNestedTables: boolean; omittedPictures?: true }>;
  write: (content: string, signal: AbortSignal) => Promise<HwpWordWorkerResult>;
  signal: AbortSignal;
  onProgress?: (complete: number, total: number) => void;
};

/** One parser or writer at a time. Preserve individual failures and original input order. */
export async function convertHwpWordBatch<F extends Input>(
  files: readonly F[], { parse, write, signal, onProgress }: Dependencies<F>,
): Promise<HwpWordBatchItem[]> {
  signal.throwIfAborted();
  validateHwpBatch(files);
  const items: HwpWordBatchItem[] = [];
  const names = new Set<string>();
  const encoder = new TextEncoder();
  let remaining = HWP_WORD_BATCH_OUTPUT_MAX;

  async function one(file: F): Promise<HwpWordBatchItem> {
    const fail = (error: HwpWordBatchError): HwpWordBatchItem => ({ file: file.name, error });
    if (!HWP_FORMAT.test(file.name)) return fail('format');
    if (!file.size || file.size > HWP_BATCH_MAX_FILE_BYTES) return fail('size');

    let parsed;
    try {
      parsed = await parse(file, signal);
    } catch {
      signal.throwIfAborted();
      return fail('unreadable');
    }
    signal.throwIfAborted();
    if (!parsed.content.trim()) return fail('empty');
    if (parsed.content.length > DOCX_MAX_INPUT) return fail('limit');
    const recovered = encoder.encode(parsed.content);
    if (recovered.byteLength > DOCX_MAX_INPUT) return fail('limit');

    let built: HwpWordWorkerResult;
    try {
      built = parsed.hasNestedTables ? { kind: 'complex-table' } : await write(parsed.content, signal);
    } catch {
      signal.throwIfAborted();
      return fail('failed');
    }
    signal.throwIfAborted();
    if (built.kind === 'empty' || built.kind === 'limit' || built.kind === 'failed') return fail(built.kind);
    const kind = built.kind === 'ready' ? 'docx' : 'markdown';
    const bytes = built.kind === 'ready' ? new Uint8Array(built.bytes) : recovered;
    if (!bytes.byteLength) return fail('failed');
    if (bytes.byteLength > remaining) return fail('output-limit');
    const name = reservePortableBatchName(file.name, names, kind === 'docx' ? 'hwp-to-docx' : 'hwp-to-md');
    remaining -= bytes.byteLength;
    return { file: file.name, output: {
      name, kind, bytes,
      warning: parsed.omittedPictures === true || (built.kind === 'ready' && (built.hasFallback || parsed.warnings.length > 0)),
      ...(parsed.omittedPictures ? { coverage: '그림은 옮기지 않았습니다. 원본에서 확인하세요.' } : {}),
    } };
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

export async function zipHwpWordBatch(items: readonly LocalDocumentBatchItem<'docx' | 'hwpx' | 'markdown'>[], signal: AbortSignal) {
  signal.throwIfAborted();
  const { default: JSZip } = await import('jszip');
  signal.throwIfAborted();
  const zip = new JSZip();
  for (const item of items) {
    if ('output' in item) zip.file(item.output.name, item.output.bytes, { createFolders: false });
  }
  // No recompression of the already-compressed DOCX entries.
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
  signal.throwIfAborted();
  return blob;
}
