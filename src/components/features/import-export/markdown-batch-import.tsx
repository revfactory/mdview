'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { MarkdownBatchError, prepareMarkdownBatch, type MarkdownBatchEntry } from '@/lib/markdown-batch-import';

interface Props {
  initialFiles?: readonly File[];
  onClose: () => void;
  onSave: (entries: readonly MarkdownBatchEntry[]) => Promise<void>;
}

export function MarkdownBatchImport({ onClose, onSave, initialFiles }: Props) {
  const fileInput = useRef<HTMLInputElement>(null);
  const read = useRef<AbortController | null>(null);
  const saving = useRef(false);
  const doneButton = useRef<HTMLButtonElement>(null);
  const saved = useRef(false);
  const mounted = useRef(true);
  const [pendingFiles, setPendingFiles] = useState(initialFiles);
  const [entries, setEntries] = useState<MarkdownBatchEntry[]>([]);
  const [busy, setBusy] = useState<'read' | 'save' | null>(null);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      read.current?.abort();
    };
  }, []);

  useEffect(() => { if (done) doneButton.current?.focus(); }, [done]);

  const close = () => {
    if (saving.current) return;
    read.current?.abort();
    onClose();
  };

  const loadFiles = async (files: readonly File[]) => {
    if (!files.length || saving.current || saved.current) return;
    setPendingFiles(undefined);
    read.current?.abort();
    const controller = new AbortController();
    read.current = controller;
    setEntries([]);
    setError('');
    setBusy('read');
    try {
      const result = await prepareMarkdownBatch(files, controller.signal);
      if (!controller.signal.aborted) setEntries(result);
    } catch (e) {
      if (!controller.signal.aborted) {
        setError(e instanceof MarkdownBatchError ? e.message : '선택한 파일을 읽을 수 없습니다.');
      }
    } finally {
      if (!controller.signal.aborted) {
        read.current = null;
        setBusy(null);
      }
    }
  };

  const select = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    void loadFiles(files);
  };

  const confirm = async () => {
    if (!entries.length || busy || read.current || saving.current || saved.current) return;
    saving.current = true;
    setBusy('save');
    setError('');
    try {
      await onSave(entries);
      saved.current = true;
      if (mounted.current) setDone(true);
    } catch {
      if (mounted.current) setError('파일을 저장하지 못했습니다. 이번에 선택한 문서는 추가되지 않았습니다. 저장 공간을 확인한 뒤 다시 시도해 주세요.');
    } finally {
      saving.current = false;
      if (mounted.current) setBusy(null);
    }
  };

  return (
    <Modal open onClose={close} dismissible={busy !== 'save'} title="마크다운 여러 파일 가져오기" size="md">
      <div className="flex flex-col gap-4">
        {done ? (
          <p role="status" className="text-sm text-[var(--color-text)]">
            {entries.length}개 문서를 추가했습니다. 현재 문서는 그대로이며, 추가한 문서는 왼쪽 문서 목록에서 열 수 있습니다.
          </p>
        ) : (
          <>
            <p className="text-sm text-[var(--color-text-muted)]">
              .md 또는 .markdown 최대 50개. UTF-8과 BOM이 있는 UTF-16을 읽습니다. 파일과 본문은 각각 파일당 1 MB, 전체 8 MB까지이며, 업로드하거나 기존 문서를 덮어쓰지 않습니다.
            </p>
            {pendingFiles?.length ? (
              <div className="grid justify-items-start gap-2">
                <p className="text-sm">마크다운 파일 {pendingFiles.length}개를 놓았습니다. 파일을 읽은 뒤 목록을 확인하고 추가할 수 있습니다.</p>
                <Button data-modal-initial-focus variant="secondary" onClick={() => void loadFiles(pendingFiles)}>
                  파일 {pendingFiles.length}개 읽기
                </Button>
              </div>
            ) : null}
            <input ref={fileInput} type="file" multiple accept=".md,.markdown" className="hidden" onChange={select} />
            <Button data-modal-initial-focus={!pendingFiles?.length || undefined} variant="secondary" onClick={() => fileInput.current?.click()} disabled={busy === 'save'}>
              {entries.length || pendingFiles?.length ? '파일 다시 선택' : '마크다운 여러 파일 선택'}
            </Button>
            {busy && <p role="status" className="text-sm text-[var(--color-text-muted)]">
              {busy === 'read' ? '선택한 파일을 읽는 중입니다.' : '문서를 저장하는 중입니다.'}
            </p>}
            {error && <p role="alert" className="break-all text-sm text-[var(--color-danger)]">{error}</p>}
            {entries.length > 0 && (
              <ul aria-label="가져올 파일" className="max-h-40 list-inside list-disc overflow-auto rounded border border-[var(--color-border)] p-3 text-sm">
                {entries.map(({ name }, index) => <li key={index} className="break-all">{name}</li>)}
              </ul>
            )}
          </>
        )}
        <div className="flex flex-wrap items-center justify-end gap-2">
          <Button ref={doneButton} variant="secondary" onClick={close} disabled={busy === 'save'}>{done ? '닫기' : '취소'}</Button>
          {!done && <Button onClick={confirm} disabled={!entries.length || !!busy}>문서 {entries.length}개 추가</Button>}
        </div>
      </div>
    </Modal>
  );
}
