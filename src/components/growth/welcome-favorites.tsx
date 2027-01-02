'use client';

import Link from 'next/link';
import { conversionTools } from '@/lib/conversion-catalog';
import { parseToolFavorites } from '@/lib/tool-favorites';
import { useToolFavoritesSnapshot } from './tool-favorites-storage';

const titles = new Map<string, string>(conversionTools.map(({ route, title }) => [route, title]));
const catalog = new Set(titles.keys());

export function WelcomeFavorites() {
  const saved = parseToolFavorites(useToolFavoritesSnapshot('ko'), catalog);
  if (!saved.length) return null;
  return (
    <nav aria-label="즐겨찾는 변환 도구" className="mt-4 grid gap-2 rounded-lg border border-[var(--color-border)] p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-semibold">즐겨찾는 변환 도구</p>
        <Link href="/tools#favorite-tools" prefetch={false} className="text-sm text-[var(--color-accent)] underline">즐겨찾기 관리</Link>
      </div>
      <ul className="flex flex-wrap gap-2">
        {saved.map(route => <li key={route}>
          <Link href={route} prefetch={false}
            className="inline-flex min-h-11 items-center rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)]">
            {titles.get(route)}
          </Link>
        </li>)}
      </ul>
    </nav>
  );
}
