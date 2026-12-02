'use client';
import { useEffect, useRef, useState } from 'react';
import { Modal } from '@/components/ui/modal';

const button = 'inline-flex min-h-11 items-center rounded-lg border border-[var(--color-border)] px-3 py-2 font-semibold disabled:opacity-50';

export function WorkspaceExportDialog({ onClose, hasPendingChanges }: { onClose: () => void; hasPendingChanges: () => boolean }) {
  const currentJob = useRef<AbortController | null>(null);
  const blobUrl = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ href: string; count: number; fileName: string }>();
  useEffect(() => () => {
    const job = currentJob.current;
    currentJob.current = null;
    job?.abort();
    if (blobUrl.current) URL.revokeObjectURL(blobUrl.current);
  }, []);
  async function prepare() {
    if (currentJob.current) return;
    setError('');
    if (hasPendingChanges()) {
      setError('아직 저장하지 못한 변경이 있습니다. 먼저 편집 화면에서 저장을 확인한 뒤 다시 시도하세요.');
      return;
    }
    if (blobUrl.current) URL.revokeObjectURL(blobUrl.current);
    blobUrl.current = null;
    setResult(undefined);
    const job = new AbortController();
    currentJob.current = job;
    setBusy(true);
    try {
      const [{ readWorkspaceExport, WorkspaceExportError }, { makeWorkspaceZip }] = await Promise.all([
        import('@/db/workspace-export'), import('@/lib/workspace-export-zip'),
      ]);
      job.signal.throwIfAborted();
      if (hasPendingChanges()) {
        setError('아직 저장하지 못한 변경이 있습니다. 먼저 편집 화면에서 저장을 확인한 뒤 다시 시도하세요.');
        return;
      }
      try {
        const snapshot = await readWorkspaceExport(job.signal);
        const blob = await makeWorkspaceZip(snapshot, job.signal);
        if (currentJob.current !== job || job.signal.aborted) return;
        blobUrl.current = URL.createObjectURL(blob);
        setResult({ href: blobUrl.current, count: snapshot.files.length, fileName: 'MDView-' + snapshot.savedAt.slice(0, 10) + '.zip' });
      } catch (failure) {
        if (currentJob.current !== job || job.signal.aborted) return;
        if (failure instanceof WorkspaceExportError) {
          setError({
            empty: '아직 이 브라우저에 보관된 문서가 없습니다.',
            count: '저장된 문서가 50개를 초과해 ZIP을 만들지 않았습니다. 개별 파일은 각 문서의 내보내기에서 받을 수 있습니다.',
            size: '문서나 PDF 용량 한도를 초과해 ZIP을 만들지 않았습니다. 개별 파일은 각 문서의 내보내기에서 받을 수 있습니다.',
            incomplete: '저장된 페이지 또는 PDF 원본을 찾지 못해 ZIP을 만들지 않았습니다. 기존 문서는 변경하지 않았습니다.',
          }[failure.code]);
        } else throw failure;
      }
    } catch {
      if (currentJob.current === job && !job.signal.aborted) setError('ZIP을 만들지 못했습니다. 기존 문서는 변경하지 않았습니다.');
    } finally {
      if (currentJob.current === job) {
        currentJob.current = null;
        setBusy(false);
      }
    }
  }
  return (
    <Modal open onClose={onClose} title="저장 문서 ZIP 내보내기">
      <div className="grid gap-3 text-sm text-[var(--color-text)]">
        <p>이 브라우저에 저장된 마크다운 원문과 PDF 원본을 ZIP 하나로 받습니다. 파일은 서버에 보내지 않으며 문서함도 바뀌지 않습니다.</p>
        <p className="text-[var(--color-text-secondary)]">최대 50개, 원문과 PDF 합계 32 MiB까지 지원합니다. 링크로 연결된 외부 이미지는 담지 않습니다. ZIP 자동 복원은 지원하지 않습니다.</p>
        {busy ? <p role="status">저장된 문서를 읽어 ZIP을 만드는 중입니다.</p> : result ? <p role="status">{result.count}개 문서를 담았습니다.</p> : null}
        {error && <p role="alert" className="text-[var(--color-text-secondary)]">{error}</p>}
        <div className="flex flex-wrap gap-2">
          {result ? <a className={button} href={result.href} download={result.fileName}>ZIP 다운로드</a>
            : <button className={button} onClick={prepare} disabled={busy} data-modal-initial-focus>ZIP 만들기</button>}
          {busy && <button className={button} onClick={onClose}>취소</button>}
        </div>
      </div>
    </Modal>
  );
}
