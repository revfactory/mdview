'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useRouter } from 'next/navigation';
import { analytics } from '@/lib/analytics';
import type { DocxMarkdownResult } from '@/lib/docx-to-markdown';

type Result = DocxMarkdownResult & { name: string; url: string };

function errorText(problem: unknown) {
  const code = problem instanceof Error ? problem.message : '';
  if (code === 'DOCX_TYPE') return 'Word의 .docx 파일을 선택하세요. 이전 .doc 파일은 지원하지 않습니다.';
  if (code === 'DOCX_SIZE') return '파일이 16 MB를 넘거나 문서의 텍스트가 너무 큽니다.';
  if (code === 'DOCX_EMPTY') return '옮길 수 있는 본문 텍스트를 찾지 못했습니다.';
  if (code === 'DOCX_BROWSER') return '이 브라우저는 .docx 압축 풀기를 지원하지 않습니다. 최신 브라우저에서 다시 시도해 주세요.';
  return '이 Word 파일을 읽지 못했습니다. 손상되었거나 암호가 걸렸거나 지원하지 않는 형식일 수 있습니다.';
}

export function DocxImportConverter() {
  const router = useRouter();
  const mounted = useRef(false);
  const saving = useRef(false);
  const saved = useRef<{ result: Result; id: string } | undefined>(undefined);
  const current = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState('');
  const [result, setResult] = useState<Result>();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      current.current?.abort();
      current.current = null;
      if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
      objectUrl.current = null;
    };
  }, []);

  async function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || saving.current) return;
    setOpenError('');
    current.current?.abort();
    const job = new AbortController();
    current.current = job;
    const live = () => current.current === job && !job.signal.aborted;
    setBusy(true);
    setError('');
    setNotice('Word 문서를 변환하는 중입니다.');
    try {
      const { convertDocxFile } = await import('@/lib/docx-to-markdown');
      const data = await convertDocxFile(file, job.signal);
      if (!live()) return;
      const name = (file.name.replace(/\.docx$/i, '').replace(/[\u0000-\u001F\u007F/\\]/g, '').trim().slice(0, 120) || 'word') + '.md';
      const url = URL.createObjectURL(new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' }));
      const old = objectUrl.current;
      objectUrl.current = url;
      if (old) URL.revokeObjectURL(old);
      saved.current = undefined;
      setResult({ ...data, name, url });
      setNotice('마크다운 파일을 받을 수 있습니다.');
      analytics.docxMarkdownReady();
    } catch (problem) {
      if (live()) {
        setError(errorText(problem));
        setNotice('');
      }
    } finally {
      if (current.current === job) {
        current.current = null;
        setBusy(false);
      }
    }
  }

  async function openInEditor() {
    if (!result || current.current || saving.current) return;
    saving.current = true;
    setOpening(true);
    setOpenError('');
    try {
      const [{ createImportedDocument }, { useEditorStore }, { useUIStore }] = await Promise.all([
        import('@/lib/import-document'), import('@/stores/editor-store'), import('@/stores/ui-store'),
      ]);
      if (!mounted.current) return;
      let id = saved.current?.result === result ? saved.current.id : undefined;
      if (!id) {
        ({ id } = await createImportedDocument(result.markdown, result.name.slice(0, -3)));
        saved.current = { result, id };
        analytics.docxResultSaved();
      }
      if (!mounted.current) return;
      const ui = useUIStore.getState();
      if (ui.isMobile) ui.actions.closeSidebar();
      useEditorStore.getState().actions.setActiveDocument(id);
      router.push('/');
    } catch {
      if (mounted.current) setOpenError(saved.current?.result === result
        ? '문서는 저장했습니다. 다시 열거나 홈의 문서 목록에서 찾을 수 있습니다.'
        : '변환 결과를 이 브라우저에 저장하지 못했습니다. 다시 시도하거나 .md로 다운로드하세요.');
    } finally {
      saving.current = false;
      if (mounted.current) setOpening(false);
    }
  }

  return (
    <section className="guide-section grid gap-4" aria-labelledby="docx-import-title">
      <div>
        <h2 id="docx-import-title">Word 파일 선택</h2>
        <label className="sr-only" htmlFor="docx-import-file">변환할 Word 파일</label>
        <input id="docx-import-file" type="file"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={select} disabled={opening} aria-describedby="docx-import-limits"
          className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
        <p id="docx-import-limits" className="mt-2 text-sm">.docx 파일 한 개 · 최대 16 MB · .doc 미지원</p>
      </div>
      <p role="status">{notice}</p>
      {busy && <button type="button" className="guide-button guide-button-secondary justify-self-start"
        onClick={() => {
          current.current?.abort();
          current.current = null;
          setBusy(false);
          setNotice('변환을 취소했습니다.');
        }}>변환 취소</button>}
      {error && <p role="alert" className="guide-note">{error}</p>}
      {result && <div className="grid min-w-0 gap-3">
        <p className="break-all font-semibold">{result.name}</p>
        {result.omitted.length > 0 && <p className="guide-note">
          이 문서의 일부 서식이나 내용은 옮기지 못했습니다. {result.omitted.includes('table') && '표의 셀 내용은 가능한 범위에서 일반 텍스트로 옮겼습니다. '}
          변환 결과를 원본과 비교해 주세요.
        </p>}
        <div>
          <label htmlFor="docx-import-preview" className="block font-semibold">마크다운 미리보기</label>
          <textarea id="docx-import-preview" className="mt-2 w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-sm"
            readOnly value={result.markdown.slice(0, 12000)} rows={8} />
          {result.markdown.length > 12000 && <p className="text-sm">미리보기는 처음 12,000자입니다. 다운로드에는 변환된 전체 텍스트가 들어 있습니다.</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={result.url} download={result.name} className="guide-button guide-button-primary">.md 다운로드</a>
          <button type="button" onClick={openInEditor} disabled={busy || opening}
            className="guide-button guide-button-secondary disabled:opacity-50" aria-describedby="docx-edit-storage">
            {opening ? '문서를 저장하는 중…' : '편집기에서 열기'}
          </button>
        </div>
        <p id="docx-edit-storage" className="text-sm">편집기에서 열 때만 변환 결과를 현재 브라우저의 새 문서로 저장합니다.</p>
        {openError && <p role="alert" className="guide-note">{openError}</p>}
      </div>}
    </section>
  );
}
