'use client';
import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Modal } from '@/components/ui/modal';
import {
  WORKSPACE_EXPORT_MAX_DOCUMENTS, workspaceExportPage, type WorkspaceExportOption,
} from '@/lib/workspace-export-selection';

const button = 'inline-flex min-h-11 items-center rounded-lg border border-[var(--color-border)] px-3 py-2 font-semibold disabled:opacity-50';

export function WorkspaceExportDialog({ options, onClose, hasPendingChanges }: {
  options: readonly WorkspaceExportOption[]; onClose: () => void; hasPendingChanges: () => boolean;
}) {
  const currentJob = useRef<AbortController | null>(null);
  const blobUrl = useRef<string | null>(null);
  const searchId = useId();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState(() => new Set(
    options.length <= WORKSPACE_EXPORT_MAX_DOCUMENTS ? options.map(option => option.id) : [],
  ));
  const list = useMemo(() => workspaceExportPage(options, query, page), [options, query, page]);
  const hasRoom = selected.size < WORKSPACE_EXPORT_MAX_DOCUMENTS;
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<{ href: string; count: number; fileName: string }>();
  useEffect(() => () => {
    const job = currentJob.current;
    currentJob.current = null;
    job?.abort();
    if (blobUrl.current) URL.revokeObjectURL(blobUrl.current);
  }, []);
  function clearResult() {
    if (blobUrl.current) URL.revokeObjectURL(blobUrl.current);
    blobUrl.current = null;
    setResult(undefined);
  }

  function changeSelection(next: Set<string>) {
    if (currentJob.current || next.size > WORKSPACE_EXPORT_MAX_DOCUMENTS) return;
    clearResult();
    setError('');
    setSelected(next);
  }

  async function prepare() {
    if (currentJob.current || !selected.size || selected.size > WORKSPACE_EXPORT_MAX_DOCUMENTS) return;
    const ids = options.filter(option => selected.has(option.id)).map(option => option.id);
    setError('');
    if (hasPendingChanges()) {
      setError('아직 저장하지 못한 변경이 있습니다. 먼저 편집 화면에서 저장을 확인한 뒤 다시 시도하세요.');
      return;
    }
    clearResult();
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
        const snapshot = await readWorkspaceExport(job.signal, ids);
        const blob = await makeWorkspaceZip(snapshot, job.signal);
        if (currentJob.current !== job || job.signal.aborted) return;
        if (hasPendingChanges()) {
          setError('아직 저장하지 못한 변경이 있습니다. 먼저 편집 화면에서 저장을 확인한 뒤 다시 시도하세요.');
          return;
        }
        blobUrl.current = URL.createObjectURL(blob);
        setResult({ href: blobUrl.current, count: snapshot.files.length, fileName: 'MDView-' + snapshot.savedAt.slice(0, 10) + (ids.length === options.length ? '' : '-선택-' + ids.length) + '.zip' });
      } catch (failure) {
        if (currentJob.current !== job || job.signal.aborted) return;
        if (failure instanceof WorkspaceExportError) {
          setError({
            empty: '아직 이 브라우저에 보관된 문서가 없습니다.',
            count: '한 번에 50개까지 담을 수 있습니다. 문서를 나눠 선택해 주세요.',
            size: '한도를 넘어 ZIP을 만들지 않았습니다. 더 적은 문서를 선택하거나 각 문서에서 따로 내보내세요.',
            incomplete: '선택한 문서나 저장된 페이지·PDF 원본을 찾지 못했습니다. 선택을 바꾸거나 문서함에서 다시 열어 주세요. 기존 문서는 그대로입니다.',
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
        <p>이 브라우저에 저장된 마크다운 원문과 PDF 원본 중 필요한 문서를 골라 ZIP으로 받습니다. 파일은 서버에 보내지 않으며 문서함도 바뀌지 않습니다.</p>
        <p className="text-[var(--color-text-secondary)]">최대 50개, 원문과 PDF 합계 32 MiB까지 지원합니다. 링크로 연결된 외부 이미지는 담지 않습니다. ZIP 자동 복원은 지원하지 않습니다.</p>
        {options.length ? <fieldset disabled={busy} className="grid min-w-0 gap-2">
          <legend className="font-semibold">백업할 문서</legend>
          <div className="flex flex-wrap items-end gap-2">
            <div className="grid min-w-0 flex-1 gap-1">
              <label htmlFor={searchId}>제목 검색</label>
              <input id={searchId} type="search" value={query} maxLength={120}
                onChange={event => { setQuery(event.target.value); setPage(0); }}
                className="min-h-11 min-w-0 rounded-lg border border-[var(--color-border)] px-2 text-base" />
            </div>
            <button type="button" className={button}
              disabled={!list.items.length || new Set([...selected, ...list.items.map(option => option.id)]).size > WORKSPACE_EXPORT_MAX_DOCUMENTS}
              onClick={() => changeSelection(new Set([...selected, ...list.items.map(option => option.id)]))}>이 페이지 선택</button>
            <button type="button" className={button} onClick={() => changeSelection(new Set())}
              disabled={!selected.size}>선택 해제</button>
          </div>
          <p aria-live="polite">{selected.size}개 선택 (최대 50개). 검색이나 페이지를 바꿔도 선택은 유지됩니다.</p>
          {!list.items.length ? <p>일치하는 제목이 없습니다.</p> : <ul className="max-h-52 overflow-y-auto divide-y divide-[var(--color-border)] rounded-lg border border-[var(--color-border)]">
            {list.items.map(option => <li key={option.id}>
              <label className="flex min-h-11 items-center gap-2 px-2 py-1.5">
                <input type="checkbox" checked={selected.has(option.id)} disabled={!selected.has(option.id) && !hasRoom}
                  onChange={event => {
                    const next = new Set(selected);
                    if (event.target.checked) next.add(option.id);
                    else next.delete(option.id);
                    changeSelection(next);
                  }} />
                <span className="min-w-0 break-all">{option.title || '제목 없음'}</span>
                <span className="ml-auto shrink-0 text-xs text-[var(--color-text-secondary)]">{option.kind === 'pdf' ? 'PDF' : 'MD'}{option.updatedAt && ' · ' + option.updatedAt}</span>
              </label>
            </li>)}
          </ul>}
          {list.pages > 1 && <div className="flex items-center gap-2">
            <button type="button" className={button} disabled={page === 0}
              onClick={() => setPage(page - 1)}>이전</button>
            <span>{page + 1} / {list.pages}페이지</span>
            <button type="button" className={button} disabled={page + 1 >= list.pages}
              onClick={() => setPage(page + 1)}>다음</button>
          </div>}
        </fieldset> : <p>아직 이 브라우저에 보관된 문서가 없습니다.</p>}
        {busy ? <p role="status">저장된 문서를 읽어 ZIP을 만드는 중입니다.</p> : result ? <p role="status">{result.count}개 문서를 담았습니다.</p> : null}
        {error && <p role="alert" className="text-[var(--color-text-secondary)]">{error}</p>}
        <div className="flex flex-wrap gap-2">
          {result ? <a className={button} href={result.href} download={result.fileName}>ZIP 다운로드</a>
            : <button className={button} onClick={prepare} disabled={busy || !selected.size} data-modal-initial-focus>ZIP 만들기</button>}
          {busy && <button className={button} onClick={onClose}>취소</button>}
        </div>
      </div>
    </Modal>
  );
}
