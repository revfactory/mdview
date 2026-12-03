'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CopyMarkdownResult } from '@/components/growth/copy-markdown-result';
import { ScanDocumentExport } from './document-export';
import { analytics } from '@/lib/analytics';
import { directPdfOutputName } from '@/lib/pdf-direct';
import { describeScanError, scanPdf } from '@/lib/pdf-scan';
import { loadScanExample, ScanExampleError } from '@/lib/pdf-scan-example';
import {
  combinedScanRange, nextScanRange, recoverScanPages, retainPriorScanRanges, scanMarkdown, scanPageLabel,
  scanPageNeedsReview, scanRangeLabel, SCAN_DEADLINE_MS, SCAN_MAX_BYTES, validScanRange,
  type ScanPage, type ScanRange, type ScanRotation, type ScanMode,
} from '@/lib/pdf-scan-output';

const field = 'min-w-0 w-full rounded-lg border border-[var(--color-border)] p-2 text-base';

type Download = { url: string; name: string };
type PriorDownload = Download & { range: ScanRange; blob: Blob; bytes: number };
type PriorHistory = { ranges: PriorDownload[]; trimmed: boolean };
type ScanBundle = Download & { range: ScanRange };
const markdownMime = 'text/markdown;charset=utf-8';
type Result = PriorDownload & {
  markdown: string; pages: ScanPage[]; isExample: boolean; mode: ScanMode; rotation: ScanRotation;
  totalPages: number; needsReview: boolean;
};
type Source = { kind: 'example' } |
  { kind: 'own'; file: File; range: ScanRange; rotation: ScanRotation; mode: ScanMode } |
  { kind: 'retry'; file: File; previous: Result; numbers: number[] };
type Run = { controller: AbortController; timer: number };

export function ScanConverter() {
  const [file, setFile] = useState<File>();
  const [start, setStart] = useState('1');
  const [end, setEnd] = useState('');
  const [rotation, setRotation] = useState<ScanRotation>(0);
  const [mode, setMode] = useState<ScanMode>('auto');
  const [stage, setStage] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result>();
  const [documentIsCurrent, setDocumentIsCurrent] = useState(false);
  const [history, setHistory] = useState<PriorHistory>({ ranges: [], trimmed: false });
  const historyRef = useRef(history);
  const [bundle, setBundle] = useState<ScanBundle>();
  const bundleUrl = useRef<string | null>(null);
  const active = useRef<Run | null>(null);
  const lastUrl = useRef<string | null>(null);

  function stop() {
    if (!active.current) return;
    const run = active.current;
    active.current = null;
    clearTimeout(run.timer);
    run.controller.abort();
  }

  function clearHistory() {
    for (const entry of historyRef.current.ranges) URL.revokeObjectURL(entry.url);
    const empty = { ranges: [], trimmed: false };
    historyRef.current = empty;
    setHistory(empty);
    replaceBundle();
  }

  function archive(result: Result) {
    const { url, name, range, blob, bytes } = result;
    const { kept, dropped } = retainPriorScanRanges(historyRef.current.ranges, { url, name, range, blob, bytes });
    for (const entry of dropped) URL.revokeObjectURL(entry.url);
    const updated = { ranges: kept, trimmed: historyRef.current.trimmed || dropped.length > 0 };
    historyRef.current = updated;
    setHistory(updated);
  }

  function replaceBundle(next?: ScanBundle) {
    if (bundleUrl.current) URL.revokeObjectURL(bundleUrl.current);
    bundleUrl.current = next?.url ?? null;
    setBundle(next);
  }

  useEffect(() => () => {
    stop();
    if (lastUrl.current) URL.revokeObjectURL(lastUrl.current);
    if (bundleUrl.current) URL.revokeObjectURL(bundleUrl.current);
    for (const entry of historyRef.current.ranges) URL.revokeObjectURL(entry.url);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current || !file) return;
    const range = { start: Number(start), end: Number(end || start) };
    setError('');
    setNotice('');
    if (!validScanRange(range)) {
      setError('원본의 페이지 번호를 입력하세요. 한 번에 최대 5페이지까지 처리합니다.');
      return;
    }
    if (file.size > SCAN_MAX_BYTES) {
      setError('25 MB 이하의 PDF만 열 수 있습니다.');
      return;
    }
    await runScan({ kind: 'own', file, range, rotation, mode });
  }

  async function runScan(source: Source) {
    const isExample = source.kind === 'example';
    if (active.current || (isExample && result && !result.isExample)) return;
    setError('');
    setNotice('');
    const previous = source.kind === 'retry' ? source.previous : null;
    const settings = source.kind === 'retry' ? source.previous : source;
    const range = 'range' in settings ? settings.range : { start: 1, end: 1 };
    const scanRotation = 'rotation' in settings ? settings.rotation : 0;
    const scanMode = 'mode' in settings ? settings.mode : 'auto';
    const controller = new AbortController();
    const run = { controller, timer: window.setTimeout(() => {
      if (active.current !== run) return;
      stop();
      setStage('');
      setError(isExample ? '예제 처리 시간이 길어 중단했습니다. 연결을 확인하고 다시 시도해 주세요.' : '처리 시간이 길어 중단했습니다. 페이지 수를 줄여 다시 시도해 주세요.');
    }, SCAN_DEADLINE_MS) };
    active.current = run;
    setStage(isExample ? '스캔 예제를 불러오는 중…' : 'PDF를 여는 중…');
    try {
      const file = source.kind === 'example' ? await loadScanExample(controller.signal) : source.file;
      const scanned = await scanPdf(file, {
        signal: controller.signal, range, rotation: scanRotation, mode: scanMode,
        retry: source.kind === 'retry' ? { numbers: source.numbers, totalPages: source.previous.totalPages } : undefined,
        progress: (n, step) => {
          if (active.current === run) setStage(`원본 ${n}페이지 ${step === 'ocr' ? '글자 인식 중…' : '읽는 중…'}`);
        },
      });
      if (active.current !== run) return;
      const { totalPages } = scanned;
      const pages = previous ? recoverScanPages(previous.pages, scanned.pages, range) : scanned.pages;
      if (!pages || (previous && (previous.url !== lastUrl.current || previous.totalPages !== totalPages))) {
        setError('다시 인식한 결과를 이전 결과와 맞출 수 없습니다. 이전 결과는 그대로입니다.');
        return;
      }
      if (previous && pages === previous.pages) {
        setNotice('이번에는 더 읽어낸 글자가 없습니다. 이전 결과는 그대로입니다.');
        return;
      }
      if (!pages.some(page => 'text' in page)) {
        setError(pages.some(page => page.state === 'failed')
          ? '페이지를 처리하지 못했습니다. 작은 범위로 다시 시도해 주세요.'
          : '선택한 페이지에서 글자를 인식하지 못했습니다. 페이지 범위나 회전을 확인해 주세요.');
        return;
      }
      const markdown = scanMarkdown(pages);
      const blob = new Blob([markdown], { type: markdownMime });
      const url = URL.createObjectURL(blob);
      const needsReview = pages.some(scanPageNeedsReview);
      const sameDocument = documentIsCurrent && !isExample && result && !result.isExample &&
        result.totalPages === totalPages && result.url === lastUrl.current;
      const continuing = source.kind === 'own' && sameDocument &&
        !result.needsReview && result.range.end + 1 === range.start;
      const replacingCurrent = sameDocument && result.range.start === range.start && result.range.end === range.end;
      if (continuing) {
        archive(result);
      } else if (lastUrl.current) {
        URL.revokeObjectURL(lastUrl.current);
      }
      if (!continuing && !replacingCurrent) clearHistory();
      const name = directPdfOutputName(file.name, range).replace(/\.md$/, scanMode === 'all-image' ? '-scan-full.md' : '-scan.md');
      const nextResult = { markdown, pages, url, blob, bytes: blob.size, name: previous?.name ?? name,
        isExample, mode: scanMode, rotation: scanRotation, range, totalPages, needsReview };
      const combinedRange = needsReview ? null : combinedScanRange(historyRef.current.ranges, nextResult);
      replaceBundle(combinedRange ? {
        range: combinedRange,
        name: directPdfOutputName(file.name, combinedRange).replace(/\.md$/, '-scan-combined.md'),
        url: URL.createObjectURL(new Blob([
          ...historyRef.current.ranges.flatMap(entry => [entry.blob, '\n']), blob,
        ], { type: markdownMime })),
      } : undefined);
      lastUrl.current = url;
      setResult(nextResult);
      setDocumentIsCurrent(!isExample);
      setNotice(needsReview
        ? previous ? '일부 페이지를 더 읽었습니다. 남은 페이지는 아래에서 확인하세요.'
          : '처리했습니다. 글자가 없거나 재확인이 필요한 페이지는 아래에서 확인하세요.'
        : previous ? '확인이 필요했던 페이지를 읽어 전체 결과를 준비했습니다.'
          : isExample ? '예제 변환을 완료했습니다.' : '마크다운을 준비했습니다.');
      if (previous) {
        if (!needsReview) analytics.scannedPdfRetryReady();
      } else if (pages.some(page => page.state === 'recognized') && (scanMode === 'auto' || !needsReview)) {
        if (isExample) analytics.pdfScanExampleReady();
        else analytics.pdfScanReady();
      }
    } catch (reason) {
      if (active.current === run) setError(reason instanceof ScanExampleError ? reason.message : describeScanError(reason));
    } finally {
      if (active.current === run) {
        clearTimeout(run.timer);
        active.current = null;
        setStage('');
      }
    }
  }

  const nextRange = file && result && documentIsCurrent && !result.isExample && !result.needsReview
    ? nextScanRange(result.range, result.totalPages) : null;

  function continueScan() {
    if (!file || !nextRange || active.current) return;
    setStart(String(nextRange.start));
    setEnd(String(nextRange.end));
    analytics.scannedPdfNextRange();
    void runScan({ kind: 'own', file, range: nextRange, rotation, mode });
  }

  const retryNumbers = file && result && documentIsCurrent && !result.isExample && result.needsReview
    ? result.pages.filter(scanPageNeedsReview).map(page => page.number) : [];

  function retryPages() {
    if (!file || !result || !retryNumbers.length || active.current) return;
    analytics.scannedPdfRetryClick();
    void runScan({ kind: 'retry', file, previous: result, numbers: retryNumbers });
  }

  const cancel = () => {
    stop();
    setStage('');
    setNotice('취소했습니다. 이전 결과는 그대로입니다.');
  };

  return (
    <>
      <section className="guide-section" aria-labelledby="scan-input-heading">
        <h2 id="scan-input-heading">스캔 PDF 선택</h2>
        <div className="guide-note mb-6" aria-labelledby="scan-example-heading">
          <h3 id="scan-example-heading">내 PDF 없이 먼저 써보기</h3>
          <p>한 장짜리 가상 회의록의 한글과 영어를 실제로 인식합니다.</p>
          {result && !result.isExample ? (
            <>
              <p>내 PDF 결과를 남겨 두고 새 탭에서 예제를 체험할 수 있습니다.</p>
              <a href="/tools/scanned-pdf-to-markdown#scan-example-heading" target="_blank" rel="noopener noreferrer"
                className="guide-button guide-button-secondary w-fit">예제 열기 (새 탭)</a>
            </>
          ) : (
            <>
              <p>예제를 눌러도 선택한 내 파일이나 페이지 범위는 바뀌지 않습니다.</p>
              <button type="button" className="guide-button guide-button-secondary w-fit disabled:opacity-50" disabled={!!stage}
                onClick={() => void runScan({ kind: 'example' })}>예제 스캔 PDF 변환해 보기</button>
            </>
          )}
        </div>
        <form className="grid gap-4" onSubmit={submit}>
          <fieldset className="grid min-w-0 gap-4" disabled={!!stage}>
            <label className="grid gap-1">PDF 파일
              <input className={field} type="file" accept=".pdf,application/pdf" onChange={event => {
                stop();
                setStage('');
                setFile(event.currentTarget.files?.[0]);
                setDocumentIsCurrent(false);
                clearHistory();
                setError('');
                setNotice('');
              }} />
            </label>
            <div className="grid min-w-0 grid-cols-2 gap-3">
              <label className="grid gap-1">시작 페이지
                <input className={field} type="number" min={1} max={2000} step={1} inputMode="numeric" required value={start} onChange={event => setStart(event.currentTarget.value)} />
              </label>
              <label className="grid gap-1">끝 페이지 (선택)
                <input className={field} type="number" min={1} max={2000} step={1} inputMode="numeric" value={end} onChange={event => setEnd(event.currentTarget.value)} />
              </label>
            </div>
            <label className="grid gap-1">이미지 페이지 회전 (시계 방향)
              <select className={field} value={rotation} onChange={event => setRotation(Number(event.currentTarget.value) as ScanRotation)}>
                <option value={0}>회전하지 않음</option>
                <option value={90}>90°</option>
                <option value={180}>180°</option>
                <option value={270}>270°</option>
              </select>
            </label>
            <div>
              <label className="flex min-h-11 w-fit items-center gap-2 font-medium">
                <input type="checkbox" id="scan-all-image" aria-describedby="scan-all-image-help"
                  checked={mode === 'all-image'} onChange={event => setMode(event.currentTarget.checked ? 'all-image' : 'auto')} />
                텍스트가 있어도 페이지 전체 OCR
              </label>
              <p id="scan-all-image-help" className="text-sm">페이지 번호만 복사되고 본문은 이미지라면 이 옵션을 켜세요. 선택한 페이지를 이미지로 읽으므로 시간이 더 걸리고 글자 인식이 원본과 다를 수 있습니다.</p>
            </div>
            <p className="text-sm">원본의 첫 장은 1입니다. 끝을 비우면 한 장만 처리합니다. 기울거나 옆으로 누운 스캔은 회전을 바꿔 다시 시도하세요.</p>
            <button className="guide-button guide-button-primary w-fit disabled:opacity-50" type="submit" disabled={!file}>글자 인식 시작</button>
          </fieldset>
          {!!stage && <button className="guide-button guide-button-secondary w-fit" type="button" onClick={cancel}>취소</button>}
        </form>
        <p role="status" aria-live="polite">{stage || notice}</p>
        {error && <p role="alert">{error}</p>}
      </section>
      {result && (
        <section className="guide-section" aria-labelledby="scan-result-heading">
          <h2 id="scan-result-heading">{result.isExample ? '예제 변환 결과' : '마지막 변환 결과'}</h2>
          <p className="break-all">{result.name}</p>
          {!result.isExample && <p className="text-sm">원본 {result.totalPages}페이지 중 {scanRangeLabel(result.range)}</p>}
          {result.mode === 'all-image' && <p className="text-sm">이 결과는 페이지 전체 OCR로 처리했습니다.</p>}
          {result.pages.some(page => page.state === 'original-fallback') && <p className="guide-note">
            OCR을 완료하지 못한 페이지는 원본에서 읽을 수 있던 글자만 담았습니다. 이미지 속 글자는 포함되지 않았습니다.
          </p>}
          <ul className="guide-bullets">
            {result.pages.map(page => <li key={page.number}>원본 {page.number}페이지: {scanPageLabel(page.state)}</li>)}
          </ul>
          <div className="mb-4 grid items-start gap-2 sm:grid-cols-[auto_1fr]">
            <a href={result.url} download={result.name} className="guide-button guide-button-primary justify-self-start">마크다운 받기 (.md)</a>
            <CopyMarkdownResult key={result.url} markdown={result.markdown} disabled={!!stage} />
          </div>
          {documentIsCurrent && !result.isExample && !stage && <ScanDocumentExport key={result.url} pages={result.pages} markdownName={result.name} />}
          {(history.ranges.length > 0 || history.trimmed) && !result.isExample && <div className="guide-note mb-3">
            <p>이 탭에서 같은 PDF를 이어서 인식한 최근 범위입니다. 새 파일이나 다른 범위를 시작하기 전에 필요한 결과를 받으세요.</p>
            {history.trimmed && <p className="text-sm">보관 한도에 도달해 일부 이전 범위는 이 목록에 없습니다.</p>}
            {bundle ? <a className="guide-button guide-button-secondary mt-2 max-w-full" href={bundle.url} download={bundle.name}>
              {scanRangeLabel(bundle.range)} 합본 받기 (.md)
            </a> : history.ranges.length > 0 && <p className="text-sm">
              {result.needsReview ? '확인이 필요한 페이지를 다시 인식하면 합본을 받을 수 있습니다.' :
                '합본은 최대 2 MB입니다. 아래에서 각 범위를 따로 받을 수 있습니다.'}
            </p>}
            {history.ranges.length > 0 && <ul className="guide-bullets">
              {history.ranges.map(entry => <li key={entry.url}><a href={entry.url} download={entry.name}>
                이전 {scanRangeLabel(entry.range)} 마크다운 받기
              </a></li>)}
            </ul>}
          </div>}
          {!!retryNumbers.length && <div className="my-3 grid gap-2">
            <button type="button" className="guide-button guide-button-secondary w-fit disabled:opacity-50" disabled={!!stage}
              onClick={retryPages}>확인이 필요한 {retryNumbers.length}페이지만 다시 인식</button>
            <p className="text-sm">이 결과와 같은 회전·인식 설정으로 다시 읽습니다. 이미 읽은 페이지는 그대로 둡니다.</p>
          </div>}
          {nextRange && <div className="my-3 grid gap-2">
            <button type="button" className="guide-button guide-button-secondary w-fit disabled:opacity-50" disabled={!!stage}
              onClick={continueScan}>다음 {scanRangeLabel(nextRange)} 인식</button>
            <p className="text-sm">같은 파일의 끝까지 이어서 인식할 수 있습니다. 최근 10개 범위까지 보관하며 합본은 최대 2 MB입니다.</p>
          </div>}
          <label className="grid gap-1">마크다운 원문
            <textarea className={field + ' min-h-48 font-mono'} value={result.markdown} readOnly />
          </label>
        </section>
      )}
      <section className="guide-section">
        <h2>글자를 선택할 수 있는 PDF인가요?</h2>
        <p><Link href="/tools/pdf-to-markdown" className="guide-editor-link">일반 PDF → 마크다운</Link>에서 더 많은 페이지와 단순한 표를 한 번에 변환할 수 있습니다.</p>
      </section>
    </>
  );
}
