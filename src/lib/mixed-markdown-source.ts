export const MIXED_MARKDOWN_ACCEPT = '.hwp,.hwpx,.pdf,.docx,.odt,.oth,.ods,.pptx,.xlsx,.csv,.tsv,.txt,.html,.htm,.md,.markdown,application/x-hwp,application/hwp+zip,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.oasis.opendocument.text,application/vnd.oasis.opendocument.text-web,application/vnd.oasis.opendocument.spreadsheet,application/vnd.openxmlformats-officedocument.presentationml.presentation,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export const MIXED_MARKDOWN_SOURCE_MAX = 1024 * 1024;
const CONVERTIBLE_EXTENSION = /\.(?:hwp|hwpx|pdf|docx|odt|oth|ods|pptx|xlsx|csv|tsv|txt|html?)$/i;
const EXTENSION = /\.(?:md|markdown)$/i;

export function isMixedMarkdownSource(name: string): boolean {
  return EXTENSION.test(name);
}

export function isMixedMarkdownConvertible(name: string): boolean {
  return CONVERTIBLE_EXTENSION.test(name);
}

/** Never normalize or re-encode the original bytes. Only validate plain UTF-8 text. */
export function inspectMixedMarkdownSource(bytes: Uint8Array): 'ready' | 'empty' | 'unreadable' {
  try {
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    // Permit tabs and either newline style, but not NUL and other binary control bytes.
    for (let i = 0; i < text.length; i++) {
      const code = text.charCodeAt(i);
      if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || code === 127) return 'unreadable';
    }
    return text.trim() ? 'ready' : 'empty';
  } catch {
    return 'unreadable';
  }
}
