'use client';

import React, { useState, useCallback, useRef, useEffect } from 'react';
import { Upload, FileText, CheckCircle, X } from 'lucide-react';
import { Modal } from '@/components/ui/modal';
import { Button } from '@/components/ui/button';
import { MarkdownBatchImport } from './markdown-batch-import';
import type { MarkdownBatchEntry } from '@/lib/markdown-batch-import';
import { decodeImportedText, decodeLegacyText } from '@/lib/text-import-encoding';

interface MarkdownImportProps {
  open: boolean;
  startInBatch?: boolean;
  initialFile?: File;
  initialFiles?: readonly File[];
  onBatchOpen?: () => void;
  onPreviewReady?: (length: number) => void;
  onClose: () => void;
  onImportComplete: (content: string, title: string) => void | Promise<void>;
  onBatchSave: (entries: readonly MarkdownBatchEntry[]) => Promise<void>;
}

export function MarkdownImport({ open, startInBatch, initialFile, initialFiles, onBatchOpen, onPreviewReady, onClose, onImportComplete, onBatchSave }: MarkdownImportProps) {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [content, setContent] = useState<string | null>(null);
  const [isDragOver, setIsDragOver] = useState(false);
  const [isReading, setIsReading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [legacyBytes, setLegacyBytes] = useState<ArrayBuffer | null>(null);

  // Ignore obsolete file reads after replacement, close, or unmount.
  const readRunRef = useRef(0);
  useEffect(() => () => { readRunRef.current++; }, []);

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const savingRef = useRef(false);
  const attemptedRef = useRef(false);
  const mountedRef = useRef(true);
  const [batchOpen, setBatchOpen] = useState(false);
  useEffect(() => {
    mountedRef.current = true;
    return () => { mountedRef.current = false; };
  }, []);

  useEffect(() => {
    if (open && !startInBatch && !batchOpen && selectedFile && content && !isReading) {
      onPreviewReady?.(content.length);
    }
  }, [open, startInBatch, batchOpen, selectedFile, content, isReading, onPreviewReady]);

  const handleClose = useCallback(() => {
    // Closing cannot cancel an already-started write. Keep its result visible.
    if (savingRef.current) return;
    attemptedRef.current = false;
    setIsSaving(false);
    setSaveError(null);
    readRunRef.current++;
    setSelectedFile(null);
    setContent(null);
    setIsDragOver(false);
    setIsReading(false);
    setError(null);
    setLegacyBytes(null);
    setBatchOpen(false);
    onClose();
  }, [onClose]);

  const processFile = useCallback(async (file: File) => {
    const run = ++readRunRef.current;
    setLegacyBytes(null);
    const validExts = /\.(md|markdown|txt|mdx)$/i;
    if (!validExts.test(file.name)) {
      setSelectedFile(null);
      setContent(null);
      setIsReading(false);
      setError('마크다운 파일(.md, .markdown, .txt, .mdx)만 지원합니다.');
      return;
    }

    setSelectedFile(file);
    setContent(null);
    setError(null);
    setIsReading(true);

    try {
      const bytes = await file.arrayBuffer();
      if (run !== readRunRef.current) return;
      const decoded = decodeImportedText(bytes);
      if (decoded.kind === 'needs-encoding') {
        setLegacyBytes(bytes);
        setError('UTF-8로 읽을 수 없습니다. 저장할 때 사용한 인코딩을 알고 있다면 아래에서 선택해 주세요.');
        return;
      }
      if (decoded.kind !== 'decoded') {
        setError('지원하지 않거나 손상된 텍스트입니다. 원본 프로그램에서 UTF-8로 저장한 사본을 선택해 주세요.');
        return;
      }
      const { text } = decoded;
      if (text.length === 0) {
        setError('파일에 텍스트 내용이 없습니다. 다른 파일을 선택하거나 새 문서를 만들어 주세요.');
        return;
      }
      setContent(text);
    } catch {
      if (run !== readRunRef.current) return;
      setError('파일을 읽는 중 오류가 발생했습니다.');
    } finally {
      if (run === readRunRef.current) setIsReading(false);
    }
  }, []);

  useEffect(() => {
    // A first-visit selection or drop only preselects the file. The existing
    // confirmation button is still the sole route to writing a document.
    if (!open || startInBatch || !initialFile) return;
    const frame = requestAnimationFrame(() => { void processFile(initialFile); });
    return () => cancelAnimationFrame(frame);
  }, [open, startInBatch, initialFile, processFile]);

  const openLegacyText = (encoding: 'euc-kr' | 'windows-1252') => {
    if (!legacyBytes) return;
    const decoded = decodeLegacyText(legacyBytes, encoding);
    // A single-byte decoder can accept binary data as controls. Do not surface
    // those as a confirmable Western Windows document.
    const hasControls = (text: string) => {
      for (let i = 0; i < text.length; i++) {
        const code = text.charCodeAt(i);
        if ((code < 32 && code !== 9 && code !== 10 && code !== 13) || (code >= 127 && code <= 159)) return true;
      }
      return false;
    };
    if (decoded.kind === 'decoded' && decoded.text.length > 0 && (encoding !== 'windows-1252' || !hasControls(decoded.text))) {
      setLegacyBytes(null);
      setContent(decoded.text);
      setError(null);
    } else {
      setError('이 인코딩으로 읽을 수 없습니다. 다른 인코딩을 선택하거나 UTF-8로 저장한 사본을 열어 주세요.');
    }
  };

  const handleFileChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) void processFile(file);
    },
    [processFile]
  );

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setIsDragOver(false);
      if (e.dataTransfer.files.length > 1) {
        readRunRef.current++;
        setSelectedFile(null);
        setContent(null);
        setLegacyBytes(null);
        setIsReading(false);
        setError('여러 파일은 아래 “마크다운 여러 파일 가져오기”에서 선택해 주세요.');
        return;
      }
      const file = e.dataTransfer.files[0];
      if (file) void processFile(file);
    },
    [processFile]
  );

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setIsDragOver(false);
  }, []);

  const handleConfirm = useCallback(async () => {
    if (!content || !selectedFile || attemptedRef.current) return;
    // The ref closes the same-tick double-click gap before React rerenders.
    attemptedRef.current = true;
    savingRef.current = true;
    setIsSaving(true);
    setSaveError(null);
    const title = selectedFile.name.replace(/\.(md|markdown|txt|mdx)$/i, '');
    try {
      await onImportComplete(content, title);
      savingRef.current = false;
      if (mountedRef.current) handleClose();
    } catch {
      savingRef.current = false;
      if (mountedRef.current) {
        setIsSaving(false);
        setSaveError('저장을 완료하지 못했습니다. 원본 파일을 보관하고 아래 복구 원문을 복사해 두세요. 일부 문서가 이미 생성되었을 수 있어 재시도는 막았습니다. 문서 목록을 확인하기 전 같은 파일을 다시 가져오지 마세요.');
      }
    }
  }, [content, selectedFile, onImportComplete, handleClose]);

  const titleFromFile = selectedFile
    ? selectedFile.name.replace(/\.(md|markdown|txt|mdx)$/i, '')
    : '';

  const fileSize = selectedFile
    ? selectedFile.size < 1024
      ? `${selectedFile.size} B`
      : selectedFile.size < 1024 * 1024
      ? `${(selectedFile.size / 1024).toFixed(1)} KB`
      : `${(selectedFile.size / (1024 * 1024)).toFixed(1)} MB`
    : '';

  if (open && (startInBatch || batchOpen)) return <MarkdownBatchImport onClose={handleClose} onSave={onBatchSave} initialFiles={initialFiles} />;

  return (
    <Modal open={open} onClose={handleClose} title="Markdown 가져오기" size="md">
      <div className="flex flex-col gap-4">
        {isSaving && <p role="status" className="text-sm text-[var(--color-text-muted)]">문서를 저장하는 중입니다. 중복 저장을 막기 위해 확인과 닫기를 잠시 제한합니다.</p>}
        {saveError && <p role="alert" className="text-sm text-[var(--color-danger)]">{saveError}</p>}
        {saveError && content !== null && (
          <textarea aria-label="저장 실패 복구 원문" readOnly value={content} className="w-full min-h-32 p-3 rounded border border-[var(--color-border)] text-sm" />
        )}
        {/* Drop zone */}
        {!isReading && !content && (
          <div
            role="button"
            tabIndex={0}
            data-modal-initial-focus={initialFile ? undefined : true}
            aria-label="마크다운 파일 선택"
            onKeyDown={(e) => {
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
              accept=".md,.markdown,.txt,.mdx"
              onChange={handleFileChange}
              className="hidden"
            />
            {error ? (
              <>
                <div aria-hidden="true" className="flex items-center justify-center w-12 h-12 rounded-full bg-[var(--color-danger)]/10">
                  <X className="w-6 h-6 text-[var(--color-danger)]" />
                </div>
                <p className="text-sm font-medium text-[var(--color-danger)]">
                  파일 읽기 실패
                </p>
                <p role="alert" className="text-xs text-[var(--color-danger)]/80 text-center max-w-[320px]">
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
                  마크다운 파일을 끌어다 놓으세요
                </p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  .md, .markdown, .txt, .mdx 파일 지원
                </p>
              </>
            )}
          </div>
        )}

        {!isReading && content === null && (
          <Button variant="secondary" onClick={() => { setBatchOpen(true); onBatchOpen?.(); }}>마크다운 여러 파일 가져오기</Button>
        )}

        {legacyBytes && (
          <div className="flex flex-wrap gap-2" role="group" aria-label="파일 인코딩 선택">
            <Button className="min-h-11" type="button" variant="secondary" onClick={() => openLegacyText('euc-kr')}>
              한글 인코딩(CP949)으로 열기
            </Button>
            <Button className="min-h-11" type="button" variant="secondary" data-markdown-import-windows-1252
              onClick={() => openLegacyText('windows-1252')}>
              서유럽 Windows(Windows-1252)로 열기
            </Button>
          </div>
        )}

        {/* Reading indicator */}
        {isReading && selectedFile && (
          <div className="flex flex-col gap-3 p-4 rounded-xl bg-[var(--color-surface)]">
            <div className="flex items-center gap-3">
              <FileText className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-[var(--color-text)] truncate">
                  {selectedFile.name}
                </p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  파일을 읽는 중...
                </p>
              </div>
            </div>
            <div className="w-full h-2 rounded-full bg-[var(--color-border)] overflow-hidden">
              <div className="h-full rounded-full bg-[var(--color-accent)] animate-pulse w-full" />
            </div>
          </div>
        )}

        {/* Result */}
        {content && selectedFile && (
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-3 p-4 rounded-xl bg-[var(--color-accent)]/5 border border-[var(--color-accent)]/20">
              <CheckCircle className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-[var(--color-text)]">
                  파일 준비 완료!
                </p>
                <p className="text-xs text-[var(--color-text-muted)]">
                  &ldquo;{titleFromFile}&rdquo; ({fileSize})
                </p>
              </div>
            </div>

            {/* Preview */}
            <p className="text-xs text-[var(--color-text-muted)]">글자가 올바르게 보이는지 확인한 다음 문서를 여세요.</p>
            <div className="p-3 rounded-xl bg-[var(--color-surface)] border border-[var(--color-border)] max-h-[120px] overflow-y-auto">
              <pre className="text-xs text-[var(--color-text-muted)] whitespace-pre-wrap break-words font-mono leading-relaxed">
                {content.slice(0, 500)}{content.length > 500 ? '...' : ''}
              </pre>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <Button variant="secondary" size="sm" onClick={handleClose} disabled={isSaving}>
                취소
              </Button>
              <Button variant="primary" size="sm" onClick={handleConfirm} disabled={isSaving || !!saveError}>
                확인
              </Button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
