'use client';

import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { findPreviewTextRanges, PREVIEW_FIND_MAX_QUERY } from '@/lib/preview-text-ranges';
import type { ToolLocale } from '@/lib/locale-paths';

const highlightName = 'mdview-preview-find-active';
const fallbackAttribute = 'data-preview-find-active';

export function PreviewTextFind({ article, locale, tool }: {
  article: RefObject<HTMLElement | null>;
  locale: ToolLocale;
  tool: 'markdown' | 'hancom';
}) {
  const t = (ko: string, en: string) => locale === 'en' ? en : ko;
  const panel = useRef<HTMLDivElement>(null);
  const hits = useRef<Range[]>([]);
  const active = useRef(0);
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{ index: number; total: number; limited: boolean }>();

  useLayoutEffect(() => {
    const range = result && hits.current[result.index];
    if (!range) return;
    let markedElement: Element | null = null;
    if (globalThis.CSS?.highlights && typeof globalThis.Highlight === 'function') {
      CSS.highlights.set(highlightName, new Highlight(range));
    } else {
      markedElement = range.startContainer.parentElement;
      markedElement?.setAttribute(fallbackAttribute, '');
    }
    const scroller = article.current?.closest('.guide-shell');
    const target = range.getClientRects()[0];
    if (scroller && target) {
      const padding = (panel.current?.getBoundingClientRect().height ?? 0) + 24;
      scroller.scrollBy({ top: target.top - scroller.getBoundingClientRect().top - padding, behavior: 'instant' });
    }
    return () => {
      globalThis.CSS?.highlights?.delete(highlightName);
      markedElement?.removeAttribute(fallbackAttribute);
    };
  }, [article, result]);

  function go(index: number, limited: boolean) {
    active.current = index;
    setResult({ index, total: hits.current.length, limited });
  }

  function clear() {
    hits.current = [];
    setResult(undefined);
  }

  return <div ref={panel} className="md-print-screen guide-note preview-text-find" data-search-active={result?.total ? "" : undefined}>
    <form className="grid gap-2" onSubmit={event => {
      event.preventDefault();
      const root = article.current;
      if (!root || !query.trim()) { clear(); return; }
      const next = findPreviewTextRanges(root, query);
      hits.current = next.ranges;
      go(0, next.limited);
    }}>
      <label htmlFor={`${tool}-find-query`} className="text-sm font-semibold">{t('본문에서 찾기', 'Find in document')}</label>
      <div className="flex flex-wrap items-center gap-2">
        <input id={`${tool}-find-query`} type="search" autoComplete="off" maxLength={PREVIEW_FIND_MAX_QUERY} value={query}
          onChange={event => { setQuery(event.currentTarget.value); clear(); }}
          className="min-w-0 flex-1 basis-32 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-2 text-base" />
        <button type="submit" aria-controls={`${tool}-preview-text`} className="guide-button guide-button-primary" disabled={!query.trim()}>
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
