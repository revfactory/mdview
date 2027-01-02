'use client';

import { analytics } from '@/lib/analytics';
import { createBatchDownloadUrls } from '@/lib/batch-download-urls';
import { useEffect, useRef, useState } from 'react';
import type { ToolLocale } from '@/lib/locale-paths';
import { convertHwpxBatch, HWPX_BATCH_MAX_FILES, HWPX_BATCH_MAX_FILE_BYTES, HWPX_BATCH_MAX_INPUT_BYTES,
  checkHwpxBatch } from '@/lib/hwpx-batch';
import { createHwpxBatchZip, generateBatchHwpx } from '@/lib/hwpx-batch-browser';

const messages = {
  format: '.md 또는 .markdown 파일이 아닙니다.',
  size: '파일당 256KB 제한을 넘었습니다.',
  empty: '변환할 내용이 없는 파일입니다.',
  encoding: '파일 인코딩을 읽지 못했거나 지원하지 않는 문자가 있습니다. 텍스트를 확인한 뒤 UTF-8로 다시 저장해 주세요.',
  'output-limit': '전체 HWPX 출력 용량을 초과했습니다.',
  unreadable: '변환하지 못했습니다. 개별 변환으로 파일을 확인해 주세요.',
};
const messagesEn: Record<keyof typeof messages, string> = {
  format: 'Choose a .md or .markdown file.',
  size: 'This file exceeds the 256 KiB limit.',
  empty: 'There is no content to convert.',
  encoding: 'The file encoding could not be read. Check the text and save it as UTF-8 before retrying.',
  'output-limit': 'The total HWPX output size limit was reached.',
  unreadable: 'This file could not be converted. Check it before trying again.',
};
type ResultSummary = { fileName: string; outputName?: string; downloadUrl?: string; error?: keyof typeof messages };
const toMB = (bytes: number) => bytes / (1024 * 1024);

export function HwpxBatchConverter({ locale = 'ko' }: { locale?: ToolLocale } = {}) {
  const ui = (ko: string, en: string) => locale === 'en' ? en : ko;
  const [files, setFiles] = useState<File[]>([]);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [results, setResults] = useState<ResultSummary[]>([]);
  const [archive, setArchive] = useState<string>();
  const job = useRef<AbortController | null>(null);
  const rowDownloads = useRef<(() => void) | null>(null);

  function clearRowDownloads() {
    rowDownloads.current?.();
    rowDownloads.current = null;
  }

  useEffect(() => () => {
    const pending = job.current;
    job.current = null;
    pending?.abort();
    clearRowDownloads();
  }, []);
  useEffect(() => () => { if (archive) URL.revokeObjectURL(archive); }, [archive]);

  function select(list: File[]) {
    if (job.current) return;
    const invalid = checkHwpxBatch(list);
    if (invalid) {
      const limit = invalid === 'count'
        ? ui(`파일은 ${HWPX_BATCH_MAX_FILES}개까지 고를 수 있습니다.`, `Choose up to ${HWPX_BATCH_MAX_FILES} files.`)
        : ui(`한 번에 선택한 파일의 합계는 ${toMB(HWPX_BATCH_MAX_INPUT_BYTES)}MB까지입니다.`,
          `The selected files can total up to ${toMB(HWPX_BATCH_MAX_INPUT_BYTES)} MiB.`);
      setError(files.length
        ? ui(`${limit} 이전에 선택한 파일과 변환 결과는 그대로입니다.`, `${limit} Your previous selection and results are unchanged.`)
        : limit);
      return;
    }
    clearRowDownloads();
    setArchive(undefined);
    setResults([]);
    setError('');
    setStatus('');
    setDone(0);
    setFiles(list);
  }

  async function convert() {
    if (job.current || !files.length) return;
    const controller = new AbortController();
    job.current = controller;
    setRunning(true);
    setResults([]);
    clearRowDownloads();
    setArchive(undefined);
    setError('');
    setStatus(ui('파일을 읽고 있습니다.', 'Reading files…'));
    setDone(0);
    try {
      const items = await convertHwpxBatch(files, generateBatchHwpx, { signal: controller.signal,
        onProgress: (finished, total) => {
          if (job.current !== controller || controller.signal.aborted) return;
          setDone(finished);
          setStatus(ui(`${total}개 중 ${finished}개 처리`, `Processed ${finished} of ${total} files`));
        },
      });
      const outputs = items.filter(item => item.outputName !== undefined);
      let zip: Blob | undefined;
      if (outputs.length) {
        setStatus(ui('ZIP 파일을 만드는 중입니다.', 'Preparing the ZIP…'));
        try { zip = await createHwpxBatchZip(items); } catch { /* Publish the individual files even if packaging fails. */ }
      }
      controller.signal.throwIfAborted();
      if (job.current !== controller) return;
      const { urls, release } = createBatchDownloadUrls(outputs, item =>
        new Blob([item.buffer], { type: 'application/hwp+zip' }));
      rowDownloads.current = release;
      setResults(items.map(({ fileName, outputName, error }) => ({
        fileName, outputName, error, downloadUrl: outputName === undefined ? undefined : urls.get(outputName),
      })));
      let archiveUrl: string | undefined;
      if (zip) {
        try { archiveUrl = URL.createObjectURL(zip); } catch { /* Per-file downloads remain available. */ }
      }
      if (archiveUrl) {
        setArchive(archiveUrl);
        analytics.hwpxBatchZipReady();
      } else if (outputs.length) {
        setError(ui('ZIP을 만들지 못했습니다. 변환된 파일을 아래에서 하나씩 받을 수 있습니다.', 'The ZIP could not be created. You can still download the converted files individually below.'));
      }
      setStatus(ui(`${outputs.length}개 변환 완료, ${items.length - outputs.length}개 실패`, `Converted ${outputs.length}; failed ${items.length - outputs.length}`));
    } catch {
      if (job.current !== controller) return;
      if (controller.signal.aborted) setStatus(ui('변환을 취소했습니다. 선택한 파일은 그대로입니다.', 'Conversion canceled. Your selection has not changed.'));
      else {
        setError(ui('변환 결과를 준비하지 못했습니다. 파일 수를 줄여 다시 시도해 주세요.', 'The results could not be prepared. Try again with fewer files.'));
        setStatus('');
      }
    } finally {
      if (job.current === controller) {
        job.current = null;
        setRunning(false);
      }
    }
  }

  return (
    <section className="guide-note" aria-labelledby="batch-title">
      <h2 id="batch-title">{ui('마크다운 파일 여러 개 변환하기', 'Batch convert Markdown files')}</h2>
      <p id="batch-limits">{ui(
        `최대 ${HWPX_BATCH_MAX_FILES}개 · 파일당 ${HWPX_BATCH_MAX_FILE_BYTES / 1024}KB · 전체 ${toMB(HWPX_BATCH_MAX_INPUT_BYTES)}MB`,
        `Up to ${HWPX_BATCH_MAX_FILES} files · ${HWPX_BATCH_MAX_FILE_BYTES / 1024} KiB per file · ${toMB(HWPX_BATCH_MAX_INPUT_BYTES)} MiB total`,
      )}</p>
      <p id="batch-encoding">{ui('UTF-8 또는 BOM(인코딩 표시)이 있는 UTF-16 마크다운 파일을 읽습니다.', 'Accepts UTF-8 and UTF-16 Markdown with a byte order mark (BOM).')}</p>
      <label className="mt-4 block text-sm font-bold" htmlFor="hwpx-batch-files">{ui('마크다운 파일 선택', 'Choose Markdown files')}</label>
      <input id="hwpx-batch-files" type="file" multiple accept=".md,.markdown" aria-describedby="batch-limits batch-encoding"
        className="mt-2 block w-full max-w-full text-sm file:mr-2 file:rounded-lg file:border file:border-[var(--color-border)] file:bg-[var(--color-bg)] file:px-3 file:py-3"
        disabled={running} onChange={event => {
          const selected = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';
          if (selected.length) select(selected);
        }} />
      {files.length > 0 && <ul aria-label={ui('선택한 파일', 'Selected files')} className="my-3 list-disc space-y-1 pl-5 text-sm [overflow-wrap:anywhere]">
        {files.map((file, index) => <li key={index}>{file.name}</li>)}
      </ul>}
      {error && <p role="alert" className="mt-3 font-bold">{error}</p>}
      <div className="guide-actions mt-4">
        <button type="button" className="guide-button disabled:opacity-50" disabled={running || !files.length}
          onClick={() => void convert()}>{ui('HWPX로 변환', 'Convert to HWPX')}</button>
        {running && <button type="button" className="guide-button guide-button-secondary" onClick={() => job.current?.abort()}>{ui('취소', 'Cancel')}</button>}
        {archive && <a className="guide-button guide-button-secondary" href={archive} download="MDView-HWPX.zip">{ui('변환 결과 ZIP 다운로드', 'Download HWPX ZIP')}</a>}
      </div>
      {running && <progress className="mt-3 block max-w-full" max={files.length} value={done} aria-label={ui('변환 진행률', 'Conversion progress')} />}
      <p role="status" className="mt-3">{status}</p>
      {results.length > 0 && <ul aria-label={ui('파일별 변환 결과', 'Per-file results')} className="mt-3 space-y-2 text-sm [overflow-wrap:anywhere]">
        {results.map((result, index) => <li key={index}>
          <strong>{result.fileName}</strong>{' · '}
          {result.error ? (locale === 'en' ? messagesEn : messages)[result.error] : ui(`완료: ${result.outputName}`, `Ready: ${result.outputName}`)}
          {result.downloadUrl && <div className="mt-1">
            <a className="guide-button guide-button-secondary" href={result.downloadUrl} download={result.outputName}
              aria-label={ui(`${result.outputName} 다운로드`, `Download ${result.outputName}`)}>{ui('이 파일 다운로드', 'Download this file')}</a>
          </div>}
        </li>)}
      </ul>}
    </section>
  );
}
