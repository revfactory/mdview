'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import { markdownExportFilename } from '@/lib/docx-input';
import { OPEN_DOCUMENTS_HREF } from '@/lib/entry-actions';

export function ViewerCopyControl({ content, filename, locale, disabled }: {
  content: string; filename?: string; locale: 'ko' | 'en'; disabled: boolean;
}) {
  const english = locale === 'en';
  const router = useRouter();
  const locked = useRef(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<{ id: string; content: string; filename?: string }>();
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState(false);
  const [error, setError] = useState(false);
  const sameCopy = saved !== undefined && saved.content === content && saved.filename === filename;

  async function save() {
    if (disabled || locked.current || sameCopy || !content.trim()) return;
    locked.current = true;
    setSaving(true);
    setError(false);
    try {
      // Store the approved source as text only; do not render it, activate it
      // in another tab, or replace the user's current editor document.
      const { saveMarkdownBatch } = await import('@/db/markdown-batch-import');
      const name = markdownExportFilename(filename ?? (english ? 'Markdown copy' : '마크다운 사본'), 'md');
      const [id] = await saveMarkdownBatch([{ name, title: name.slice(0, -3), content }]);
      setOpenError(false);
      setSaved({ id, content, filename });
    } catch {
      setError(true);
    } finally {
      locked.current = false;
      setSaving(false);
    }
  }

  async function openSavedCopy(button: HTMLButtonElement) {
    if (!sameCopy || !saved || disabled || locked.current) return;
    locked.current = true;
    setOpening(true);
    setOpenError(false);
    try {
      const [{ getDocument }, { useEditorStore }, { useUIStore }] = await Promise.all([
        import('@/db/documents'), import('@/stores/editor-store'), import('@/stores/ui-store'),
      ]);
      const copy = await getDocument(saved.id);
      if (!button.isConnected || button.dataset.viewerOpenBlocked === "true") return;
      if (!copy) { setOpenError(true); return; }
      const ui = useUIStore.getState();
      if (ui.isMobile) ui.actions.closeSidebar();
      useEditorStore.getState().actions.setActiveDocument(copy.id);
      router.push('/');
    } catch {
      if (button.isConnected) setOpenError(true);
    } finally {
      locked.current = false;
      setOpening(false);
    }
  }

  return <div className="mt-4 grid gap-2" aria-labelledby="md-view-copy-help">
    <p id="md-view-copy-help" className="text-sm">
      {english
        ? 'Save a separate copy of the Markdown source in this browser. The original file and any document being edited stay unchanged. The document list and editor are in Korean.'
        : '마크다운 원문을 이 브라우저의 문서 목록에 별도 사본으로 저장합니다. 원본 파일과 편집 중인 문서는 그대로입니다.'}
    </p>
    <div className="flex flex-wrap items-center gap-3">
      <button type="button" data-viewer-save-copy aria-describedby="md-view-copy-help"
        className="guide-button guide-button-secondary disabled:opacity-50"
        disabled={disabled || saving || sameCopy} onClick={() => void save()}>
        {saving ? (english ? 'Saving copy…' : '사본 저장 중…')
          : sameCopy ? (english ? 'Copy saved' : '사본을 저장했습니다')
          : (english ? 'Save a copy for editing' : '편집용 사본 저장')}
      </button>
      {sameCopy && <>
        <button type="button" data-viewer-open-copy className="guide-button guide-button-primary"
          data-viewer-open-blocked={disabled ? "true" : undefined}
          disabled={disabled || saving || opening} onClick={event => void openSavedCopy(event.currentTarget)}>
          {opening ? (english ? 'Opening…' : '여는 중…')
            : (english ? 'Open saved copy (Korean editor)' : '저장한 사본 바로 열기')}
        </button>
        <Link href={OPEN_DOCUMENTS_HREF} prefetch={false} className="guide-editor-link">
          {english ? 'Open document list (Korean)' : '문서 목록 열기'}
        </Link>
      </>}
    </div>
    {sameCopy && <p role="status" className="sr-only">{english ? 'A copy is saved in this browser.' : '이 브라우저에 사본을 저장했습니다.'}</p>}
    {sameCopy && openError && <p role="alert" className="guide-note">{english
      ? 'Could not open this copy. Your preview is unchanged. Check the document list or try again.'
      : '이 사본을 열지 못했습니다. 미리보기는 그대로입니다. 문서 목록을 확인하거나 다시 시도해 주세요.'}</p>}
    {error && <p role="alert" className="guide-note">{english
      ? 'Could not save a copy. Your preview is unchanged. Try saving again.'
      : '사본을 저장하지 못했습니다. 미리보기는 그대로입니다. 다시 저장해 주세요.'}</p>}
  </div>;
}
