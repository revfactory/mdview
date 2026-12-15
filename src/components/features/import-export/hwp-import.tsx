'use client';

import React, { useState, useCallback, useRef, useEffect, useId, useLayoutEffect } from 'react';
import { Upload, FileText, AlertTriangle, CheckCircle, X } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { useHwpImport } from '@/hooks/use-hwp';
import { reserveBatchOutputName } from '@/lib/hwp-batch';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';

interface HwpImportProps {
  open: boolean;
  initialFile?: File;
  autoReadInitialFile?: boolean;
  onClose: () => void;
  onImportComplete: (content: string, title: string) => void | Promise<void>;
}

const previewLimit = 2000;

export function HwpImport({ open, initialFile, autoReadInitialFile = false, onClose, onImportComplete }: HwpImportProps) {
  const { importFile, progress, progressMessage, isImporting, error, reset } = useHwpImport();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [result, setResult] = useState<{ content: string; warnings: string[] } | null>(null);
  const [downloadError, setDownloadError] = useState('');
  const downloadUrl = useRef<{ result: NonNullable<typeof result>; url: string } | undefined>(undefined);
  const [isDragOver, setIsDragOver] = useState(false);
  const [dropError, setDropError] = useState<'directory' | 'multiple' | 'format' | null>(null);
  const readRunRef = useRef(0);
  const initialReadRef = useRef<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pickerRef = useRef<HTMLDivElement>(null);
  const openButtonRef = useRef<HTMLButtonElement>(null);
  const warningId = useId();

  useLayoutEffect(() => {
    if (!open || isImporting) return;
    const next = result ? openButtonRef.current : error ? pickerRef.current : null;
    const dialog = next?.closest('[role="dialog"]');
    if (!next || !dialog) return;
    const doc = next.ownerDocument;
    // The file picker disappears while the worker runs. Recover focus only
    // when it was lost, not if the user deliberately moved to Close.
    if (doc.activeElement === doc.body || doc.activeElement === dialog) next.focus();
  }, [open, isImporting, result, error]);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const savingRef = useRef(false);
  const attemptedRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => () => {
    const download = downloadUrl.current;
    if (!download || download.result !== result) return;
    URL.revokeObjectURL(download.url);
    downloadUrl.current = undefined;
  }, [result]);

  const handleClose = useCallback(() => {
    // Closing cannot cancel an already-started write. Keep its result visible.
    if (savingRef.current) return;
    attemptedRef.current = false;
    readRunRef.current++;
    initialReadRef.current = null;
    setIsSaving(false);
    setSaveError(null);
    setDownloadError('');
    setSelectedFile(null);
    setResult(null);
    setIsDragOver(false);
    setDropError(null);
    reset();
    onClose();
  }, [reset, onClose]);

  const processFile = useCallback(
    async (file: File) => {
      const run = ++readRunRef.current;
      setDropError(null);
      setDownloadError('');
      setSelectedFile(file);
      setResult(null);
      reset();

      try {
        const res = await importFile(file);
        if (mountedRef.current && run === readRunRef.current) setResult(res);
      } catch {
        // error state is already set in the hook
      }
    },
    [importFile, reset]
  );

  useEffect(() => {
    // A native picker explicitly selects a file. Only read it; do not save
    // anything until the same existing confirmation as the drop flow.
    if (!open || !autoReadInitialFile || !initialFile || initialReadRef.current === initialFile) return;
    initialReadRef.current = initialFile;
    void processFile(initialFile);
  }, [open, autoReadInitialFile, initialFile, processFile]);

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      // Allow choosing the same file again after failure or cancellation.
      e.target.value = '';
      if (file) processFile(file);
    },
    [processFile]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      const dropped = readLocalFileDrop(e.dataTransfer);
      if (dropped.kind === 'directory') {
        setDropError('directory');
        return;
      }
      if (dropped.kind !== 'files') return;
      if (dropped.files.length !== 1) {
        setDropError('multiple');
        return;
      }
      const [file] = dropped.files;
      if (!/\.(hwp|hwpx)$/i.test(file.name)) {
        setDropError('format');
        return;
      }
      void processFile(file);
    },
    [processFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (!hasLocalFiles(e.dataTransfer)) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleConfirm = useCallback(async () => {
    if (!result || !selectedFile || attemptedRef.current) return;
    // The ref closes the same-tick double-click gap before React rerenders.
    attemptedRef.current = true;
    savingRef.current = true;
    setIsSaving(true);
    setSaveError(null);
    const title = selectedFile.name.replace(/\.(hwp|hwpx)$/i, '');
    try {
      await onImportComplete(result.content, title);
      savingRef.current = false;
      if (mountedRef.current) handleClose();
    } catch {
      savingRef.current = false;
      if (mountedRef.current) {
        setIsSaving(false);
        setSaveError('저장을 완료하지 못했습니다. 원본 파일을 보관하고 아래 복구 원문을 복사해 두세요. 일부 문서가 이미 생성되었을 수 있어 재시도는 막았습니다. 문서 목록을 확인하기 전 같은 파일을 다시 가져오지 마세요.');
      }
    }
  }, [result, selectedFile, onImportComplete, handleClose]);

  function downloadMarkdown() {
    if (!result || !selectedFile || savingRef.current || !result.content.trim()) return;
    setDownloadError('');
    try {
      if (downloadUrl.current?.result !== result) {
        if (downloadUrl.current) URL.revokeObjectURL(downloadUrl.current.url);
        downloadUrl.current = undefined;
        const url = URL.createObjectURL(new Blob([result.content], { type: 'text/markdown;charset=utf-8' }));
        downloadUrl.current = { result, url };
      }
      const link = document.createElement('a');
      link.href = downloadUrl.current.url;
      link.download = reserveBatchOutputName(selectedFile.name, new Set());
      document.body.appendChild(link);
      try { link.click(); } finally { link.remove(); }
    } catch {
      setDownloadError('마크다운을 내려받지 못했습니다. 변환 결과는 그대로 있으니 다시 시도하세요.');
    }
  }

  const awaitingInitialRead = open && autoReadInitialFile && !selectedFile && !!initialFile;
  const pendingFile = open && !autoReadInitialFile && !selectedFile && initialFile;
  const titleFromFile = selectedFile
    ? selectedFile.name.replace(/\.(hwp|hwpx)$/i, '')
    : '';

  return (
    <Modal open={open} onClose={handleClose} title="HWP 가져오기" size="md" dismissible={!isSaving}>
      <div className="flex flex-col gap-4">
        <p data-hwp-import-status role="status" aria-atomic="true" className="sr-only">
          {isSaving ? '문서를 저장하는 중입니다.' : saveError ? '' :
            result ? (result.warnings.length ? `파일을 읽었습니다. 경고 ${result.warnings.length}건을 확인해 주세요.` : '파일을 읽었습니다.') :
            error ? '파일을 읽지 못했습니다. 파일을 다시 선택해 주세요.' : isImporting || awaitingInitialRead ? '한글 파일을 읽는 중입니다.' : ''}
        </p>
        {isSaving && <p className="text-sm text-[var(--color-text-muted)]">문서를 저장하는 중입니다. 완료될 때까지 잠시 기다려 주세요.</p>}
        {saveError && <p role="alert" className="text-sm text-[var(--color-danger)]">{saveError}</p>}
        {saveError && result && (
          <textarea aria-label="저장 실패 복구 원문" readOnly value={result.content} className="w-full min-h-32 p-3 rounded border border-[var(--color-border)] text-sm" />
        )}
        {pendingFile && (
          <div className="grid gap-3 rounded-xl border border-[var(--color-border)] p-4">
            <p className="break-all text-sm">가져올 파일: <bdi className="font-semibold">{pendingFile.name}</bdi></p>
            <p className="text-sm text-[var(--color-text-muted)]">파일을 읽은 뒤 확인해야 편집 가능한 사본이 저장됩니다. 원본은 바뀌지 않습니다.</p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" data-modal-initial-focus onClick={() => {
                if (initialReadRef.current === pendingFile) return;
                initialReadRef.current = pendingFile;
                void processFile(pendingFile);
              }}>파일 읽기</Button>
              <Button type="button" variant="secondary" onClick={handleClose}>취소</Button>
            </div>
          </div>
        )}
        {/* Drop zone - shown when no file is selected or after error */}
        {!awaitingInitialRead && !pendingFile && !isImporting && !result && (
          <div
            ref={pickerRef}
            role="button"
            tabIndex={0}
            data-modal-initial-focus
            aria-label="HWP/HWPX 파일 선택"
            onKeyDown={(e) => {
              if (e.nativeEvent.isComposing || e.keyCode === 229 || e.repeat) return;
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                fileInputRef.current?.click();
              }
            }}
            onDrop={handleDrop}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            className={`
              flex flex-col items-center justify-center gap-3
              h-[200px] rounded-xl border-2 border-dashed
              transition-colors duration-200 cursor-pointer
              focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]
              ${
                isDragOver
                  ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/5'
                  : error
                  ? 'border-[var(--color-danger)]/50 bg-[var(--color-danger)]/5'
                  : 'border-[var(--color-border)] hover:border-[var(--color-text-muted)] bg-[var(--color-surface)]/50'
              }
            `}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".hwp,.hwpx"
              onChange={handleFileChange}
              className="hidden"
            />
            {error ? (
              <>
                <div className="flex items-center justify-center w-12 h-12 rounded-full bg-[var(--color-danger)]/10">
                  <X className="w-6 h-6 text-[var(--color-danger)]" />
                </div>
                <p className="text-sm font-medium text-[var(--color-danger)]">
                  변환 실패
                </p>
                <p className="text-xs text-[var(--color-danger)]/80 text-center max-w-[320px]">
                  {error}
                </p>
                <p className="text-xs text-[var(--color-text-muted)] mt-1">
                  다른 파일을 선택해주세요
                </p>
              </>
            ) : (
              <>
                <div className="flex items-center justify-center w-12 h-12 rounded-full bg-[var(--color-surface)]">
                  <Upload className="w-6 h-6 text-[var(--color-text-muted)]" />
                </div>
                <p className="text-sm font-medium text-[var(--color-text)]">
                  HWP/HWPX 파일을 끌어다 놓으세요
                </p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  또는 클릭하여 파일 선택
                </p>
              </>
            )}
          </div>
        )}

        {dropError && <div className="flex flex-col gap-1 text-sm">
          <p role="alert" className="text-[var(--color-danger)]">
            {dropError === 'multiple' ? '이 화면에서는 한글 파일 하나만 열 수 있습니다. 아직 가져온 파일은 없습니다.'
              : dropError === 'directory' ? '폴더 대신 .hwp 또는 .hwpx 파일을 선택하세요.'
              : '.hwp 또는 .hwpx 파일을 선택하세요.'}
          </p>
          {dropError === 'multiple' && <a href="/tools/hwp-batch" target="_blank" rel="noopener noreferrer"
            className="w-fit py-2 text-[var(--color-accent)] underline underline-offset-4">한글 파일 여러 개 일괄 변환 (새 탭)</a>}
        </div>}

        {/* Progress bar - shown during import */}
        {isImporting && selectedFile && (
          <div className="flex flex-col gap-3 p-4 rounded-xl bg-[var(--color-surface)]">
            <div className="flex items-center gap-3">
              <FileText className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-[var(--color-text)] truncate">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  {progressMessage || '변환 중...'}
                </p>
              </div>
              <span className="text-xs font-mono text-[var(--color-text-muted)]">
                {progress}%
              </span>
            </div>
            <div className="w-full h-2 rounded-full bg-[var(--color-border)] overflow-hidden">
              <div
                className="h-full rounded-full bg-[var(--color-accent)] transition-all duration-300 ease-out"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>
        )}

        {/* Result - shown after successful import */}
        {result && selectedFile && (
          <div className="flex flex-col gap-3">
            {/* Success message */}
            <div className="flex items-center gap-3 p-4 rounded-xl bg-[var(--color-accent)]/5 border border-[var(--color-accent)]/20">
              <CheckCircle className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-[var(--color-text)]">
                  파일을 읽었습니다
                </p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  &ldquo;{titleFromFile}&rdquo;의 마크다운을 바로 받거나 편집용 사본을 열 수 있습니다. 원본은 바뀌지 않습니다.
                </p>
              </div>
            </div>

            {/* Warnings */}
            {result.warnings.length > 0 && (
              <div className="flex flex-col gap-2 p-3 rounded-xl bg-[var(--color-warning)]/5 border border-[var(--color-warning)]/20">
                <div className="flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-[var(--color-warning)] shrink-0" />
                  <p className="text-xs font-medium text-[var(--color-warning)]">
                    경고 ({result.warnings.length}건)
                  </p>
                </div>
                <ul id={warningId} className="flex flex-col gap-1 pl-6">
                  {result.warnings.map((warning, idx) => (
                    <li
                      key={idx}
                      className="text-xs text-[var(--color-text-muted)] list-disc"
                    >
                      {warning}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {result.content.trim() && (
              <details className="rounded-lg border border-[var(--color-border)] px-3">
                <summary className="min-h-11 cursor-pointer content-center text-sm font-medium">
                  변환 결과 미리보기
                </summary>
                <pre data-hwp-import-preview tabIndex={0} aria-label="변환한 마크다운 원문 미리보기"
                  className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded border border-[var(--color-border)] p-2 text-xs">
                  {result.content.length > previewLimit
                    ? result.content.slice(0, previewLimit).replace(/[\uD800-\uDBFF]$/u, '')
                    : result.content}
                </pre>
                {result.content.length > previewLimit && <p className="py-2 text-xs text-[var(--color-text-muted)]">
                  일부만 미리보기로 표시합니다. 마크다운 파일에는 변환한 내용 전체가 들어 있습니다.
                </p>}
              </details>
            )}
            <p id="hwp-import-download-help" className="text-xs text-[var(--color-text-muted)]">
              마크다운 파일만 받으면 편집 문서 목록에는 추가되지 않습니다.
            </p>
            {downloadError && <p role="alert" className="text-sm text-[var(--color-danger)]">{downloadError}</p>}
            {/* Action buttons */}
            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <Button variant="secondary" size="sm" onClick={handleClose} disabled={isSaving}>
                취소
              </Button>
              <Button type="button" variant="secondary" size="sm" onClick={downloadMarkdown}
                disabled={isSaving || !result.content.trim()}
                aria-describedby={result.warnings.length ? `hwp-import-download-help ${warningId}` : 'hwp-import-download-help'}>
                마크다운 (.md) 받기
              </Button>
              <Button ref={openButtonRef} variant="primary" size="md" onClick={handleConfirm}
                disabled={isSaving || !!saveError}
                aria-describedby={result.warnings.length ? warningId : undefined}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && (e.repeat || e.nativeEvent.isComposing || e.keyCode === 229)) {
                    e.preventDefault();
                  }
                }}>
                편집할 문서 열기
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
