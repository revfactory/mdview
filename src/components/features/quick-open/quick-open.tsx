'use client';

import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Search, FileText, Clock, X } from 'lucide-react';
import { useDocuments } from '@/hooks/use-documents';
import { formatDistanceToNow } from 'date-fns';
import { ko } from 'date-fns/locale';

interface QuickOpenProps {
  open: boolean;
  focusListOnOpen?: boolean;
  onClose: () => void;
  onSelectDocument: (id: string, viaKeyboard: boolean) => void;
}

export function QuickOpen(props: QuickOpenProps) {
  return props.open ? <QuickOpenContent {...props} /> : null;
}

function QuickOpenContent({ onClose, onSelectDocument, focusListOnOpen = false }: QuickOpenProps) {
  const [query, setQuery] = useState('');
  const [requestedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);
  const restoreFocus = useRef(true);
  const documents = useDocuments();

  const filtered = (documents ?? []).filter((doc) =>
    doc.title.toLowerCase().includes(query.toLowerCase())
  );

  const selectedIndex = Math.min(requestedIndex, Math.max(0, filtered.length - 1));

  useEffect(() => {
    const previousFocus = document.activeElement;
    const frame = requestAnimationFrame(() => (focusListOnOpen ? closeRef.current : inputRef.current)?.focus());
    return () => {
      cancelAnimationFrame(frame);
      if (restoreFocus.current && previousFocus instanceof HTMLElement && previousFocus.isConnected) {
        previousFocus.focus();
      }
    };
  }, [focusListOnOpen]);

  // Scroll selected item into view
  useEffect(() => {
    if (!listRef.current) return;
    const items = listRef.current.querySelectorAll('[data-quick-open-item]');
    items[selectedIndex]?.scrollIntoView({ block: 'nearest' });
  }, [selectedIndex]);

  const handleSelect = useCallback(
    (id: string, viaKeyboard: boolean) => {
      // Selection hands focus to the document flow instead of the opener.
      restoreFocus.current = false;
      onSelectDocument(id, viaKeyboard);
      onClose();
    },
    [onSelectDocument, onClose]
  );

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.nativeEvent.isComposing || e.nativeEvent.keyCode === 229) return;
      switch (e.key) {
        case 'Tab': {
          if (e.altKey || e.ctrlKey || e.metaKey) return;
          const first = inputRef.current;
          if (!first) return;
          const items = listRef.current?.querySelectorAll<HTMLButtonElement>('[data-quick-open-item]');
          const last = items?.item(items.length - 1) ?? closeRef.current ?? first;
          if (e.shiftKey ? e.target === first : e.target === last) {
            e.preventDefault();
            (e.shiftKey ? last : first).focus();
          }
          break;
        }
        case 'ArrowDown':
          e.preventDefault();
          setSelectedIndex(Math.min(selectedIndex + 1, Math.max(0, filtered.length - 1)));
          break;
        case 'ArrowUp':
          e.preventDefault();
          setSelectedIndex(Math.max(selectedIndex - 1, 0));
          break;
        case 'Enter':
          // Focused buttons own their native Enter click, not the highlighted row.
          if ((e.target as HTMLElement)?.closest('button')) return;
          e.preventDefault();
          if (filtered[selectedIndex]) {
            handleSelect(filtered[selectedIndex].id, true);
          }
          break;
        case 'Escape':
          e.preventDefault();
          e.stopPropagation();
          onClose();
          break;
      }
    },
    [filtered, selectedIndex, handleSelect, onClose]
  );

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh]">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-black/40 backdrop-blur-[2px] animate-[fade-in_150ms_ease-out]"
        onClick={onClose}
      />

      {/* Card */}
      <div
        className="relative w-full max-w-lg mx-4 bg-[var(--color-bg)] rounded-xl shadow-2xl border border-[var(--color-border)] overflow-hidden will-change-transform animate-[scale-in_150ms_cubic-bezier(0.16,1,0.3,1)]"
        role="dialog"
        aria-modal="true"
        aria-label="빠른 문서 열기"
        onKeyDown={handleKeyDown}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 py-3 border-b border-[var(--color-border)]">
          <Search className="w-5 h-5 text-[var(--color-text-muted)] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            aria-label="문서 이름으로 검색"
            placeholder="문서 이름으로 검색..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            className="min-w-0 flex-1 bg-transparent text-sm text-[var(--color-text)] placeholder:text-[var(--color-text-placeholder)] outline-none"
          />
          {focusListOnOpen && <button type="button" ref={closeRef} aria-label="문서 목록 닫기"
            onClick={onClose} className="inline-flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-lg hover:bg-[var(--color-surface)]">
            <X aria-hidden="true" className="h-5 w-5" />
          </button>}
          <kbd className="hidden sm:inline-flex items-center px-1.5 py-0.5 text-[10px] font-medium text-[var(--color-text-muted)] bg-[var(--color-surface)] rounded border border-[var(--color-border)]">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div
          ref={listRef}
          className="max-h-[320px] overflow-y-auto py-1"
        >
          {filtered.length === 0 ? (
            <div className="px-4 py-8 text-center text-sm text-[var(--color-text-muted)]">
              {query ? '검색 결과가 없습니다' : '문서가 없습니다'}
            </div>
          ) : (
            filtered.map((doc, index) => (
              <button
                key={doc.id}
                data-quick-open-item
                onClick={(event) => handleSelect(doc.id, event.detail === 0)}
                onMouseEnter={() => setSelectedIndex(index)}
                className={`
                  w-full flex items-center gap-3 px-4 py-2.5 text-left transition-all duration-100 cursor-pointer
                  ${index === selectedIndex ? 'bg-[var(--color-accent-light)]' : 'hover:bg-[var(--color-surface-hover)]'}
                `}
              >
                <FileText className={`w-4 h-4 shrink-0 ${index === selectedIndex ? 'text-[var(--color-accent)]' : 'text-[var(--color-text-muted)]'}`} />
                <div className="flex-1 min-w-0">
                  <div className={`text-sm truncate ${index === selectedIndex ? 'text-[var(--color-accent)] font-medium' : 'text-[var(--color-text)]'}`}>
                    {doc.kind === 'pdf' && (
                      <span className="mr-1.5 rounded px-1 py-px align-[1px] text-[9px] font-semibold leading-none tracking-wide bg-[var(--color-danger)]/10 text-[var(--color-danger)]">
                        PDF
                      </span>
                    )}
                    {doc.title || '제목 없음'}
                  </div>
                  {doc.excerpt && (
                    <div className="text-xs text-[var(--color-text-muted)] truncate mt-0.5">
                      {doc.excerpt}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1 text-xs text-[var(--color-text-muted)] shrink-0">
                  <Clock className="w-3 h-3" />
                  <span>
                    {formatDistanceToNow(doc.updatedAt, {
                      addSuffix: true,
                      locale: ko,
                    })}
                  </span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Footer hint */}
        {filtered.length > 0 && (
          <div className="flex items-center gap-4 px-4 py-2 border-t border-[var(--color-border)] text-[10px] text-[var(--color-text-muted)]">
            <span><kbd className="px-1 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)]">↑↓</kbd> 탐색</span>
            <span><kbd className="px-1 py-0.5 rounded bg-[var(--color-surface)] border border-[var(--color-border)]">Enter</kbd> 열기</span>
          </div>
        )}
      </div>
    </div>
  );
}
