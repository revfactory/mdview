type DecodedText =
  | { kind: 'decoded'; text: string }
  | { kind: 'needs-encoding' }
  | { kind: 'unsupported' };

// File.text() replaces malformed UTF-8 silently. Import instead from bytes so
// a broken preview cannot be confirmed as if it were the original.
export function decodeImportedText(bytes: ArrayBuffer, korean = false): DecodedText {
  return decodeText(bytes, korean ? 'euc-kr' : undefined);
}

export type DelimitedLegacyEncoding = 'euc-kr' | 'shift_jis' | 'windows-1252';

export function decodeLegacyText(bytes: ArrayBuffer, encoding: DelimitedLegacyEncoding): DecodedText {
  return decodeText(bytes, encoding);
}

export const decodeLegacyDelimitedText = decodeLegacyText;

function decodeText(bytes: ArrayBuffer, legacy?: DelimitedLegacyEncoding): DecodedText {
  const head = new Uint8Array(bytes, 0, Math.min(bytes.byteLength, 4));
  const [a, b, c, d] = head;
  if ((a === 0xff && b === 0xfe && c === 0 && d === 0)
    || (a === 0 && b === 0 && c === 0xfe && d === 0xff)) return { kind: 'unsupported' };
  const marked = a === 0xff && b === 0xfe ? 'utf-16le'
    : a === 0xfe && b === 0xff ? 'utf-16be'
    : a === 0xef && b === 0xbb && c === 0xbf ? 'utf-8'
    : null;
  try {
    // Web Encoding's EUC-KR decoder covers the Windows CP949 repertoire.
    const text = new TextDecoder(marked ?? legacy ?? 'utf-8', { fatal: true }).decode(bytes);
    return text.includes('\0') ? { kind: 'unsupported' } : { kind: 'decoded', text };
  } catch {
    return marked || legacy ? { kind: 'unsupported' } : { kind: 'needs-encoding' };
  }
}

export type MarkdownLegacyEncoding = 'euc-kr' | 'windows-1252';

function hasNonTextControl(text: string): boolean {
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127) return true;
  }
  return false;
}

export function readBoundedMarkdownFile(bytes: ArrayBuffer, maxBytes: number, legacy?: MarkdownLegacyEncoding):
  { text: string } | { error: 'encoding' | 'empty' | 'limit'; canTryLegacy?: true } {
  if (bytes.byteLength > maxBytes) return { error: 'limit' };
  const auto = decodeImportedText(bytes);
  // An explicit legacy choice must never override UTF-8 or a declared BOM.
  const decoded = legacy && auto.kind === 'needs-encoding' ? decodeLegacyText(bytes, legacy) : auto;
  if (decoded.kind === 'needs-encoding') return { error: 'encoding', canTryLegacy: true };
  if (decoded.kind !== 'decoded' || (legacy && hasNonTextControl(decoded.text))
    || (legacy === 'windows-1252' && auto.kind === 'needs-encoding' && /[\u0080-\u009f]/u.test(decoded.text))) return { error: 'encoding' };
  if (!decoded.text.trim()) return { error: 'empty' };
  if (decoded.text.length > maxBytes || new TextEncoder().encode(decoded.text).byteLength > maxBytes) return { error: 'limit' };
  return { text: decoded.text };
}
