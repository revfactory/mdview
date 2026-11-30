import type { HwpBatchItem } from './hwp-batch';

export const HWP_SOURCE_BUNDLE_MAX_BYTES = 2 * 1024 * 1024;

type SourceBundle = { kind: 'too-few' | 'size' } | { kind: 'ready'; parts: string[] };

function safeLabel(name: string) {
  return Array.from(name.slice(0, 512).replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]/g, ' ')).slice(0, 120)
    .join('').trim() || '이름 없는 파일';
}

function fenceFor(text: string) {
  let ticks = 0, tildes = 0;
  for (const match of text.matchAll(/`+|~+/g)) {
    if (match[0][0] === '`') ticks = Math.max(ticks, match[0].length);
    else tildes = Math.max(tildes, match[0].length);
  }
  return (ticks <= tildes ? '`' : '~').repeat(Math.max(3, Math.min(ticks, tildes) + 1));
}

// This is a text bundle for reading and reuse, not an attempt to merge Markdown
// syntax trees. Each payload remains intact, even with unclosed source fences.
export function makeHwpSourceBundle(items: readonly HwpBatchItem[]): SourceBundle {
  const count = items.filter(item => item.outputName !== undefined).length;
  if (count < 2) return { kind: 'too-few' };
  const header = `# 한글 문서 본문 묶음\n\n변환 성공 ${count}개 · 제외 ${items.length - count}개\n`;
  const parts = [header];
  const encoder = new TextEncoder();
  let remaining = HWP_SOURCE_BUNDLE_MAX_BYTES - encoder.encode(header).byteLength;
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    if (item.outputName === undefined) continue;
    if (item.markdown.length > remaining) return { kind: 'size' };
    remaining -= encoder.encode(item.markdown).byteLength;
    if (remaining < 0) return { kind: 'size' };
    const label = `원본 파일: ${safeLabel(item.fileName)}`;
    const fence = fenceFor(label + '\n' + item.markdown);
    const before = `\n## 문서 ${i + 1}\n\n${fence}text\n${label}\n\n`;
    const after = (item.markdown.endsWith('\n') ? '' : '\n') + fence + '\n';
    remaining -= encoder.encode(before).byteLength + after.length;
    if (remaining < 0) return { kind: 'size' };
    parts.push(before, item.markdown, after);
  }
  return { kind: 'ready', parts };
}
