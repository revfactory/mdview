'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { analytics } from '@/lib/analytics';
import { CopyMarkdownResult } from '@/components/growth/copy-markdown-result';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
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
  const { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked } = useOpenConvertedMarkdown('docx');
  const current = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => () => {
    current.current?.abort();
    current.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);

  async function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || locked.current) return;
    clearOpenError();
    current.current?.abort();
    const job = new AbortController();
    current.current = job;
    const live = () => current.current === job && !job.signal.aborted;
    setBusy(true);
    setStale(true);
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
      discardSavedResult();
      setResult({ ...data, name, url });
      setStale(false);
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
        {stale && <p className="guide-note">아래는 이전에 변환한 파일의 결과입니다.</p>}
        {result.addedTableHeaders && <p className="guide-note">제목 행이 없던 표에는 ‘열 1’, ‘열 2’처럼 열 이름을 추가했습니다. 원본의 첫 행은 데이터로 남겼습니다.</p>}
        {result.omitted.length > 0 && <p className="guide-note">
          이 문서의 일부 서식이나 내용은 옮기지 못했습니다. {result.omitted.includes('table') && '표의 셀 내용은 가능한 범위에서 일반 텍스트로 옮겼습니다. '}
          변환 결과를 원본과 비교해 주세요.
        </p>}
        {!stale && <CopyMarkdownResult key={result.url} markdown={result.markdown} disabled={opening}
          onCopied={() => analytics.officeMarkdownCopied('docx')} />}
        <div>
          <label htmlFor="docx-import-preview" className="block font-semibold">마크다운 미리보기</label>
          <textarea id="docx-import-preview" className="mt-2 w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-sm"
            readOnly value={result.markdown.slice(0, 12000)} rows={8} />
          {result.markdown.length > 12000 && <p className="text-sm">미리보기는 처음 12,000자이며, .md 파일에는 전체 결과가 들어 있습니다.</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={result.url} download={result.name} className="guide-button guide-button-primary">.md 다운로드</a>
          <button type="button" onClick={() => { if (!current.current && !stale) void openInEditor(result); }} disabled={busy || stale || opening}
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
