'use client';

import React, { useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Document } from '@/types';
import { DocumentItem } from './document-item';

const DOCUMENT_BATCH_SIZE = 100;

export interface DocumentListProps {
  documents: Document[];
  activeDocumentId: string | null;
  onSelect: (id: string) => void;
  onToggleFavorite?: (id: string) => void;
  onDelete?: (id: string) => void;
  onDuplicate?: (id: string) => void;
}

export function DocumentList({
  documents,
  activeDocumentId,
  onSelect,
  onToggleFavorite,
  onDelete,
  onDuplicate,
}: DocumentListProps) {
  const sorted = useMemo(
    () => [...documents].sort((a, b) => {
      if (a.isFavorite !== b.isFavorite) return a.isFavorite ? -1 : 1;
      return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
    }),
    [documents]
  );

  const [limit, setLimit] = useState(DOCUMENT_BATCH_SIZE);
  const listRef = useRef<HTMLDivElement>(null);
  const focusAfterExpand = useRef<string | null>(null);
  const visible = sorted.slice(0, limit);
  const active = activeDocumentId ? sorted.find((doc) => doc.id === activeDocumentId) : undefined;
  if (active && !visible.some((doc) => doc.id === active.id)) visible.push(active);

  useLayoutEffect(() => {
    const id = focusAfterExpand.current;
    if (!id) return;
    focusAfterExpand.current = null;
    const buttons = listRef.current?.querySelectorAll<HTMLButtonElement>('[data-sidebar-document-open]');
    Array.from(buttons ?? []).find((button) => button.dataset.sidebarDocumentOpen === id)?.focus();
  }, [limit]);

  if (documents.length === 0) {
    return (
      <div className="px-3 py-6 text-center text-xs text-[var(--color-text-muted)]">
        문서가 없습니다
      </div>
    );
  }

  return (
    <div ref={listRef} className="flex flex-col gap-1">
      {visible.map((doc) => (
        <DocumentItem
          key={doc.id}
          id={doc.id}
          title={doc.title}
          excerpt={doc.excerpt}
          kind={doc.kind}
          isChunked={doc.isChunked}
          updatedAt={doc.updatedAt}
          isFavorite={doc.isFavorite}
          isActive={activeDocumentId === doc.id}
          onSelect={onSelect}
          onToggleFavorite={onToggleFavorite}
          onDelete={onDelete}
          onDuplicate={onDuplicate}
        />
      ))}
      {visible.length < sorted.length && (
        <div className="flex flex-wrap items-center justify-between gap-x-2 px-3 text-xs">
          <p role="status" className="text-[var(--color-text-muted)]">
            {sorted.length.toLocaleString('ko-KR')}개 중 {visible.length.toLocaleString('ko-KR')}개 표시
          </p>
          <button type="button" className="min-h-11 rounded px-2 font-semibold text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-2"
            onClick={() => {
              focusAfterExpand.current = sorted.slice(limit, limit + DOCUMENT_BATCH_SIZE)
                .find((doc) => doc.id !== activeDocumentId)?.id ?? null;
              setLimit(limit + DOCUMENT_BATCH_SIZE);
            }}>문서 더 보기</button>
        </div>
      )}
    </div>
  );
}
