import { PRINT_INPUT_MAX } from './markdown-print-input';
import { decodeImportedText } from './text-import-encoding';

export function fitsMarkdownPrintInput(text: string): boolean {
  return text.length <= PRINT_INPUT_MAX && new TextEncoder().encode(text).length <= PRINT_INPUT_MAX;
}

export function readMarkdownPrintFile(bytes: ArrayBuffer):
  { text: string } | { error: 'encoding' | 'empty' | 'limit' } {
  if (bytes.byteLength > PRINT_INPUT_MAX) return { error: 'limit' };
  const decoded = decodeImportedText(bytes);
  if (decoded.kind !== 'decoded') return { error: 'encoding' };
  if (!decoded.text.trim()) return { error: 'empty' };
  if (!fitsMarkdownPrintInput(decoded.text)) return { error: 'limit' };
  return { text: decoded.text };
}
