export const PRINT_INPUT_MAX = 256 * 1024;
export const PRINT_FILE_PATTERN = /\.(md|markdown|txt)$/i;

export type Tag = 'h1' | 'h2' | 'h3' | 'h4' | 'h5' | 'h6' | 'p' | 'strong' | 'em' | 'del' | 'code'
  | 'pre' | 'blockquote' | 'ol' | 'ul' | 'li' | 'table' | 'thead' | 'tbody' | 'tr' | 'th' | 'td' | 'hr' | 'br' | 'span' | 'imagePlaceholder';
export type PrintAlignment = 'left' | 'center' | 'right';
export type PrintNode = string | { tag: Tag; children: PrintNode[]; start?: number; align?: PrintAlignment; colSpan?: number; rowSpan?: number };
export type PrintDocument = { nodes: PrintNode[]; hasFallback: boolean };
export type PrintReply = PrintDocument | { error: 'empty' | 'limit' | 'invalid' };
