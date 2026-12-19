import { PPTX_MAX_SLIDES, PPTX_MAX_SOURCE_SLIDES } from './pptx-slide-range';

export type PptxVisualNotice = { id: string; slides: readonly number[] };
type TabStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const key = 'mdview:pptx-editor-notice';
const ttlMs = 120_000;

// The English converter and Korean editor use different root layouts. Keep only
// short-lived tab-local metadata through the resulting full navigation.
export function stagePptxVisualNotice(notice: PptxVisualNotice | null, storage: TabStorage, now = Date.now()): void {
  if (notice) storage.setItem(key, JSON.stringify({ ...notice, expires: now + ttlMs }));
  else storage.removeItem(key);
}

export function takePptxVisualNotice(storage: TabStorage, now = Date.now()): PptxVisualNotice | null {
  const raw = storage.getItem(key);
  if (!raw) return null;
  storage.removeItem(key);
  if (raw.length > 1024) return null;
  try {
    const entry = JSON.parse(raw);
    if (!entry || typeof entry.id !== 'string' || !/^[A-Za-z0-9_-]{1,100}$/.test(entry.id) ||
      !Number.isSafeInteger(entry.expires) || entry.expires < now || entry.expires > now + ttlMs ||
      !Array.isArray(entry.slides) || !entry.slides.length || entry.slides.length > PPTX_MAX_SLIDES ||
      !entry.slides.every((slide: unknown) => typeof slide === 'number' && Number.isSafeInteger(slide)
        && slide >= 1 && slide <= PPTX_MAX_SOURCE_SLIDES)) return null;
    return { id: entry.id, slides: entry.slides };
  } catch {
    return null;
  }
}
