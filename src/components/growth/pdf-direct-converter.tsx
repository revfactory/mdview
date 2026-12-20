'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import type { ScanHandoff } from '@/app/(ko)/tools/scanned-pdf-to-markdown/converter';
import { ocrHandoffRange, ocrMissingTextRange } from '@/lib/pdf-scan-output';
import { localePaths } from '@/lib/locale-paths';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { CopyMarkdownResult } from '@/components/growth/copy-markdown-result';
import { analytics } from '@/lib/analytics';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { PDF_DIRECT_MAX_PAGES, canOpenLargerPdfInReader, convertDirectPdf, describeDirectPdfFailure, directPdfMetaError, directPdfOutputName, probeDirectPdfPageCount, type PdfDirectFailure, type PdfDirectRange } from '@/lib/pdf-direct';
import { pdfColumnNotice, pdfCoverageNotice } from '@/lib/pdf-to-markdown';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';

type Result = { name: string; url: string; markdown: string; coverage?: string; columnNotice?: string; supportsOcr: boolean };
type Stage = { name: string; completed: number; total?: number };
const ScanConverter = dynamic(() => import('@/app/(ko)/tools/scanned-pdf-to-markdown/converter').then(module => module.ScanConverter));

export function PdfDirectConverter({ locale = 'ko' }: { locale?: 'ko' | 'en' }) {
  const english = locale === 'en';
  const t = (ko: string, en: string) => english ? en : ko;
  const { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked } = useOpenConvertedMarkdown('pdf', locale);
  const current = useRef<AbortController | null>(null);
  const rangeProbe = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const [stage, setStage] = useState<Stage>();
  const [result, setResult] = useState<Result>();
  const [stale, setStale] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState<PdfDirectFailure>();
  const [passwordRetry, setPasswordRetry] = useState<File>();
  const passwordInput = useRef<HTMLInputElement>(null);
  const [selected, setSelected] = useState<File>();
  const [selectionError, setSelectionError] = useState<{ message: string; reader?: boolean }>();
  const [twoColumns, setTwoColumns] = useState(false);
  const [pageHeadings, setPageHeadings] = useState(false);
  const [chooseRange, setChooseRange] = useState(false);
  const [fromPage, setFromPage] = useState('1');
  const [toPage, setToPage] = useState('');
  const [scanSource, setScanSource] = useState<ScanHandoff>();
  const [scanOpen, setScanOpen] = useState(false);
  const [scanSaving, setScanSaving] = useState(false);
  const scanSaveLock = useRef(false);
  const scanPanel = useRef<HTMLElement>(null);
  const scanButton = useRef<HTMLButtonElement>(null);
  const closeScanButton = useRef<HTMLButtonElement>(null);
  const keyboardOpenedScan = useRef(false);
  const [pageCount, setPageCount] = useState<number>();
  const rangeRequiredPages = pageCount && pageCount > PDF_DIRECT_MAX_PAGES ? pageCount : undefined;
  const rangeStartInput = useRef<HTMLInputElement>(null);
  const rangeForm = useRef<HTMLFormElement>(null);
  const focusRange = useRef(false);

  useEffect(() => {
    if (chooseRange && focusRange.current) {
      focusRange.current = false;
      rangeStartInput.current?.focus();
    }
  }, [chooseRange]);

  function goToScanPanel() {
    scanPanel.current?.scrollIntoView({ block: 'start' });
    if (keyboardOpenedScan.current) closeScanButton.current?.focus({ preventScroll: true });
  }

  useEffect(() => {
    if (scanOpen) goToScanPanel();
  }, [scanOpen]);

  function setScanSavePending(pending: boolean) {
    scanSaveLock.current = pending;
    setScanSaving(pending);
  }

  function offerScan(file: File, range?: PdfDirectRange) {
    const bounded = ocrHandoffRange(range);
    if (bounded) setScanSource({ file, range: bounded });
  }


  useEffect(() => () => {
    current.current?.abort();
    current.current = null;
    rangeProbe.current?.abort();
    rangeProbe.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);

  function stopRangeProbe() {
    rangeProbe.current?.abort();
    rangeProbe.current = null;
  }

  function probeRange(file: File) {
    const request = new AbortController();
    rangeProbe.current = request;
    void probeDirectPdfPageCount(file, request.signal, locale).then(count => {
      if (rangeProbe.current === request && !request.signal.aborted) setPageCount(count);
    }).catch(() => {
      // Protected or unreadable documents still use the normal conversion flow.
    }).finally(() => {
      if (rangeProbe.current === request) rangeProbe.current = null;
    });
  }

  function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) selectFile(file);
  }

  function selectFile(file: File) {
    if (locked.current || scanOpen) return;
    const issue = directPdfMetaError(file, locale);
    if (issue) {
      setSelectionError({ message: issue, reader: canOpenLargerPdfInReader(file) });
      return;
    }
    stopRangeProbe();
    setSelectionError(undefined);
    setScanSource(undefined);
    if (selected && selected !== file) {
      // Page numbers belong to the selected document, not the next file.
      setFromPage('1');
      setToPage('');
    }
    setSelected(file);
    setPageCount(undefined);
    setPasswordRetry(undefined);
    setStale(true);
    clearOpenError();
    if (chooseRange) {
      setError(undefined);
      setMessage('');
      probeRange(file);
      return;
    }
    void convert(file);
  }

  function dropFile(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (locked.current || scanOpen || current.current) return;
    const drop = readLocalFileDrop(event.dataTransfer);
    if (drop.kind !== 'files' || drop.files.length !== 1) {
      setSelectionError({ message: t('폴더나 여러 파일 대신 PDF 한 개를 놓아 주세요.', 'Drop one PDF file, not a folder or multiple files.') });
      return;
    }
    selectFile(drop.files[0]);
  }

  async function convert(file: File, range?: PdfDirectRange, password?: string, useTwoColumns = twoColumns, usePageHeadings = pageHeadings) {
    if (locked.current || scanOpen) return;
    stopRangeProbe();
    setSelectionError(undefined);
    setScanSource(undefined);
    clearOpenError();
    current.current?.abort();
    const controller = new AbortController();
    current.current = controller;
    const live = () => current.current === controller && !controller.signal.aborted;
    setError(undefined);
    setPasswordRetry(undefined);
    setMessage('');
    setStale(true);
    setStage({ name: file.name, completed: 0 });
    try {
      const data = await convertDirectPdf(file, {
        signal: controller.signal,
        range,
        locale,
        password,
        twoColumns: useTwoColumns,
        pageHeadings: usePageHeadings,
        onPageCount: count => { if (live()) setPageCount(count); },
        onProgress: (completed, total) => {
          if (live()) setStage({ name: file.name, completed, total });
        },
      });
      if (!live()) return;
      const name = directPdfOutputName(file.name, range, locale);
      const url = URL.createObjectURL(new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' }));
      const obsolete = objectUrl.current;
      objectUrl.current = url;
      if (obsolete) URL.revokeObjectURL(obsolete);
      discardSavedResult();
      setResult({ url, name, markdown: data.markdown, coverage: pdfCoverageNotice(data, locale), columnNotice: pdfColumnNotice(data, locale), supportsOcr: password === undefined });
      setStale(false);
      setMessage(t('마크다운 파일을 받을 수 있습니다.', 'Your Markdown file is ready.'));
      if (password === undefined) offerScan(file, ocrMissingTextRange(data.firstNoTextPages) ?? range);
      analytics.pdfMarkdownReady(data.noTextPageCount > 0);
    } catch (problem) {
      if (live()) {
        const failure = describeDirectPdfFailure(problem, locale, password !== undefined);
        if (failure.kind === 'password') setPasswordRetry(file);
        if (failure.kind === 'no-text') offerScan(file, range);
        if (failure.kind === 'needs-range') setPageCount(failure.pageCount);
        setError(failure);
      }
    } finally {
      if (current.current === controller) {
        current.current = null;
        setStage(undefined);
      }
    }
  }

  function currentRange(): PdfDirectRange {
    return { start: Number(fromPage), end: Number(toPage || fromPage) };
  }

  function changeRange(enabled: boolean) {
    stopRangeProbe();
    if (enabled && selected && pageCount === undefined && !passwordRetry && !current.current) probeRange(selected);
    setScanSource(undefined);
    setChooseRange(enabled);
    setPasswordRetry(undefined);
    setStale(true);
    clearOpenError();
    setError(undefined);
    setMessage('');
  }

  const recovery = <div className="grid gap-2">
    <p className="text-sm">{t('페이지 번호나 머리말만 남았나요? 이미지 속 글자를 인식한 뒤 편집기에서 열 수 있습니다.',
      'Missing the scanned body text or seeing only page numbers? Try full-page OCR. If no pages need review, you can also save the recognized text as an editable Word file.')}</p>
    {scanSource && <button ref={scanButton} type="button" disabled={opening || scanSaving} aria-expanded={scanOpen} aria-controls="pdf-inline-scan"
      className="guide-button guide-button-secondary w-fit disabled:opacity-50" onClick={event => {
        keyboardOpenedScan.current = event.detail === 0;
        if (scanOpen) goToScanPanel();
        else setScanOpen(true);
      }}>{t('같은 PDF로 글자 인식 설정', 'Set up OCR for this PDF')}</button>}
    <Link href={localePaths.scannedPdfToMarkdown[locale]} target="_blank" rel="noopener noreferrer" className="guide-editor-link w-fit">
      {t('별도 스캔 PDF 도구 (새 탭)', 'Open the separate scanned PDF tool (new tab)')}
    </Link>
  </div>;

  return (
    <section className="guide-section grid gap-4" aria-labelledby="pdf-select-label">
      <div>
        <h2 id="pdf-select-label">{t('PDF 파일 선택', 'Choose a PDF')}</h2>
        <div data-pdf-direct-drop className="rounded-lg border border-dashed border-[var(--color-border)] p-3"
          onDragOver={event => {
            if (!hasLocalFiles(event.dataTransfer)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = scanOpen || locked.current || current.current ? 'none' : 'copy';
          }}
          onDrop={dropFile}>
          <label className="sr-only" htmlFor="pdf-direct-file">{t('변환할 PDF 파일', 'PDF file to convert')}</label>
          <input id="pdf-direct-file" type="file" accept=".pdf,application/pdf" onChange={select} disabled={scanOpen || opening || (chooseRange && !!stage)}
            aria-describedby="pdf-direct-limits pdf-direct-drop-hint"
            className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
          <p id="pdf-direct-limits" className="mt-2 text-sm">{t('PDF 한 개 · 최대 25 MB · 한 번에 200페이지까지 변환', 'One PDF · up to 25 MB · convert up to 200 pages at a time')}</p>
          <p id="pdf-direct-drop-hint" className="mt-1 text-sm">{t('또는 PDF 한 개를 여기에 끌어놓으세요.', 'Or drop one PDF file here.')}</p>
          {selectionError && <div className="mt-2 grid gap-2 text-sm">
            <p role="alert" className="text-[var(--color-danger)]">{selectionError.message}{(selected || result) && t(' 이전 선택과 결과는 그대로입니다.', ' Your previous selection and result were kept.')}</p>
            {selectionError.reader && <>
              <p id="pdf-large-reader-help">{t(
                '열기 암호가 없고 글자를 선택할 수 있는 PDF라면 최대 100 MB까지 편집기의 PDF 보기에서 페이지를 골라 변환할 수 있습니다. 새 탭에서 파일을 다시 선택하면 원본 사본이 그 브라우저에 저장됩니다.',
                'For a PDF with selectable text and no opening password, the Korean editor can open PDFs up to 100 MB and convert selected pages. Choose the file again in the new tab to save a copy only in that browser.',
              )}</p>
              <Link href="/?action=import-pdf" target="_blank" rel="noopener noreferrer" aria-describedby="pdf-large-reader-help"
                className="guide-editor-link w-fit">{t('편집기의 PDF 보기 열기 (새 탭)', 'Open the Korean PDF reader (new tab)')}</Link>
            </>}
          </div>}
        </div>
        <label className="mt-4 flex items-center gap-2 py-2 text-sm">
          <input type="checkbox" checked={twoColumns} disabled={scanOpen || !!stage || opening}
            aria-describedby="pdf-column-hint" onChange={event => {
              const next = event.currentTarget.checked;
              setTwoColumns(next);
              clearOpenError();
              // Keep the pending file, range and password form. Submission reads the latest options.
              if (passwordRetry) return;
              if (selected && !chooseRange && !current.current && !rangeRequiredPages) void convert(selected, undefined, undefined, next);
              else if (chooseRange) { setError(undefined); setScanSource(undefined); setStale(true); }
            }} />
          {t('두 단 문서: 왼쪽 단부터 읽기', 'Two-column document: read the left column first')}
        </label>
        <p id="pdf-column-hint" className="text-sm">{t('논문처럼 좌우 단이 뚜렷한 페이지에 적용합니다. 구조를 확인한 표가 있거나 단 구분이 불분명한 페이지는 기존 변환 순서를 유지합니다.',
          'Use for clearly separated columns, such as papers. Pages with tagged tables or ambiguous layouts keep the original extraction order.')}</p>
        <label className="mt-4 flex items-center gap-2 py-2 text-sm">
          <input id="pdf-page-headings" type="checkbox" checked={pageHeadings} disabled={scanOpen || !!stage || opening}
            aria-describedby="pdf-page-headings-help" onChange={event => {
              const next = event.currentTarget.checked;
              setPageHeadings(next);
              clearOpenError();
              if (passwordRetry) return;
              if (selected && !chooseRange && !current.current && !rangeRequiredPages) void convert(selected, undefined, undefined, twoColumns, next);
              else if (chooseRange) { setError(undefined); setScanSource(undefined); setStale(true); setMessage(''); }
            }} />
          {t('원본 PDF 페이지 번호를 제목으로 넣기', 'Add original PDF page headings')}
        </label>
        <p id="pdf-page-headings-help" className="text-sm">{t(
          '텍스트가 추출된 페이지 앞에 PDF 파일의 순서로 번호를 붙입니다. 표지에 적힌 번호가 아니라 첫 장부터 셉니다.',
          'Add a heading before each page with extracted text, using its position in the PDF file. The first sheet is page 1, regardless of printed numbering.',
        )}</p>
        <label className="mt-4 flex items-center gap-2 py-2 text-sm">
          <input type="checkbox" checked={chooseRange} disabled={scanOpen || !!stage || opening}
            aria-controls="pdf-range-fields" onChange={event => changeRange(event.currentTarget.checked)} />
          {t('페이지 범위 지정', 'Choose a page range')}
        </label>
        {selected && !chooseRange && !stage && !passwordRetry && !scanOpen && (stale || !result) &&
          <div className="grid gap-2">
            <p id="pdf-whole-file-name" className="break-all text-sm">
              {t('선택한 파일:', 'Selected file:')} <bdi>{selected.name}</bdi>
            </p>
            {rangeRequiredPages ? <>
              <p id="pdf-range-recovery-help" className="text-sm">{t(
                `전체 ${rangeRequiredPages}페이지 중 한 번에 ${PDF_DIRECT_MAX_PAGES}페이지까지 변환할 수 있습니다.`,
                `This PDF has ${rangeRequiredPages} pages. Convert up to ${PDF_DIRECT_MAX_PAGES} pages at a time.`,
              )}</p>
              <button id="pdf-use-page-range" type="button" className="guide-button guide-button-primary w-fit disabled:opacity-50"
                aria-describedby="pdf-whole-file-name pdf-range-recovery-help" disabled={opening}
                onClick={() => { focusRange.current = true; changeRange(true); }}>
                {t('이 PDF에서 페이지 고르기', 'Choose pages from this PDF')}
              </button>
            </> : <button id="pdf-convert-whole" type="button" className="guide-button guide-button-primary w-fit disabled:opacity-50"
              aria-describedby="pdf-whole-file-name pdf-direct-limits" disabled={opening}
              onClick={() => { if (!current.current) void convert(selected); }}>
              {t('선택한 PDF 전체 변환', 'Convert the whole selected PDF')}
            </button>}
          </div>}
        <div id="pdf-range-fields" hidden={!chooseRange}>
          {chooseRange && <form ref={rangeForm} onSubmit={event => {
            event.preventDefault();
            if (selected && !current.current && !passwordRetry) void convert(selected, currentRange());
          }}>
            <fieldset disabled={scanOpen || !!stage || opening} className="grid gap-3">
              <legend className="text-sm">{t('원본 PDF의 페이지 순서 기준 (첫 장 = 1)', 'Use the original PDF page order (first page = 1)')}</legend>
              {pageCount && <p id="pdf-range-source-pages" className="text-sm">{t(
                `원본은 총 ${pageCount}페이지입니다.`,
                `Pages in the original PDF: ${pageCount}.`,
              )}{rangeRequiredPages && t(
                ` 한 번에 최대 ${PDF_DIRECT_MAX_PAGES}페이지를 선택하세요.`,
                ` Choose up to ${PDF_DIRECT_MAX_PAGES} pages at a time.`,
              )}</p>}
              <div className="mt-2 grid min-w-0 grid-cols-2 gap-3">
                <label className="grid min-w-0 gap-1 text-sm">{t('시작 페이지', 'First page')}
                  <input ref={rangeStartInput} required type="number" min={1} max={pageCount} step={1} inputMode="numeric" value={fromPage}
                    aria-describedby={pageCount ? "pdf-range-source-pages" : undefined}
                    onChange={event => { setFromPage(event.currentTarget.value); setScanSource(undefined); setStale(true); clearOpenError(); }}
                    className="min-w-0 rounded-lg border border-[var(--color-border)] p-2 text-base" />
                </label>
                <label className="grid min-w-0 gap-1 text-sm">{t('끝 페이지 (선택)', 'Last page (optional)')}
                  <input type="number" min={Math.max(1, Number(fromPage) || 1)}
                    max={Math.min(pageCount ?? Infinity, Math.max(1, Number(fromPage) || 1) + PDF_DIRECT_MAX_PAGES - 1)}
                    step={1} inputMode="numeric" value={toPage}
                    aria-describedby={pageCount ? "pdf-range-source-pages" : undefined}
                    onChange={event => { setToPage(event.currentTarget.value); setScanSource(undefined); setStale(true); clearOpenError(); }}
                    className="min-w-0 rounded-lg border border-[var(--color-border)] p-2 text-base" />
                </label>
              </div>
              <p className="break-all text-sm">{selected ? t(`선택한 파일: ${selected.name}`, `Selected file: ${selected.name}`) : t('먼저 PDF 파일을 선택해 주세요.', 'Choose a PDF first.')} {t('끝 페이지를 비우면 한 페이지만 변환합니다.', 'Leave the last page blank to convert only the first selected page.')}</p>
              {passwordRetry ? <p className="text-sm">{t('아래에서 암호를 입력해 선택한 페이지를 변환하세요.', 'Enter the password below to convert the selected pages.')}</p>
                : <button type="submit" disabled={!selected} className="guide-button guide-button-primary w-fit disabled:opacity-50">
                  {t('선택한 페이지 변환', 'Convert selected pages')}
                </button>}
            </fieldset>
          </form>}
        </div>
      </div>
      {stage && <div className="guide-note min-w-0">
        <p className="break-all font-semibold">{stage.name}</p>
        {stage.total !== undefined && <progress className="my-2 block w-full" max={stage.total} value={stage.completed} aria-label={t('변환 진행 상황', 'Conversion progress')} />}
        <button type="button" className="guide-button guide-button-secondary mt-2" onClick={() => {
          current.current?.abort();
          current.current = null;
          setStage(undefined);
          setMessage(t('변환을 취소했습니다.', 'Conversion canceled.'));
        }}>{t('취소', 'Cancel')}</button>
      </div>}
      <p role="status" className="text-sm">{stage
        ? stage.total === undefined ? t('PDF를 읽는 중…', 'Reading PDF…') : t(`변환 중… ${stage.completed} / ${stage.total}페이지`, `Converting… ${stage.completed} / ${stage.total} pages`)
        : message}</p>
      {error && <div className="grid gap-2 rounded-lg border border-red-500/50 px-3 py-2">
        <p role="alert" className="text-sm">{error.message}</p>
        {error.kind === 'no-text' && recovery}
      </div>}
      {passwordRetry && <form className="guide-note grid min-w-0 gap-2" onSubmit={event => {
        event.preventDefault();
        const input = passwordInput.current;
        if (!input?.value || current.current || locked.current || (chooseRange && rangeForm.current?.reportValidity() === false)) return;
        const password = input.value;
        input.value = '';
        void convert(passwordRetry, chooseRange ? currentRange() : undefined, password);
      }}>
        <p className="break-all text-sm">{passwordRetry.name}</p>
        <label htmlFor="pdf-direct-password" className="text-sm font-semibold">{t('PDF 열기 암호', 'PDF opening password')}</label>
        <input ref={passwordInput} id="pdf-direct-password" type="password" required autoComplete="off"
          aria-describedby="pdf-direct-password-privacy"
          className="min-w-0 rounded-lg border border-[var(--color-border)] p-2 text-base" />
        <p id="pdf-direct-password-privacy" className="text-sm">{t('암호는 이 변환에만 쓰이며 MDView가 저장하거나 전송하지 않습니다.',
          'MDView uses the password only for this conversion. It is not stored or sent.')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="guide-button guide-button-primary">{t('암호로 변환', 'Convert with password')}</button>
          <button type="button" className="guide-button guide-button-secondary" onClick={() => {
            if (passwordInput.current) passwordInput.current.value = '';
            setPasswordRetry(undefined);
            setError(undefined);
            setMessage(t('변환을 취소했습니다.', 'Conversion canceled.'));
          }}>{t('취소', 'Cancel')}</button>
        </div>
      </form>}
      {result && <section className="guide-note grid min-w-0 gap-3" aria-labelledby="pdf-result-title">
        <h2 id="pdf-result-title">{stale ? t('이전 변환 결과', 'Previous conversion') : t('변환 결과', 'Conversion result')}</h2>
        {stale && <p id="pdf-stale-result" className="text-sm">{t('아래 내용은 이전에 변환한 결과입니다. 선택한 파일이나 페이지를 다시 변환하면 복사하거나 편집기에서 열 수 있습니다.', 'This result is from a previous conversion. Convert the current file or page range to copy or open the new result.')}</p>}
        <p className="break-all text-sm">{result.name}</p>
        {!stale && !result.supportsOcr && <p className="text-sm">{t('변환한 마크다운에는 원본 PDF의 암호가 적용되지 않습니다.',
          'The converted Markdown is not protected by the original PDF password.')}</p>}
        {result.columnNotice && <p className="text-sm" role="status">{result.columnNotice}</p>}
        {result.coverage && <p className="text-sm font-semibold" role="status">{result.coverage}</p>}
        {result.supportsOcr && !stale && !stage && !error && recovery}
        {!stale && <CopyMarkdownResult locale={locale} key={result.url} markdown={result.markdown} disabled={!!stage || opening} />}
        <div className="flex flex-wrap gap-3">
          <a href={result.url} download={result.name} aria-describedby={stale ? 'pdf-stale-result' : undefined}
            className="guide-button guide-button-primary">{stale ? t('이전 .md 다운로드', 'Download previous .md') : t('마크다운 받기 (.md)', 'Download Markdown (.md)')}</a>
          {(!english || !result.coverage) && <button type="button" disabled={scanOpen || stale || !!stage || opening} aria-describedby="pdf-edit-storage"
            className="guide-button guide-button-secondary disabled:opacity-50"
            onClick={() => { if (!scanOpen && !stale && !stage && !locked.current && !current.current) void openInEditor(result); }}>
            {opening ? t('문서를 저장하는 중…', 'Saving Markdown…') : t('편집기에서 열기', 'Save and open in the Korean editor')}
          </button>}
        </div>
        {(!english || !result.coverage) && <p id="pdf-edit-storage" className="text-sm">{t(
          '편집기에서 열 때만 변환 결과를 현재 브라우저의 새 문서로 저장합니다.',
          'Saves the extracted text as a new Markdown document in this browser, not the original PDF. The editor is in Korean.',
        )}</p>}
        {english && result.coverage && !stale && <p id="pdf-edit-scan-note" className="text-sm">{result.supportsOcr
          ? 'For pages without selectable text, use OCR first. Download and copy still contain only the extracted text.'
          : 'Download and copy contain only the extracted text. Check the missing pages in your original PDF.'}</p>}
        {openError && <p role="alert" className="guide-note">{openError}</p>}
        <label htmlFor="pdf-direct-result" className="text-sm font-semibold">{t('마크다운 미리보기', 'Markdown preview')}</label>
        <textarea id="pdf-direct-result" value={result.markdown} readOnly
          className="min-h-40 w-full resize-y rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 font-mono text-sm" />
      </section>}
      {scanOpen && scanSource && <section id="pdf-inline-scan" ref={scanPanel} aria-label={t('스캔 PDF 글자 인식', 'Scanned PDF text recognition')} className="grid gap-3">
        <div className="guide-note grid gap-2">
          <p>{t('파일을 다시 고를 필요가 없습니다. 페이지를 확인하고 인식을 시작하세요. 앞서 변환한 결과는 그대로 둡니다.',
            'No need to select the file again. Check the pages and start recognition. Your earlier conversion stays unchanged.')}</p>
          <button ref={closeScanButton} type="button" className="guide-button guide-button-secondary w-fit disabled:opacity-50" disabled={scanSaving} onClick={event => {
            if (scanSaveLock.current) return;
            setScanOpen(false);
            scanButton.current?.scrollIntoView({ block: 'nearest' });
            if (event.detail === 0) scanButton.current?.focus({ preventScroll: true });
          }}>{t('글자 인식 닫고 OCR 결과 지우기', 'Close OCR and clear its result')}</button>
        </div>
        <ScanConverter locale={locale} handoff={scanSource} onEditorSavePending={setScanSavePending} />
      </section>}
    </section>
  );
}
