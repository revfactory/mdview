export const IMAGE_OCR_MAX_EDIT_LENGTH = 150_000;

export function prepareImageOcrCorrection(raw: string): { kind: 'ready'; text: string } | { kind: 'limit' | 'empty' } {
  if (raw.length > IMAGE_OCR_MAX_EDIT_LENGTH) return { kind: 'limit' };
  const text = raw.replace(/\r\n?/g, '\n').replace(/[\u0000\u000b\u000c]/g, '').trim();
  return text ? { kind: 'ready', text } : { kind: 'empty' };
}
