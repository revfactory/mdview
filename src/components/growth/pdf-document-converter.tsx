'use client';

import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { analytics } from '@/lib/analytics';
import { DOCX_MIME } from '@/lib/docx-input';
import { buildHwpWord } from '@/lib/hwp-word-browser';
import { buildPdfHwpx } from '@/lib/pdf-hwpx-browser';
import { WORD_HWPX_MIME } from '@/lib/word-to-hwpx-input';
import { convertDirectPdf, describeDirectPdfFailure, directPdfMetaError, directPdfOutputName, PDF_DIRECT_MAX_PAGES, type PdfDirectRange } from '@/lib/pdf-direct';
import { pdfColumnNotice, pdfCoverageNotice } from '@/lib/pdf-to-markdown';
import { parsePdfWordRange } from '@/lib/pdf-word-range';
import type { ScanHandoff } from '@/app/(ko)/tools/scanned-pdf-to-markdown/converter';
import { ocrHandoffRange, ocrMissingTextRange, SCAN_MAX_BYTES } from '@/lib/pdf-scan-output';
import { localePaths } from '@/lib/locale-paths';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';

const ScanConverter = dynamic(() => import('@/app/(ko)/tools/scanned-pdf-to-markdown/converter').then(module => module.ScanConverter));

const targets = {
  docx: { name: 'Word', prefix: 'pdf-word', mime: DOCX_MIME,
    ready: analytics.pdfWordReady, download: analytics.pdfWordDownload },
  hwpx: { name: '한글', prefix: 'pdf-hwpx', mime: WORD_HWPX_MIME,
    ready: analytics.pdfHwpxReady, download: analytics.pdfHwpxDownload },
} as const;

type Output = { kind: 'native' | 'partial' | 'markdown'; url: string; name: string; fallback: boolean; fromPasswordProtectedPdf: boolean };
type Stage = { phase: 'reading'; done: number; total: number } | { phase: 'writing' };

export function PdfDocumentConverter({ format, locale = 'ko' }: { format: keyof typeof targets; locale?: 'ko' | 'en' }) {
  const target = targets[format];
  const label = target.name;
  const englishLabel = format === 'hwpx' ? 'HWPX' : 'Word';
  const english = locale === 'en';
  const t = (ko: string, en: string) => english ? en : ko;
  const [file, setFile] = useState<File>();
  const [twoColumns, setTwoColumns] = useState(false);
  const [columnNotice, setColumnNotice] = useState<string>();
  const [rangeEnabled, setRangeEnabled] = useState(false);
  const [rangeSourcePages, setRangeSourcePages] = useState<number>();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [stage, setStage] = useState<Stage>();
  const [downloads, setDownloads] = useState<{ native?: Output; recovery?: Output }>({});
  const output = downloads.recovery ?? downloads.native;
  const [outputIsCurrent, setOutputIsCurrent] = useState(false);
  const [selectionError, setSelectionError] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [showOcr, setShowOcr] = useState(false);
  const [scanSource, setScanSource] = useState<ScanHandoff>();
  const [scanOpen, setScanOpen] = useState(false);
  const scanOpenButton = useRef<HTMLButtonElement>(null);
  const scanCloseButton = useRef<HTMLButtonElement>(null);
  const scanKeyboard = useRef(false);
  const scanPanelId = `${target.prefix}-inline-ocr`;
  const [needsPassword, setNeedsPassword] = useState(false);
  const passwordInput = useRef<HTMLInputElement>(null);
  const job = useRef<AbortController | null>(null);
  const objectUrls = useRef<{ native?: string; recovery?: string }>({});
  const downloadCounted = useRef(false);

  useEffect(() => () => {
    const pending = job.current;
    job.current = null;
    pending?.abort();
    for (const url of Object.values(objectUrls.current)) URL.revokeObjectURL(url);
    objectUrls.current = {};
  }, []);

  useEffect(() => {
    if (needsPassword) passwordInput.current?.focus();
  }, [needsPassword]);

  useEffect(() => {
    if (scanOpen) {
      scanCloseButton.current?.scrollIntoView({ block: 'start' });
      if (scanKeyboard.current) scanCloseButton.current?.focus({ preventScroll: true });
    }
  }, [scanOpen]);

  function offerScan(source: File, range: PdfDirectRange | undefined, password: string | undefined) {
    if (password !== undefined) return;
    setShowOcr(true);
    const bounded = ocrHandoffRange(range);
    if (bounded) setScanSource({ file: source, range: bounded });
  }

  function invalidate(keepPasswordPrompt = false) {
    if (passwordInput.current) passwordInput.current.value = '';
    if (!keepPasswordPrompt) setNeedsPassword(false);
    const pending = job.current;
    job.current = null;
    pending?.abort();
    setOutputIsCurrent(false);
    setSelectionError('');
    setStage(undefined);
    setNotice('');
    setColumnNotice(undefined);
    setError('');
    setShowOcr(false);
    setScanSource(undefined);
    setScanOpen(false);
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const next = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (next) selectFile(next);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (scanOpen) return;
    const dropped = readLocalFileDrop(event.dataTransfer);
    if (dropped.kind !== 'files' || dropped.files.length !== 1) {
      setSelectionError(t('폴더나 여러 파일 대신 PDF 한 개를 놓아 주세요.', 'Drop one PDF, not a folder or multiple files.'));
      return;
    }
    selectFile(dropped.files[0]);
  }

  function selectFile(next: File) {
    if (scanOpen) return;
    const message = directPdfMetaError(next, locale);
    if (message) { setSelectionError(message); return; }
    invalidate();
    setRangeEnabled(false);
    setTwoColumns(false);
    setRangeSourcePages(undefined);
    setStart('');
    setEnd('');
    setFile(next);
    setNotice(t('PDF를 선택했습니다.', 'PDF selected.'));
  }

  function makeOutput(blob: Blob, kind: Output['kind'], name: string, fallback = false, fromPasswordProtectedPdf = false) {
    // A Markdown recovery is useful, but must not replace a previously finished Office file.
    const url = URL.createObjectURL(blob);
    const next = { kind, url, name, fallback, fromPasswordProtectedPdf };
    const urls = objectUrls.current;
    if (urls.recovery) URL.revokeObjectURL(urls.recovery);
    if (kind === 'native') {
      if (urls.native) URL.revokeObjectURL(urls.native);
      objectUrls.current = { native: url };
      downloadCounted.current = false;
      setDownloads({ native: next });
    } else {
      objectUrls.current = { native: urls.native, recovery: url };
      setDownloads(previous => ({ native: previous.native, recovery: next }));
    }
    setOutputIsCurrent(true);
  }

  async function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || job.current || scanOpen) return;
    const password = needsPassword ? passwordInput.current?.value : undefined;
    if (needsPassword && !password) return;
    invalidate(needsPassword);
    let range: PdfDirectRange | undefined;
    try {
      if (rangeEnabled) range = parsePdfWordRange(start, end, locale, rangeSourcePages);
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : t('페이지 범위를 확인해 주세요.', 'Check the page range.'));
      return;
    }
    setNeedsPassword(false);
    const controller = new AbortController();
    job.current = controller;
    setStage({ phase: 'reading', done: 0, total: 0 });
    try {
      const parsed = await convertDirectPdf(file, {
        signal: controller.signal, range, password, locale, twoColumns,
        onProgress: (done, total) => {
          if (job.current === controller) setStage({ phase: 'reading', done, total });
        },
      });
      if (job.current !== controller) return;
      setColumnNotice(pdfColumnNotice(parsed, locale));
      const name = directPdfOutputName(file.name, range, locale);
      const recovery = (partial: boolean) => makeOutput(
        new Blob([parsed.markdown], { type: 'text/markdown;charset=utf-8' }), partial ? 'partial' : 'markdown',
        partial ? name.replace(/\.md$/, '-partial.md') : name, false, password !== undefined,
      );
      const coverage = pdfCoverageNotice(parsed, locale);
      if (coverage) {
        recovery(true);
        offerScan(file, ocrMissingTextRange(parsed.firstNoTextPages) ?? range, password);
        setError(coverage + t(` ${label} 파일은 만들지 않았습니다. 글자가 있는 페이지만 선택해 주세요.`,
          ` No ${englishLabel} file was created. Choose pages with selectable text.`));
        return;
      }
      setStage({ phase: 'writing' });
      let result: Awaited<ReturnType<typeof buildHwpWord>>;
      try {
        result = format === 'docx' ? await buildHwpWord(parsed.markdown, controller.signal, locale)
          : await buildPdfHwpx(parsed.markdown, controller.signal);
      } catch {
        result = { kind: 'failed' };
      }
      if (job.current !== controller) return;
      if (result.kind === 'ready') {
        makeOutput(new Blob([result.bytes], { type: target.mime }), 'native', name.replace(/\.md$/, `.${format}`), result.hasFallback, password !== undefined);
        setNotice(t(`변환이 완료되었습니다. ${label} 파일을 받을 수 있습니다.`, `Your ${englishLabel} file is ready to download.`));
        // Headers can pass text extraction even if the body is an image. Give
        // the user an optional recovery with the same file/range, never OCR it automatically.
        const scanRange = password === undefined && file.size <= SCAN_MAX_BYTES ? ocrHandoffRange(range) : null;
        if (scanRange) setScanSource({ file, range: scanRange });
        target.ready();
      } else {
        recovery(false);
        setError(result.kind === 'limit'
          ? t(`${label}로 옮길 본문이 너무 크거나 복잡합니다. 페이지 범위를 줄이거나 읽어낸 마크다운을 받으세요.`,
            `The extracted text is too large or complex for ${englishLabel} export. Choose fewer pages or download the Markdown.`)
          : t(`${label} 파일을 만들지 못했습니다. 다시 시도하거나 읽어낸 마크다운을 받으세요.`,
            `Could not create the ${englishLabel} file. Try again or download the extracted Markdown.`));
      }
    } catch (problem) {
      if (job.current !== controller) return;
      const failure = describeDirectPdfFailure(problem, locale, password !== undefined);
      if (failure.kind === 'needs-range') {
        setRangeSourcePages(failure.pageCount);
        setRangeEnabled(true);
        setNeedsPassword(password !== undefined);
        const instruction = password === undefined
          ? t('변환할 페이지를 입력한 뒤 다시 변환하세요.', 'Enter the pages to convert, then try again.')
          : t('변환할 페이지와 PDF 열기 암호를 다시 입력하세요.', 'Enter the page range and the PDF opening password again.');
        setError(t(`이 PDF는 ${failure.pageCount}페이지입니다. ${instruction}`, `This PDF has ${failure.pageCount} pages. ${instruction}`));
      } else {
        setNeedsPassword(failure.kind === 'password');
        setError(failure.message);
        if (failure.kind === 'no-text') offerScan(file, range, password);
      }
    } finally {
      if (job.current === controller) { job.current = null; setStage(undefined); }
    }
  }

  function cancel() {
    invalidate();
    setNotice(t('취소했습니다. 선택한 파일로 다시 시도할 수 있습니다.', 'Cancelled. You can retry with the selected file.'));
  }

  function downloadLink(result: Output, current: boolean) {
    const descriptions = [
      !current && `${target.prefix}-previous-${result.kind}`,
      result.fromPasswordProtectedPdf && `${target.prefix}-unencrypted-output`,
    ].filter(Boolean).join(' ') || undefined;
    return <a key={result.kind} className="guide-button guide-button-secondary" href={result.url} download={result.name}
      aria-describedby={descriptions} onClick={() => {
        if (result.kind !== 'native' || downloadCounted.current) return;
        downloadCounted.current = true;
        target.download();
      }}>
      {!current && t('이전 결과: ', 'Previous result: ')}
      {result.kind === 'native' ? t(`${label} 파일 받기 (.${format})`, `Download ${englishLabel} file (.${format})`)
        : result.kind === 'partial' ? t('일부 내용만 받기 (.md)', 'Download partial text (.md)')
        : t('읽어낸 마크다운 받기 (.md)', 'Download extracted Markdown (.md)')}
    </a>;
  }

  const nativeWithoutPassword = outputIsCurrent && output?.kind === 'native' && !output.fromPasswordProtectedPdf;
  const visibleDownloads = [output, downloads.recovery ? downloads.native : undefined]
    .filter((result): result is Output => result !== undefined);

  return (
    <>
    <form className="guide-section grid gap-4" onSubmit={convert} aria-label={t(`PDF ${label} 변환`, `PDF to ${englishLabel} converter`)}>
      <div data-pdf-document-drop className="rounded-lg border border-dashed border-[var(--color-border)] p-3"
        onDragOver={event => {
          if (!hasLocalFiles(event.dataTransfer)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = scanOpen ? 'none' : 'copy';
        }} onDrop={drop}>
        <label htmlFor={`${target.prefix}-file`} className="mb-2 block font-semibold">{t('PDF 파일 열기', 'Choose a PDF file')}</label>
        <input id={`${target.prefix}-file`} type="file" accept=".pdf,application/pdf" aria-describedby={`${target.prefix}-limits ${target.prefix}-drop-help`}
          className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-base"
          disabled={scanOpen} onChange={choose} />
        <p id={`${target.prefix}-limits`} className="mt-2 text-sm">{t('PDF 한 개 · 25 MB 이하 · 한 번에 최대 200페이지', 'One PDF · Up to 25 MB · Up to 200 pages per conversion')}</p>
        <p id={`${target.prefix}-drop-help`} className="mt-1 text-sm">{t('또는 PDF 한 개를 여기에 놓으세요.', 'Or drop one PDF here.')}</p>
        {selectionError && <p role="alert" className="mt-2 text-sm text-[var(--color-danger)]">{selectionError}
          {(file || output) && t(' 이전 선택과 결과는 그대로입니다.', ' Your previous selection and result were kept.')}</p>}
      </div>
      {file && <p className="min-w-0 break-all text-sm">{t('선택한 파일:', 'Selected file:')} {file.name}</p>}
      <label className="flex min-h-11 w-fit items-center gap-2">
        <input type="checkbox" checked={rangeEnabled} disabled={!file || scanOpen}
          onChange={event => { invalidate(needsPassword); setRangeEnabled(event.currentTarget.checked); }} />
        {t('페이지 범위 지정', 'Choose a page range')}
      </label>
      {rangeEnabled && (
        <fieldset disabled={scanOpen} aria-describedby={`${target.prefix}-range-help`} className="grid gap-2">
          <legend className="mb-2 text-sm font-semibold">{t('원본 페이지 (표지부터 1)', 'Original page numbers (starting at 1)')}</legend>
          <div className="flex flex-wrap gap-3">
            <label className="grid gap-1 text-sm">{t('시작 페이지', 'First page')}
              <input className="min-h-11 w-28 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-base"
                inputMode="numeric" value={start} onChange={event => { invalidate(needsPassword); setStart(event.currentTarget.value); }} />
            </label>
            <label className="grid gap-1 text-sm">{t('끝 페이지', 'Last page')}
              <input className="min-h-11 w-28 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-base"
                inputMode="numeric" value={end} onChange={event => { invalidate(needsPassword); setEnd(event.currentTarget.value); }} />
            </label>
          </div>
          <p id={`${target.prefix}-range-help`} className="text-sm">
            {rangeSourcePages !== undefined && <>{t(
              `원본 ${rangeSourcePages}페이지 중 한 번에 최대 ${PDF_DIRECT_MAX_PAGES}페이지를 변환할 수 있습니다. `,
              `The PDF has ${rangeSourcePages} pages. Convert up to ${PDF_DIRECT_MAX_PAGES} per run. `,
            )}</>}{t('끝을 비우면 시작 페이지 한 장만 변환합니다.', 'Leave the last page blank to convert just the first page you entered.')}</p>
        </fieldset>
      )}
      <div>
        <label className="flex min-h-11 w-fit items-center gap-2">
          <input type="checkbox" checked={twoColumns} disabled={!file || !!stage || scanOpen}
            aria-describedby={`${target.prefix}-column-help`}
            onChange={event => { invalidate(needsPassword); setTwoColumns(event.currentTarget.checked); }} />
          {t('두 단 문서: 왼쪽 단부터 읽기', 'Two-column document: read the left column first')}
        </label>
        <p id={`${target.prefix}-column-help`} className="text-sm">
          {t('논문처럼 좌우 단이 뚜렷한 PDF에 사용하세요. 글의 읽는 순서만 바꾸며, 단 배치는 복원하지 않습니다.',
            'Use for clearly separated columns, such as papers. This changes reading order, not page layout.')}
        </p>
      </div>
      {needsPassword && <div className="guide-note grid min-w-0 gap-2">
        <label htmlFor={`${target.prefix}-password`} className="text-sm font-semibold">{t('PDF 열기 암호', 'PDF opening password')}</label>
        <input ref={passwordInput} id={`${target.prefix}-password`} type="password" required autoComplete="off"
          aria-describedby={`${target.prefix}-password-privacy`}
          className="min-h-11 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-base" />
        <p id={`${target.prefix}-password-privacy`} className="text-sm">
          {t('암호는 이 변환에만 사용하며 MDView는 저장하거나 전송하지 않습니다.',
            'MDView uses the password only for this conversion. It is not stored or sent.')}
        </p>
      </div>}
      {visibleDownloads.some(result => result.fromPasswordProtectedPdf) && <p id={`${target.prefix}-unencrypted-output`} className="guide-note text-sm">
        {t('다운로드한 파일에는 원본 PDF의 암호가 적용되지 않습니다.',
          'The downloaded file is not protected by the original PDF password.')}
      </p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="guide-button guide-button-primary disabled:opacity-50" disabled={!file || !!stage || scanOpen}>
          {needsPassword ? t('암호로 변환', 'Convert with password') : t(`${label}로 변환`, `Convert to ${englishLabel}`)}
        </button>
        {(stage || needsPassword) && <button type="button" className="guide-button guide-button-secondary" onClick={cancel}>{t('취소', 'Cancel')}</button>}
        {visibleDownloads.map(result => downloadLink(result, result === output && outputIsCurrent))}
      </div>
      {visibleDownloads.filter(result => result !== output || !outputIsCurrent).map(result => (
        <p key={result.kind} id={`${target.prefix}-previous-${result.kind}`} className="break-all text-sm">
          {t('이전 변환에서 만든 파일입니다: ', 'This file is from a previous conversion: ')} <bdi>{result.name}</bdi>
        </p>
      ))}
      <p role="status" className="text-sm">
        {stage?.phase === 'reading' ? stage.total ? t(`PDF 읽는 중… ${stage.done}/${stage.total}페이지`, `Reading PDF… ${stage.done}/${stage.total} pages`)
          : t('PDF를 여는 중…', 'Opening the PDF…')
          : stage?.phase === 'writing' ? t(`${label} 파일을 만드는 중…`, `Creating the ${englishLabel} file…`) : notice}
      </p>
      {columnNotice && <p role="status" className="text-sm">{columnNotice}</p>}
      {error && <p role="alert" className="rounded-lg border border-red-500/50 px-3 py-2 text-sm">{error}</p>}
      {scanSource && <div className="grid gap-1">
        {nativeWithoutPassword && <p className="text-sm" id={`${target.prefix}-ocr-body-help`}>{t(
          '제목이나 쪽 번호만 옮겨졌다면 본문이 스캔 이미지일 수 있습니다.',
          'Only seeing page numbers or headers? The body may be scanned.',
        )}</p>}
        <button type="button" ref={scanOpenButton} aria-expanded={scanOpen}
          aria-controls={scanPanelId} aria-describedby={nativeWithoutPassword ? `${target.prefix}-ocr-body-help` : undefined}
          disabled={scanOpen || !!stage}
          onClick={event => { scanKeyboard.current = event.detail === 0; setScanOpen(true); }}
          className="guide-button guide-button-secondary w-fit">
          {t('선택한 PDF에서 글자 인식 (OCR)', 'Recognize text in the selected PDF')}
        </button>
      </div>}
      {(showOcr || (english && nativeWithoutPassword && !scanSource)) && <p className="text-sm">
        {english && nativeWithoutPassword && 'Only seeing page numbers or headers? The body may be scanned. '}
        <Link href={localePaths.scannedPdfToMarkdown[locale]} prefetch={false} className="guide-editor-link"
        {...(english ? { target: '_blank', rel: 'noopener noreferrer' } : {})}>
        {t('스캔 PDF 글자 인식 (OCR) ↗', 'Open scanned PDF OCR (new tab)')}
      </Link></p>}
      {downloads.native?.fallback && <p className="guide-note text-sm">{t('일부 요소가 글자로 바뀌거나 빠질 수 있습니다. 원본과 결과를 비교해 주세요.', 'Some elements may be shown as text or omitted. Compare the result with your original.')}</p>}
    </form>
    {scanOpen && scanSource && <section id={scanPanelId} aria-label={t('스캔 PDF 글자 인식', 'Scanned PDF text recognition')} className="grid gap-3">
      <div className="guide-note grid gap-2">
        <p>{t('파일을 다시 고를 필요가 없습니다. 인식할 페이지를 확인한 뒤 시작하세요. 앞서 변환한 결과는 그대로 둡니다.',
          'No need to select the file again. Check the pages before starting. Your earlier conversion stays unchanged.')}</p>
        <button type="button" ref={scanCloseButton} className="guide-button guide-button-secondary w-fit" onClick={event => {
          setScanOpen(false);
          scanOpenButton.current?.scrollIntoView({ block: 'nearest' });
          if (event.detail === 0) requestAnimationFrame(() => scanOpenButton.current?.focus({ preventScroll: true }));
        }}>{t('글자 인식 닫고 OCR 결과 지우기', 'Close OCR and clear its result')}</button>
      </div>
      <ScanConverter locale={locale} handoff={scanSource} officeFormat={format} />
    </section>}
    </>
  );
}
