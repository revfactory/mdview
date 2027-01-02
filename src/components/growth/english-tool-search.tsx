'use client';

import Link from 'next/link';
import { ToolFavoriteButton } from './tool-favorites';
import { useRef, useState } from 'react';
import { ENGLISH_OCR_WORD_SOURCES, ENGLISH_TOOL_SEARCH_LIMIT, needsOcrWordSource, searchEnglishTools, type EnglishToolSearchEntry } from '@/lib/english-tool-search';

export function EnglishToolSearch({ entries }: { entries: readonly EnglishToolSearchEntry[] }) {
  const [query, setQuery] = useState('');
  const field = useRef<HTMLInputElement>(null);
  const active = !!query.trim();
  const matches = active ? searchEnglishTools(entries, query) : [];
  const chooseOcrSource = active && matches.length === 0 && needsOcrWordSource(query);
  function clear() {
    setQuery('');
    field.current?.focus();
  }

  return (
    <section aria-labelledby="english-tool-search-title" className="guide-section grid min-w-0 gap-2">
      <h2 id="english-tool-search-title" className="!mb-0">Find a conversion tool</h2>
      <label htmlFor="english-tool-search" className="font-semibold">Search by task or file type</label>
      <input id="english-tool-search" ref={field} type="search" value={query}
        maxLength={ENGLISH_TOOL_SEARCH_LIMIT} autoComplete="off" spellCheck={false}
        aria-describedby="english-tool-search-help" aria-controls="english-tool-matches"
        className="min-h-11 w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-base"
        placeholder="Try PDF to Markdown, screenshot OCR, or HWP"
        onChange={event => setQuery(event.currentTarget.value.slice(0, ENGLISH_TOOL_SEARCH_LIMIT))}
        onKeyDown={event => { if (event.key === 'Escape' && query) { event.preventDefault(); clear(); } }} />
      <p id="english-tool-search-help" className="text-sm">Search stays in this tab and is not sent to a server.</p>
      <div id="english-tool-matches" className="grid gap-2">
        <p role="status" aria-atomic="true" className="text-sm empty:sr-only">
          {active ? (matches.length ? matches.length + (matches.length === 1 ? ' matching tool' : ' matching tools')
            : chooseOcrSource ? 'Choose a source format: photo or scanned PDF.'
            : 'No matching English tool. Try a shorter task or browse the complete list below.') : ''}
        </p>
        {!!query && <button type="button" className="guide-button guide-button-secondary min-h-11 justify-self-start"
          onClick={clear}>Clear search</button>}
        {chooseOcrSource && <div className="grid min-w-0 gap-2">
          <p className="text-sm">Both tools save recognized text as editable Word, not the original layout.</p>
          <ul className="grid gap-2 p-0 sm:grid-cols-2" aria-label="Source format for OCR to Word">
            {ENGLISH_OCR_WORD_SOURCES.map(source => <li key={source.route} className="min-w-0">
              <Link href={source.route} prefetch={false} className="guide-card block h-full !p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]">
                <h3>{source.title}</h3>
                <p className="!m-0">{source.description}</p>
              </Link>
            </li>)}
          </ul>
        </div>}
        {matches.length > 0 && <ul className="grid gap-2 p-0 sm:grid-cols-2" aria-label="Matching conversion tools">
          {matches.map(tool => <li key={tool.route} className="grid min-w-0 gap-2 [grid-template-rows:1fr_auto]">
            <Link href={tool.route} prefetch={false} className="guide-card h-full !p-4 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]">
              <h3>{tool.title}</h3>
              <p className="!m-0">{tool.description}</p>
            </Link>
            <ToolFavoriteButton route={tool.route} />
          </li>)}
        </ul>}
      </div>
    </section>
  );
}
