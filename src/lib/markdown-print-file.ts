import { PRINT_INPUT_MAX } from './markdown-print-input';
import { readBoundedMarkdownFile, type MarkdownLegacyEncoding } from './text-import-encoding';

export function fitsMarkdownPrintInput(text: string): boolean {
  return text.length <= PRINT_INPUT_MAX && new TextEncoder().encode(text).length <= PRINT_INPUT_MAX;
}

export type PrintLegacyEncoding = MarkdownLegacyEncoding;

export function readMarkdownPrintFile(bytes: ArrayBuffer, legacy?: PrintLegacyEncoding):
  { text: string } | { error: 'encoding' | 'empty' | 'limit'; canTryLegacy?: true } {
  return readBoundedMarkdownFile(bytes, PRINT_INPUT_MAX, legacy);
}
