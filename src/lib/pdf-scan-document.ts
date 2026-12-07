import { DOCX_MAX_INPUT } from './docx-input';
import type { ScanPage } from './pdf-scan-output';

export function supportsScanOfficeExport(locale: 'ko' | 'en', inline: boolean): boolean {
  return !inline || locale === 'en';
}

type Source = { kind: 'ready'; markdown: string } | { kind: 'review' | 'limit' };

export function scanDocumentSource(pages: readonly ScanPage[], locale: 'ko' | 'en' = 'ko'): Source {
  if (!pages.length) return { kind: 'review' };
  let source = '';
  for (const page of pages) {
    if (page.state !== 'recognized' && page.state !== 'original') return { kind: 'review' };
    const text = page.text.replace(/\r\n?/g, '\n').replace(/[\u0000\u000b\u000c]/g, '').trim();
    if (!text) return { kind: 'review' };
    if (source.length + text.length > DOCX_MAX_INPUT) return { kind: 'limit' };
    const label = page.state === 'original' ? locale === 'en' ? 'PDF text' : 'PDF 텍스트' : 'OCR';
    const marker = locale === 'en' ? `Page ${page.number}` : `원본 ${page.number}페이지`;
    const heading = `# ${marker} (${label})\n\n`;
    // Entity-encode punctuation before Markdown lexing to keep URLs, images,
    // entities and list markers as literal text in editable document paragraphs.
    const lines = text.split('\n').map(line => line.trim()).filter(Boolean);
    const literal = lines.map(line => line.replace(/[!-\/:-@\[-`{-~]/g, c => `&#${c.charCodeAt(0)};`)).join('\n\n');
    source += heading + literal + '\n\n';
    if (source.length > DOCX_MAX_INPUT) return { kind: 'limit' };
  }
  if (new TextEncoder().encode(source).length > DOCX_MAX_INPUT) return { kind: 'limit' };
  return { kind: 'ready', markdown: source };
}
