'use client';

import { useState, useCallback, useLayoutEffect, useEffect, useRef } from 'react';
import { getChunk, savePageVersion, PaginatedSourceConflict, type SavedPageVersion } from '@/db/chunks';
import { createDocumentSaveQueue } from '@/lib/document-save-queue';
import { markdownToHtml, htmlToMarkdown, markdownToHtmlAsync, htmlToMarkdownAsync } from '@/lib/markdown';
import { useEditorStore } from '@/stores/editor-store';
import type { Editor as TipTapEditor } from '@tiptap/react';

const { enqueueDocumentSave: enqueuePageSave, awaitDocumentSaves: awaitPageSaves } =
  createDocumentSaveQueue<void>(async () => { throw new Error('Missing page version'); });
export { awaitPageSaves };

export interface PageRecovery {
  page: number;
  content: string;
  format: 'markdown' | 'html';
  conflict: boolean;
  retry?: () => Promise<boolean>;
}
export interface PaginatedSaveControls {
  documentId: string;
  flushPage: () => Promise<boolean>;
}
export interface PaginatedSaveCallbacks {
  saveControls: { current: PaginatedSaveControls | null };
  onPageRecovery: (documentId: string, recovery: PageRecovery | null, resumedIndex?: number) => void;
  pageResume?: {
    get: (documentId: string) => number | undefined;
    used: (documentId: string, index: number) => void;
  };
}
type Draft = { markdown: string } | { html: string };
type Page = {
  saved: SavedPageVersion;
  draft?: Draft;
  saving?: { draft: Draft; task: Promise<boolean> };
  failed?: Draft;
  conflict?: boolean;
  timer?: ReturnType<typeof setTimeout>;
};

const toHtml = (md: string) => md.length > 50_000 ? markdownToHtmlAsync(md) : Promise.resolve(markdownToHtml(md));
const toMarkdown = (html: string) => html.length > 50_000 ? htmlToMarkdownAsync(html) : Promise.resolve(htmlToMarkdown(html));
const setSaveStatus = (id: string, status: 'saving' | 'saved' | 'error') => {
  const { activeDocumentId, actions } = useEditorStore.getState();
  if (activeDocumentId === id) actions.setSaveStatus(status);
};

export function usePaginatedChunks(documentId: string, totalChunks: number, { saveControls, onPageRecovery, pageResume }: PaginatedSaveCallbacks) {
  const [currentPage, setCurrentPage] = useState(0);
  const [chunkHtml, setChunkHtml] = useState('');
  const [chunkMarkdown, setChunkMarkdown] = useState('');
  const [isPageLoading, setIsPageLoading] = useState(true);
  const [pageChanging, setPageChanging] = useState(false);
  const [previewPending, setPreviewPending] = useState<'visual' | 'source' | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [retryLoad, setRetryLoad] = useState(0);
  const active = useRef<Page | null>(null);
  const turn = useRef(false);
  const editorRef = useRef<TipTapEditor | null>(null);

  const flush = useCallback(function flushPage(page: Page, retry = false): Promise<boolean> {
    if (page.timer) clearTimeout(page.timer);
    page.timer = undefined;
    const draft = page.draft;
    if (page.conflict) return Promise.resolve(false);
    if (!draft) return Promise.resolve(true);
    if (page.saving?.draft === draft) return page.saving.task;
    if (page.failed === draft && !retry) return Promise.resolve(false);
    const id = page.saved.docId;
    const resumeAfterRetry = retry && page.failed === draft;
    setSaveStatus(id, 'saving');
    const task = enqueuePageSave(id, '', '', async () => {
      if (page.conflict) return;
      let markdown = 'markdown' in draft ? draft.markdown : '';
      try {
        if ('html' in draft) markdown = await toMarkdown(draft.html);
        const html = 'html' in draft ? draft.html : await toHtml(markdown);
        page.saved = await savePageVersion(page.saved, markdown, html);
      } catch (error) {
        const isConflict = error instanceof PaginatedSourceConflict;
        if (isConflict) page.conflict = true;
        // A queued newer edit owns recovery. If a conflict happened on an older
        // write, preserve the newer user input rather than the first snapshot.
        const newest = page.draft ?? draft;
        if (newest === draft || isConflict) {
          page.failed = newest;
          let recovery = markdown;
          let format: PageRecovery['format'] = 'markdown';
          if (newest !== draft || (!markdown && 'html' in draft)) {
            if ('markdown' in newest) recovery = newest.markdown;
            else {
              try { recovery = await toMarkdown(newest.html); }
              catch { recovery = newest.html; format = 'html'; }
            }
          }
          setSaveStatus(id, 'error');
          onPageRecovery(id, { page: page.saved.chunkIndex + 1, content: recovery, format, conflict: isConflict,
            retry: isConflict ? undefined : () => flushPage(page, true) });
        }
        throw error;
      }
      if (page.draft === draft) {
        page.draft = undefined;
        page.failed = undefined;
        if (active.current === page) {
          setChunkMarkdown(markdown);
          setPreviewPending(null);
          if ('markdown' in draft) setChunkHtml(page.saved.htmlContent);
        }
        setSaveStatus(id, 'saved');
        onPageRecovery(id, null, resumeAfterRetry ? page.saved.chunkIndex : undefined);
      }
    }).then(() => !page.conflict, () => false);
    const saving = { draft, task };
    page.saving = saving;
    void task.finally(() => { if (page.saving === saving) page.saving = undefined; });
    return task;
  }, [onPageRecovery]);

  const flushActive = useCallback(() => active.current ? flush(active.current, true) : Promise.resolve(true), [flush]);

  useLayoutEffect(() => {
    const controls = { documentId, flushPage: flushActive };
    saveControls.current = controls;
    return () => {
      const page = active.current;
      if (page) void flush(page);
      active.current = null;
      if (saveControls.current === controls) saveControls.current = null;
    };
  }, [documentId, flush, flushActive, saveControls]);

  const loadChunk = useCallback(async (index: number) => {
    const row = await getChunk(documentId, index);
    if (row?.id === undefined) throw new Error('Saved page not found');
    const { id, docId, chunkIndex, htmlContent, markdown } = row;
    const saved = { id, docId, chunkIndex, htmlContent, markdown };
    return { saved, html: htmlContent || await toHtml(markdown) || '<p></p>' };
  }, [documentId]);

  useLayoutEffect(() => {
    let cancelled = false;
    setCurrentPage(0);
    setIsPageLoading(true);
    setLoadFailed(false);
    setPreviewPending(null);
    void (async () => {
      try {
        await awaitPageSaves(documentId);
        const resumed = pageResume?.get(documentId);
        const { saved, html } = await loadChunk(resumed ?? 0).catch(error => {
          // Another tab may have repaginated after the retry completed.
          if (resumed && error instanceof Error && error.message === 'Saved page not found') return loadChunk(0);
          throw error;
        });
        if (cancelled) return;
        if (resumed !== undefined) pageResume?.used(documentId, resumed);
        active.current = { saved };
        setCurrentPage(saved.chunkIndex);
        setChunkHtml(html);
        setChunkMarkdown(saved.markdown);
      } catch {
        if (!cancelled) setLoadFailed(true);
      } finally {
        if (!cancelled) setIsPageLoading(false);
      }
    })();
    return () => { cancelled = true; };
  }, [documentId, loadChunk, pageResume, retryLoad]);

  const handlePageChange = useCallback(async (next: number) => {
    const page = active.current;
    if (!page || turn.current || next === currentPage || next < 0 || next >= totalChunks) return;
    turn.current = true;
    setPageChanging(true);
    try {
      if (!await flush(page, true) || active.current !== page) return;
      const { saved, html } = await loadChunk(next);
      if (active.current !== page) return;
      // If a last edit arrived before editable state changed, save it too.
      if ((page.draft && !await flush(page, true)) || active.current !== page) return;
      active.current = { saved };
      setChunkHtml(html);
      setChunkMarkdown(saved.markdown);
      setCurrentPage(next);
      setPreviewPending(null);
    } catch {
      if (active.current === page) useEditorStore.getState().actions.setSaveStatus('error');
    } finally {
      turn.current = false;
      setPageChanging(false);
    }
  }, [currentPage, totalChunks, flush, loadChunk]);

  const stage = useCallback((draft: Draft) => {
    const page = active.current;
    if (!page || page.conflict) return;
    page.draft = draft;
    setPreviewPending('html' in draft ? 'source' : 'visual');
    if (page.timer) clearTimeout(page.timer);
    setSaveStatus(page.saved.docId, 'saving');
    page.timer = setTimeout(() => { void flush(page); }, 300);
  }, [flush]);

  const markVisualEdit = useCallback((editor: TipTapEditor) => {
    const draft = active.current?.draft;
    if (editorRef.current === editor && !(draft && 'markdown' in draft)) stage({ html: editor.getHTML() });
  }, [stage]);

  const stageSourceEdit = useCallback((markdown: string) => {
    const draft = active.current?.draft;
    if (draft && 'html' in draft) return;
    setChunkMarkdown(markdown);
    stage({ markdown });
  }, [stage]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.ctrlKey && e.key === 'PageUp') {
        e.preventDefault();
        void handlePageChange(currentPage - 1);
      } else if (e.ctrlKey && e.key === 'PageDown') {
        e.preventDefault();
        void handlePageChange(currentPage + 1);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [currentPage, handlePageChange]);

  return { currentPage, chunkHtml, chunkMarkdown, isPageLoading, pageChanging, previewPending, loadFailed, retryPageLoad: () => setRetryLoad(n => n + 1),
    editorRef, markVisualEdit, handlePageChange, stageSourceEdit };
}
