'use client';

import { analytics } from '@/lib/analytics';
import { CopyMarkdownResult } from '@/components/growth/copy-markdown-result';
import type { ToolLocale } from '@/lib/locale-paths';
import { canSaveConvertedBatch } from '@/lib/markdown-batch-import';
import { createBatchDownloadUrls } from '@/lib/batch-download-urls';
import { useEffect, useId, useRef, useState, type DragEvent } from 'react';
import { convertHwpBatch, HWP_BATCH_MAX_FILES, HWP_BATCH_MAX_FILE_BYTES, HWP_BATCH_MAX_INPUT_BYTES,
  HwpBatchLimitError, validateHwpBatch, type HwpBatchItem } from '@/lib/hwp-batch';
import { HWP_SOURCE_BUNDLE_MAX_BYTES, makeHwpSourceBundle } from '@/lib/hwp-batch-source-bundle';
import { createHwpBatchZip, parseDedicatedBatchHwpFile } from '@/lib/hwp-batch-browser';

const messages = {
  format: 'HWP 또는 HWPX 파일이 아닙니다.',
  size: '빈 파일이거나 파일당 20MB 제한을 넘었습니다.',
  empty: '변환할 본문을 찾지 못했습니다.',
  'output-limit': '전체 마크다운 출력 용량을 초과했습니다.',
  'legacy-hwpml': '확장자는 .hwp지만 구형 HWPML 형식이라 이 도구에서 변환할 수 없습니다. 한/글에서 열리면 ‘다른 이름으로 저장’에서 HWPX 형식으로 사본을 만든 뒤 다시 선택하세요. 열리지 않으면 보낸 사람에게 HWPX 사본을 요청하세요.',
  unreadable: '변환하지 못했습니다. 파일이 정상적으로 열리는지와 암호 설정을 확인하세요.',
};
const messagesEn: typeof messages = {
  format: 'Not an HWP or HWPX file.',
  size: 'The file is empty or exceeds 20 MiB.',
  empty: 'No body text could be extracted.',
  'output-limit': 'The batch exceeded the Markdown output limit.',
  'legacy-hwpml': 'This .hwp file uses the older HWPML format, which this tool cannot convert. If it opens in Hancom Office, use Save As to create an HWPX copy, then select the copy. Otherwise ask the sender for an HWPX copy.',
  unreadable: 'Could not read this file. Check that it opens and is not password protected.',
};
type ResultSummary = { fileName: string; outputName?: string; downloadUrl?: string; reviewBlob?: Blob; error?: keyof typeof messages; warnings?: string[]; omittedPictures?: true };
type SourceBundle = { url: string; blob: Blob };
type Review = { url: string; state: 'loading' | 'error' } | { url: string; state: 'ready'; markdown: string };
const PREVIEW_CHARS = 12_000;
// Reuse the existing bounded source bundle limit for clipboard/manual review.
// Bigger individual results are downloadable without reading them into the UI.
const REVIEW_MAX_BYTES = HWP_SOURCE_BUNDLE_MAX_BYTES;
function editableBatchResult(result: ResultSummary) {
  const { downloadUrl, reviewBlob, outputName } = result;
  if (result.error || result.warnings?.length || result.omittedPictures ||
      !downloadUrl || !outputName || !reviewBlob || !canSaveConvertedBatch([reviewBlob])) return;
  return { url: downloadUrl, blob: reviewBlob, title: outputName.slice(0, -3) };
}

const toMB = (bytes: number) => bytes / (1024 * 1024);
const isHwp = (file: File) => /\.(?:hwp|hwpx)$/i.test(file.name);
function isFileDrag(data: DataTransfer) {
  return Array.from(data.types).includes('Files') || Array.from(data.items).some(item => item.kind === 'file') || data.files.length > 0;
}

export function HwpBatchConverter({ locale = 'ko' }: { locale?: ToolLocale }) {
  const en = locale === 'en';
  const ui = (ko: string, english: string) => en ? english : ko;
  const [files, setFiles] = useState<File[]>([]);
  const [dragging, setDragging] = useState(false);
  const [selectionError, setSelectionError] = useState('');
  const dragDepth = useRef(0);
  const dropZone = useRef<HTMLDivElement | null>(null);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [results, setResults] = useState<ResultSummary[]>([]);
  const [failedAttempt, setFailedAttempt] = useState<Extract<HwpBatchItem, { error: string }>[]>([]);
  const [previous, setPrevious] = useState(false);
  const [archive, setArchive] = useState<string>();
  const [bundle, setBundle] = useState<SourceBundle>();
  const [review, setReview] = useState<Review>();
  const reviewId = useId();
  const reviewRequest = useRef<object | null>(null);
  const [bundleTooLarge, setBundleTooLarge] = useState(false);
  const job = useRef<AbortController | null>(null);
  const rowDownloads = useRef<(() => void) | null>(null);
  const mounted = useRef(false);
  const savingRef = useRef(false);
  const savedUrls = useRef(new Set<string>());
  const [savingUrl, setSavingUrl] = useState<string>();
  const [savedResults, setSavedResults] = useState<ReadonlySet<string>>(() => new Set());
  const [saveErrorUrl, setSaveErrorUrl] = useState<string>();

  function clearRowDownloads() {
    rowDownloads.current?.();
    rowDownloads.current = null;
  }

  function closeReview() {
    reviewRequest.current = null;
    setReview(undefined);
  }

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      reviewRequest.current = null;
      const pending = job.current;
      job.current = null;
      pending?.abort();
      clearRowDownloads();
    };
  }, []);
  useEffect(() => () => { if (archive) URL.revokeObjectURL(archive); }, [archive]);
  useEffect(() => () => { if (bundle) URL.revokeObjectURL(bundle.url); }, [bundle]);

  useEffect(() => {
    function resetDrag() {
      dragDepth.current = 0;
      setDragging(false);
    }
    function preventFileNavigation(event: globalThis.DragEvent) {
      const { dataTransfer, target } = event;
      if (!dataTransfer || !isFileDrag(dataTransfer)) return;
      event.preventDefault();
      if (event.type === 'drop') resetDrag();
      else if (job.current || savingRef.current || !(target instanceof Node) || !dropZone.current?.contains(target)) {
        dataTransfer.dropEffect = 'none';
      }
    }
    window.addEventListener('dragover', preventFileNavigation);
    window.addEventListener('drop', preventFileNavigation);
    window.addEventListener('dragend', resetDrag);
    return () => {
      window.removeEventListener('dragover', preventFileNavigation);
      window.removeEventListener('drop', preventFileNavigation);
      window.removeEventListener('dragend', resetDrag);
    };
  }, []);

  function select(list: File[]) {
    if (job.current || savingRef.current || !list.length) return;
    try {
      validateHwpBatch(list);
    } catch (err) {
      if (err instanceof HwpBatchLimitError) {
        setSelectionError(err.code === 'count'
          ? ui(`파일은 ${HWP_BATCH_MAX_FILES}개까지 고를 수 있습니다.`, `Choose up to ${HWP_BATCH_MAX_FILES} files.`)
          : ui(`한 번에 선택한 파일의 합계는 ${toMB(HWP_BATCH_MAX_INPUT_BYTES)}MB까지입니다.`, `Choose files totaling no more than ${toMB(HWP_BATCH_MAX_INPUT_BYTES)} MiB.`));
      }
      return;
    }
    if (!list.some(isHwp)) {
      setSelectionError(ui('HWP 또는 HWPX 파일을 하나 이상 선택해 주세요.', 'Choose at least one HWP or HWPX file.'));
      return;
    }
    setSelectionError('');
    setFailedAttempt([]);
    if (results.length) setPrevious(true);
    closeReview();
    setError('');
    setStatus('');
    setDone(0);
    setFiles(list);
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    if (!isFileDrag(event.dataTransfer)) return;
    event.preventDefault();
    dragDepth.current = 0;
    setDragging(false);
    if (job.current || savingRef.current) return;
    const { files: dropped, items } = event.dataTransfer;
    if (Array.from(items).some(item => item.kind === 'file' && item.webkitGetAsEntry?.()?.isDirectory)) {
      setSelectionError(ui('폴더 대신 폴더 안의 HWP·HWPX 파일을 선택해 주세요.', 'Choose the HWP or HWPX files inside the folder, not the folder itself.'));
      return;
    }
    if (!dropped.length) {
      setSelectionError(ui('파일을 가져오지 못했습니다. 파일 선택 버튼을 이용해 주세요.', 'Could not read the dropped files. Use the file picker instead.'));
      return;
    }
    select(Array.from(dropped));
  }

  async function convert() {
    if (job.current || savingRef.current || !files.length) return;
    const controller = new AbortController();
    job.current = controller;
    setRunning(true);
    setSelectionError('');
    setFailedAttempt([]);
    if (results.length) setPrevious(true);
    closeReview();
    setError('');
    setStatus(ui('파일을 읽고 있습니다.', 'Reading your files…'));
    setDone(0);
    try {
      const items = await convertHwpBatch(files, { parse: parseDedicatedBatchHwpFile, signal: controller.signal,
        onProgress: (finished, total) => {
          if (job.current !== controller || controller.signal.aborted) return;
          setDone(finished);
          setStatus(ui(`${total}개 중 ${finished}개 처리`, `Processed ${finished} of ${total} files.`));
        },
      });
      const outputs = items.filter(item => item.outputName !== undefined);
      if (!outputs.length) {
        setFailedAttempt(items.filter((item): item is Extract<HwpBatchItem, { error: string }> => item.error !== undefined));
        setStatus(ui(`0개 변환 완료, ${items.length}개 실패`, `Results: 0. Failed: ${items.length}.`));
        return;
      }
      let zip: Blob | undefined;
      {
        setStatus(ui('ZIP 파일을 만드는 중입니다.', 'Preparing the ZIP…'));
        try { zip = await createHwpBatchZip(items); } catch { /* Publish the individual files even if packaging fails. */ }
      }
      controller.signal.throwIfAborted();
      if (job.current !== controller) return;
      const reviewBlobs = new Map<string, Blob>();
      const { urls, release } = createBatchDownloadUrls(outputs, item => {
        const blob = new Blob([item.markdown], { type: 'text/markdown;charset=utf-8' });
        if (blob.size <= REVIEW_MAX_BYTES) reviewBlobs.set(item.outputName, blob);
        return blob;
      });
      let archiveUrl: string | undefined;
      if (zip) {
        try { archiveUrl = URL.createObjectURL(zip); } catch { /* Per-file downloads remain available. */ }
      }
      // Only a downloadable new result replaces the last batch.
      clearRowDownloads();
      resetSavedRows();
      closeReview();
      setPrevious(false);
      rowDownloads.current = release;
      setResults(items.map(({ fileName, outputName, warnings, omittedPictures, error }) => ({
        fileName, outputName, warnings, omittedPictures, error, downloadUrl: outputName === undefined ? undefined : urls.get(outputName),
        reviewBlob: outputName === undefined ? undefined : reviewBlobs.get(outputName),
      })));
      setArchive(archiveUrl);
      setBundle(undefined);
      setBundleTooLarge(false);
      if (archiveUrl) {
        analytics.hwpBatchZipReady();
      } else if (outputs.length) {
        setError(ui('ZIP을 만들지 못했습니다. 변환된 파일을 아래에서 하나씩 받을 수 있습니다.', 'Could not create the ZIP. Download individual results below.'));
      }
      try {
        const combined = makeHwpSourceBundle(items, locale);
        if (combined.kind === 'ready') {
          const file = new Blob(combined.parts, { type: 'text/markdown;charset=utf-8' });
          setBundle({ url: URL.createObjectURL(file), blob: file });
        } else if (combined.kind === 'size') setBundleTooLarge(true);
      } catch { /* Do not disturb ZIP or per-file links. */ }
      setStatus(ui(`${outputs.length}개 변환 완료, ${items.length - outputs.length}개 실패`, `Results: ${outputs.length}. Failed: ${items.length - outputs.length}.`));
    } catch {
      if (job.current !== controller) return;
      if (controller.signal.aborted) setStatus(ui('변환을 취소했습니다. 선택한 파일은 그대로입니다.', 'Cancelled. Your file selection is unchanged.'));
      else {
        setError(ui('변환 결과를 준비하지 못했습니다. 파일 수를 줄여 다시 시도해 주세요.', 'Could not prepare the results. Try again with fewer files.'));
        setStatus('');
      }
    } finally {
      if (job.current === controller) {
        job.current = null;
        setRunning(false);
      }
    }
  }

  function resetSavedRows() {
    savedUrls.current.clear();
    setSavedResults(new Set());
    setSaveErrorUrl(undefined);
  }

  async function saveEditableCopy(result: ResultSummary) {
    const data = editableBatchResult(result);
    if (en || previous || job.current || savingRef.current || !data || savedUrls.current.has(data.url)) return;
    savingRef.current = true;
    setSavingUrl(data.url);
    setSaveErrorUrl(undefined);
    try {
      const [{ createImportedDocument }, bytes] = await Promise.all([
        import('@/lib/import-document'), data.blob.arrayBuffer(),
      ]);
      if (!mounted.current) return;
      const markdown = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      await createImportedDocument(markdown, data.title);
      savedUrls.current.add(data.url);
      if (mounted.current) setSavedResults(new Set(savedUrls.current));
    } catch {
      if (mounted.current) setSaveErrorUrl(data.url);
    } finally {
      savingRef.current = false;
      if (mounted.current) setSavingUrl(undefined);
    }
  }

  async function openReview(url: string, blob: Blob) {
    if (job.current || blob.size > REVIEW_MAX_BYTES) return;
    if (review?.url === url) {
      closeReview();
      return;
    }
    const request = {};
    reviewRequest.current = request;
    setReview({ url, state: 'loading' });
    try {
      const bytes = await blob.arrayBuffer();
      if (reviewRequest.current !== request) return;
      // Decode the same Blob the download uses, preserving a leading UTF-8 BOM.
      const markdown = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
      setReview({ url, state: 'ready', markdown });
    } catch {
      if (reviewRequest.current === request) setReview({ url, state: 'error' });
    }
  }

  function renderReview(url: string, blob: Blob, key: string, name: string) {
    const active = review?.url === url ? review : undefined;
    const id = reviewId + '-' + key;
    return (
      <div className="mt-2 min-w-0">
        <button type="button" className="guide-button guide-button-secondary" aria-expanded={!!active}
          aria-controls={active ? id : undefined} aria-label={ui(`미리보기·복사: ${name}`, `Preview or copy: ${name}`)}
          disabled={running} onClick={() => void openReview(url, blob)}>{ui('미리보기·복사', 'Preview or copy')}</button>
        {active && <div id={id} className="mt-2 grid min-w-0 gap-2">
          {active.state === 'loading' && <p role="status">{ui('결과를 여는 중입니다.', 'Opening the result…')}</p>}
          {active.state === 'error' && <p role="alert">{ui('미리보기를 열지 못했습니다. 대신 .md 파일을 받으세요.', 'Could not open the preview. Download the .md file instead.')}</p>}
          {active.state === 'ready' && <>
            <p className="break-all font-semibold"><bdi>{name}</bdi></p>
            <pre role="region" aria-label={ui('마크다운 미리보기', 'Markdown preview')} tabIndex={0}
              className="max-h-56 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[var(--color-border)] p-3 text-sm">
              {active.markdown.length > PREVIEW_CHARS ? active.markdown.slice(0, PREVIEW_CHARS).replace(/[\uD800-\uDBFF]$/, '') : active.markdown}
            </pre>
            {active.markdown.length > PREVIEW_CHARS && <p className="text-sm">{ui('미리보기는 처음 약 12,000자만 표시합니다. 복사와 다운로드에는 전체 결과가 들어 있습니다.',
              'The preview shows about the first 12,000 characters. Copy and download include the full result.')}</p>}
            <CopyMarkdownResult key={url} markdown={active.markdown} locale={locale}
              label={ui('마크다운 전체 복사', 'Copy full Markdown')} />
          </>}
        </div>}
      </div>
    );
  }

  return (
    <section className="guide-note" aria-labelledby="batch-title">
      <h2 id="batch-title">{ui('여러 한글 파일 변환하기', 'Convert Hancom files')}</h2>
      <p id="batch-limits">{ui(`최대 ${HWP_BATCH_MAX_FILES}개 · 파일당 ${toMB(HWP_BATCH_MAX_FILE_BYTES)}MB · 전체 ${toMB(HWP_BATCH_MAX_INPUT_BYTES)}MB`,
        `Up to ${HWP_BATCH_MAX_FILES} files, ${toMB(HWP_BATCH_MAX_FILE_BYTES)} MiB per file, and ${toMB(HWP_BATCH_MAX_INPUT_BYTES)} MiB total.`)}</p>
      <div ref={dropZone} data-dragging={dragging && !running} onDrop={handleDrop}
        className="guide-batch-drop mt-4 rounded-lg border-2 border-dashed border-[var(--color-border)] p-3"
        onDragEnter={event => {
          if (!isFileDrag(event.dataTransfer)) return;
          event.preventDefault();
          if (job.current || savingRef.current) return;
          dragDepth.current++;
          setDragging(true);
        }}
        onDragOver={event => {
          if (!isFileDrag(event.dataTransfer)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = job.current || savingRef.current ? 'none' : 'copy';
        }}
        onDragLeave={() => {
          dragDepth.current = Math.max(0, dragDepth.current - 1);
          if (!dragDepth.current) setDragging(false);
        }}>
        <label className="block text-sm font-bold" htmlFor="hwp-batch-files">{ui('HWP·HWPX 파일 선택', 'Choose HWP or HWPX files')}</label>
        <p id="hwp-batch-drop-help" className="mt-1">{ui('파일을 이곳으로 끌어놓거나 선택하세요. 이전 결과는 새 결과를 받을 수 있을 때까지 유지됩니다.', 'Drop files here or choose them from your device. The last results stay available until new results can be downloaded.')}</p>
        <input id="hwp-batch-files" type="file" multiple accept=".hwp,.hwpx" aria-describedby="batch-limits hwp-batch-drop-help"
          className="mt-2 block w-full max-w-full text-sm file:mr-2 file:rounded-lg file:border file:border-[var(--color-border)] file:bg-[var(--color-bg)] file:px-3 file:py-3"
          disabled={running || savingUrl !== undefined} onChange={event => {
            const selected = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = '';
            if (selected.length) select(selected);
          }} />
      </div>
      {selectionError && <p role="alert" className="mt-3 font-bold">{selectionError}</p>}
      {files.length > 0 && <ul aria-label={ui('선택한 파일', 'Selected files')} className="my-3 list-disc space-y-1 pl-5 text-sm [overflow-wrap:anywhere]">
        {files.map((file, index) => <li key={index}>{file.name}</li>)}
      </ul>}
      {error && <p role="alert" className="mt-3 font-bold">{error}</p>}
      <div className="guide-actions mt-4">
        <button type="button" className="guide-button disabled:opacity-50" disabled={running || savingUrl !== undefined || !files.length}
          onClick={() => void convert()}>{ui('마크다운으로 변환', 'Convert to Markdown')}</button>
        {running && <button type="button" className="guide-button guide-button-secondary" onClick={() => job.current?.abort()}>{ui('취소', 'Cancel')}</button>}
        {archive && <a className="guide-button guide-button-secondary" href={archive} download="MDView-Markdown.zip"
          aria-describedby={previous ? 'hwp-batch-previous' : undefined}>
          {previous ? ui('이전 ZIP 다운로드', 'Download previous ZIP') : ui('변환 결과 ZIP 다운로드', 'Download results ZIP')}</a>}
        {bundle && <a className="guide-button guide-button-secondary" href={bundle.url} download="MDView-Sources.md"
          aria-describedby={previous ? 'hwp-batch-previous hwp-source-bundle-note' : 'hwp-source-bundle-note'}
          onClick={() => analytics.hwpBatchBundleDownload()}>{previous ? ui('이전 본문 묶음 다운로드', 'Download previous source bundle')
            : ui('본문 묶음 .md 다운로드', 'Download one Markdown source bundle')}</a>}
      </div>
      {previous && <p id="hwp-batch-previous" className="mt-2 text-sm">{ui(
        '받을 수 있는 파일은 현재 선택이 아니라 이전 변환 결과입니다.',
        'The available downloads are from the previous conversion, not the current selection.')}</p>}
      {results.some(result => result.omittedPictures) && <p className="guide-note">{ui('그림이 있는 파일은 본문만 다운로드됩니다. 아래 파일 목록에서 확인하세요.', 'Pictures are not included. Check the marked files below.')}</p>}
      {bundle && <p id="hwp-source-bundle-note" className="mt-2 text-sm">{ui('변환에 성공한 본문과 원본 파일명을 선택 순서대로 한 파일에 담습니다. 각 본문은 텍스트 블록으로 표시되며, 표 서식을 편집하려면 개별 .md를 이용하세요.',
        'Each result is a separate text block labeled with its original filename, in selection order. Download individual .md files to edit table formatting.')}</p>}
      {bundle && renderReview(bundle.url, bundle.blob, 'bundle', 'MDView-Sources.md')}
      {bundleTooLarge && <p className="mt-2 text-sm">{ui(`본문 묶음은 ${toMB(HWP_SOURCE_BUNDLE_MAX_BYTES)}MB까지입니다. ZIP 또는 개별 파일은 받을 수 있습니다.`,
        `The source bundle exceeds ${toMB(HWP_SOURCE_BUNDLE_MAX_BYTES)} MiB. Use the ZIP or individual downloads instead.`)}</p>}
      {running && <progress className="mt-3 block max-w-full" max={files.length} value={done} aria-label={ui('변환 진행률', 'Conversion progress')} />}
      <p role="status" className="mt-3">{status}</p>
      {failedAttempt.length > 0 && <ul aria-label={ui('현재 파일의 변환 오류', 'Errors from the current selection')}
        className="mt-3 space-y-2 text-sm [overflow-wrap:anywhere]">
        {failedAttempt.map((item, index) => <li key={index}><strong>{item.fileName}</strong>{' · '}{(en ? messagesEn : messages)[item.error]}</li>)}
      </ul>}
      {!previous && !en && results.some(editableBatchResult) && <p id={reviewId + '-save-help'} className="mt-3 text-sm">
        선택한 결과만 이 브라우저의 문서 목록에 새 사본으로 저장합니다. 원본 파일과 다른 변환 결과는 그대로 남습니다.
      </p>}
      {!previous && savedResults.size > 0 && <p role="status" className="mt-2 text-sm">
        사본 {savedResults.size}개를 저장했습니다.{' '}
        <a className="guide-editor-link" href="/" target="_blank" rel="noopener noreferrer">MDView 문서 목록 열기 (새 탭)</a>
      </p>}
      {results.length > 0 && <ul aria-label={previous ? ui('이전 파일별 결과', 'Previous per-file results') : ui('파일별 변환 결과', 'Per-file results')} className="mt-3 space-y-2 text-sm [overflow-wrap:anywhere]">
        {results.map((result, index) => {
          const editable = !previous && !en && editableBatchResult(result);
          const alreadySaved = editable && savedResults.has(editable.url);
          return <li key={index}>
          <strong>{result.fileName}</strong>{' · '}
          {result.error ? (en ? messagesEn : messages)[result.error] : <>{ui('완료: ', 'Ready: ')}{result.outputName}
            {result.warnings?.length ? ui(` (경고 ${result.warnings.length}건)`, ` (warnings: ${result.warnings.length})`) : ''}</>}
          {result.omittedPictures && <p className="mt-1 font-semibold">{ui('그림 제외: 본문만 변환했습니다. 그림은 원본에서 확인하세요.', 'Pictures were omitted. Refer to the original for pictures.')}</p>}
          {result.downloadUrl && <div className="mt-1">
            <a className="guide-button guide-button-secondary" href={result.downloadUrl} download={result.outputName}
              aria-label={ui(`${result.outputName} 다운로드`, `Download ${result.outputName}`)}>{ui('이 파일 다운로드', 'Download this file')}</a>
          </div>}
          {editable && <div className="mt-1">
            <button type="button" className="guide-button guide-button-secondary disabled:opacity-50"
              aria-describedby={reviewId + '-save-help'}
              aria-label={alreadySaved ? `${result.outputName} 사본 저장됨` : `${result.outputName} 편집용 사본 저장`}
              disabled={running || savingUrl !== undefined || alreadySaved}
              onClick={() => void saveEditableCopy(result)}>
              {alreadySaved ? '사본 저장됨' : savingUrl === editable.url ? '저장 중…' : '편집용 사본 저장'}
            </button>
            {saveErrorUrl === editable.url && <p role="alert">사본을 저장하지 못했습니다. 다시 시도하거나 .md를 다운로드하세요.</p>}
          </div>}
          {result.downloadUrl && result.outputName && result.reviewBlob &&
            renderReview(result.downloadUrl, result.reviewBlob, String(index), result.outputName)}
          {result.downloadUrl && !result.reviewBlob && <p className="mt-1 text-sm">
            {ui('미리보기 한도(2 MiB)를 넘었습니다. 전체 결과는 .md 파일에서 확인하세요.',
              'This result exceeds the 2 MiB preview limit. Download the .md file to read the full result.')}
          </p>}
          {result.warnings && result.warnings.length > 0 && (en
            ? <p>Some content may not have been extracted. Review the Markdown against the original before reusing it.</p>
            : <details><summary>경고 보기</summary><ul className="ml-5 list-disc">
            {result.warnings.slice(0, 8).map((warning, i) => <li key={i}>{warning}</li>)}
            {result.warnings.length > 8 && <li>나머지 경고는 개별 파일을 열어 확인하세요.</li>}
          </ul></details>)}
        </li>;
        })}
      </ul>}
    </section>
  );
}
