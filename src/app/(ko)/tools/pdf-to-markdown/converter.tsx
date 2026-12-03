'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { CopyMarkdownResult } from '@/components/growth/copy-markdown-result';
import { analytics } from '@/lib/analytics';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { convertDirectPdf, describeDirectPdfFailure, directPdfOutputName, type PdfDirectFailure, type PdfDirectRange } from '@/lib/pdf-direct';
import { pdfCoverageNotice } from '@/lib/pdf-to-markdown';

type Result = { name: string; url: string; markdown: string; coverage?: string };
type Stage = { name: string; completed: number; total?: number };

function ScanRecoveryLink() {
  return <p className="text-sm">
    스캔한 페이지라면 <Link href="/tools/scanned-pdf-to-markdown" className="font-semibold text-[var(--color-accent)] underline underline-offset-4">스캔 PDF 글자 인식(OCR)</Link>을 시도해 보세요. 파일을 다시 선택하고 연속된 페이지를 최대 5페이지까지 지정할 수 있습니다.
  </p>;
}

export function PdfDirectConverter() {
  const { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked } = useOpenConvertedMarkdown('pdf');
  const current = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const [stage, setStage] = useState<Stage>();
  const [result, setResult] = useState<Result>();
  const [stale, setStale] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<PdfDirectFailure>();
  const [selected, setSelected] = useState<File>();
  const [chooseRange, setChooseRange] = useState(false);
  const [fromPage, setFromPage] = useState('1');
  const [toPage, setToPage] = useState('');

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
    setSelected(file);
    setStale(true);
    clearOpenError();
    if (chooseRange) {
      setError(undefined);
      setMessage('');
      return;
    }
    await convert(file);
  }

  async function convert(file: File, range?: PdfDirectRange) {
    if (locked.current) return;
    clearOpenError();
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    const live = () => current.current === controller && !controller.signal.aborted;
    setError(undefined);
    setMessage('');
    setStale(true);
    setStage({ name: file.name, completed: 0 });
    try {
      const data = await convertDirectPdf(file, {
        signal: controller.signal,
        range,
        onProgress: (completed, total) => {
          if (live()) setStage({ name: file.name, completed, total });
        },
      });
      if (!live()) return;
      const name = directPdfOutputName(file.name, range);
      const url = URL.createObjectURL(new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' }));
      const obsolete = objectUrl.current;
      objectUrl.current = url;
      if (obsolete) URL.revokeObjectURL(obsolete);
      discardSavedResult();
      setResult({ url, name, markdown: data.markdown, coverage: pdfCoverageNotice(data) });
      setStale(false);
      setMessage('마크다운 파일을 받을 수 있습니다.');
      analytics.pdfMarkdownReady(data.noTextPageCount > 0);
    } catch (problem) {
      if (live()) setError(describeDirectPdfFailure(problem));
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
        <input id="pdf-direct-file" type="file" accept=".pdf,application/pdf" onChange={select} disabled={opening || (chooseRange && !!stage)}
          aria-describedby="pdf-direct-limits"
          className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
        <p id="pdf-direct-limits" className="mt-2 text-sm">PDF 한 개 · 최대 25 MB · 한 번에 200페이지까지 변환</p>
        <label className="mt-4 flex items-center gap-2 py-2 text-sm">
          <input type="checkbox" checked={chooseRange} disabled={!!stage || opening}
            aria-controls="pdf-range-fields" onChange={event => {
              setChooseRange(event.currentTarget.checked);
              setStale(true);
              clearOpenError();
              setError(undefined);
              setMessage('');
            }} />
          페이지 범위 지정
        </label>
        <div id="pdf-range-fields" hidden={!chooseRange}>
          {chooseRange && <form onSubmit={event => {
            event.preventDefault();
            if (selected && !current.current) void convert(selected, {
              start: Number(fromPage), end: Number(toPage || fromPage),
            });
          }}>
            <fieldset disabled={!!stage || opening} className="grid gap-3">
              <legend className="text-sm">원본 PDF의 페이지 순서 기준 (첫 장 = 1)</legend>
              <div className="mt-2 grid min-w-0 grid-cols-2 gap-3">
                <label className="grid min-w-0 gap-1 text-sm">시작 페이지
                  <input required type="number" min={1} step={1} inputMode="numeric" value={fromPage}
                    onChange={event => { setFromPage(event.currentTarget.value); setStale(true); clearOpenError(); }}
                    className="min-w-0 rounded-lg border border-[var(--color-border)] p-2 text-base" />
                </label>
                <label className="grid min-w-0 gap-1 text-sm">끝 페이지 (선택)
                  <input type="number" min={1} step={1} inputMode="numeric" value={toPage}
                    onChange={event => { setToPage(event.currentTarget.value); setStale(true); clearOpenError(); }}
                    className="min-w-0 rounded-lg border border-[var(--color-border)] p-2 text-base" />
                </label>
              </div>
              <p className="break-all text-sm">{selected ? `선택한 파일: ${selected.name}` : '먼저 PDF 파일을 선택해 주세요.'} 끝 페이지를 비우면 한 페이지만 변환합니다.</p>
              <button type="submit" disabled={!selected} className="guide-button guide-button-primary w-fit disabled:opacity-50">
                선택한 페이지 변환
              </button>
            </fieldset>
          </form>}
        </div>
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
      {error && <div className="grid gap-2 rounded-lg border border-red-500/50 px-3 py-2">
        <p role="alert" className="text-sm">{error.message}</p>
        {error.kind === 'no-text' && <ScanRecoveryLink />}
      </div>}
      {result && <section className="guide-note grid min-w-0 gap-3" aria-labelledby="pdf-result-title">
        <h2 id="pdf-result-title">{stale ? '이전 변환 결과' : '변환 결과'}</h2>
        {stale && <p id="pdf-stale-result" className="text-sm">아래 내용은 이전에 변환한 결과입니다. 선택한 파일이나 페이지를 다시 변환하면 복사하거나 편집기에서 열 수 있습니다.</p>}
        <p className="break-all text-sm">{result.name}</p>
        {result.coverage && <div className="grid gap-2">
          <p className="text-sm font-semibold" role="status">{result.coverage}</p>
          {!stale && !stage && !error && <ScanRecoveryLink />}
        </div>}
        {!stale && <CopyMarkdownResult key={result.url} markdown={result.markdown} disabled={!!stage || opening} />}
        <div className="flex flex-wrap gap-3">
          <a href={result.url} download={result.name} aria-describedby={stale ? 'pdf-stale-result' : undefined}
            className="guide-button guide-button-primary">{stale ? '이전 .md 다운로드' : '마크다운 받기 (.md)'}</a>
          <button type="button" disabled={stale || !!stage || opening} aria-describedby="pdf-edit-storage"
            className="guide-button guide-button-secondary disabled:opacity-50"
            onClick={() => { if (!stale && !current.current) void openInEditor(result); }}>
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
