'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { analytics } from '@/lib/analytics';
import { DOCX_MIME } from '@/lib/docx-input';
import { buildHwpWord } from '@/lib/hwp-word-browser';
import { buildPdfHwpx } from '@/lib/pdf-hwpx-browser';
import { WORD_HWPX_MIME } from '@/lib/word-to-hwpx-input';
import { convertDirectPdf, describeDirectPdfFailure, directPdfOutputName, PDF_DIRECT_MAX_BYTES, type PdfDirectRange } from '@/lib/pdf-direct';
import { validatePdfFileMeta } from '@/lib/pdf-file';
import { pdfCoverageNotice } from '@/lib/pdf-to-markdown';
import { parsePdfWordRange } from '@/lib/pdf-word-range';

const targets = {
  docx: { name: 'Word', prefix: 'pdf-word', mime: DOCX_MIME, build: buildHwpWord,
    ready: analytics.pdfWordReady, download: analytics.pdfWordDownload },
  hwpx: { name: '한글', prefix: 'pdf-hwpx', mime: WORD_HWPX_MIME, build: buildPdfHwpx,
    ready: analytics.pdfHwpxReady, download: analytics.pdfHwpxDownload },
} as const;

type Output = { kind: 'native' | 'partial' | 'markdown'; url: string; name: string; fallback: boolean };
type Stage = { phase: 'reading'; done: number; total: number } | { phase: 'writing' };

export function PdfDocumentConverter({ format }: { format: keyof typeof targets }) {
  const target = targets[format];
  const label = target.name;
  const [file, setFile] = useState<File>();
  const [rangeEnabled, setRangeEnabled] = useState(false);
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [stage, setStage] = useState<Stage>();
  const [output, setOutput] = useState<Output>();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [showOcr, setShowOcr] = useState(false);
  const job = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const downloadCounted = useRef(false);

  useEffect(() => () => {
    const pending = job.current;
    job.current = null;
    pending?.abort();
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);

  function clearOutput() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    downloadCounted.current = false;
    setOutput(undefined);
  }

  function invalidate() {
    const pending = job.current;
    job.current = null;
    pending?.abort();
    clearOutput();
    setStage(undefined);
    setNotice('');
    setError('');
    setShowOcr(false);
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const next = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!next) return;
    invalidate();
    setFile(undefined);
    setRangeEnabled(false);
    setStart('');
    setEnd('');
    const reason = next.size > PDF_DIRECT_MAX_BYTES ? '25 MB 이하의 PDF를 선택해 주세요.' : validatePdfFileMeta(next);
    if (reason) { setError(reason); return; }
    setFile(next);
    setNotice('PDF를 선택했습니다.');
  }

  function makeOutput(blob: Blob, kind: Output['kind'], name: string, fallback = false) {
    const url = URL.createObjectURL(blob);
    objectUrl.current = url;
    setOutput({ kind, url, name, fallback });
  }

  async function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || job.current) return;
    invalidate();
    let range: PdfDirectRange | undefined;
    try {
      if (rangeEnabled) range = parsePdfWordRange(start, end);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : '페이지 범위를 확인해 주세요.');
      return;
    }
    const controller = new AbortController();
    job.current = controller;
    setStage({ phase: 'reading', done: 0, total: 0 });
    try {
      const parsed = await convertDirectPdf(file, {
        signal: controller.signal, range,
        onProgress: (done, total) => {
          if (job.current === controller) setStage({ phase: 'reading', done, total });
        },
      });
      if (job.current !== controller) return;
      const name = directPdfOutputName(file.name, range);
      const recovery = (partial: boolean) => makeOutput(
        new Blob([parsed.markdown], { type: 'text/markdown;charset=utf-8' }), partial ? 'partial' : 'markdown',
        partial ? name.replace(/\.md$/, '-partial.md') : name,
      );
      const coverage = pdfCoverageNotice(parsed);
      if (coverage) {
        recovery(true);
        setShowOcr(true);
        setError(`${coverage} ${label} 파일은 만들지 않았습니다. 글자가 있는 페이지만 선택하거나 스캔 PDF 글자 인식을 이용하세요.`);
        return;
      }
      setStage({ phase: 'writing' });
      let result: Awaited<ReturnType<typeof target.build>>;
      try {
        result = await target.build(parsed.markdown, controller.signal);
      } catch {
        result = { kind: 'failed' };
      }
      if (job.current !== controller) return;
      if (result.kind === 'ready') {
        makeOutput(new Blob([result.bytes], { type: target.mime }), 'native', name.replace(/\.md$/, `.${format}`), result.hasFallback);
        setNotice(`변환이 완료되었습니다. ${label} 파일을 받을 수 있습니다.`);
        target.ready();
      } else {
        recovery(false);
        setError(result.kind === 'limit'
          ? `${label}로 옮길 본문이 너무 크거나 복잡합니다. 페이지 범위를 줄이거나 읽어낸 마크다운을 받으세요.`
          : `${label} 파일을 만들지 못했습니다. 다시 시도하거나 읽어낸 마크다운을 받으세요.`);
      }
    } catch (problem) {
      if (job.current !== controller) return;
      const failure = describeDirectPdfFailure(problem);
      setError(failure.message);
      setShowOcr(failure.kind === 'no-text');
    } finally {
      if (job.current === controller) { job.current = null; setStage(undefined); }
    }
  }

  function cancel() {
    invalidate();
    setNotice('취소했습니다. 선택한 파일로 다시 시도할 수 있습니다.');
  }

  return (
    <form className="guide-section grid gap-4" onSubmit={convert} aria-label={`PDF ${label} 변환`}>
      <div>
        <label htmlFor={`${target.prefix}-file`} className="mb-2 block font-semibold">PDF 파일 열기</label>
        <input id={`${target.prefix}-file`} type="file" accept=".pdf,application/pdf" aria-describedby={`${target.prefix}-limits`}
          className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-base"
          onChange={choose} />
        <p id={`${target.prefix}-limits`} className="mt-2 text-sm">PDF 한 개 · 25 MB 이하 · 한 번에 최대 200페이지</p>
      </div>
      {file && <p className="min-w-0 break-all text-sm">선택한 파일: {file.name}</p>}
      <label className="flex min-h-11 w-fit items-center gap-2">
        <input type="checkbox" checked={rangeEnabled} disabled={!file}
          onChange={event => { invalidate(); setRangeEnabled(event.currentTarget.checked); }} />
        페이지 범위 지정
      </label>
      {rangeEnabled && (
        <fieldset aria-describedby={`${target.prefix}-range-help`} className="grid gap-2">
          <legend className="mb-2 text-sm font-semibold">원본 페이지 (표지부터 1)</legend>
          <div className="flex flex-wrap gap-3">
            <label className="grid gap-1 text-sm">시작 페이지
              <input className="min-h-11 w-28 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-base"
                inputMode="numeric" value={start} onChange={event => { invalidate(); setStart(event.currentTarget.value); }} />
            </label>
            <label className="grid gap-1 text-sm">끝 페이지
              <input className="min-h-11 w-28 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-base"
                inputMode="numeric" value={end} onChange={event => { invalidate(); setEnd(event.currentTarget.value); }} />
            </label>
          </div>
          <p id={`${target.prefix}-range-help`} className="text-sm">끝을 비우면 시작 페이지 한 장만 변환합니다.</p>
        </fieldset>
      )}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="guide-button guide-button-primary disabled:opacity-50" disabled={!file || !!stage}>{label}로 변환</button>
        {stage && <button type="button" className="guide-button guide-button-secondary" onClick={cancel}>취소</button>}
        {output && (
          <a className="guide-button guide-button-secondary" href={output.url} download={output.name} onClick={() => {
            if (output.kind !== 'native' || downloadCounted.current) return;
            downloadCounted.current = true;
            target.download();
          }}>
            {output.kind === 'native' ? `${label} 파일 받기 (.${format})` : output.kind === 'partial' ? '일부 내용만 받기 (.md)' : '읽어낸 마크다운 받기 (.md)'}
          </a>
        )}
      </div>
      <p role="status" className="text-sm">
        {stage?.phase === 'reading' ? stage.total ? `PDF 읽는 중… ${stage.done}/${stage.total}페이지` : 'PDF를 여는 중…'
          : stage?.phase === 'writing' ? `${label} 파일을 만드는 중…` : notice}
      </p>
      {error && <p role="alert" className="rounded-lg border border-red-500/50 px-3 py-2 text-sm">{error}</p>}
      {showOcr && <p><Link href="/tools/scanned-pdf-to-markdown" prefetch={false} className="guide-editor-link">스캔 PDF 글자 인식 (OCR) ↗</Link></p>}
      {output?.fallback && <p className="guide-note text-sm">일부 요소가 글자로 바뀌거나 빠질 수 있습니다. 원본과 결과를 비교해 주세요.</p>}
    </form>
  );
}
