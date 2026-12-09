'use client';

import Link from 'next/link';
import { createContext, useCallback, useContext, useId, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { toolCatalogPaths, type ToolLocale } from '@/lib/locale-paths';
import { parseToolFavorites, toggleToolFavorite, TOOL_FAVORITES_LIMIT } from '@/lib/tool-favorites';

type FavoriteEntry = { route: string; title: string };
type FavoritesContext = {
  entries: ReadonlyMap<string, string>;
  favorites: string[];
  locale: ToolLocale;
  message: string;
  toggle: (route: string) => boolean;
};
const Favorites = createContext<FavoritesContext | null>(null);
const getServerSnapshot = () => '';
const UPDATE_EVENT = 'mdview:tool-favorites-change';

export function ToolFavoritesProvider({ locale, entries, allowedRoutes, children }: {
  locale: ToolLocale; entries: readonly FavoriteEntry[]; allowedRoutes?: readonly string[]; children: ReactNode;
}) {
  const key = `mdview:tool-favorites:${locale}:v1`;
  const [message, setMessage] = useState('');
  const byRoute = new Map(entries.map(({ route, title }) => [route, title]));
  // A single-result control renders one label but must preserve the full catalog.
  const allowed = new Set(allowedRoutes ?? byRoute.keys());
  const subscribe = useCallback((notify: () => void) => {
    function onStorage(event: StorageEvent) {
      if (event.key === key || event.key === null) notify();
    }
    window.addEventListener('storage', onStorage);
    window.addEventListener(UPDATE_EVENT, notify);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener(UPDATE_EVENT, notify);
    };
  }, [key]);
  const getSnapshot = useCallback(() => {
    try { return window.localStorage.getItem(key) ?? ''; } catch { return ''; }
  }, [key]);
  const raw = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const favorites = parseToolFavorites(raw, allowed);
  const en = locale === 'en';

  function toggle(route: string): boolean {
    const title = byRoute.get(route);
    if (!title) return false;
    try {
      const storage = window.localStorage;
      const next = toggleToolFavorite(storage.getItem(key) ?? '', allowed, route);
      if (!('favorites' in next)) {
        if (next.kind === 'limit') setMessage(en
          ? `You can save up to ${TOOL_FAVORITES_LIMIT} favorites. Remove one first.`
          : `즐겨찾기는 ${TOOL_FAVORITES_LIMIT}개까지 저장할 수 있습니다. 먼저 하나를 삭제하세요.`);
        return false;
      }
      storage.setItem(key, JSON.stringify(next.favorites));
      window.dispatchEvent(new Event(UPDATE_EVENT));
      setMessage(next.kind === 'saved' ? (en ? `Saved: ${title}` : `즐겨찾기에 추가: ${title}`)
        : (en ? `Removed: ${title}` : `즐겨찾기에서 삭제: ${title}`));
      return true;
    } catch {
      setMessage(en ? 'This browser did not let MDView update favorites. The tool links still work.'
        : '브라우저에서 즐겨찾기를 변경할 수 없습니다. 도구 링크는 계속 이용할 수 있습니다.');
      return false;
    }
  }
  return <Favorites.Provider value={{ entries: byRoute, favorites, locale, message, toggle }}>{children}</Favorites.Provider>;
}

function useFavorites() {
  const value = useContext(Favorites);
  if (!value) throw new Error('Tool favorites require a provider');
  return value;
}

export function ToolFavoriteButton({ route }: { route: string }) {
  const { entries, favorites, locale, toggle } = useFavorites();
  const title = entries.get(route);
  if (!title) return null;
  const saved = favorites.includes(route);
  const en = locale === 'en';
  return (
    <button type="button" aria-label={en ? `Favorite: ${title}` : `즐겨찾기: ${title}`} aria-pressed={saved}
      className="guide-button guide-button-secondary min-h-11 justify-self-start" onClick={() => toggle(route)}>
      <span aria-hidden="true">{saved ? '★' : '☆'}</span> {en ? 'Favorite' : '즐겨찾기'}
    </button>
  );
}

export function ToolFavoritesPanel() {
  const { entries, favorites, locale, message, toggle } = useFavorites();
  const heading = useRef<HTMLHeadingElement>(null);
  const id = useId();
  const en = locale === 'en';
  return (
    <aside id="favorite-tools" className="guide-section guide-note grid min-w-0 gap-2" aria-labelledby={id}>
      <h2 ref={heading} id={id} tabIndex={-1}>{en ? 'Favorite tools' : '즐겨찾는 변환 도구'}</h2>
      <p className="text-sm">
        {en ? 'Save the tools you use most. Favorites stay in this browser for this catalog.'
          : '자주 쓰는 도구를 골라두세요. 즐겨찾기는 이 브라우저의 이 목록에만 저장됩니다.'}
      </p>
      {favorites.length > 0 && <ul className="grid gap-2 p-0">
        {favorites.map(route => <li key={route} className="flex min-w-0 flex-wrap items-center justify-between gap-2">
          <Link href={route} prefetch={false} className="guide-editor-link break-words">{entries.get(route)}</Link>
          <button type="button" className="guide-button guide-button-secondary min-h-11"
            aria-label={en ? `Remove favorite: ${entries.get(route)}` : `${entries.get(route)} 즐겨찾기 삭제`}
            onClick={() => { if (toggle(route)) heading.current?.focus(); }}>{en ? 'Remove favorite' : '즐겨찾기 삭제'}</button>
        </li>)}
      </ul>}
      <p role="status" aria-atomic="true" className="text-sm empty:sr-only">{message}</p>
    </aside>
  );
}

export function ToolFavoriteShortcut({ route }: { route: string }) {
  const { locale, message } = useFavorites();
  const en = locale === 'en';
  return (
    <div className="grid gap-1" data-result-tool-favorite>
      <div className="flex flex-wrap items-center gap-2">
        <ToolFavoriteButton route={route} />
        <Link href={toolCatalogPaths[locale] + '#favorite-tools'} prefetch={false} className="guide-editor-link">
          {en ? 'View favorite tools' : '즐겨찾는 도구 보기'}
        </Link>
      </div>
      <p role="status" aria-atomic="true" className="text-sm empty:sr-only">{message}</p>
    </div>
  );
}
