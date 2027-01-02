'use client';

import { useState, useEffect, useCallback, useRef, useLayoutEffect } from 'react';
import { getDocument, PlainContentConflict } from '@/db/documents';
import { getChunkCount, paginateLegacyDocument } from '@/db/chunks';
import { chunkDocument } from '@/lib/chunk-document';
import { useEditorStore } from '@/stores/editor-store';
import { awaitDocumentSaves } from '@/lib/document-save-queue';
import { useAutosave, type PlainSaveSession } from '@/hooks/use-autosave';
import { markdownToHtml, markdownToHtmlAsync } from '@/lib/markdown';
import type { DocumentKind } from '@/types';

// Threshold: documents larger than this bypass WYSIWYG (TipTap can't handle it)
const LARGE_DOC_THRESHOLD = 300_000; // 300KB markdown

export function useEditorManager(documentId: string | null) {
  const [content, setContent] = useState('');
  const [htmlContent, setHtmlContent] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [loadedId, setLoadedId] = useState<string | null>(null);
  const [isLargeDocument, setIsLargeDocument] = useState(false);
  const [isChunked, setIsChunked] = useState(false);
  const [chunkCount, setChunkCount] = useState(0);
  const [documentKind, setDocumentKind] = useState<DocumentKind>('markdown');
  const { actions } = useEditorStore();
  const [sourcePending, setSourcePending] = useState(false);
  const [blockedPaginationId, setBlockedPaginationId] = useState<string | null>(null);
  const sourceRevision = useRef(0);
  const currentDocument = useRef(documentId);
  const loadedDocumentId = useRef(documentId);
  const plainSession = useRef<PlainSaveSession | null>(null);
  const plainDrafts = useRef(new Map<string, string>());
  const [plainConflicts, setPlainConflicts] = useState<Map<string, string>>(new Map());
  const rememberPlainConflict = useCallback((id: string, draft: string) => {
    plainDrafts.current.set(id, draft);
    setPlainConflicts(new Map(plainDrafts.current));
  }, []);
  const plainSaveConflict = documentId ? plainConflicts.get(documentId) : undefined;
  useLayoutEffect(() => {
    if (currentDocument.current !== documentId) {
      loadedDocumentId.current = null;
      plainSession.current = null;
    }
    currentDocument.current = documentId;
    sourceRevision.current++;
    return () => { sourceRevision.current++; };
  }, [documentId]);
  const save = useAutosave(documentId, rememberPlainConflict);
  const prevDocId = useRef<string | null>(null);

  // Load document when ID changes
  useEffect(() => {
    if (documentId === prevDocId.current) return;
    prevDocId.current = documentId;

    if (!documentId) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- Clearing the external document selection must reset the editor before another document loads.
      setContent('');
      setHtmlContent('');
      setIsChunked(false);
      setChunkCount(0);
      setDocumentKind('markdown');
      return;
    }

    let cancelled = false;
    loadedDocumentId.current = null;
    setLoadedId(null);
    setIsLoading(true);
    setSourcePending(false);
    setBlockedPaginationId(null);

    (async () => {
      try {
        try {
          await awaitDocumentSaves(documentId);
        } catch (error) {
          if (!(error instanceof PlainContentConflict)) console.error('Previous save failed; loading last stored document:', error);
          if (!cancelled && !(error instanceof PlainContentConflict)) {
            const { useToastStore } = await import('@/stores/toast-store');
            useToastStore.getState().actions.addToast('이전 변경을 저장하지 못했습니다. 마지막 저장된 문서를 불러옵니다.', 'error');
          }
        }
        if (cancelled) return;
        if (plainDrafts.current.has(documentId)) {
          // Do not resume a conflicting editor just by leaving and reopening it.
          // Its draft remains available to back up; reload after saving a copy.
          setContent('');
          setHtmlContent('');
          setDocumentKind('markdown');
          setIsChunked(false);
          setChunkCount(0);
          setIsLargeDocument(false);
          setLoadedId(documentId);
          actions.setSaveStatus('error');
          return;
        }
        const doc = await getDocument(documentId);
        if (cancelled) return;

        if (doc?.kind === 'pdf') {
          // PDF는 원본을 뷰어가 직접 읽는다. 편집기·자동저장이 마크다운으로 덮어쓰지 않게 내용은 비워 둔다.
          setContent('');
          setHtmlContent('');
          setIsChunked(false);
          setChunkCount(0);
          setIsLargeDocument(false);
          setDocumentKind('pdf');
          actions.setActiveDocument(documentId);
          actions.setSaveStatus('saved');
          loadedDocumentId.current = documentId;
          setLoadedId(documentId);
          return;
        }
        setDocumentKind('markdown');

        if (doc) {
          const raw = doc.content || '';
          setContent(raw);

          // Check if document is chunked (paginated mode)
          if (doc.isChunked && doc.chunkCount && doc.chunkCount > 0) {
            // Verify chunks actually exist in DB
            const actualCount = await getChunkCount(documentId);
            if (cancelled) return;

            if (actualCount > 0) {
              setIsChunked(true);
              setChunkCount(actualCount);
              setIsLargeDocument(false);
              setHtmlContent('');
              actions.setActiveDocument(documentId);
              actions.setSaveStatus('saved');
              setLoadedId(documentId);
              setIsLoading(false);
              return;
            }
            // Chunks don't exist — fall through to normal loading
          }

          setIsChunked(false);
          setChunkCount(0);

          // Detect large documents
          const docIsLarge = raw.length > LARGE_DOC_THRESHOLD;

          if (docIsLarge) {
            // Auto-chunk: split large document into chunks on the fly
            try {
              const chunks = chunkDocument(raw);
              const committed = await paginateLegacyDocument(documentId, raw, chunks);
              if (cancelled) return;
              if (!committed) {
                // A different tab changed this document. Allow copying the
                // loaded text, but do not give it an autosave-capable editor.
                setBlockedPaginationId(documentId);
                setHtmlContent('');
                actions.setSaveStatus('error');
                return;
              }

              setIsChunked(true);
              setChunkCount(chunks.length);
              setIsLargeDocument(false);
              setHtmlContent('');
              actions.setActiveDocument(documentId);
              actions.setSaveStatus('saved');
              setLoadedId(documentId);
              setIsLoading(false);

              // Notify user
              import('@/stores/toast-store').then(({ useToastStore }) => {
                if (cancelled) return;
                useToastStore.getState().actions.addToast(
                  `대용량 문서를 ${chunks.length}개 페이지로 자동 분할했습니다.`,
                  'info'
                );
              });
              return;
            } catch (chunkErr) {
              if (cancelled) return;
              console.error('Auto-chunking failed, falling back to source view:', chunkErr);
              setIsLargeDocument(true);
              setHtmlContent('');
              import('@/stores/toast-store').then(({ useToastStore }) => {
                if (cancelled) return;
                useToastStore.getState().actions.addToast(
                  '페이지로 나누지 못했습니다. 저장된 원문은 소스 보기에서 열 수 있습니다.',
                  'error',
                );
              });
            }
          } else {
            // Normal doc: prefer stored htmlContent
            let html = doc.htmlContent || '';
            if (!html && raw) {
              if (raw.length > 100_000) {
                html = await markdownToHtmlAsync(raw);
              } else {
                html = markdownToHtml(raw);
              }
            }
            if (cancelled) return;
            setHtmlContent(html);
          }
          if (!doc.isChunked) {
            plainSession.current = { id: documentId, baseline: { content: raw, htmlContent: doc.htmlContent || '' }, draft: raw };
          }
          actions.setActiveDocument(documentId);
          actions.setSaveStatus('saved');
        } else {
          setContent('');
          setHtmlContent('');
          setIsChunked(false);
          setChunkCount(0);
        }
        loadedDocumentId.current = documentId;
        setLoadedId(documentId);
      } catch (error) {
        if (cancelled) return;
        console.error('Failed to load document:', error);
        setContent('');
        setHtmlContent('');
        setIsChunked(false);
        setChunkCount(0);
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [documentId, actions]);

  // Source text is authoritative: persist before any asynchronous preview work.
  const onSourceChange = useCallback((markdown: string) => {
    if (!documentId || currentDocument.current !== documentId || loadedDocumentId.current !== documentId || isChunked || plainSession.current?.conflict || documentKind === 'pdf') return;
    const revision = ++sourceRevision.current;
    setContent(markdown);
    setSourcePending(true);
    // Empty HTML invalidates the derived cache; reopening reconstructs it from Markdown.
    void save(markdown, '', plainSession.current);
    const conversion = markdown.length > 50_000
      ? markdownToHtmlAsync(markdown)
      : Promise.resolve().then(() => markdownToHtml(markdown));
    void conversion.then(html => {
      if (currentDocument.current !== documentId || revision !== sourceRevision.current) return;
      setHtmlContent(html);
      setSourcePending(false);
      void save(markdown, html, plainSession.current);
    }).catch(error => {
      if (currentDocument.current !== documentId || revision !== sourceRevision.current) return;
      console.error('Preview conversion failed; source is preserved:', error);
      // Keep the stale visual editor read-only rather than letting it overwrite the source.
      import('@/stores/toast-store').then(({ useToastStore }) => {
        useToastStore.getState().actions.addToast('미리보기 변환에 실패했습니다. 저장 상태를 확인하고 소스 보기에서 계속 편집하세요.', 'error');
      });
    });
  }, [documentId, isChunked, documentKind, save]);

  const onChange = useCallback((markdown: string, html: string) => {
    if (!documentId || currentDocument.current !== documentId || loadedDocumentId.current !== documentId || isChunked || sourcePending || plainSession.current?.conflict || documentKind === 'pdf') return;
    sourceRevision.current++;
    setContent(markdown);
    setHtmlContent(html);
    void save(markdown, html, plainSession.current);
  }, [documentId, isChunked, sourcePending, documentKind, save]);

  const setSavedPageCount = useCallback((id: string, count: number) => {
    if (currentDocument.current === id && useEditorStore.getState().activeDocumentId === id) setChunkCount(count);
  }, []);

  return {
    content,
    htmlContent,
    isLoading,
    isLargeDocument,
    isChunked,
    chunkCount,
    setSavedPageCount,
    // 문서를 바꾼 직후 한 번의 렌더에서는 이전 문서의 종류가 남아 있으므로, 불러오기를 마친 뒤에만 알려 준다.
    documentKind: loadedId === documentId ? documentKind : null,
    onChange,
    onSourceChange,
    sourcePending,
    plainSaveConflict,
    paginationBlocked: documentId !== null && blockedPaginationId === documentId,
    canSave: loadedId === documentId && !isLoading && plainSaveConflict === undefined && documentKind !== 'pdf',
    saveCurrent: (markdown = content, html = sourcePending ? '' : htmlContent) =>
      loadedDocumentId.current === documentId && documentKind !== 'pdf'
        ? save(markdown, html, plainSession.current)
        : Promise.resolve(),
  };
}
