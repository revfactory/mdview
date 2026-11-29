'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { analytics } from '@/lib/analytics';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { convertDirectPdf, directPdfError, directPdfOutputName } from '@/lib/pdf-direct';
import { pdfCoverageNotice } from '@/lib/pdf-to-markdown';

type Result = { name: string; url: string; markdown: string; coverage?: string };
type Stage = { name: string; completed: number; total?: number };

export function PdfDirectConverter() {
  const { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked } = useOpenConvertedMarkdown('pdf');
  const current = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const [stage, setStage] = useState<Stage>();
  const [result, setResult] = useState<Result>();
  const [message, setMessage] = useState('');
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
    const controller = new AbortController();
    current.current = controller;
    const live = () => current.current === controller && !controller.signal.aborted;
    setError('');
    setMessage('');
    setStage({ name: file.name, completed: 0 });
    try {
      const data = await convertDirectPdf(file, {
        signal: controller.signal,
        onProgress: (completed, total) => {
          if (live()) setStage({ name: file.name, completed, total });
        },
      });
      if (!live()) return;
      const name = directPdfOutputName(file.name);
      const url = URL.createObjectURL(new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' }));
      const obsolete = objectUrl.current;
      objectUrl.current = url;
      if (obsolete) URL.revokeObjectURL(obsolete);
      discardSavedResult();
      setResult({ url, name, markdown: data.markdown, coverage: pdfCoverageNotice(data) });
      setMessage('마크다운 파일을 받을 수 있습니다.');
      analytics.pdfMarkdownReady(data.noTextPageCount > 0);
    } catch (problem) {
      if (live()) setError(directPdfError(problem));
    } finally {
      if (current.current === controller) {
        current.current = null;
        setStage(undefined);
      }
    }
  }

  return (
    <section className="guide-section grid gap-4" aria-labelledby="pdf-select-label">
      <div>
        <h2 id="pdf-select-label">PDF 파일 선택</h2>
        <label className="sr-only" htmlFor="pdf-direct-file">변환할 PDF 파일</label>
        <input id="pdf-direct-file" type="file" accept=".pdf,application/pdf" onChange={select} disabled={opening}
          aria-describedby="pdf-direct-limits"
          className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
        <p id="pdf-direct-limits" className="mt-2 text-sm">PDF 한 개 · 최대 25 MB · 최대 200페이지</p>
      </div>
      {stage && <div className="guide-note min-w-0">
        <p className="break-all font-semibold">{stage.name}</p>
        {stage.total !== undefined && <progress className="my-2 block w-full" max={stage.total} value={stage.completed} aria-label="변환 진행 상황" />}
        <button type="button" className="guide-button guide-button-secondary mt-2" onClick={() => {
          current.current?.abort();
          current.current = null;
          setStage(undefined);
          setMessage('변환을 취소했습니다.');
        }}>취소</button>
      </div>}
      <p role="status" className="text-sm">{stage
        ? stage.total === undefined ? 'PDF를 읽는 중…' : `변환 중… ${stage.completed} / ${stage.total}페이지`
        : message}</p>
      {error && <p role="alert" className="rounded-lg border border-red-500/50 px-3 py-2 text-sm">{error}</p>}
      {result && <section className="guide-note grid min-w-0 gap-3" aria-label="마지막 변환 결과">
        <h2>마지막 변환 결과</h2>
        <p className="break-all text-sm">{result.name}</p>
        {result.coverage && <p className="text-sm font-semibold" role="status">{result.coverage}</p>}
        <div className="flex flex-wrap gap-3">
          <a href={result.url} download={result.name} className="guide-button guide-button-primary">마크다운 받기 (.md)</a>
          <button type="button" disabled={!!stage || opening} aria-describedby="pdf-edit-storage"
            className="guide-button guide-button-secondary disabled:opacity-50"
            onClick={() => { if (!current.current) void openInEditor(result); }}>
            {opening ? '문서를 저장하는 중…' : '편집기에서 열기'}
          </button>
        </div>
        <p id="pdf-edit-storage" className="text-sm">편집기에서 열 때만 변환 결과를 현재 브라우저의 새 문서로 저장합니다.</p>
        {openError && <p role="alert" className="guide-note">{openError}</p>}
        <label htmlFor="pdf-direct-result" className="text-sm font-semibold">마크다운 미리보기</label>
        <textarea id="pdf-direct-result" value={result.markdown} readOnly
          className="min-h-40 w-full resize-y rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 font-mono text-sm" />
      </section>}
    </section>
  );
}
