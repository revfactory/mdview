import type { LocalDocumentBatchItem } from './hwp-word-batch';
import { fenceFor, safeLabel } from './source-bundle-text';

export const LOCAL_MARKDOWN_BUNDLE_MAX_BYTES = 2 * 1024 * 1024;

type Bundle = { kind: 'too-few' | 'size' } | { kind: 'ready'; blob: Blob; text?: string };

// Use original output bytes, not re-encoded strings, so each embedded payload
// matches the exact separate download. Reuse the decoded text for clipboard callers.
export function makeLocalMarkdownBundle(
  items: readonly LocalDocumentBatchItem<'docx' | 'hwpx' | 'markdown'>[],
  includeText = false,
  locale: 'ko' | 'en' = 'ko',
): Bundle {
  const complete = items.flatMap(item => 'output' in item && item.output.kind === 'markdown' && !item.output.warning
    ? [{ file: item.file, bytes: item.output.bytes }] : []);
  if (complete.length < 2) return { kind: 'too-few' };
  const encoder = new TextEncoder();
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  const header = locale === 'en'
    ? `# Markdown document bundle\n\nComplete: ${complete.length} · Excluded: ${items.length - complete.length}\n`
    : `# 문서 마크다운 묶음\n\n변환 완료 ${complete.length}개 · 제외 ${items.length - complete.length}개\n`;
  let remaining = LOCAL_MARKDOWN_BUNDLE_MAX_BYTES - encoder.encode(header).byteLength;
  for (const entry of complete) remaining -= entry.bytes.byteLength;
  if (remaining < 0) return { kind: 'size' };
  const parts: BlobPart[] = [header];
  const textParts = includeText ? [header] : undefined;
  for (const [index, { file, bytes }] of complete.entries()) {
    const label = (locale === 'en' ? 'Original file: ' : '원본 파일: ') + safeLabel(file);
    // When formats or names differ only slightly, the original extension and
    // the numbered headings distinguish them without turning names into links.
    const text = decoder.decode(bytes);
    const fence = fenceFor(label + '\n' + text);
    const before = `\n## ${locale === 'en' ? 'Document' : '문서'} ${index + 1}\n\n${fence}text\n${label}\n\n`;
    const after = (bytes.at(-1) === 10 ? '' : '\n') + fence + '\n';
    remaining -= encoder.encode(before).byteLength + after.length;
    if (remaining < 0) return { kind: 'size' };
    parts.push(before, bytes, after);
    textParts?.push(before, text, after);
  }
  return { kind: 'ready', blob: new Blob(parts, { type: 'text/markdown;charset=utf-8' }), ...(textParts ? { text: textParts.join('') } : {}) };
}
