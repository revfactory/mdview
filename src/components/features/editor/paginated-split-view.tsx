'use client';

import { indentSourceTextarea, shouldIndentSourceKey, SOURCE_KEYBOARD_HELP } from '@/lib/source-indentation';

import React, { useCallback, useRef, useState } from 'react';
import { Editor } from '@/components/features/editor/editor';
import { PageNavigator } from '@/components/features/editor/page-navigator';
import { usePaginatedChunks, type PaginatedSaveCallbacks } from '@/hooks/use-paginated-chunks';
import type { Editor as TipTapEditor } from '@tiptap/react';

interface PaginatedSplitViewProps extends PaginatedSaveCallbacks {
  documentId: string;
  totalChunks: number;
  onEditorReady?: (editor: TipTapEditor | null) => void;
}

export function PaginatedSplitView({
  documentId,
  totalChunks,
  onEditorReady,
  saveControls,
  onPageRecovery,
  pageResume,
}: PaginatedSplitViewProps) {
  const [dividerX, setDividerX] = useState(50);

  const {
    currentPage,
    chunkHtml,
    chunkMarkdown,
    isPageLoading,
    pageChanging,
    previewPending,
    editorRef,
    markVisualEdit,
    handlePageChange,
    loadFailed,
    retryPageLoad,
    stageSourceEdit,
  } = usePaginatedChunks(documentId, totalChunks, { saveControls, onPageRecovery, pageResume });

  const handleEditorReady = useCallback(
    (editor: TipTapEditor | null) => {
      editorRef.current = editor;
      onEditorReady?.(editor);
    },
    [editorRef, onEditorReady]
  );

  // Tab key handling in source textarea
  const tabEscapeRef = useRef(false);
  const keyboardHintId = React.useId();

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
      if (!e.currentTarget.readOnly && shouldIndentSourceKey(e, tabEscapeRef)) {
        e.preventDefault();
        const textarea = e.currentTarget;
        if (!indentSourceTextarea(textarea, e.shiftKey)) return;

        stageSourceEdit(textarea.value);
      }
    },
    [stageSourceEdit]
  );

  // Draggable divider
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    e.preventDefault();
    const container = (e.target as HTMLElement).parentElement;
    if (!container) return;
    const rect = container.getBoundingClientRect();

    const onMouseMove = (ev: MouseEvent) => {
      const pct = ((ev.clientX - rect.left) / rect.width) * 100;
      setDividerX(Math.min(80, Math.max(20, pct)));
    };
    const onMouseUp = () => {
      document.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseup', onMouseUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    document.addEventListener('mousemove', onMouseMove);
    document.addEventListener('mouseup', onMouseUp);
  }, []);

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
      <div className="flex flex-1 min-h-0 relative">
        {/* Left: WYSIWYG Editor */}
        <div className="h-full overflow-y-auto" style={{ width: `${dividerX}%` }}>
          <div className="flex items-center h-8 px-4 border-b border-[var(--color-border)] bg-[var(--color-surface)] shrink-0">
            <span className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wider">
              Editor
            </span>
            <span className="ml-2 text-xs text-[var(--color-text-muted)]">
              ({currentPage + 1}/{totalChunks})
            </span>
          </div>
          <div className={`px-8 py-5 ${pageChanging ? 'opacity-50 pointer-events-none' : ''} transition-opacity`}>
            <Editor
              key={`split-${documentId}-${currentPage}`}
              content={chunkHtml}
              editable={!pageChanging && previewPending !== 'visual'}
              onVisualEdit={markVisualEdit}
              onEditorReady={handleEditorReady}
            />
          </div>
        </div>

        {/* Draggable Divider */}
        <div
          onMouseDown={handleMouseDown}
          className="
            w-1 shrink-0 cursor-col-resize
            bg-[var(--color-border)]
            hover:bg-[var(--color-accent)] hover:w-1.5
            active:bg-[var(--color-accent)]
            transition-all duration-150
            relative z-10
          "
        />

        {/* Right: Source */}
        <div className="h-full overflow-y-auto flex flex-col" style={{ width: `${100 - dividerX}%` }}>
          <div className="flex items-center h-8 px-4 border-b border-[var(--color-border)] bg-[var(--color-surface)] shrink-0">
            <span className="text-xs font-medium text-[var(--color-text-muted)] uppercase tracking-wider">
              Markdown Source
            </span>
            <span className="ml-2 text-xs text-[var(--color-text-muted)]">
              ({currentPage + 1}/{totalChunks})
            </span>
          </div>
          <p id={keyboardHintId} className="shrink-0 px-4 py-1 text-xs leading-relaxed text-[var(--color-text-secondary)]">
            {SOURCE_KEYBOARD_HELP}
          </p>
          <textarea
            value={chunkMarkdown}
            readOnly={pageChanging || previewPending === 'source'}
            onChange={(event) => stageSourceEdit(event.currentTarget.value)}
            onKeyDown={handleKeyDown}
            onBlur={() => { tabEscapeRef.current = false; }}
            aria-label="마크다운 소스"
            aria-describedby={keyboardHintId}
            spellCheck={false}
            className="
              flex-1 w-full resize-none outline-none
              px-6 py-5
              font-mono text-sm leading-relaxed
              text-[var(--color-text)]
              bg-[var(--color-bg)]
              placeholder:text-[var(--color-text-muted)]
              selection:bg-[var(--color-accent-light)]
            "
            style={{ caretColor: 'var(--color-accent)' }}
            placeholder="마크다운을 입력하세요..."
          />
        </div>
      </div>

      {/* Page Navigator */}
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
