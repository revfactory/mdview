import { fenceFor, safeLabel } from './source-bundle-text';
import type { HwpBatchItem } from './hwp-batch';
import type { ToolLocale } from './locale-paths';

export const HWP_SOURCE_BUNDLE_MAX_BYTES = 2 * 1024 * 1024;

type SourceBundle = { kind: 'too-few' | 'size' } | { kind: 'ready'; parts: string[] };

// This is a text bundle for reading and reuse, not an attempt to merge Markdown
// syntax trees. Each payload remains intact, even with unclosed source fences.
export function makeHwpSourceBundle(items: readonly HwpBatchItem[], locale: ToolLocale = 'ko'): SourceBundle {
  const count = items.filter(item => item.outputName !== undefined).length;
  if (count < 2) return { kind: 'too-few' };
  const en = locale === 'en';
  const header = en ? `# Hancom Markdown source bundle\n\nIncluded: ${count} · Excluded: ${items.length - count}\n`
    : `# 한글 문서 본문 묶음\n\n변환 성공 ${count}개 · 제외 ${items.length - count}개\n`;
  const parts = [header];
  const encoder = new TextEncoder();
  let remaining = HWP_SOURCE_BUNDLE_MAX_BYTES - encoder.encode(header).byteLength;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.outputName === undefined) continue;
    if (item.markdown.length > remaining) return { kind: 'size' };
    remaining -= encoder.encode(item.markdown).byteLength;
    if (remaining < 0) return { kind: 'size' };
    const label = `${en ? 'Original file:' : '원본 파일:'} ${safeLabel(item.fileName)}`;
    const fence = fenceFor(label + '\n' + item.markdown);
    const before = `\n## ${en ? 'Document' : '문서'} ${i + 1}\n\n${fence}text\n${label}\n\n`;
    const after = (item.markdown.endsWith('\n') ? '' : '\n') + fence + '\n';
    remaining -= encoder.encode(before).byteLength + after.length;
    if (remaining < 0) return { kind: 'size' };
    parts.push(before, item.markdown, after);
  }
  return { kind: 'ready', parts };
}
