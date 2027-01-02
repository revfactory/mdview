export const TOOL_FAVORITES_LIMIT = 8;
const TOOL_FAVORITES_STORAGE_MAX = 4096;

// The only writable values are exact routes from the visible catalog. Do not
// preserve URLs, queries, timestamps, or values from another catalog.
export function parseToolFavorites(raw: string, allowed: ReadonlySet<string>): string[] {
  if (!raw || raw.length > TOOL_FAVORITES_STORAGE_MAX) return [];
  try {
    const entries: unknown = JSON.parse(raw);
    if (!Array.isArray(entries)) return [];
    const choices = new Set<string>();
    for (const value of entries) {
      if (typeof value !== 'string' || !allowed.has(value)) continue;
      choices.add(value);
      if (choices.size >= TOOL_FAVORITES_LIMIT) break;
    }
    return [...choices];
  } catch {
    return [];
  }
}

export function toggleToolFavorite(raw: string, allowed: ReadonlySet<string>, route: string):
  { kind: 'ignored' | 'limit' } | { kind: 'saved' | 'removed'; favorites: string[] } {
  if (!allowed.has(route)) return { kind: 'ignored' };
  const favorites = parseToolFavorites(raw, allowed);
  if (favorites.includes(route)) return { kind: 'removed', favorites: favorites.filter(value => value !== route) };
  if (favorites.length >= TOOL_FAVORITES_LIMIT) return { kind: 'limit' };
  return { kind: 'saved', favorites: [...favorites, route] };
}
