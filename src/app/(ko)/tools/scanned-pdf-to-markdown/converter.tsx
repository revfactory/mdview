'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import Link from 'next/link';
import { CopyMarkdownResult } from '@/components/growth/copy-markdown-result';
import { ScanDocumentExport } from './document-export';
import { localePaths, type ToolLocale } from '@/lib/locale-paths';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { analytics } from '@/lib/analytics';
import { directPdfOutputName } from '@/lib/pdf-direct';
import { supportsScanOfficeExport } from '@/lib/pdf-scan-document';
import { describeScanError, probeScanPdfPageCount, scanPdf } from '@/lib/pdf-scan';
import { loadScanExample, ScanExampleError } from '@/lib/pdf-scan-example';
import {
  combinedScanRange, nextScanRange, recoverScanPages, retainPriorScanRanges, scanMarkdown, scanPageLabel, scanPlainText,
  scanPageNeedsReview, scanRangeLabel, SCAN_DEADLINE_MS, SCAN_MAX_BYTES, SCAN_MAX_SOURCE_PAGES, validScanRange,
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
  totalPages: number; needsReview: boolean; plainText?: Download & { content: string };
};
type Source = { kind: 'example' } |
  { kind: 'own'; file: File; range: ScanRange; rotation: ScanRotation; mode: ScanMode } |
  { kind: 'retry'; file: File; previous: Result; numbers: number[] };
type Run = { controller: AbortController; timer: number };

export type ScanHandoff = { file: File; range: ScanRange };

interface ScanConverterProps {
  locale?: ToolLocale;
  handoff?: ScanHandoff;
  officeFormat?: 'docx' | 'hwpx';
  onEditorSavePending?: (pending: boolean) => void;
}

export function ScanConverter({ locale = 'ko', handoff, officeFormat, onEditorSavePending }: ScanConverterProps) {
  const en = locale === 'en';
  const ui = (ko: string, english: string) => en ? english : ko;
  const [file, setFile] = useState<File | undefined>(handoff?.file);
  const [start, setStart] = useState(handoff ? String(handoff.range.start) : '1');
  const [end, setEnd] = useState(handoff ? String(handoff.range.end) : '');
  const [rotation, setRotation] = useState<ScanRotation>(0);
  const [mode, setMode] = useState<ScanMode>(handoff ? 'all-image' : 'auto');
  const [pageCount, setPageCount] = useState<number>();
  const [stage, setStage] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result>();
  const [documentIsCurrent, setDocumentIsCurrent] = useState(false);
  const [officeResult, setOfficeResult] = useState<Pick<Result, 'url' | 'name' | 'pages'>>();
  const officeEnabled = !!officeFormat || supportsScanOfficeExport(locale, !!handoff);
  const [history, setHistory] = useState<PriorHistory>({ ranges: [], trimmed: false });
  const historyRef = useRef(history);
  const [bundle, setBundle] = useState<ScanBundle>();
  const bundleUrl = useRef<string | null>(null);
  const active = useRef<Run | null>(null);
  const lastUrl = useRef<string | null>(null);
  const lastTextUrl = useRef<string | null>(null);
  const { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked } = useOpenConvertedMarkdown('scan-pdf', locale);
  const canEdit = (!handoff || !!onEditorSavePending) && !officeFormat && documentIsCurrent && result && !result.isExample && !result.needsReview;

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
    if (lastTextUrl.current) URL.revokeObjectURL(lastTextUrl.current);
    if (bundleUrl.current) URL.revokeObjectURL(bundleUrl.current);
    for (const entry of historyRef.current.ranges) URL.revokeObjectURL(entry.url);
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (active.current || locked.current || !file) return;
    const range = { start: Number(start), end: Number(end || start) };
    setError('');
    setNotice('');
    if (!validScanRange(range)) {
      setError(ui('원본의 페이지 번호를 입력하세요. 한 번에 최대 5페이지까지 처리합니다.', "Enter page numbers from the original PDF. You can process up to five pages at a time."));
      return;
    }
    if (file.size > SCAN_MAX_BYTES) {
      setError(ui('25 MB 이하의 PDF만 열 수 있습니다.', "Choose a PDF up to 25 MB."));
      return;
    }
    if (pageCount !== undefined && range.end > pageCount) {
      setError(ui(`이 PDF는 ${pageCount}페이지입니다. 범위를 확인하세요.`,
        `The selected page is outside this PDF (${pageCount} ${pageCount === 1 ? 'page' : 'pages'}).`));
      return;
    }
    await runScan({ kind: 'own', file, range, rotation, mode });
  }

  async function checkPageCount() {
    if (!file || active.current || locked.current) return;
    setError('');
    setNotice('');
    const controller = new AbortController();
    const run = { controller, timer: window.setTimeout(() => {
      if (active.current !== run) return;
      stop();
      setStage('');
      setError(ui('페이지 수 확인에 시간이 오래 걸립니다. 다시 시도해 주세요.', 'Checking the page count took too long. Try again.'));
    }, 15_000) };
    active.current = run;
    setStage(ui('페이지 수 확인 중…', 'Checking page count…'));
    try {
      const count = await probeScanPdfPageCount(file, controller.signal);
      if (active.current === run) {
        setPageCount(count);
        setNotice(ui(`선택한 PDF는 총 ${count}페이지입니다.`, `The selected PDF has ${count} ${count === 1 ? 'page' : 'pages'}.`));
      }
    } catch (reason) {
      if (active.current === run) setError(describeScanError(reason, locale));
    } finally {
      if (active.current === run) {
        clearTimeout(run.timer);
        active.current = null;
        setStage('');
      }
    }
  }

  async function runScan(source: Source) {
    const isExample = source.kind === 'example';
    if (active.current || locked.current || (isExample && result && !result.isExample)) return;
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
      setError(isExample ? ui('예제 처리 시간이 길어 중단했습니다. 연결을 확인하고 다시 시도해 주세요.', "The example took too long. Check your connection and try again.") : ui('처리 시간이 길어 중단했습니다. 페이지 수를 줄여 다시 시도해 주세요.', "The scan took too long. Try a smaller page range."));
    }, SCAN_DEADLINE_MS) };
    active.current = run;
    setStage(isExample ? ui('스캔 예제를 불러오는 중…', "Loading the sample PDF…") : ui('PDF를 여는 중…', "Opening the PDF…"));
    try {
      const file = source.kind === 'example' ? await loadScanExample(controller.signal) : source.file;
      const scanned = await scanPdf(file, {
        signal: controller.signal, range, rotation: scanRotation, mode: scanMode,
        retry: source.kind === 'retry' ? { numbers: source.numbers, totalPages: source.previous.totalPages } : undefined,
        progress: (n, step) => {
          if (active.current === run) setStage(ui(`원본 ${n}페이지 ${step === 'ocr' ? '글자 인식 중…' : '읽는 중…'}`,
            `Page ${n}: ${step === 'ocr' ? 'recognizing text…' : 'reading…'}`));
        },
      });
      if (active.current !== run) return;
      const { totalPages } = scanned;
      if (!isExample) setPageCount(totalPages);
      const pages = previous ? recoverScanPages(previous.pages, scanned.pages, range) : scanned.pages;
      if (!pages || (previous && (previous.url !== lastUrl.current || previous.totalPages !== totalPages))) {
        setError(ui('다시 인식한 결과를 이전 결과와 맞출 수 없습니다. 이전 결과는 그대로입니다.', "The retried pages did not match the previous result. Your previous result is unchanged."));
        return;
      }
      if (previous && pages === previous.pages) {
        setNotice(ui('이번에는 더 읽어낸 글자가 없습니다. 이전 결과는 그대로입니다.', "The retry did not recover more text. Your previous result is unchanged."));
        return;
      }
      if (!pages.some(page => 'text' in page)) {
        setError(pages.some(page => page.state === 'failed')
          ? ui('페이지를 처리하지 못했습니다. 작은 범위로 다시 시도해 주세요.', "Could not process the pages. Try a smaller page range.")
          : ui('선택한 페이지에서 글자를 인식하지 못했습니다. 페이지 범위나 회전을 확인해 주세요.', "No text was recognized on these pages. Check the page range and rotation."));
        return;
      }
      const markdown = scanMarkdown(pages, locale);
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
      const name = directPdfOutputName(en && isExample ? 'MDView-sample-scan.pdf' : file.name, range).replace(/\.md$/, scanMode === 'all-image' ? '-scan-full.md' : '-scan.md');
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
      // Keep TXT bound to the same result as the Markdown, never to a newly chosen file.
      let plainText: Result['plainText'];
      if (!officeFormat) {
        try {
          const content = scanPlainText(pages, locale);
          const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
          plainText = { content, url, name: nextResult.name.replace(/\.md$/, '.txt') };
        } catch { /* The Markdown result is still available. */ }
      }
      if (lastTextUrl.current) URL.revokeObjectURL(lastTextUrl.current);
      lastTextUrl.current = plainText?.url ?? null;
      lastUrl.current = url;
      discardSavedResult();
      clearOpenError();
      setResult({ ...nextResult, plainText });
      if (officeEnabled && !isExample && !needsReview) {
        setOfficeResult({ url, name: nextResult.name, pages });
      }
      setDocumentIsCurrent(!isExample);
      setNotice(needsReview
        ? previous ? ui('일부 페이지를 더 읽었습니다. 남은 페이지는 아래에서 확인하세요.', "More pages were processed. Check the remaining pages below.")
          : ui('처리했습니다. 글자가 없거나 재확인이 필요한 페이지는 아래에서 확인하세요.', "Processing finished. Check the pages with no text or that need review below.")
        : previous ? ui('확인이 필요했던 페이지를 읽어 전체 결과를 준비했습니다.', "The pages that needed review were retried. The full result is ready.")
          : isExample ? ui('예제 변환을 완료했습니다.', "The sample is ready.") : ui('마크다운을 준비했습니다.', "Your Markdown is ready."));
      if (previous) {
        if (!needsReview) analytics.scannedPdfRetryReady();
      } else if (pages.some(page => page.state === 'recognized') && (scanMode === 'auto' || !needsReview)) {
        if (isExample) analytics.pdfScanExampleReady();
        else analytics.pdfScanReady();
      }
    } catch (reason) {
      if (active.current === run) setError(reason instanceof ScanExampleError
        ? ui(reason.message, 'Could not load the sample. Try again or choose your own PDF.')
        : describeScanError(reason, locale));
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
    if (!file || !nextRange || active.current || locked.current) return;
    setStart(String(nextRange.start));
    setEnd(String(nextRange.end));
    analytics.scannedPdfNextRange();
    void runScan({ kind: 'own', file, range: nextRange, rotation, mode });
  }

  const retryNumbers = file && result && documentIsCurrent && !result.isExample && result.needsReview
    ? result.pages.filter(scanPageNeedsReview).map(page => page.number) : [];

  function retryPages() {
    if (!file || !result || !retryNumbers.length || active.current || locked.current) return;
    analytics.scannedPdfRetryClick();
    void runScan({ kind: 'retry', file, previous: result, numbers: retryNumbers });
  }

  const cancel = () => {
    stop();
    setStage('');
    setNotice(ui('취소했습니다. 이전 결과는 그대로입니다.', "Cancelled. Your previous result is unchanged."));
  };

  return (
    <>
      <section className="guide-section" aria-labelledby="scan-input-heading">
        <h2 id="scan-input-heading">{handoff ? ui("선택한 PDF 글자 인식", "Recognize text in your selected PDF") : ui("스캔 PDF 선택", "Choose a scanned PDF")}</h2>
        {handoff && <p className="mb-4 break-all">{ui(`선택한 파일: ${handoff.file.name}`, `Selected file: ${handoff.file.name}`)}</p>}
        {!handoff && <div className="guide-note mb-6" aria-labelledby="scan-example-heading">
          <h3 id="scan-example-heading">{ui("내 PDF 없이 먼저 써보기", "Try it without a file")}</h3>
          <p>{ui("한 장짜리 가상 회의록의 한글과 영어를 실제로 인식합니다.", "Recognize Korean and English text in a one-page sample meeting note.")}</p>
          {result && !result.isExample ? (
            <>
              <p>{ui("내 PDF 결과를 남겨 두고 새 탭에서 예제를 체험할 수 있습니다.", "Try the example in a new tab to keep your own result here.")}</p>
              <a href={localePaths.scannedPdfToMarkdown[locale] + "#scan-example-heading"} target="_blank" rel="noopener noreferrer"
                className="guide-button guide-button-secondary w-fit">{ui("예제 열기 (새 탭)", "Open sample (new tab)")}</a>
            </>
          ) : (
            <>
              <p>{ui("예제를 눌러도 선택한 내 파일이나 페이지 범위는 바뀌지 않습니다.", "The example does not change your selected file or page range.")}</p>
              <button type="button" className="guide-button guide-button-secondary w-fit disabled:opacity-50" disabled={!!stage || opening}
                onClick={() => void runScan({ kind: 'example' })}>{ui("예제 스캔 PDF 변환해 보기", "Try the sample scanned PDF")}</button>
            </>
          )}
        </div>}
        <form className="grid gap-4" onSubmit={submit}>
          <fieldset className="grid min-w-0 gap-4" disabled={!!stage || opening}>
            {!handoff && <label className="grid gap-1">{ui("PDF 파일", "PDF file")}
              <input className={field} type="file" accept=".pdf,application/pdf" onChange={event => {
                if (locked.current) return;
                stop();
                clearOpenError();
                discardSavedResult();
                setStage('');
                setFile(event.currentTarget.files?.[0]);
                setPageCount(undefined);
                setDocumentIsCurrent(false);
                clearHistory();
                setError('');
                setNotice('');
              }} />
            </label>}
            {file && <div className="flex flex-wrap items-center gap-2">
              {pageCount === undefined ? <button className="guide-button guide-button-secondary w-fit" type="button"
                onClick={() => void checkPageCount()}>{ui('전체 페이지 수 확인', 'Check total pages')}</button>
                : <p id="scan-page-count" className="text-sm">{ui(`선택한 PDF: 총 ${pageCount}페이지`,
                  `Selected PDF: ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}`)}</p>}
            </div>}
            <div className="grid min-w-0 grid-cols-2 gap-3">
              <label className="grid gap-1">{ui("시작 페이지", "Start page")}
                <input className={field} type="number" min={1} max={pageCount ?? SCAN_MAX_SOURCE_PAGES} aria-describedby={pageCount === undefined ? undefined : "scan-page-count"} step={1} inputMode="numeric" required value={start} onChange={event => setStart(event.currentTarget.value)} />
              </label>
              <label className="grid gap-1">{ui("끝 페이지 (선택)", "End page (optional)")}
                <input className={field} type="number" min={1} max={pageCount ?? SCAN_MAX_SOURCE_PAGES} aria-describedby={pageCount === undefined ? undefined : "scan-page-count"} step={1} inputMode="numeric" value={end} onChange={event => setEnd(event.currentTarget.value)} />
              </label>
            </div>
            <label className="grid gap-1">{ui("이미지 페이지 회전 (시계 방향)", "Image rotation (clockwise)")}
              <select className={field} value={rotation} onChange={event => setRotation(Number(event.currentTarget.value) as ScanRotation)}>
                <option value={0}>{ui("회전하지 않음", "No rotation")}</option>
                <option value={90}>90°</option>
                <option value={180}>180°</option>
                <option value={270}>270°</option>
              </select>
            </label>
            <div>
              <label className="flex min-h-11 w-fit items-center gap-2 font-medium">
                <input type="checkbox" id="scan-all-image" aria-describedby="scan-all-image-help"
                  checked={mode === 'all-image'} onChange={event => setMode(event.currentTarget.checked ? 'all-image' : 'auto')} />
                {ui("텍스트가 있어도 페이지 전체 OCR", "Use full-page OCR even if the PDF contains text")}
              </label>
              <p id="scan-all-image-help" className="text-sm">{ui("페이지 번호만 복사되고 본문은 이미지라면 이 옵션을 켜세요. 선택한 페이지를 이미지로 읽으므로 시간이 더 걸리고 글자 인식이 원본과 다를 수 있습니다.", "Turn this on if you only get page numbers or headings and the body is a scan. This reads the whole page as an image and can take longer. Check the result against the original.")}</p>
            </div>
            <p className="text-sm">{ui("원본의 첫 장은 1입니다. 끝을 비우면 한 장만 처리합니다. 기울거나 옆으로 누운 스캔은 회전을 바꿔 다시 시도하세요.", "The first page is 1. Leave the end blank for one page. Change the rotation if the scan is sideways.")}</p>
            <button className="guide-button guide-button-primary w-fit disabled:opacity-50" type="submit" disabled={!file}>{ui("글자 인식 시작", "Start text recognition")}</button>
          </fieldset>
          {!!stage && <button className="guide-button guide-button-secondary w-fit" type="button" onClick={cancel}>{ui("취소", "Cancel")}</button>}
        </form>
        <p role="status" aria-live="polite">{stage || notice}</p>
        {error && <p role="alert">{error}</p>}
      </section>
      {result && (
        <section className="guide-section" aria-labelledby="scan-result-heading">
          <h2 id="scan-result-heading">{result.isExample ? ui('예제 변환 결과', "Sample result") : ui('마지막 변환 결과', "Latest result")}</h2>
          <p className="break-all">{result.name}</p>
          {!result.isExample && !documentIsCurrent && <p className="text-sm">{ui(
            '아래는 이전 PDF의 결과입니다. 새 PDF의 인식이 완료되면 바뀝니다.',
            'This result is from the previous PDF. It changes when recognition finishes for the new PDF.',
          )}</p>}
          {!result.isExample && <p className="text-sm">{ui(`원본 ${result.totalPages}페이지 중 ${scanRangeLabel(result.range)}`,
            `${scanRangeLabel(result.range, locale)} of ${result.totalPages}`)}</p>}
          {result.mode === 'all-image' && <p className="text-sm">{ui("이 결과는 페이지 전체 OCR로 처리했습니다.", "Full-page OCR was used for this result.")}</p>}
          {result.pages.some(page => page.state === 'original-fallback') && <p className="guide-note">
            {ui("OCR을 완료하지 못한 페이지는 원본에서 읽을 수 있던 글자만 담았습니다. 이미지 속 글자는 포함되지 않았습니다.", "Where OCR did not finish, only selectable PDF text was kept. Text in those images is missing.")}
          </p>}
          <ul className="guide-bullets">
            {result.pages.map(page => <li key={page.number}>{ui(`원본 ${page.number}페이지`, `Page ${page.number}`)}: {scanPageLabel(page.state, locale)}</li>)}
          </ul>
          <div className="mb-4 flex flex-wrap items-start gap-2">
            <a href={result.url} download={result.name} className="guide-button guide-button-primary justify-self-start">{ui("마크다운 받기 (.md)", "Download Markdown (.md)")}</a>
            <CopyMarkdownResult key={result.url} markdown={result.markdown} locale={locale} disabled={!!stage || opening} />
            {result.plainText && <>
              <a href={result.plainText.url} download={result.plainText.name}
                className="guide-button guide-button-secondary">{ui('일반 텍스트 받기 (.txt)', 'Download plain text (.txt)')}</a>
              <CopyMarkdownResult key={result.plainText.url} kind="plain" markdown={result.plainText.content} locale={locale}
                label={ui('일반 텍스트 복사', 'Copy plain text')} disabled={!!stage || opening} />
            </>}
          </div>
          {canEdit && <div className="mb-4 grid gap-2">
            <button type="button" className="guide-button guide-button-secondary w-fit disabled:opacity-50"
              disabled={!!stage || opening} aria-describedby="scan-edit-storage" onClick={async () => {
                if (active.current || locked.current || lastUrl.current !== result.url) return;
                onEditorSavePending?.(true);
                try {
                  await openInEditor(result);
                } finally {
                  onEditorSavePending?.(false);
                }
              }}>{opening ? ui('문서를 저장하는 중…', 'Saving Markdown…') : ui('편집기에서 열기', 'Save and open in the Korean editor')}</button>
            <p id="scan-edit-storage" className="text-sm">{ui(
              '인식한 페이지의 마크다운만 현재 브라우저에 새 문서로 저장합니다. 원본 PDF는 저장하지 않습니다.' + (handoff ? ' 앞서 만든 마크다운과 합치지 않습니다.' : ''),
              'Saves only the Markdown from this recognition result as a new document in this browser. The editor is in Korean. ' +
                (handoff ? 'This does not save the PDF or merge with the earlier conversion.' : 'This does not save the PDF.'),
            )}</p>
            {openError && <p role="alert" className="guide-note">{openError}</p>}
          </div>}
          {officeEnabled && !result.isExample && result.needsReview && (
            <ScanDocumentExport key={result.url} pages={result.pages} markdownName={result.name}
              locale={locale} requestedFormat={officeFormat} scanPending={!!stage} />
          )}
          {officeEnabled && officeResult && !result.isExample && (
            <ScanDocumentExport key={officeResult.url} pages={officeResult.pages} markdownName={officeResult.name}
              locale={locale} requestedFormat={officeFormat} scanPending={!!stage}
              previousDownloadsOnly={officeResult.url !== result.url} />
          )}
          {(history.ranges.length > 0 || history.trimmed) && !result.isExample && <div className="guide-note mb-3">
            <p>{ui("이 탭에서 같은 PDF를 이어서 인식한 최근 범위입니다. 새 파일이나 다른 범위를 시작하기 전에 필요한 결과를 받으세요.", "These are recent ranges from the same PDF in this tab. Download anything you need before starting another file or range.")}</p>
            {history.trimmed && <p className="text-sm">{ui("보관 한도에 도달해 일부 이전 범위는 이 목록에 없습니다.", "Some earlier ranges are no longer listed because the history limit was reached.")}</p>}
            {bundle ? <a className="guide-button guide-button-secondary mt-2 max-w-full" href={bundle.url} download={bundle.name}>
              {ui(`${scanRangeLabel(bundle.range)} 합본 받기 (.md)`,
                `Download combined Markdown (${scanRangeLabel(bundle.range, locale)})`)}
            </a> : history.ranges.length > 0 && <p className="text-sm">
              {result.needsReview ? ui('확인이 필요한 페이지를 다시 인식하면 합본을 받을 수 있습니다.', "Retry the pages that need review to make a combined file.") :
                ui('합본은 최대 2 MB입니다. 아래에서 각 범위를 따로 받을 수 있습니다.', "Combined output is limited to 2 MB. Download the ranges separately below.")}
            </p>}
            {history.ranges.length > 0 && <ul className="guide-bullets">
              {history.ranges.map(entry => <li key={entry.url}><a href={entry.url} download={entry.name}>
                {ui(`이전 ${scanRangeLabel(entry.range)} 마크다운 받기`, `Download Markdown for ${scanRangeLabel(entry.range, locale)}`)}
              </a></li>)}
            </ul>}
          </div>}
          {!!retryNumbers.length && <div className="my-3 grid gap-2">
            <button type="button" className="guide-button guide-button-secondary w-fit disabled:opacity-50" disabled={!!stage || opening}
              onClick={retryPages}>{ui(`확인이 필요한 ${retryNumbers.length}페이지만 다시 인식`, `Retry ${retryNumbers.length} ${retryNumbers.length === 1 ? "page" : "pages"} needing review`)}</button>
            <p className="text-sm">{ui("이 결과와 같은 회전·인식 설정으로 다시 읽습니다. 이미 읽은 페이지는 그대로 둡니다.", "This uses the same rotation and recognition settings. Pages that were already read stay unchanged.")}</p>
          </div>}
          {nextRange && <div className="my-3 grid gap-2">
            <button type="button" className="guide-button guide-button-secondary w-fit disabled:opacity-50" disabled={!!stage || opening}
              onClick={continueScan}>{ui(`다음 ${scanRangeLabel(nextRange)} 인식`, `Continue with ${scanRangeLabel(nextRange, locale)}`)}</button>
            <p className="text-sm">{ui("같은 파일의 끝까지 이어서 인식할 수 있습니다. 최근 10개 범위까지 보관하며 합본은 최대 2 MB입니다.", "Continue until the end of the PDF. This tab keeps up to ten recent ranges. Combined output is limited to 2 MB.")}</p>
          </div>}
          <label className="grid gap-1">{ui("마크다운 원문", "Markdown source")}
            <textarea className={field + ' min-h-48 font-mono'} value={result.markdown} readOnly />
          </label>
        </section>
      )}
      {!handoff && <section className="guide-section">
        <h2>{ui("글자를 선택할 수 있는 PDF인가요?", "Can you select the text in your PDF?")}</h2>
        <p><Link href={localePaths.pdfToMarkdown[locale]} className="guide-editor-link">{ui("일반 PDF → 마크다운", "Text PDF to Markdown")}</Link>{ui("에서 더 많은 페이지와 단순한 표를 한 번에 변환할 수 있습니다.", " can handle more pages and simple tables in one conversion.")}</p>
      </section>}
    </>
  );
}
