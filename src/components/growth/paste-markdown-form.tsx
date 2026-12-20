'use client';

import { useEffect, useId, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type ClipboardEvent } from 'react';
import { Button } from '@/components/ui/button';
import { IMPORT_CHUNK_THRESHOLD, PASTED_MARKDOWN_MAX_LENGTH, PastedMarkdownLimitError } from '@/lib/import-document';
import { clipboardTableToMarkdown, isLiteralMarkdownTable } from '@/lib/clipboard-table';
import { docxMarkdownFence as unwrapTaggedMarkdownFence } from '@/lib/docx-input';

const subscribeToClipboardCapability = () => () => {};
const clipboardCapability = () => typeof navigator.clipboard?.readText === 'function';
const serverClipboardCapability = () => false;

interface PasteMarkdownFormProps {
  onCreate: (markdown: string) => Promise<void>;
}

function PasteFields({ onCreate, onCancel }: PasteMarkdownFormProps & { onCancel?: () => void }) {
  const generatedId = useId();
  const id = onCancel ? generatedId : 'welcome-markdown';
  const helpId = onCancel ? `${id}-help` : 'welcome-paste-help';
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const pendingTable = useRef<{ plain: string; markdown: string } | null>(null);
  const [markdown, setMarkdown] = useState('');
  const [useFenceContents, setUseFenceContents] = useState(false);
  const [tableAlternative, setTableAlternative] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<'length' | 'page' | 'storage' | null>(null);
  const [pasteRejected, setPasteRejected] = useState(false);
  const clipboardAvailable = useSyncExternalStore(subscribeToClipboardCapability, clipboardCapability, serverClipboardCapability);
  const [readingClipboard, setReadingClipboard] = useState(false);
  const [clipboardNotice, setClipboardNotice] = useState('');
  const clipboardPending = useRef(false);
  const editRevision = useRef(0);
  const pending = useRef(false);
  const tooLong = markdown.length > PASTED_MARKDOWN_MAX_LENGTH;
  const fenceContents = useMemo(() => tooLong ? undefined : unwrapTaggedMarkdownFence(markdown), [markdown, tooLong]);
  const source = useFenceContents && fenceContents !== undefined ? fenceContents : markdown;
  const blocked = tooLong || !source.trim();

  async function readClipboard() {
    const field = fieldRef.current;
    if (!field || field.value || clipboardPending.current || pending.current || tableAlternative !== null) return;
    const revision = editRevision.current;
    const canApply = () => fieldRef.current === field && field.value === '' && editRevision.current === revision;
    clipboardPending.current = true;
    setReadingClipboard(true);
    setClipboardNotice('');
    setPasteRejected(false);
    try {
      const plain = await navigator.clipboard.readText();
      if (!canApply()) return;
      if (plain.length > PASTED_MARKDOWN_MAX_LENGTH) {
        setPasteRejected(true);
        return;
      }
      const normalized = plain.replace(/\r\n?/g, '\n');
      if (!normalized.trim()) {
        setClipboardNotice('클립보드에 붙여넣을 텍스트가 없습니다.');
        return;
      }
      field.focus({ preventScroll: true });
      setMarkdown(normalized);
      setUseFenceContents(false);
      setError(null);
    } catch {
      if (canApply()) setClipboardNotice('클립보드를 읽지 못했습니다. 입력란을 눌러 기기의 붙여넣기를 사용해 주세요.');
    } finally {
      clipboardPending.current = false;
      if (fieldRef.current === field) setReadingClipboard(false);
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (blocked || pending.current) return;

    pending.current = true;
    setSaving(true);
    setError(null);
    setPasteRejected(false);
    try {
      await onCreate(source);
    } catch (problem) {
      setError(problem instanceof PastedMarkdownLimitError ? problem.reason : 'storage');
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    if (pending.current) return;
    editRevision.current += 1;
    setClipboardNotice('');
    const field = event.currentTarget;
    const plain = event.clipboardData.getData('text/plain');
    const normalized = plain.includes('\r') ? plain.replace(/\r\n?/g, '\n') : plain;
    if (field.value.length - (field.selectionEnd - field.selectionStart) + normalized.length > PASTED_MARKDOWN_MAX_LENGTH) {
      event.preventDefault();
      setPasteRejected(true);
      return;
    }
    setPasteRejected(false);
    pendingTable.current = null;
    setTableAlternative(null);
    // Never replace or reinterpret one snippet pasted into a larger draft.
    if (field.selectionStart !== 0 || field.selectionEnd !== field.value.length) return;
    if (plain.length > IMPORT_CHUNK_THRESHOLD || isLiteralMarkdownTable(plain)) return;
    try {
      const alternative = clipboardTableToMarkdown(event.clipboardData.getData('text/html'), field.ownerDocument);
      if (!alternative || alternative.length > IMPORT_CHUNK_THRESHOLD) return;
      if (!normalized) {
        // With HTML-only clipboard data, leave any selected draft intact.
        event.preventDefault();
        setTableAlternative(alternative);
        return;
      }
      // Let the browser perform ordinary text paste, including native Undo.
      pendingTable.current = { plain: normalized, markdown: alternative };
      if (field.value === normalized) setTableAlternative(alternative);
    } catch {
      // Clipboard formatting is optional. The browser's plain paste stays available.
    }
  }

  return (
    <form className="mt-3 flex flex-col gap-3" aria-busy={saving} data-paste-draft={markdown.length > 0 || tableAlternative !== null ? 'present' : undefined} onSubmit={handleSubmit}>
      <label htmlFor={id} className="text-sm">마크다운 텍스트</label>
      <textarea
        ref={fieldRef}
        id={id}
        aria-describedby={helpId}
        aria-invalid={tooLong || undefined}
        className="w-full min-w-0 resize-y rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 font-mono text-base focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"
        rows={4}
        autoFocus={onCancel !== undefined}
        spellCheck={false}
        placeholder="# 제목"
        value={markdown}
        readOnly={saving}
        onChange={(event) => {
          editRevision.current += 1;
          setClipboardNotice('');
          const value = event.target.value;
          const rich = pendingTable.current;
          pendingTable.current = null;
          setMarkdown(value);
          setUseFenceContents(false);
          setTableAlternative((event.nativeEvent as InputEvent).inputType === 'insertFromPaste'
            && rich?.plain === value ? rich.markdown : null);
          setError(null);
          setPasteRejected(false);
        }}
        onPaste={handlePaste}
      />
      <p id={helpId} className="text-xs leading-5 text-[var(--color-text-secondary)]">
        파일 없이 편집을 시작하세요. 문서는 현재 브라우저에 저장됩니다.
      </p>
      {clipboardAvailable && markdown === '' && tableAlternative === null && (
        <Button type="button" variant="secondary" className="min-h-11 w-fit" disabled={saving || readingClipboard}
          data-paste-clipboard-text onClick={() => void readClipboard()}>
          {readingClipboard ? '클립보드 읽는 중…' : '클립보드 텍스트 가져오기'}
        </Button>
      )}
      {clipboardNotice && <p role="status" className="text-sm">{clipboardNotice}</p>}
      {tableAlternative && (
        <Button type="button" variant="secondary" className="w-fit" disabled={saving}
          onClick={() => { setMarkdown(tableAlternative); setUseFenceContents(false); setTableAlternative(null); setError(null); setPasteRejected(false); fieldRef.current?.focus(); }}>
          복사한 표 살리기
        </Button>
      )}
      {fenceContents !== undefined && (
        <label className="flex w-fit items-start gap-2 text-sm">
          <input className="mt-1" type="checkbox" checked={useFenceContents} disabled={saving}
            onChange={(event) => { setUseFenceContents(event.target.checked); setError(null); }} />
          바깥 코드 표시를 빼고 제목·표 서식 살리기
        </label>
      )}
      {!tooLong && source.length > IMPORT_CHUNK_THRESHOLD && <p className="text-sm">긴 글은 페이지를 나누어 새 문서로 저장합니다.</p>}
      {(tooLong || pasteRejected || error === 'length') && <p role="alert" className="text-sm text-[var(--color-danger)]">붙여넣기 길이 한도를 넘었습니다. 기존 입력은 그대로입니다. 글을 나누거나 .md 파일로 열어 주세요.</p>}
      {error === 'page' && <p role="alert" className="text-sm text-[var(--color-danger)]">한 페이지로 열기에는 너무 긴 구간이 있습니다. 문단이나 코드 블록을 나눠 주세요. 입력한 내용은 그대로입니다.</p>}
      {error === 'storage' && <p role="alert" className="text-sm text-[var(--color-danger)]">문서를 저장하지 못했습니다. 입력한 내용은 그대로입니다. 다시 시도해 주세요.</p>}
      <Button type="submit" className="w-fit" loading={saving} disabled={blocked}>
        {saving ? '저장 중…' : '편집 시작'}
      </Button>
      {onCancel && <Button type="button" variant="secondary" disabled={saving} className="w-fit" onClick={onCancel}>취소</Button>}
    </form>
  );
}

export function PasteMarkdownForm(props: PasteMarkdownFormProps) {
  return (
    <details className="mt-5 rounded-xl border border-[var(--color-border)] p-4">
      <summary className="min-h-11 cursor-pointer py-3 text-sm font-medium focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]">
        마크다운 붙여넣기
      </summary>
      <PasteFields {...props} />
    </details>
  );
}

export function PasteMarkdownDialog({ onCreate, onCancel }: PasteMarkdownFormProps & { onCancel: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const discardDescription = useId();
  const keepButton = useRef<HTMLButtonElement>(null);
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  function dismiss() {
    // Close before unmounting so the browser can restore the initiating control.
    dialogRef.current?.close();
    onCancel();
  }
  function requestDismiss() {
    const form = dialogRef.current?.querySelector('form');
    if (form?.getAttribute('aria-busy') === 'true') return;
    if (form?.dataset.pasteDraft === 'present') setConfirmDiscard(true);
    else dismiss();
  }
  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);
  useEffect(() => {
    if (confirmDiscard) keepButton.current?.focus();
    else dialogRef.current?.querySelector('textarea')?.focus();
  }, [confirmDiscard]);

  return (
    <dialog ref={dialogRef} data-file-modal aria-labelledby={titleId}
      className="fixed inset-0 m-auto max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] p-5 text-[var(--color-text)] shadow-xl backdrop:bg-black/45"
      onCancel={(event) => {
        event.preventDefault();
        if (confirmDiscard) setConfirmDiscard(false);
        else requestDismiss();
      }}
    >
      <h2 id={titleId} className="text-lg font-semibold">마크다운 붙여넣기</h2>
      <div hidden={confirmDiscard}>
        <PasteFields onCreate={onCreate} onCancel={requestDismiss} />
      </div>
      {confirmDiscard && <div className="mt-3 grid gap-3">
        <p id={discardDescription}>아직 문서로 저장하지 않은 내용이 있습니다. 지금 닫으면 이 입력을 잃습니다.</p>
        <div className="flex flex-wrap gap-2">
          <Button ref={keepButton} type="button" aria-describedby={discardDescription} onClick={() => setConfirmDiscard(false)}>계속 작성</Button>
          <Button type="button" variant="secondary" onClick={dismiss}>입력 버리고 닫기</Button>
        </div>
      </div>}
    </dialog>
  );
}
