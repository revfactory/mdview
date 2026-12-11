import { PRINT_INPUT_MAX } from './markdown-print-input';
import { decodeImportedText } from './text-import-encoding';

export function fitsMarkdownPrintInput(text: string): boolean {
  return text.length <= PRINT_INPUT_MAX && new TextEncoder().encode(text).length <= PRINT_INPUT_MAX;
}

function hasNonTextControl(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127) return true;
  }
  return false;
}

export function readMarkdownPrintFile(bytes: ArrayBuffer, korean = false):
  { text: string } | { error: 'encoding' | 'empty' | 'limit'; canTryKorean?: true } {
  if (bytes.byteLength > PRINT_INPUT_MAX) return { error: 'limit' };
  const decoded = decodeImportedText(bytes, korean);
  if (decoded.kind === 'needs-encoding') return { error: 'encoding', canTryKorean: true };
  if (decoded.kind !== 'decoded' || (korean && hasNonTextControl(decoded.text))) return { error: 'encoding' };
  if (!decoded.text.trim()) return { error: 'empty' };
  if (!fitsMarkdownPrintInput(decoded.text)) return { error: 'limit' };
  return { text: decoded.text };
}
