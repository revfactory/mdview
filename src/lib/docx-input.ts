export const DOCX_MAX_INPUT = 256 * 1024;
export const DOCX_MIME = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
export const DOCX_FILE_PATTERN = /\.(md|markdown|txt)$/i;

export class DocxLimitError extends Error {}

export function checkDocxInput(input: string) {
  if (input.length > DOCX_MAX_INPUT || new TextEncoder().encode(input).length > DOCX_MAX_INPUT) {
    throw new DocxLimitError('input-size');
  }
}

// A complete, explicitly tagged Markdown block may be copied from a chat.
// Never infer from untagged blocks or mixed documents; keep the inner bytes.
export function docxMarkdownFence(input: string): string | undefined {
  if (input.length > DOCX_MAX_INPUT) return;
  const text = input.replace(/^\uFEFF/, '');
  let fence: string | undefined;
  let start = 0;
  for (const line of text.matchAll(/([^\r\n]*)(\r\n|[\r\n]|$)/g)) {
    if (fence === undefined) {
      if (/^[ \t]*$/.test(line[1])) continue;
      fence = /^ {0,3}(`{3,}|~{3,})[ \t]*(?:md|markdown)[ \t]*$/i.exec(line[1])?.[1];
      if (!fence || !line[2]) return;
      start = line.index + line[0].length;
      continue;
    }
    const close = /^ {0,3}(`{3,}|~{3,})[ \t]*$/.exec(line[1])?.[1];
    if (!close || close[0] !== fence[0] || close.length < fence.length) continue;
    if (!/^[ \t\r\n]*$/.test(text.slice(line.index + line[0].length))) return;
    const inner = text.slice(start, line.index);
    return inner.trim() ? inner : undefined;
  }
}

// Offer an opt-in for a conventional, small leading YAML metadata block.
// This is a boundary check, not a YAML parser. The input itself is never edited.
export function docxBodyWithoutFrontMatter(input: string): string | undefined {
  if (input.length > DOCX_MAX_INPUT) return;
  const text = input.replace(/^\uFEFF/, '');
  const head = text.slice(0, 8192);
  const opening = /^---[ \t]*(?:\r\n|[\r\n])/.exec(head);
  if (!opening) return;
  let hasKey = false;
  for (const line of head.slice(opening[0].length).matchAll(/([^\r\n]*)(\r\n|[\r\n]|$)/g)) {
    if (/^(?:---|\.\.\.)[ \t]*$/.test(line[1])) {
      if (!hasKey || !line[2]) return;
      const body = text.slice(opening[0].length + line.index + line[0].length);
      return body.trim() ? body : undefined;
    }
    if (/^[\p{L}_][\p{L}\p{N}_. -]{0,63}:(?:[ \t]|$)/u.test(line[1])) hasKey = true;
    else if (!/^(?:[ \t]*$|[ \t]|#)/.test(line[1]) &&
      !(hasKey && /^-[ \t]/.test(line[1]))) return;
  }
}

export function markdownExportFilename(name: string | undefined, extension: 'docx' | 'html' | 'md') {
  const clean = (name ?? '').replace(DOCX_FILE_PATTERN, '').normalize('NFC')
    .replace(/[\p{C}<>:"/\\|?*]/gu, '_').trim().replace(/^[. ]+|[. ]+$/g, '');
  // Limit bytes as well as glyphs: long Korean names can exceed a 255-byte
  // file-system component even when they are fewer than 100 characters.
  const encoder = new TextEncoder();
  let size = 0;
  let stem = '';
  for (const c of Array.from(clean).slice(0, 100)) {
    size += encoder.encode(c).length;
    if (size > 180) break;
    stem += c;
  }
  stem = stem.replace(/[. ]+$/g, '');
  const safe = /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(stem) ? `_${stem}` : stem;
  return `${safe || 'MDView'}.${extension}`;
}

export function docxFilename(name?: string) {
  return markdownExportFilename(name, 'docx');
}
