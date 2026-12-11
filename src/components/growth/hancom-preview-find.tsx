'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';
import { findHancomPreviewRanges, HANCOM_FIND_MAX_QUERY } from '@/lib/hancom-preview-find';
import type { ToolLocale } from '@/lib/locale-paths';

const highlightName = 'mdview-hancom-find-active';
const fallbackAttribute = 'data-hancom-find-active';

export function HancomPreviewFind({ article, locale }: { article: RefObject<HTMLElement | null>; locale: ToolLocale }) {
  const t = (ko: string, en: string) => locale === 'en' ? en : ko;
  const panel = useRef<HTMLDivElement>(null);
  const hits = useRef<Range[]>([]);
  const marked = useRef<Element | null>(null);
  const active = useRef(0);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ index: number; total: number; limited: boolean }>();

  useEffect(() => () => {
    globalThis.CSS?.highlights?.delete(highlightName);
  }, []);

  function unmark() {
    globalThis.CSS?.highlights?.delete(highlightName);
    marked.current?.removeAttribute(fallbackAttribute);
    marked.current = null;
  }

  function go(index: number, limited: boolean) {
    const total = hits.current.length;
    const range = hits.current[index];
    active.current = index;
    unmark();
    if (range) {
      if (globalThis.CSS?.highlights && typeof globalThis.Highlight === 'function') {
        CSS.highlights.set(highlightName, new Highlight(range));
      } else {
        marked.current = range.startContainer.parentElement;
        marked.current?.setAttribute(fallbackAttribute, '');
      }
      const scroller = article.current?.closest('.guide-shell');
      const target = range.getClientRects()[0];
      if (scroller && target) {
        const padding = (panel.current?.getBoundingClientRect().height ?? 0) + (result ? 32 : 84);
        scroller.scrollBy({ top: target.top - scroller.getBoundingClientRect().top - padding });
      }
    }
    setResult({ index, total, limited });
  }

  function clear() {
    unmark();
    hits.current = [];
    setResult(undefined);
  }

  return <div ref={panel} className="md-print-screen guide-note hancom-preview-find" data-search-active={result?.total ? "" : undefined}>
    <form className="grid gap-2" onSubmit={event => {
      event.preventDefault();
      const root = article.current;
      if (!root || !query.trim()) { clear(); return; }
      const next = findHancomPreviewRanges(root, query);
      hits.current = next.ranges;
      go(0, next.limited);
    }}>
      <label htmlFor="hancom-find-query" className="text-sm font-semibold">{t('본문에서 찾기', 'Find in document')}</label>
      <div className="flex flex-wrap items-center gap-2">
        <input id="hancom-find-query" type="search" autoComplete="off" maxLength={HANCOM_FIND_MAX_QUERY} value={query}
          onChange={event => { setQuery(event.currentTarget.value); clear(); }}
          className="min-w-0 flex-1 basis-32 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-2 text-base" />
        <button type="submit" aria-controls="hancom-preview-text" className="guide-button guide-button-primary" disabled={!query.trim()}>
          {t('찾기', 'Find')}
        </button>
      </div>
    </form>
    <p role="status" className="mt-1 text-sm">{result && (result.total
      ? t(`검색 결과 ${result.index + 1} / ${result.total}${result.limited ? '+' : ''}`, `Match ${result.index + 1} of ${result.total}${result.limited ? '+' : ''}`)
      : t('미리보기에 일치하는 텍스트가 없습니다.', 'No match in the preview.'))}</p>
    {result && result.total > 1 && <div className="flex flex-wrap gap-2">
      <button type="button" className="guide-button guide-button-secondary" onClick={() => go((active.current + result.total - 1) % result.total, result.limited)}>
        {t('이전 결과', 'Previous match')}
      </button>
      <button type="button" className="guide-button guide-button-secondary" onClick={() => go((active.current + 1) % result.total, result.limited)}>
        {t('다음 결과', 'Next match')}
      </button>
    </div>}
  </div>;
}
