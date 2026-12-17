import { PRINT_INPUT_MAX } from './markdown-print-input';
import { decodeImportedText, decodeLegacyText } from './text-import-encoding';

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

export type PrintLegacyEncoding = 'euc-kr' | 'windows-1252';

export function readMarkdownPrintFile(bytes: ArrayBuffer, legacy?: PrintLegacyEncoding):
  { text: string } | { error: 'encoding' | 'empty' | 'limit'; canTryLegacy?: true } {
  if (bytes.byteLength > PRINT_INPUT_MAX) return { error: 'limit' };
  const auto = decodeImportedText(bytes);
  // An explicit legacy choice must never override UTF-8 or a declared BOM.
  const decoded = legacy && auto.kind === 'needs-encoding' ? decodeLegacyText(bytes, legacy) : auto;
  if (decoded.kind === 'needs-encoding') return { error: 'encoding', canTryLegacy: true };
  if (decoded.kind !== 'decoded' || (legacy && hasNonTextControl(decoded.text))
    || (legacy === 'windows-1252' && auto.kind === 'needs-encoding' && /[\u0080-\u009f]/u.test(decoded.text))) return { error: 'encoding' };
  if (!decoded.text.trim()) return { error: 'empty' };
  if (!fitsMarkdownPrintInput(decoded.text)) return { error: 'limit' };
  return { text: decoded.text };
}
