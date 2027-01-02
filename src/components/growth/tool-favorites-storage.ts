'use client';

import { useCallback, useSyncExternalStore } from 'react';
import type { ToolLocale } from '@/lib/locale-paths';

export const TOOL_FAVORITES_UPDATE = 'mdview:tool-favorites-change';
export const toolFavoritesKey = (locale: ToolLocale) => `mdview:tool-favorites:${locale}:v1`;
const empty = () => '';

export function useToolFavoritesSnapshot(locale: ToolLocale) {
  const key = toolFavoritesKey(locale);
  const subscribe = useCallback((notify: () => void) => {
    function onStorage(event: StorageEvent) {
      if (event.key === key || event.key === null) notify();
    }
    window.addEventListener('storage', onStorage);
    window.addEventListener(TOOL_FAVORITES_UPDATE, notify);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(TOOL_FAVORITES_UPDATE, notify);
    };
  }, [key]);
  const getSnapshot = useCallback(() => {
    try { return window.localStorage.getItem(key) ?? ''; } catch { return ''; }
  }, [key]);
  return useSyncExternalStore(subscribe, getSnapshot, empty);
}
