'use client';

import { useRef, useState } from 'react';
import Link from 'next/link';
import { analytics } from '@/lib/analytics';
import { ToolFavoriteButton, ToolFavoritesPanel, ToolFavoritesProvider } from '@/components/growth/tool-favorites';
import { conversionTools, outcomeFormats, searchConversionTools, sourceFormats, TOOL_SEARCH_MAX_LENGTH } from '@/lib/conversion-catalog';

const favoritesCatalog = conversionTools.map(({ route, title }) => ({ route, title }));

export function ToolFinder() {
  return <ToolFavoritesProvider locale="ko" entries={favoritesCatalog}><ToolFinderContent /></ToolFavoritesProvider>;
}

function ToolFinderContent() {
  const [source, setSource] = useState('');
  const [outcome, setOutcome] = useState('');
  const [query, setQuery] = useState('');
  const searchField = useRef<HTMLInputElement>(null);
  const tools = searchConversionTools(query, source, outcome);
  const selectClass = 'block min-h-11 w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-base text-[var(--color-text)]';

  function reset() {
    setSource('');
    setOutcome('');
    setQuery('');
    searchField.current?.focus();
  }
  return (
    <section aria-labelledby="tool-list-title">
      <h2 id="tool-list-title" className="guide-index-heading">변환 도구 찾기</h2>
      <ToolFavoritesPanel />
      <div className="guide-section grid gap-2">
        <div className="grid min-w-0 gap-1">
          <label className="font-semibold" htmlFor="tool-search">변환 작업 검색</label>
          <input id="tool-search" ref={searchField} type="search" className={selectClass}
            value={query} maxLength={TOOL_SEARCH_MAX_LENGTH} autoComplete="off" spellCheck={false}
            placeholder="예: PDF에서 글자 추출, PDF → Word, OCR"
            aria-controls="tool-results" aria-describedby="tool-search-help"
            onChange={event => setQuery(event.currentTarget.value)} />
          <p id="tool-search-help" className="text-sm">검색어는 서버로 보내지 않습니다.</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="grid min-w-0 gap-1">
            <label className="font-semibold" htmlFor="tool-source-format">가지고 있는 파일</label>
            <select id="tool-source-format" className={selectClass}
              value={source} onChange={event => setSource(event.currentTarget.value)} aria-controls="tool-results">
              <option value="">모든 원본 형식</option>
              {sourceFormats.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </div>
          <div className="grid min-w-0 gap-1">
            <label className="font-semibold" htmlFor="tool-outcome-format">받고 싶은 형식</label>
            <select id="tool-outcome-format" className={selectClass}
              value={outcome} onChange={event => setOutcome(event.currentTarget.value)} aria-controls="tool-results">
              <option value="">모든 결과 형식</option>
              {outcomeFormats.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
            </select>
          </div>
        </div>
        <p role="status" aria-atomic="true" className="text-sm text-[var(--color-text-secondary)]">
          {tools.length ? '가능한 작업 ' + tools.length + '개' : '맞는 도구가 없습니다. 검색어를 줄이거나 원본·결과 형식을 바꿔 보세요.'}
        </p>
        {(query || source || outcome) && <button type="button" onClick={reset}
          className="guide-button guide-button-secondary justify-self-start">검색 및 필터 초기화</button>}
      </div>
      <ul id="tool-results" className="guide-grid mt-4 list-none p-0">
        {tools.map(tool => (
          <li key={tool.route} className="grid min-w-0 gap-2 [grid-template-rows:1fr_auto]">
            <Link href={tool.route} prefetch={false} className="guide-card h-full"
              onNavigate={() => analytics.toolCatalogChoose(tool.route)}>
              <span className="guide-card-number">결과 / {tool.target}</span>
              <h3>{tool.title}</h3>
              <p>{tool.description}</p>
              <span className="guide-card-action">{tool.route.startsWith('/guides/') ? '사용법 보기' : '변환 도구 열기'} <span aria-hidden="true">↗</span></span>
            </Link>
            <ToolFavoriteButton route={tool.route} />
          </li>
        ))}
      </ul>
    </section>
  );
}
