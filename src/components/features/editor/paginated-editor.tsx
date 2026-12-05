'use client';

import { useCallback } from 'react';
import { Editor } from '@/components/features/editor/editor';
import { PageNavigator } from '@/components/features/editor/page-navigator';
import { DocumentTitle } from '@/components/features/editor/document-title';
import { usePaginatedChunks, type PaginatedSaveCallbacks } from '@/hooks/use-paginated-chunks';
import { useUIStore } from '@/stores/ui-store';
import type { Editor as TipTapEditor } from '@tiptap/react';

interface PaginatedEditorProps extends PaginatedSaveCallbacks {
  documentId: string;
  totalChunks: number;
  onEditorReady?: (editor: TipTapEditor | null) => void;
}

export function PaginatedEditor({
  documentId,
  totalChunks,
  onEditorReady,
  saveControls,
  onPageRecovery,
  pageResume,
}: PaginatedEditorProps) {
  const isMobile = useUIStore((s) => s.isMobile);
  const {
    currentPage,
    chunkHtml,
    isPageLoading,
    pageChanging,
    editorRef,
    markVisualEdit,
    handlePageChange,
    loadFailed,
    retryPageLoad,
  } = usePaginatedChunks(documentId, totalChunks, { saveControls, onPageRecovery, pageResume });

  const handleEditorReady = useCallback(
    (editor: TipTapEditor | null) => {
      editorRef.current = editor;
      onEditorReady?.(editor);
    },
    [editorRef, onEditorReady]
  );

  if (loadFailed) {
    return <div role="alert" className="flex flex-wrap items-center gap-2 p-4 text-sm">
      <span>저장된 페이지를 불러오지 못했습니다. 기존 문서는 변경하지 않았습니다.</span>
      <button type="button" className="rounded border px-2 py-1" onClick={retryPageLoad}>다시 불러오기</button>
    </div>;
  }

  if (isPageLoading) {
    return (
      <div className="flex flex-col items-center justify-center h-full gap-3">
        <div className="w-6 h-6 border-2 border-[var(--color-accent)] border-t-transparent rounded-full animate-spin" />
        <div className="text-sm text-[var(--color-text-muted)]">청크 로딩 중...</div>
      </div>
    );
  }

  return (
    <div className="flex flex-col h-full">
      <div
        className="flex-1 min-h-0 overflow-y-auto"
        style={{ padding: isMobile ? '20px 16px 64px 16px' : '40px 40px 96px 40px' }}
      >
        <DocumentTitle documentId={documentId} />
        <div className={pageChanging ? 'opacity-50 pointer-events-none transition-opacity' : 'transition-opacity'}>
          <Editor
            key={`${documentId}-${currentPage}`}
            content={chunkHtml}
            editable={!pageChanging}
            onVisualEdit={markVisualEdit}
            onEditorReady={handleEditorReady}
          />
        </div>
      </div>

      <div className="shrink-0">
        <PageNavigator
          currentPage={currentPage}
          totalPages={totalChunks}
          onPageChange={handlePageChange}
          disabled={pageChanging}
        />
      </div>
    </div>
  );
}
