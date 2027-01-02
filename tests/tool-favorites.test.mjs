import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/tool-favorites.ts', import.meta.url), 'utf8');
const { outputText } = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } });
const { parseToolFavorites, toggleToolFavorite, TOOL_FAVORITES_LIMIT } = await import('data:text/javascript;base64,' + Buffer.from(outputText).toString('base64'));
const routes = Array.from({ length: 11 }, (_, i) => '/tools/tool-' + i);
const allowed = new Set(routes);

test('favorites recover only known routes with no duplicates, query strings, or external destinations', () => {
  assert.deepEqual(parseToolFavorites(JSON.stringify([
    routes[2], 'https://elsewhere.invalid/', routes[1]+'?file=private', routes[0], routes[2],
    null, {route: routes[3]}, '/en/tools/tool-1', '//elsewhere.invalid', '/tools/removed',
  ]), allowed), [routes[2], routes[0]]);
  for (const raw of ['', 'null', '{}', '{broken', '["/tools/tool-0"]'+' '.repeat(4100)]) assert.deepEqual(parseToolFavorites(raw, allowed), []);
});

test('favorites can add and remove without overwriting at the limit and preserve selection order', () => {
  const eight = routes.slice(0, TOOL_FAVORITES_LIMIT);
  const raw = JSON.stringify(eight);
  assert.deepEqual(parseToolFavorites(JSON.stringify(routes), allowed), eight);
  assert.deepEqual(toggleToolFavorite(raw, allowed, routes[10]), {kind: 'limit'});
  assert.deepEqual(toggleToolFavorite(raw, allowed, '/unknown'), {kind: 'ignored'});
  const removed = toggleToolFavorite(raw, allowed, routes[2]);
  assert.deepEqual(removed, {kind: 'removed', favorites: eight.filter(x => x!==routes[2])});
  assert.deepEqual(toggleToolFavorite(JSON.stringify(removed.favorites), allowed, routes[10]), {kind: 'saved', favorites: [...removed.favorites, routes[10]]});
});
