/** Browser-only HWP/HWPX batch policy; no document contents or names go to analytics. */
export const HWP_BATCH_MAX_FILES = 10;
export const HWP_BATCH_MAX_FILE_BYTES = 20 * 1024 * 1024;
export const HWP_BATCH_MAX_INPUT_BYTES = 50 * 1024 * 1024;
export const HWP_BATCH_MAX_OUTPUT_BYTES = 32 * 1024 * 1024;
const HWP_EXTENSION = /\.(?:hwp|hwpx)$/i;
const WINDOWS_DEVICE = /^(?:con|prn|aux|nul|com[1-9¹²³]|lpt[1-9¹²³])(?:\.|$)/i;

type BatchInput = Pick<File, 'name' | 'size'>;
type Converted = { content: string; warnings: string[]; omittedPictures?: true };
type BatchCode = 'format' | 'size' | 'empty' | 'output-limit' | 'unreadable' | 'legacy-hwpml';
export type HwpBatchItem =
  | { fileName: string; outputName: string; markdown: string; warnings: string[]; omittedPictures?: true; error?: never }
  | { fileName: string; error: BatchCode; outputName?: never; markdown?: never; warnings?: never; omittedPictures?: never };

export class HwpBatchLimitError extends Error {
  constructor(readonly code: 'count' | 'total-size') {
    super(code);
    this.name = 'HwpBatchLimitError';
  }
}

export const HWPML_PREFIX_BYTES = 1024;

export class LegacyHwpmlError extends Error {
  constructor() {
    super('legacy-hwpml');
    this.name = 'LegacyHwpmlError';
  }
}

/** Identify a recognizable UTF-8 HWPML 2.x header without parsing document XML. */
export function hasLegacyHwpmlHeader(bytes: ArrayBuffer): boolean {
  const prefix = new TextDecoder().decode(new Uint8Array(bytes, 0, Math.min(bytes.byteLength, HWPML_PREFIX_BYTES)));
  const opening = prefix.match(/^[\t\r\n ]*(?:<\?xml[\t\r\n ]+[^<>?]*\?>[\t\r\n ]*)?<HWPML((?:[\t\r\n ]+[A-Za-z_:][\w:.-]*[\t\r\n ]*=[\t\r\n ]*(?:"[^"<]*"|'[^'<]*'))*)[\t\r\n ]*>/);
  if (!opening) return false;
  const attributes = opening[1].matchAll(/[\t\r\n ]+([A-Za-z_:][\w:.-]*)[\t\r\n ]*=[\t\r\n ]*(?:"([^"<]*)"|'([^'<]*)')/g);
  const versions = Array.from(attributes).filter(attribute => attribute[1] === 'Version');
  return versions.length === 1 && /^2\.\d+$/.test(versions[0][2] ?? versions[0][3]);
}

export function validateHwpBatch(files: readonly BatchInput[]): void {
  if (!files.length || files.length > HWP_BATCH_MAX_FILES) throw new HwpBatchLimitError('count');
  let total = 0;
  for (const file of files) {
    if (!Number.isSafeInteger(file.size) || file.size < 0) throw new HwpBatchLimitError('total-size');
    total += file.size;
    if (total > HWP_BATCH_MAX_INPUT_BYTES) throw new HwpBatchLimitError('total-size');
  }
}

/** Flat, portable ZIP entry names. No directory paths or case-equivalent collisions. */
export function reserveBatchOutputName(fileName: string, used: Set<string>, reverse = false): string {
  return reservePortableBatchName(fileName, used, reverse ? 'md-to-hwpx' : 'hwp-to-md');
}

export function reservePortableBatchName(fileName: string, used: Set<string>, kind: 'hwp-to-md' | 'hwp-to-partial-md' | 'md-to-hwpx' | 'md-to-docx' | 'md-to-md' | 'md-to-txt' | 'hwp-to-docx' | 'docx-to-hwpx' | 'docx-to-md' | 'docx-to-partial-md' | 'odt-to-md' | 'odt-to-partial-md' | 'ods-to-md' | 'ods-to-partial-md' | 'pdf-to-hwpx' | 'pdf-to-docx' | 'pdf-to-md' | 'pdf-to-partial-md' | 'pptx-to-md' | 'pptx-to-partial-md' | 'xlsx-to-md' | 'xlsx-to-partial-md' | 'csv-to-md' | 'csv-to-partial-md' | 'tsv-to-md' | 'tsv-to-partial-md' | 'txt-to-md' | 'html-to-md' | 'html-to-partial-md'): string {
  const sanitized = fileName.normalize('NFC').replace(kind === 'md-to-docx' ? /\.(?:md|markdown|txt)$/i : (kind === 'md-to-hwpx' || kind === 'md-to-md' || kind === 'md-to-txt') ? /\.(?:md|markdown)$/i : kind.startsWith('docx-') ? /\.docx$/i : kind.startsWith('odt-') ? /\.odt$/i : kind.startsWith('ods-') ? /\.ods$/i : kind.startsWith('pdf-') ? /\.pdf$/i : kind.startsWith('pptx-') ? /\.pptx$/i : kind.startsWith('xlsx-') ? /\.xlsx$/i : kind.startsWith('csv-') ? /\.csv$/i : kind.startsWith('tsv-') ? /\.tsv$/i : kind === 'txt-to-md' ? /\.txt$/i : kind.startsWith('html-') ? /\.html?$/i : HWP_EXTENSION, '')
    // Remove control characters, bidi controls, and invalid Windows filename characters.
    .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069<>:"/\\|?*]/g, '_')
    .replace(/^[.\s]+|[.\s]+$/g, '');
  let stem = Array.from(sanitized).slice(0, 58).join('').replace(/[.\s]+$/g, '') || '문서';
  if (WINDOWS_DEVICE.test(stem)) stem = '_' + stem;
  if (kind.endsWith('-to-partial-md')) stem += '-partial';
  const extension = kind.endsWith('-to-hwpx') ? '.hwpx' : kind.endsWith('-to-docx') ? '.docx' : kind === 'md-to-txt' ? '.txt' : '.md';
  for (let index = 1; ; index++) {
    const name = stem + (index === 1 ? '' : ` (${index})`) + extension;
    const key = name.toLowerCase();
    if (!used.has(key)) {
      used.add(key);
      return name;
    }
  }
}

interface HwpBatchOptions<F extends BatchInput> {
  parse: (file: F, signal?: AbortSignal) => Promise<Converted>;
  signal?: AbortSignal;
  onProgress?: (completed: number, total: number) => void;
}

/** Use only one parser worker at a time to limit memory pressure on mobile. */
export async function convertHwpBatch<F extends BatchInput>(
  files: readonly F[],
  { parse, signal, onProgress }: HwpBatchOptions<F>,
): Promise<HwpBatchItem[]> {
  validateHwpBatch(files);
  const items: HwpBatchItem[] = [];
  const used = new Set<string>();
  const encoder = new TextEncoder();
  let remaining = HWP_BATCH_MAX_OUTPUT_BYTES;
  onProgress?.(0, files.length);
  for (const file of files) {
    signal?.throwIfAborted();
    let item: HwpBatchItem;
    if (!HWP_EXTENSION.test(file.name)) item = { fileName: file.name, error: 'format' };
    else if (!file.size || file.size > HWP_BATCH_MAX_FILE_BYTES) item = { fileName: file.name, error: 'size' };
    else {
      try {
        const result = await parse(file, signal);
        signal?.throwIfAborted();
        if (result.content.length > remaining) item = { fileName: file.name, error: 'output-limit' };
        else if (!result.content.trim()) item = { fileName: file.name, error: 'empty' };
        else {
          const size = encoder.encode(result.content).byteLength;
          if (size > remaining) item = { fileName: file.name, error: 'output-limit' };
          else {
            remaining -= size;
            item = { fileName: file.name, outputName: reserveBatchOutputName(file.name, used),
              markdown: result.content, warnings: result.warnings,
              ...(result.omittedPictures ? { omittedPictures: true } : {}) };
          }
        }
      } catch (error) {
        signal?.throwIfAborted();
        item = { fileName: file.name, error: error instanceof LegacyHwpmlError ? 'legacy-hwpml' : 'unreadable' };
      }
    }
    items.push(item);
    onProgress?.(items.length, files.length);
  }
  signal?.throwIfAborted();
  return items;
}
