'use client';

import React, { useState, useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { AppShell } from '@/components/layout/app-shell';
import { Sidebar } from '@/components/layout/sidebar';
import { Toolbar } from '@/components/layout/toolbar';
import { StatusBar } from '@/components/layout/status-bar';
import { PasteMarkdownDialog } from '@/components/growth/paste-markdown-form';
import { WelcomePanel } from '@/components/growth/welcome-panel';
import { SiteName } from '@/components/growth/site-name';
import { readEntryAction, shouldOpenPrintImportVisually, type EntryAction, type EntrySource } from '@/lib/entry-actions';
import { DocumentTitle } from '@/components/features/editor/document-title';
import { TocPanel } from '@/components/features/editor/toc-panel';
import { HwpImport } from '@/components/features/import-export/hwp-import';
import { MarkdownImport } from '@/components/features/import-export/markdown-import';
import type { WorkspaceExportOption } from '@/lib/workspace-export-selection';
import { WorkspaceExportDialog } from '@/components/features/import-export/workspace-export-dialog';
import { PdfImport, type PdfImportResult } from '@/components/features/import-export/pdf-import';
import { PdfViewer } from '@/components/features/pdf/pdf-viewer';
import { HwpExport } from '@/components/features/import-export/hwp-export';
import { QuickOpen } from '@/components/features/quick-open/quick-open';
import { ToastContainer } from '@/components/ui/toast';
import { useEditorStore } from '@/stores/editor-store';
import { useUIStore } from '@/stores/ui-store';
import { useToastStore } from '@/stores/toast-store';
import { useEditorManager } from '@/hooks/use-editor';
import { awaitPageSaves, type PageRecovery, type PaginatedSaveControls } from '@/hooks/use-paginated-chunks';
import { useKeyboardShortcuts } from '@/hooks/use-keyboard-shortcuts';
import { SourceEditor } from '@/components/features/editor/source-editor';
import { htmlToMarkdown as savedHtmlToMarkdown } from '@/lib/markdown';
import { awaitDocumentSaves, createDocumentSaveQueue } from '@/lib/document-save-queue';
import { useRecentDocuments, useDocument } from '@/hooks/use-documents';
import {
  createDocument,
  createPdfDocument,
  updateDocument,
  deleteDocument,
  duplicateSavedPages,
  duplicatePlainDocument,
} from '@/db/documents';
import type { Editor as TipTapEditor } from '@tiptap/react';
import { analytics } from '@/lib/analytics';
import { localePaths } from '@/lib/locale-paths';
import { takePptxVisualNotice } from '@/lib/pptx-notice-handoff';
import { createSampleDocument } from '@/lib/sample-document';
import { subscribeMarkdownFileLaunch } from '@/lib/markdown-file-launch';
import type { MarkdownBatchEntry } from '@/lib/markdown-batch-import';
import { saveMarkdownBatch } from '@/db/markdown-batch-import';
import { createImportedDocument, IMPORT_CHUNK_THRESHOLD } from '@/lib/import-document';
import { chunkDocument } from '@/lib/chunk-document';
import { pdfCoverageNotice, type PdfMarkdownResult } from '@/lib/pdf-to-markdown';

import { PaginatedSourceConflict, type PaginatedSourceSnapshot } from '@/db/chunks';

const { enqueueDocumentSave: enqueuePaginatedSource, awaitDocumentSaves: awaitPaginatedSource } =
  createDocumentSaveQueue<number>(async () => { throw new Error('Missing paginated source session'); });

// The welcome screen and source-only editing do not need the visual editor runtime.
function VisualEditorLoading() {
  return <p role="status" className="p-4 text-sm text-[var(--color-text-muted)]">편집기를 불러오는 중입니다.</p>;
}

const loadVisualEditor = () => import('@/components/features/editor/editor').then(module => module.Editor);
const Editor = dynamic(loadVisualEditor,
  { ssr: false, loading: VisualEditorLoading });
const PaginatedEditor = dynamic(() => import('@/components/features/editor/paginated-editor').then(module => module.PaginatedEditor),
  { ssr: false, loading: VisualEditorLoading });
const SplitView = dynamic(() => import('@/components/features/editor/split-view').then(module => module.SplitView),
  { ssr: false, loading: VisualEditorLoading });
const PaginatedSplitView = dynamic(() => import('@/components/features/editor/paginated-split-view').then(module => module.PaginatedSplitView),
  { ssr: false, loading: VisualEditorLoading });

interface PaginatedSourceSession {
  snapshot: PaginatedSourceSnapshot;
  conflicted: boolean;
}

export default function Home() {
  const activeDocumentId = useEditorStore((s) => s.activeDocumentId);
  const { actions } = useEditorStore();
  const viewMode = useUIStore((s) => s.viewMode);
  const focusMode = useUIStore((s) => s.focusMode);
  const isMobile = useUIStore((s) => s.isMobile);
  const [tiptapEditor, setTiptapEditor] = useState<TipTapEditor | null>(null);
  const [hwpImport, setHwpImport] = useState<{ source: EntrySource; initialFile?: File; autoReadInitialFile?: boolean } | null>(null);
  const hwpImportSource = hwpImport?.source ?? null;
  const [mdImport, setMdImport] = useState<{ source: EntrySource; batch: boolean; initialFile?: File; initialFiles?: readonly File[] } | null>(null);
  const mdImportSource = mdImport?.source ?? null;
  const [workspaceExportOptions, setWorkspaceExportOptions] = useState<WorkspaceExportOption[] | null>(null);
  const [pdfImport, setPdfImport] = useState<{ source: EntrySource; initialFile?: File } | null>(null);
  // Match conversions to their PDF in the current tab only. IDs never reach analytics.
  const pdfSourceByDocument = useRef(new Map<string, EntrySource>());
  const [hwpExportOpen, setHwpExportOpen] = useState(false);
  const [preparingExport, setPreparingExport] = useState(false);
  const preparingExportRef = useRef(false);
  const [pasteSource, setPasteSource] = useState<EntrySource | null>(null);
  const [quickOpenOpen, setQuickOpenOpen] = useState(false);
  const [quickOpenFromBatch, setQuickOpenFromBatch] = useState(false);
  const editorRegion = useRef<HTMLDivElement>(null);
  const focusAfterQuickOpen = useRef(false);

  const activeDocument = useDocument(activeDocumentId);
  // 페이지 로드 시 가장 최근 문서 자동 선택
  const recentDocs = useRecentDocuments(1);
  useEffect(() => {
    if (!activeDocumentId && recentDocs && recentDocs.length > 0) {
      actions.setActiveDocument(recentDocs[0].id);
    }
  }, [activeDocumentId, recentDocs, actions]);


  const { content, htmlContent, isLoading, isLargeDocument, isChunked, chunkCount, setSavedPageCount, documentKind, onChange, onSourceChange, sourcePending, paginationBlocked, plainSaveConflict, saveCurrent, canSave } =
    useEditorManager(activeDocumentId);
  const pendingPlainVisual = useRef<{ id: string; editor: TipTapEditor } | null>(null);
  const plainInteraction = useRef(0);
  useLayoutEffect(() => {
    pendingPlainVisual.current = null;
    plainInteraction.current++;
  }, [activeDocumentId]);
  const handlePlainVisualEdit = useCallback((editor: TipTapEditor) => {
    if (activeDocumentId && canSave && !isChunked && !sourcePending &&
        useEditorStore.getState().activeDocumentId === activeDocumentId) {
      pendingPlainVisual.current = { id: activeDocumentId, editor };
      plainInteraction.current++;
    }
  }, [activeDocumentId, canSave, isChunked, sourcePending]);
  const handlePlainSourceChange = useCallback((markdown: string) => {
    pendingPlainVisual.current = null;
    plainInteraction.current++;
    onSourceChange(markdown);
  }, [onSourceChange]);
  const isPdf = !!activeDocumentId && !isLoading && plainSaveConflict === undefined && documentKind === 'pdf';

  // Auto-switch to source view for large non-chunked documents
  useEffect(() => {
    if (isLargeDocument && !isChunked && viewMode !== 'source') {
      useUIStore.getState().actions.setViewMode('source');
      import('@/stores/toast-store').then(({ useToastStore }) => {
        useToastStore.getState().actions.addToast('대용량 문서는 소스 뷰에서 편집됩니다.', 'info');
      });
    }
  }, [isLargeDocument, isChunked, viewMode]);

  const creatingDocument = useRef(false);
  const handleCreateDocument = useCallback(async (kind: 'blank' | 'sample', showVisualEditor = false) => {
    if (creatingDocument.current) return;
    creatingDocument.current = true;
    try {
      const id = kind === 'blank'
        ? await createDocument({ title: '제목 없음' })
        : await createSampleDocument();
      if (showVisualEditor) useUIStore.getState().actions.setViewMode('wysiwyg');
      actions.setActiveDocument(id);
      analytics.documentCreate();
      if (useUIStore.getState().isMobile) {
        useUIStore.getState().actions.closeSidebar();
      }
    } catch (error) {
      console.error('Failed to create document:', error);
      useToastStore.getState().actions.addToast(
        kind === 'blank'
          ? '새 문서를 저장하지 못했습니다. 다시 시도해 주세요.'
          : '샘플 문서를 저장하지 못했습니다. 다시 시도해 주세요.',
        'error',
      );
    } finally {
      creatingDocument.current = false;
    }
  }, [actions]);

  const handleNewDocument = useCallback(() => handleCreateDocument('blank'), [handleCreateDocument]);

  const handleStart = useCallback((action: EntryAction, source: EntrySource) => {
    if (action === 'open-documents') {
      setQuickOpenFromBatch(true);
      setQuickOpenOpen(true);
      return;
    }
    analytics.startAction(action, source);
    if (action === 'import-hwp' || action === 'import-markdown' || action === 'import-markdown-batch' || action === 'import-pdf') {
      const ui = useUIStore.getState();
      // An open mobile sidebar would cover the file chooser's drop area.
      if (ui.isMobile) ui.actions.closeSidebar();
      if (action === 'import-hwp') setHwpImport({ source });
      else if (action === 'import-markdown' || action === 'import-markdown-batch')
        setMdImport({ source, batch: action === 'import-markdown-batch' });
      else setPdfImport({ source });
    }
    if (action === 'paste-markdown') {
      const ui = useUIStore.getState();
      if (ui.isMobile) ui.actions.closeSidebar();
      setPasteSource(source);
    }
    if (action === 'new' || action === 'sample') {
      void handleCreateDocument(action === 'new' ? 'blank' : 'sample', true);
    }
  }, [handleCreateDocument]);

  const handleWelcomeHwpFile = useCallback((initialFile: File, autoReadInitialFile: boolean) => {
    const ui = useUIStore.getState();
    if (ui.isMobile) ui.actions.closeSidebar();
    analytics.startAction('import-hwp', 'home');
    setHwpImport({ source: 'home', initialFile, autoReadInitialFile });
  }, []);

  const handleWelcomeMarkdownFile = useCallback((initialFile: File) => {
    const ui = useUIStore.getState();
    if (ui.isMobile) ui.actions.closeSidebar();
    setMdImport({ source: 'home', batch: false, initialFile });
  }, []);

  const handleWelcomeMarkdownBatchDrop = useCallback((initialFiles: readonly File[]) => {
    const ui = useUIStore.getState();
    if (ui.isMobile) ui.actions.closeSidebar();
    analytics.startAction('import-markdown-batch', 'home');
    setMdImport({ source: 'home', batch: true, initialFiles });
  }, []);

  const handleWelcomePdfFile = useCallback((initialFile: File) => {
    const ui = useUIStore.getState();
    if (ui.isMobile) ui.actions.closeSidebar();
    setPdfImport({ source: 'home', initialFile });
  }, []);

  const launchBusy = useRef(false);
  const fileLaunchPicker = useRef<HTMLInputElement>(null);
  const manualLaunchPickerOpen = useRef(false);
  const bindFileLaunchPicker = useCallback((picker: HTMLInputElement | null) => {
    if (!picker) return;
    fileLaunchPicker.current = picker;
    // React's cancel event is installed on dialogs, not on a file input.
    const cancel = () => { manualLaunchPickerOpen.current = false; };
    picker.addEventListener('cancel', cancel);
    return () => {
      picker.removeEventListener('cancel', cancel);
      if (fileLaunchPicker.current === picker) fileLaunchPicker.current = null;
    };
  }, []);
  const [fileLaunchNotice, setFileLaunchNotice] = useState<string | null>(null);
  useLayoutEffect(() => {
    launchBusy.current = !!(mdImport || hwpImport || pdfImport || pasteSource || hwpExportOpen ||
      quickOpenOpen || workspaceExportOptions || preparingExport);
  }, [mdImport, hwpImport, pdfImport, pasteSource, hwpExportOpen, quickOpenOpen, workspaceExportOptions, preparingExport]);
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    let fallback: number | undefined;
    const clearFallback = () => window.clearTimeout(fallback);
    // Do not consume a queued launch during the first Strict Mode setup/cleanup pass.
    const timer = window.setTimeout(() => {
      const fromFileHandler = new URLSearchParams(window.location.search).get('open') === 'markdown-file';
      if (fromFileHandler) {
        // The marker distinguishes file launches from a normal app icon click. It contains no file data.
        fallback = window.setTimeout(() => {
          setFileLaunchNotice('파일이 아직 전달되지 않았습니다. 직접 선택하거나 Finder에서 다시 열어 보세요.');
        }, 2000);
      }
      unsubscribe = subscribeMarkdownFileLaunch(window, {
        busy: () => launchBusy.current || manualLaunchPickerOpen.current,
        open(files) {
          clearFallback();
          setFileLaunchNotice(null);
          if (fromFileHandler) {
            const url = new URL(window.location.href);
            url.searchParams.delete('open');
            window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
          }
          // Claim immediately so two launches can't replace one another before React commits.
          launchBusy.current = true;
          if (files.length === 1) setMdImport({ source: 'direct', batch: false, initialFile: files[0] });
          else setMdImport({ source: 'direct', batch: true, initialFiles: files });
        },
        error(message) {
          clearFallback();
          if (manualLaunchPickerOpen.current) return;
          if (fromFileHandler) setFileLaunchNotice(message);
          else useToastStore.getState().actions.addToast(message, 'error');
        },
      });
    }, 0);
    return () => { window.clearTimeout(timer); clearFallback(); unsubscribe?.(); };
  }, []);

  const dismissFileLaunchNotice = useCallback(() => {
    manualLaunchPickerOpen.current = false;
    const url = new URL(window.location.href);
    if (url.searchParams.get('open') === 'markdown-file') {
      url.searchParams.delete('open');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
    }
    setFileLaunchNotice(null);
  }, []);

  const entryHandled = useRef(false);
  useEffect(() => {
    // Defer until mounted; cancel the first Strict Mode effect before performing an action.
    const timer = window.setTimeout(() => {
      if (entryHandled.current) return;
      entryHandled.current = true;
      const url = new URL(window.location.href);
      const entry = readEntryAction(url.searchParams);
      if (!entry) return;
      // Consume once so refresh, dismissal and Back do not duplicate the action.
      url.searchParams.delete('action');
      url.searchParams.delete('source');
      window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
      handleStart(entry.action, entry.source);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [handleStart]);

  const capturePlainVisualSave = useCallback((id: string) => {
    // An actual edit in the mounted editor may still be in its visual debounce.
    const visual = pendingPlainVisual.current;
    if (id !== activeDocumentId || useEditorStore.getState().activeDocumentId !== id ||
        !canSave || isChunked || sourcePending || viewMode === 'source' ||
        visual?.id !== id || visual.editor !== tiptapEditor || visual.editor.isDestroyed ||
        !visual.editor.view.dom.isConnected) return;
    const html = visual.editor.getHTML();
    if (html !== htmlContent) void saveCurrent(savedHtmlToMarkdown(html), html);
  }, [activeDocumentId, canSave, htmlContent, isChunked, saveCurrent, sourcePending, tiptapEditor, viewMode]);

  const selectionRequest = useRef(0);
  const handleSelectDocument = useCallback(
    async (id: string) => {
      const request = ++selectionRequest.current;
      const leavingId = useEditorStore.getState().activeDocumentId;
      const leaveRevision = plainInteraction.current;
      const ownsSelection = () => request === selectionRequest.current &&
        useEditorStore.getState().activeDocumentId === leavingId;

      if (leavingId && leavingId !== id && leavingId === activeDocumentId &&
          documentKind === 'markdown' && !isChunked && plainSaveConflict === undefined) {
        try {
          capturePlainVisualSave(leavingId);
          await awaitDocumentSaves(leavingId);
        } catch {
          if (ownsSelection()) useToastStore.getState().actions.addToast(
            '최신 변경을 저장하지 못해 문서를 전환하지 않았습니다. 원문을 백업하거나 다시 저장한 후 시도해 주세요.', 'error');
          return;
        }
        if (!ownsSelection()) return;
        if (plainInteraction.current !== leaveRevision) {
          useToastStore.getState().actions.addToast(
            '편집을 계속해 문서 전환을 멈췄습니다. 다른 문서를 다시 선택할 수 있습니다.', 'info');
          return;
        }
      }

      actions.setActiveDocument(id);
      analytics.documentOpen();
      if (useUIStore.getState().isMobile) {
        useUIStore.getState().actions.closeSidebar();
      }
    },
    [actions, activeDocumentId, capturePlainVisualSave, documentKind, isChunked, plainSaveConflict]
  );

  const handleQuickOpenSelect = useCallback((id: string, viaKeyboard: boolean) => {
    focusAfterQuickOpen.current = viaKeyboard;
    void handleSelectDocument(id);
  }, [handleSelectDocument]);

  useLayoutEffect(() => {
    if (quickOpenOpen || !focusAfterQuickOpen.current) return;
    focusAfterQuickOpen.current = false;
    // Do not steal focus if another component already supplied a destination.
    if (document.activeElement === document.body) editorRegion.current?.focus({ preventScroll: true });
  }, [quickOpenOpen]);

  const handleToggleFavorite = useCallback(async (id: string) => {
    try {
      const { db } = await import('@/db');
      const doc = await db.documents.get(id);
      if (doc) {
        await updateDocument(id, { isFavorite: !doc.isFavorite });
      }
    } catch (error) {
      console.error('Failed to toggle favorite:', error);
    }
  }, []);

  const handleDeleteDocument = useCallback(
    async (id: string) => {
      try {
        await deleteDocument(id);
        pdfSourceByDocument.current.delete(id);
        analytics.documentDelete();
        if (activeDocumentId === id) {
          // 삭제 후 남은 문서가 있으면 선택, 없으면 빈 상태 표시
          const { db } = await import('@/db');
          const remaining = await db.documents.orderBy('updatedAt').reverse().limit(1).toArray();
          actions.setActiveDocument(remaining.length > 0 ? remaining[0].id : null);
        }
      } catch (error) {
        console.error('Failed to delete document:', error);
      }
    },
    [activeDocumentId, actions]
  );

  const pageSaveControls = useRef<PaginatedSaveControls | null>(null);
  const copying = useRef(new Set<string>());
  const handleDuplicateDocument = useCallback(
    async (id: string) => {
      if (copying.current.has(id)) return;
      copying.current.add(id);
      const previousSelection = useEditorStore.getState().activeDocumentId;
      const previousSelectionRequest = selectionRequest.current;
      const previousInteraction = plainInteraction.current;
      try {
        const controls = pageSaveControls.current;
        // Keep the click's owner. Let the editor observe the latest DOM input
        // before flushing, without reading controls from a later selection.
        const pendingPage = id === previousSelection && controls?.documentId === id
          ? Promise.resolve().then(controls.flushPage).catch(() => false)
          : undefined;
        if (id === previousSelection) capturePlainVisualSave(id);
        const { db } = await import('@/db');
        const doc = await db.documents.get(id);
        if (doc?.kind === 'pdf') {
          const { getStoredFile } = await import('@/db/files');
          const file = await getStoredFile(id);
          if (!file) throw new Error('원본 PDF 파일이 없습니다.');
          const newId = await createPdfDocument({
            title: `${doc.title} (복사본)`,
            file: file.blob,
            fileName: file.name,
            pageCount: doc.pageCount ?? 0,
            excerpt: doc.excerpt,
            folderId: doc.folderId,
            tags: [...doc.tags],
          });
          // Open the copy only when this was the active read-only PDF and
          // no newer navigation has claimed the editor.
          if (previousSelection === id && useEditorStore.getState().activeDocumentId === id &&
              selectionRequest.current === previousSelectionRequest &&
              plainInteraction.current === previousInteraction) actions.setActiveDocument(newId);
          else useToastStore.getState().actions.addToast('문서 목록에 PDF 복사본을 만들었습니다.', 'success');
          analytics.documentDuplicate();
        } else if (doc?.isChunked) {
          try {
            if (pendingPage && !await pendingPage) throw new Error('Page was not saved');
            await Promise.all([awaitPageSaves(id), awaitPaginatedSource(id)]);
          } catch {
            useToastStore.getState().actions.addToast(
              '최신 변경을 저장하지 못해 복제하지 않았습니다. 원문을 백업하거나 다시 저장한 후 시도해 주세요.', 'error');
            return;
          }
          await duplicateSavedPages(id);
          // Do not switch away from the original or override a later selection.
          useToastStore.getState().actions.addToast('모든 페이지를 복제했습니다. 문서 목록에서 복사본을 열 수 있습니다.', 'success');
          analytics.documentDuplicate();
        } else if (doc) {
          try {
            await awaitDocumentSaves(id);
          } catch {
            useToastStore.getState().actions.addToast(
              '최신 변경을 저장하지 못해 복제하지 않았습니다. 원문을 백업하거나 다시 저장한 후 시도해 주세요.', 'error');
            return;
          }
          const newId = await duplicatePlainDocument(id);
          // A newer selection may still be waiting for its save barrier.
          if (useEditorStore.getState().activeDocumentId === previousSelection &&
              selectionRequest.current === previousSelectionRequest &&
              plainInteraction.current === previousInteraction) actions.setActiveDocument(newId);
          else useToastStore.getState().actions.addToast('문서 목록에 복사본을 만들었습니다.', 'success');
          analytics.documentDuplicate();
        }
      } catch (error) {
        console.error('Failed to duplicate document:', error);
        useToastStore.getState().actions.addToast('문서를 복제하지 못했습니다. 다시 시도해 주세요.', 'error');
      } finally {
        copying.current.delete(id);
      }
    },
    [actions, capturePlainVisualSave]
  );

  // For chunked documents: merged content for export and source view
  const [exportContent, setExportContent] = useState('');
  const [exportDocumentTitle, setExportDocumentTitle] = useState('MDView');
  const [mergedSourceContent, setMergedSourceContent] = useState('');
  const [mergedSourceLoading, setMergedSourceLoading] = useState(false);
  const [mergedSourceId, setMergedSourceId] = useState<string>();
  const [mergedSourceLoadFailed, setMergedSourceLoadFailed] = useState(false);
  const [mergedSourceRetry, setMergedSourceRetry] = useState(0);
  const paginatedSessions = useRef(new Map<string, PaginatedSourceSession>());
  const [chunkConflicts, setChunkConflicts] = useState<Record<string, string>>({});
  const [pageRecoveries, setPageRecoveries] = useState<Record<string, PageRecovery>>({});
  const pageRecovery = activeDocumentId ? pageRecoveries[activeDocumentId] : undefined;
  const resumedPageById = useRef(new Map<string, number>());
  const pageResume = useMemo(() => ({
    get: (id: string) => resumedPageById.current.get(id),
    used: (id: string, index: number) => {
      if (resumedPageById.current.get(id) === index) resumedPageById.current.delete(id);
    },
  }), []);
  const onPageRecovery = useCallback((id: string, issue: PageRecovery | null, resumedIndex?: number) => {
    if (issue || resumedIndex === undefined) resumedPageById.current.delete(id);
    else resumedPageById.current.set(id, resumedIndex);
    setPageRecoveries(previous => {
      if (issue) return { ...previous, [id]: issue };
      if (!(id in previous)) return previous;
      const next = { ...previous };
      delete next[id];
      return next;
    });
  }, []);
  const flushLoadedPage = useCallback(async () => {
    const controls = pageSaveControls.current;
    return controls ? controls.flushPage() : true;
  }, []);
  const recoverySource = plainSaveConflict ?? (activeDocumentId ? chunkConflicts[activeDocumentId] : undefined);
  const latestSourceEdits = useRef(new Map<string, { source: string; failed: boolean }>());
  const [chunkSaveStatus, setChunkSaveStatus] = useState<Record<string, 'saving' | 'failed'>>({});
  const activeChunkSaveStatus = activeDocumentId ? chunkSaveStatus[activeDocumentId] : undefined;

  const prepareExportContent = useCallback(async () => {
    if (isChunked && viewMode === 'source') {
      setExportContent(mergedSourceContent);
    } else if (isChunked && activeDocumentId) {
      if (!await flushLoadedPage()) throw new Error('Page was not saved');
      await awaitPageSaves(activeDocumentId);
      const { getAllChunksMarkdown } = await import('@/db/chunks');
      const merged = await getAllChunksMarkdown(activeDocumentId);
      setExportContent(merged);
    } else {
      const { htmlToMarkdown } = await import('@/lib/markdown');
      setExportContent(viewMode !== 'source' && tiptapEditor ? htmlToMarkdown(tiptapEditor.getHTML()) : content);
    }
  }, [isChunked, activeDocumentId, content, viewMode, tiptapEditor, mergedSourceContent, flushLoadedPage]);

  const handleOpenExport = useCallback(async () => {
    if (preparingExportRef.current || !activeDocumentId || sourcePending || pageRecovery || recoverySource !== undefined) return;
    const exportDocumentId = activeDocumentId;
    const title = activeDocument?.title ?? 'MDView';
    preparingExportRef.current = true;
    setPreparingExport(true);
    try {
      await prepareExportContent();
      // The user may navigate while a large document is being merged.
      if (useEditorStore.getState().activeDocumentId !== exportDocumentId) return;
      setExportDocumentTitle(title);
      setHwpExportOpen(true);
    } catch {
      const { useToastStore } = await import('@/stores/toast-store');
      useToastStore.getState().actions.addToast('문서를 내보낼 준비를 하지 못했습니다. 다시 시도해주세요.', 'error');
    } finally {
      preparingExportRef.current = false;
      setPreparingExport(false);
    }
  }, [prepareExportContent, activeDocumentId, activeDocument?.title, sourcePending, recoverySource, pageRecovery]);

  // Load a coherent read snapshot before allowing queued full-source edits.
  useLayoutEffect(() => {
    if (!isChunked || !activeDocumentId || viewMode !== 'source') return;
    let cancelled = false;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- Reset the editor before painting a previous active document's source.
    setMergedSourceLoading(true);
    setMergedSourceLoadFailed(false);
    for (const id of paginatedSessions.current.keys()) {
      if (id !== activeDocumentId && !latestSourceEdits.current.has(id)) paginatedSessions.current.delete(id);
    }

    void (async () => {
      try {
        // A failed local save retains its draft and original comparison baseline.
        try { await awaitPaginatedSource(activeDocumentId); } catch { /* read or resume below */ }
        try { await awaitPageSaves(activeDocumentId); } catch { /* page recovery is reported independently */ }
        if (cancelled) return;
        const draft = latestSourceEdits.current.get(activeDocumentId);
        const session = paginatedSessions.current.get(activeDocumentId);
        if (draft && session) {
          setMergedSourceContent(draft.source);
        } else {
          const { getPaginatedSourceSnapshot, mergePaginatedSource } = await import('@/db/chunks');
          const snapshot = await getPaginatedSourceSnapshot(activeDocumentId);
          if (cancelled) return;
          paginatedSessions.current.set(activeDocumentId, { snapshot, conflicted: false });
          setMergedSourceContent(mergePaginatedSource(snapshot));
        }
        setMergedSourceId(activeDocumentId);
      } catch {
        if (!cancelled) setMergedSourceLoadFailed(true);
      } finally {
        if (!cancelled) setMergedSourceLoading(false);
      }
    })();

    return () => { cancelled = true; };
  }, [isChunked, activeDocumentId, viewMode, mergedSourceRetry]);

  // The editable source is retained on failure; only a committed save updates the page count.
  const handleChunkedSourceChange = useCallback(
    async (markdown: string) => {
      if (!activeDocumentId || useEditorStore.getState().activeDocumentId !== activeDocumentId) return;
      const session = paginatedSessions.current.get(activeDocumentId);
      if (!session) return;
      const edit = { source: markdown, failed: false };
      latestSourceEdits.current.set(activeDocumentId, edit);
      setMergedSourceContent(markdown);
      setChunkSaveStatus((previous) => ({ ...previous, [activeDocumentId]: 'saving' }));
      actions.setSaveStatus('saving');
      try {
        const count = await enqueuePaginatedSource(activeDocumentId, markdown, '', async (id, source) => {
          if (session.conflicted) throw new PaginatedSourceConflict();
          const { replacePaginatedSource } = await import('@/db/chunks');
          const pages = chunkDocument(source);
          try {
            session.snapshot = await replacePaginatedSource(id, source, pages, session.snapshot);
          } catch (error) {
            if (error instanceof PaginatedSourceConflict) session.conflicted = true;
            throw error;
          }
          return pages.length;
        });
        if (latestSourceEdits.current.get(activeDocumentId) !== edit) return;
        latestSourceEdits.current.delete(activeDocumentId);
        setChunkSaveStatus((previous) => {
          const next = { ...previous };
          delete next[activeDocumentId];
          return next;
        });
        setSavedPageCount(activeDocumentId, count);
        if (useEditorStore.getState().activeDocumentId === activeDocumentId) actions.setSaveStatus('saved');
      } catch (error) {
        if (latestSourceEdits.current.get(activeDocumentId) !== edit) return;
        edit.failed = true;
        if (error instanceof PaginatedSourceConflict) {
          setChunkConflicts(previous => ({ ...previous, [activeDocumentId]: edit.source }));
        }
        setChunkSaveStatus((previous) => ({ ...previous, [activeDocumentId]: 'failed' }));
        if (useEditorStore.getState().activeDocumentId === activeDocumentId) actions.setSaveStatus('error');
      }
    },
    [actions, activeDocumentId, setSavedPageCount]
  );

  const handleForceSave = useCallback(async () => {
    if (!activeDocumentId || isLoading || !canSave || recoverySource !== undefined) return;
    if (pageRecovery) { await pageRecovery.retry?.(); return; }
    if (isChunked) {
      if (viewMode !== 'source') { await flushLoadedPage(); return; }
      const draft = latestSourceEdits.current.get(activeDocumentId);
      if (draft?.failed) await handleChunkedSourceChange(draft.source);
      return;
    }
    if (viewMode === 'source' || sourcePending || !tiptapEditor) { await saveCurrent(); return; }
    const html = tiptapEditor.getHTML();
    await saveCurrent(savedHtmlToMarkdown(html), html);
  }, [activeDocumentId, tiptapEditor, isChunked, saveCurrent, viewMode, sourcePending, isLoading, canSave,
    handleChunkedSourceChange, recoverySource, pageRecovery, flushLoadedPage]);

  const handleEditorReady = useCallback((editor: TipTapEditor | null) => {
    setTiptapEditor(editor ?? null);
  }, []);

  const openImportedDocument = useCallback(
    async (importedContent: string, title: string, options?: Parameters<typeof createImportedDocument>[2]) => {
      const { id, chunkCount: importedChunks } = await createImportedDocument(importedContent, title, options);
      actions.setActiveDocument(id);
      if (importedChunks !== null) {
        import('@/stores/toast-store').then(({ useToastStore }) => {
          useToastStore.getState().actions.addToast(
            `대용량 문서가 ${importedChunks}개 페이지로 분할되었습니다.`,
            'success'
          );
        });
      }
      return { id, chunkCount: importedChunks };
    },
    [actions]
  );

  const handleImportComplete = useCallback(
    async (importedContent: string, title: string) => {
      const { chunkCount } = await openImportedDocument(importedContent, title);
      if (shouldOpenPrintImportVisually('import-hwp', hwpImportSource, chunkCount)) {
        useUIStore.getState().actions.setViewMode('wysiwyg');
      }
      analytics.importHwp(hwpImportSource ?? undefined);
    },
    [openImportedDocument, hwpImportSource]
  );

  const prepareHomeMarkdownEditor = useCallback((length: number) => {
    if (length <= IMPORT_CHUNK_THRESHOLD && useUIStore.getState().viewMode === 'wysiwyg') {
      // A valid preview shows intent. The normal editor mount still owns loading and error handling.
      void loadVisualEditor().catch(() => {});
    }
  }, []);

  const handleMdImportComplete = useCallback(
    async (importedContent: string, title: string) => {
      const { chunkCount } = await openImportedDocument(importedContent, title);
      if (shouldOpenPrintImportVisually('import-markdown', mdImportSource, chunkCount)) {
        useUIStore.getState().actions.setViewMode('wysiwyg');
      }
      analytics.importMarkdown(mdImportSource ?? undefined);
    },
    [openImportedDocument, mdImportSource]
  );

  const handleMdBatchSave = useCallback(async (entries: readonly MarkdownBatchEntry[]) => {
    await saveMarkdownBatch(entries);
    analytics.markdownBatchImportComplete(mdImportSource ?? 'direct');
  }, [mdImportSource]);

  const handlePasteMarkdown = useCallback(async (markdown: string, source: EntrySource = 'home') => {
    await openImportedDocument(markdown, '붙여넣은 문서', { source: 'paste' });
    useUIStore.getState().actions.setViewMode('wysiwyg');
    analytics.pasteMarkdown(source);
  }, [openImportedDocument]);

  const handlePdfImportComplete = useCallback(
    async ({ file, title, pageCount, excerpt }: PdfImportResult) => {
      const source = pdfImport?.source ?? 'direct';
      const id = await createPdfDocument({ title, file, fileName: file.name, pageCount, excerpt });
      pdfSourceByDocument.current.set(id, source);
      actions.setActiveDocument(id);
      analytics.importPdf(source);
      if (useUIStore.getState().isMobile) {
        useUIStore.getState().actions.closeSidebar();
      }
    },
    [actions, pdfImport]
  );

  const activePdfTitle = activeDocument?.title ?? '';
  const activePdfFolderId = activeDocument?.folderId ?? null;
  // Coverage belongs to the current converted result, not to exported Markdown or GA.
  const [pdfNotice, setPdfNotice] = useState<{ id: string; message: string } | null>(null);
  const directPdfNotice = useEditorStore((s) => s.pdfConversionNotice);
  const pptxVisualNotice = useEditorStore((s) => s.pptxVisualNotice);
  const activePptxSlides = pptxVisualNotice?.id === activeDocumentId ? pptxVisualNotice.slides : null;
  useEffect(() => {
    try {
      const transferred = takePptxVisualNotice(window.sessionStorage);
      if (transferred) actions.setPptxVisualNotice(transferred);
    } catch { /* Storage is optional; do not interrupt opening the editor. */ }
  }, [actions]);
  const activePdfNotice = pdfNotice?.id === activeDocumentId ? pdfNotice.message
    : directPdfNotice?.id === activeDocumentId ? directPdfNotice.message : null;
  const handlePdfConvert = useCallback(
    async (result: PdfMarkdownResult) => {
      const source = activeDocumentId ? pdfSourceByDocument.current.get(activeDocumentId) : undefined;
      const { id, chunkCount } = await openImportedDocument(result.markdown, activePdfTitle || '제목 없음', { folderId: activePdfFolderId });
      const message = pdfCoverageNotice(result);
      setPdfNotice(message ? { id, message } : null);
      analytics.convertPdf(source);
      if (chunkCount === null && !message) {
        const { useToastStore } = await import('@/stores/toast-store');
        useToastStore.getState().actions.addToast(
          '마크다운 문서를 만들었습니다. 표와 여러 단으로 된 부분은 원본과 비교해 확인해 주세요.',
          'success'
        );
      }
    },
    [openImportedDocument, activeDocumentId, activePdfTitle, activePdfFolderId]
  );

  useKeyboardShortcuts({
    onNewDocument: handleNewDocument,
    onForceSave: handleForceSave,
    onSearchFocus: () => {
      // Focus search input in sidebar - we'll use a DOM query as a simple approach
      const searchInput = document.querySelector(
        '[data-search-input]'
      ) as HTMLInputElement | null;
      searchInput?.focus();
    },
    onQuickOpen: () => { setQuickOpenOpen(true); analytics.quickOpen(); },
  });

  return (
    <AppShell
      sidebar={
        <Sidebar
          activeDocumentId={activeDocumentId}
          onNewDocument={handleNewDocument}
          onSelectDocument={handleSelectDocument}
          onToggleFavorite={handleToggleFavorite}
          onDeleteDocument={handleDeleteDocument}
          onDuplicateDocument={handleDuplicateDocument}
          onImport={() => handleStart('import-hwp', 'direct')}
          onImportMarkdown={() => handleStart('import-markdown', 'direct')}
          onWorkspaceExport={options => {
            if (useUIStore.getState().isMobile) useUIStore.getState().actions.closeSidebar();
            setWorkspaceExportOptions(options);
          }}
          onImportPdf={() => handleStart('import-pdf', 'direct')}
          onPasteMarkdown={() => handleStart('paste-markdown', 'direct')}
        />
      }
      focusMode={focusMode}
    >
      <SiteName />
      {fileLaunchNotice && <div data-file-launch-notice
        className="flex shrink-0 flex-wrap items-center gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-sm">
        <p role="status" className="min-w-0 grow">{fileLaunchNotice}</p>
        <button type="button" className="min-h-11 rounded border border-[var(--color-border)] px-2 py-1"
          onClick={() => {
            const picker = fileLaunchPicker.current;
            if (launchBusy.current || !picker) return;
            // Let the user's chosen file win if a delayed Finder payload arrives while the chooser is open.
            manualLaunchPickerOpen.current = true;
            picker.click();
          }}>마크다운 파일 직접 선택</button>
        <input ref={bindFileLaunchPicker} type="file" hidden accept=".md,.markdown,.txt,.mdx"
          onChange={event => {
            manualLaunchPickerOpen.current = false;
            const initialFile = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (!initialFile || launchBusy.current) return;
            launchBusy.current = true;
            dismissFileLaunchNotice();
            const ui = useUIStore.getState();
            if (ui.isMobile) ui.actions.closeSidebar();
            analytics.startAction('import-markdown', 'direct');
            setMdImport({ source: 'direct', batch: false, initialFile });
          }} />
        <button type="button" className="rounded border border-[var(--color-border)] px-2 py-1"
          onClick={dismissFileLaunchNotice}>안내 닫기</button>
      </div>}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only">{activePdfNotice}</div>
      <div ref={editorRegion} role="region" aria-label="문서 작업 영역" tabIndex={-1} className="flex h-full overflow-hidden">
        {isPdf && activeDocumentId ? (
          <PdfViewer
            key={activeDocumentId}
            documentId={activeDocumentId}
            title={activePdfTitle}
            onConvert={handlePdfConvert}
          />
        ) : (
          <div className="flex flex-col flex-1 min-w-0 overflow-hidden">
            {/* Toolbar - allow mobile rows to size naturally outside focus mode. */}
            <div
              className="shrink-0 transition-opacity duration-300 ease-in-out overflow-hidden"
              inert={focusMode}
              aria-hidden={focusMode}
              style={{
                maxHeight: focusMode ? 0 : 'none',
                opacity: focusMode ? 0 : 1,
              }}
            >
              <Toolbar
                editor={tiptapEditor}
                onExport={handleOpenExport}
                flushLoadedPage={flushLoadedPage}
                onToggleToc={() => useUIStore.getState().actions.toggleToc()}
                documentTitle={activeDocument?.title}
                documentId={activeDocumentId}
                isChunked={isChunked}
                markdown={isChunked ? mergedSourceContent : content}
                disabled={!activeDocumentId || isLoading || sourcePending || paginationBlocked || !!pageRecovery || recoverySource !== undefined || (isChunked && viewMode === 'source' && (mergedSourceLoading || mergedSourceLoadFailed || mergedSourceId !== activeDocumentId)) || preparingExport}
              />
            </div>

            <div className="shrink-0">
              {activePdfNotice && (
                <div data-pdf-coverage-notice className="flex items-start gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-sm text-[var(--color-text)]">
                  <p className="min-w-0 flex-1">{activePdfNotice}</p>
                  <button type="button" aria-label="PDF 변환 안내 닫기"
                    className="rounded border border-[var(--color-border)] px-2 py-1"
                    onClick={() => {
                      if (!activeDocumentId || useEditorStore.getState().activeDocumentId !== activeDocumentId) return;
                      setPdfNotice((notice) => notice?.id === activeDocumentId ? null : notice);
                      actions.dismissPdfConversionNotice(activeDocumentId);
                    }}>닫기</button>
                </div>
              )}
              {activePptxSlides && (
                <div data-pptx-coverage-notice className="flex items-start gap-2 border-b border-[var(--color-border)] bg-[var(--color-surface)] px-4 py-2 text-sm text-[var(--color-text)]">
                  <div className="min-w-0 flex-1 space-y-1">
                    <p>PowerPoint의 그림·차트 등 일부 시각 요소는 이 마크다운에 포함되지 않았습니다.</p>
                    <p className="max-h-16 overflow-y-auto break-words">누락을 감지한 원본 슬라이드: {activePptxSlides.join(', ')}</p>
                    <p>이미지 속 글자가 필요하다면 슬라이드를 캡처한 뒤 <Link href={localePaths.imageToText.ko} className="underline">이미지 글자 추출</Link>을 이용하세요.</p>
                  </div>
                  <button type="button" aria-label="PowerPoint 변환 안내 닫기"
                    className="shrink-0 rounded border border-[var(--color-border)] px-2 py-1"
                    onClick={() => {
                      if (!activeDocumentId || useEditorStore.getState().activeDocumentId !== activeDocumentId) return;
                      actions.dismissPptxVisualNotice(activeDocumentId);
                    }}>닫기</button>
                </div>
              )}
            </div>
            {sourcePending && !isLoading && plainSaveConflict === undefined && (
              <div role="status" className="px-4 py-2 text-sm text-[var(--color-text-muted)]">
                미리보기를 갱신하는 동안 시각 편집이 잠겨 있습니다. 소스 보기에서 원문을 계속 편집할 수 있습니다.
              </div>
            )}
            <div className={`flex-1 min-h-0 ${viewMode === 'split' ? 'overflow-hidden' : 'overflow-y-auto'}`}>
              {activeDocumentId ? (
                isLoading ? (
                  <div className="flex flex-col items-center justify-center h-full gap-3">
                    <div className="w-6 h-6 border-2 border-[var(--color-accent)] border-t-transparent rounded-full animate-spin" />
                    <div className="text-sm text-[var(--color-text-muted)]">
                      문서 로딩 중...
                    </div>
                  </div>
                ) : pageRecovery ? (
                  <div className="flex h-full min-h-40 flex-col gap-3 p-4">
                    <p role="alert" className="text-sm text-[var(--color-text-secondary)]">
                      {pageRecovery.conflict
                        ? `${pageRecovery.page}페이지의 저장본이 이 탭에서 열었던 버전과 다릅니다. 다른 탭의 저장본을 덮어쓰지 않았습니다.`
                        : `${pageRecovery.page}페이지의 편집 내용을 저장하지 못했습니다.`}
                      {' '}새로고침하기 전에 아래 페이지 초안을 복사하거나 내려받으세요.
                      {pageRecovery.format === 'html' ? ' 마크다운으로 바꾸지 못해 편집기 원본(HTML)을 표시합니다.' : null}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className="rounded border px-2 py-1 text-sm"
                        onClick={() => {
                          const htmlFallback = pageRecovery.format === 'html';
                          const url = URL.createObjectURL(new Blob([pageRecovery.content], { type: htmlFallback ? 'text/plain;charset=utf-8' : 'text/markdown;charset=utf-8' }));
                          const link = document.createElement('a');
                          link.href = url;
                          link.download = `MDView-${pageRecovery.page}페이지-복구-초안.${htmlFallback ? 'txt' : 'md'}`;
                          document.body.appendChild(link);
                          try { link.click(); }
                          finally { link.remove(); window.setTimeout(() => URL.revokeObjectURL(url), 1000); }
                        }}>페이지 초안 내려받기 ({pageRecovery.format === 'html' ? '.txt' : '.md'})</button>
                      {pageRecovery.retry && <button type="button" className="rounded border px-2 py-1 text-sm"
                        onClick={() => void pageRecovery.retry?.()}>페이지 다시 저장</button>}
                    </div>
                    <textarea aria-label="페이지 저장 복구 원문" readOnly value={pageRecovery.content}
                      className="min-h-24 flex-1 resize-none rounded border border-[var(--color-border)] p-3 font-mono text-sm" />
                  </div>
                ) : recoverySource !== undefined ? (
                  <div className="flex h-full min-h-40 flex-col gap-3 p-4">
                    <p role="alert" className="text-sm text-[var(--color-text-secondary)]">저장된 문서가 이 탭에서 열었던 버전과 다릅니다. 기존 저장본은 덮어쓰지 않았습니다. 새로고침하기 전에 편집 원문을 내려받거나 복사해 보관하세요.</p>
                    <button type="button" className="w-fit rounded border border-[var(--color-border)] px-3 py-2 text-sm"
                      onClick={() => {
                        try {
                          const url = URL.createObjectURL(new Blob([recoverySource], { type: 'text/markdown;charset=utf-8' }));
                          const link = document.createElement('a');
                          link.href = url;
                          link.download = 'MDView-복구-초안.md';
                          try {
                            document.body.appendChild(link);
                            link.click();
                          } finally {
                            link.remove();
                            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
                          }
                        } catch {
                          useToastStore.getState().actions.addToast('초안을 내려받지 못했습니다. 아래 원문을 복사해 보관하세요.', 'error');
                        }
                      }}>복구 초안 내려받기 (.md)</button>
                    <textarea aria-label="저장 충돌 복구 원문" readOnly value={recoverySource}
                      className="min-h-24 flex-1 resize-none rounded border border-[var(--color-border)] p-3 font-mono text-sm" />
                  </div>
                ) : isChunked && viewMode !== 'source' && activeChunkSaveStatus === 'saving' ? (
                  <p role="status" className="p-4 text-sm text-[var(--color-text-muted)]">편집한 원문과 페이지를 저장하고 있습니다.</p>
                ) : isChunked && viewMode !== 'source' && activeChunkSaveStatus === 'failed' ? (
                  <div role="alert" className="flex flex-wrap items-center gap-2 p-4 text-sm text-[var(--color-text-secondary)]">
                    <span>페이지 변경을 저장하지 못했습니다. 소스 보기에서 원문을 다시 저장하거나 복사할 수 있습니다.</span>
                    <button type="button" className="rounded border border-[var(--color-border)] px-2 py-1"
                      onClick={() => useUIStore.getState().actions.setViewMode('source')}>
                      복구할 원문 보기
                    </button>
                  </div>
                ) : paginationBlocked ? (
                  <div className="flex h-full min-h-40 flex-col gap-3 p-4">
                    <p role="alert" className="text-sm text-[var(--color-text-secondary)]">
                      페이지로 나누는 동안 저장된 문서가 바뀌었거나 이전 페이지와 내용이 다릅니다. 이 원문은 읽기 전용이며 복사할 수 있습니다. 최신 문서를 확인하려면 다른 문서를 선택했다가 다시 열거나 이 탭을 새로고침하세요.
                    </p>
                    <textarea aria-label="페이지 분할 전 복구 원문" readOnly value={content} className="min-h-24 flex-1 resize-none rounded border border-[var(--color-border)] p-3 font-mono text-sm" />
                  </div>
                ) : documentKind === null ? (
                  <p role="status" className="p-4 text-sm text-[var(--color-text-muted)]">
                    문서를 확인하는 중입니다. 계속 열리지 않으면 문서 목록에서 다시 선택해 주세요.
                  </p>
                ) : viewMode === 'wysiwyg' ? (
                  isChunked ? (
                    <PaginatedEditor
                      documentId={activeDocumentId}
                      totalChunks={chunkCount}
                      saveControls={pageSaveControls}
                      onPageRecovery={onPageRecovery}
                      pageResume={pageResume}
                      onEditorReady={handleEditorReady}
                    />
                  ) : (
                    <div style={{ margin: '0 auto', padding: isMobile ? '20px 16px 64px 16px' : '40px 40px 96px 40px' }}>
                      <DocumentTitle documentId={activeDocumentId} />
                      <Editor
                        key={activeDocumentId}
                        sourceContent={content}
                        editable={!sourcePending}
                        content={htmlContent}
                        onChange={onChange}
                        onVisualEdit={handlePlainVisualEdit}
                        onEditorReady={handleEditorReady}
                      />
                    </div>
                  )
                ) : viewMode === 'source' ? (
                  <div className="h-full flex flex-col">
                    <div className={`w-full mx-auto ${isMobile ? 'px-4 pt-4' : 'px-[60px] pt-6'} shrink-0`}>
                      <DocumentTitle documentId={activeDocumentId} />
                    </div>
                    {isChunked && activeChunkSaveStatus === 'failed' && (
                      <div role="alert" className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm text-[var(--color-text-secondary)]">
                        <span>페이지 변경을 저장하지 못했습니다. 다시 저장하거나 아래 원문을 복사할 수 있습니다.</span>
                        <button type="button" data-retry-chunked-source className="rounded border border-[var(--color-border)] px-2 py-1"
                          onClick={() => { const draft = latestSourceEdits.current.get(activeDocumentId); if (draft) void handleChunkedSourceChange(draft.source); }}>
                          다시 저장
                        </button>
                      </div>
                    )}
                    {isChunked && mergedSourceLoadFailed ? (
                      <div role="alert" className="flex flex-wrap items-center gap-2 px-4 py-2 text-sm">
                        <span>저장된 페이지를 불러오지 못했습니다. 기존 문서는 수정하지 않았습니다.</span>
                        <button type="button" className="rounded border border-[var(--color-border)] px-2 py-1"
                          onClick={() => setMergedSourceRetry(retry => retry + 1)}>다시 불러오기</button>
                      </div>
                    ) : isChunked && (mergedSourceLoading || mergedSourceId !== activeDocumentId) ? (
                      <div className="flex flex-col items-center justify-center flex-1 gap-3">
                        <div className="w-6 h-6 border-2 border-[var(--color-accent)] border-t-transparent rounded-full animate-spin" />
                        <div className="text-sm text-[var(--color-text-muted)]">청크 병합 중...</div>
                      </div>
                    ) : (
                      <div className="flex-1 min-h-0 w-full mx-auto">
                        <SourceEditor
                          key={activeDocumentId}
                          onSourceChange={isChunked ? handleChunkedSourceChange : handlePlainSourceChange}
                          content={isChunked ? mergedSourceContent : content}
                          onChange={onChange}
                        />
                      </div>
                    )}
                  </div>
                ) : (
                  isChunked ? (
                    <PaginatedSplitView
                      documentId={activeDocumentId}
                      totalChunks={chunkCount}
                      saveControls={pageSaveControls}
                      onPageRecovery={onPageRecovery}
                      pageResume={pageResume}
                      onEditorReady={handleEditorReady}
                    />
                  ) : (
                    <div className="h-full flex flex-col">
                      <div className="px-4 pt-4 shrink-0">
                        <DocumentTitle documentId={activeDocumentId} />
                      </div>
                      <div className="flex-1 min-h-0">
                        <SplitView
                          key={activeDocumentId}
                          content={content}
                          htmlContent={htmlContent}
                          onSourceChange={handlePlainSourceChange}
                          onVisualEdit={handlePlainVisualEdit}
                          previewPending={sourcePending}
                          onChange={onChange}
                          onEditorReady={handleEditorReady}
                        />
                      </div>
                    </div>
                  )
                )
              ) : (
                <WelcomePanel onStart={(action) => handleStart(action, 'home')} onPasteMarkdown={handlePasteMarkdown}
                  onWelcomeMarkdownFile={handleWelcomeMarkdownFile} onDropMarkdownBatch={handleWelcomeMarkdownBatchDrop}
                  onWelcomePdfFile={handleWelcomePdfFile} onWelcomeHwpFile={handleWelcomeHwpFile} />
              )}
            </div>

            {/* StatusBar - hidden in focus mode */}
            <div
              className="shrink-0 transition-all duration-300 ease-in-out overflow-hidden"
              style={{
                maxHeight: focusMode ? 0 : 32,
                opacity: focusMode ? 0 : 1,
              }}
            >
              <StatusBar sourceContent={viewMode === 'source' ? (isChunked ? mergedSourceContent : content) : viewMode === 'split' && !isChunked ? content : undefined} />
            </div>
          </div>
        )}

        {/* TOC Panel - hidden in focus mode, mobile and PDF documents */}
        {!focusMode && !isMobile && !isPdf && <TocPanel editor={tiptapEditor} />}
      </div>

      <HwpImport
        open={hwpImportSource !== null}
        initialFile={hwpImport?.initialFile}
        autoReadInitialFile={hwpImport?.autoReadInitialFile}
        onClose={() => setHwpImport(null)}
        onImportComplete={handleImportComplete}
      />

      <MarkdownImport
        open={mdImportSource !== null}
        startInBatch={mdImport?.batch}
        initialFile={mdImport?.initialFile}
        initialFiles={mdImport?.initialFiles}
        onBatchOpen={() => analytics.startAction('import-markdown-batch', mdImportSource ?? 'direct')}
        onPreviewReady={mdImportSource === 'home' ? prepareHomeMarkdownEditor : undefined}
        onClose={() => setMdImport(null)}
        onImportComplete={handleMdImportComplete}
        onBatchSave={handleMdBatchSave}
      />

      {pasteSource !== null && (
        <PasteMarkdownDialog
          onCancel={() => setPasteSource(null)}
          onCreate={async (markdown) => {
            await handlePasteMarkdown(markdown, pasteSource);
            setPasteSource(null);
          }}
        />
      )}

      {workspaceExportOptions && <WorkspaceExportDialog
        options={workspaceExportOptions}
        onClose={() => setWorkspaceExportOptions(null)}
        hasPendingChanges={() => {
          const status = useEditorStore.getState().saveStatus;
          const visual = pendingPlainVisual.current;
          return status === 'saving' || status === 'error' || sourcePending || recoverySource !== undefined ||
            Object.keys(pageRecoveries).length > 0 || latestSourceEdits.current.size > 0 ||
            !!(viewMode !== 'source' && visual?.id === activeDocumentId && visual?.editor &&
              !visual.editor.isDestroyed && visual.editor.view.dom.isConnected && visual.editor.getHTML() !== htmlContent);
        }} />}
      {pdfImport && <PdfImport
        open
        initialFile={pdfImport.initialFile}
        onClose={() => setPdfImport(null)}
        onImportComplete={handlePdfImportComplete}
      />}

      <HwpExport
        open={hwpExportOpen}
        onClose={() => setHwpExportOpen(false)}
        markdown={exportContent}
        documentTitle={exportDocumentTitle}
      />
      <QuickOpen
        open={quickOpenOpen}
        focusListOnOpen={quickOpenFromBatch}
        onClose={() => {
          if (quickOpenFromBatch && !focusAfterQuickOpen.current) focusAfterQuickOpen.current = true;
          setQuickOpenFromBatch(false);
          setQuickOpenOpen(false);
        }}
        onSelectDocument={handleQuickOpenSelect}
      />

      <ToastContainer />
    </AppShell>
  );
}
