'use client';

import { analytics } from '@/lib/analytics';
import { createBatchDownloadUrls } from '@/lib/batch-download-urls';
import { useEffect, useRef, useState } from 'react';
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
type ResultSummary = { fileName: string; outputName?: string; downloadUrl?: string; error?: keyof typeof messages };
const toMB = (bytes: number) => bytes / (1024 * 1024);

export function HwpxBatchConverter() {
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
    clearRowDownloads();
    setArchive(undefined);
    setResults([]);
    setError('');
    setStatus('');
    setDone(0);
    const invalid = checkHwpxBatch(list);
    setFiles(invalid ? [] : list);
    if (invalid) {
      setError(invalid === 'count' ? `파일은 ${HWPX_BATCH_MAX_FILES}개까지 고를 수 있습니다.`
        : `한 번에 선택한 파일의 합계는 ${toMB(HWPX_BATCH_MAX_INPUT_BYTES)}MB까지입니다.`);
    }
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
    setStatus('파일을 읽고 있습니다.');
    setDone(0);
    try {
      const items = await convertHwpxBatch(files, generateBatchHwpx, { signal: controller.signal,
        onProgress: (finished, total) => {
          if (job.current !== controller || controller.signal.aborted) return;
          setDone(finished);
          setStatus(`${total}개 중 ${finished}개 처리`);
        },
      });
      const outputs = items.filter(item => item.outputName !== undefined);
      let zip: Blob | undefined;
      if (outputs.length) {
        setStatus('ZIP 파일을 만드는 중입니다.');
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
        setError('ZIP을 만들지 못했습니다. 변환된 파일을 아래에서 하나씩 받을 수 있습니다.');
      }
      setStatus(`${outputs.length}개 변환 완료, ${items.length - outputs.length}개 실패`);
    } catch {
      if (job.current !== controller) return;
      if (controller.signal.aborted) setStatus('변환을 취소했습니다. 선택한 파일은 그대로입니다.');
      else {
        setError('변환 결과를 준비하지 못했습니다. 파일 수를 줄여 다시 시도해 주세요.');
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
      <h2 id="batch-title">마크다운 파일 여러 개 변환하기</h2>
      <p id="batch-limits">최대 {HWPX_BATCH_MAX_FILES}개 · 파일당 {HWPX_BATCH_MAX_FILE_BYTES / 1024}KB · 전체 {toMB(HWPX_BATCH_MAX_INPUT_BYTES)}MB</p>
      <p id="batch-encoding">UTF-8 또는 BOM(인코딩 표시)이 있는 UTF-16 마크다운 파일을 읽습니다.</p>
      <label className="mt-4 block text-sm font-bold" htmlFor="hwpx-batch-files">마크다운 파일 선택</label>
      <input id="hwpx-batch-files" type="file" multiple accept=".md,.markdown" aria-describedby="batch-limits batch-encoding"
        className="mt-2 block w-full max-w-full text-sm file:mr-2 file:rounded-lg file:border file:border-[var(--color-border)] file:bg-[var(--color-bg)] file:px-3 file:py-3"
        disabled={running} onChange={event => {
          const selected = Array.from(event.currentTarget.files ?? []);
          event.currentTarget.value = '';
          if (selected.length) select(selected);
        }} />
      {files.length > 0 && <ul aria-label="선택한 파일" className="my-3 list-disc space-y-1 pl-5 text-sm [overflow-wrap:anywhere]">
        {files.map((file, index) => <li key={index}>{file.name}</li>)}
      </ul>}
      {error && <p role="alert" className="mt-3 font-bold">{error}</p>}
      <div className="guide-actions mt-4">
        <button type="button" className="guide-button disabled:opacity-50" disabled={running || !files.length}
          onClick={() => void convert()}>HWPX로 변환</button>
        {running && <button type="button" className="guide-button guide-button-secondary" onClick={() => job.current?.abort()}>취소</button>}
        {archive && <a className="guide-button guide-button-secondary" href={archive} download="MDView-HWPX.zip">변환 결과 ZIP 다운로드</a>}
      </div>
      {running && <progress className="mt-3 block max-w-full" max={files.length} value={done} aria-label="변환 진행률" />}
      <p role="status" className="mt-3">{status}</p>
      {results.length > 0 && <ul aria-label="파일별 변환 결과" className="mt-3 space-y-2 text-sm [overflow-wrap:anywhere]">
        {results.map((result, index) => <li key={index}>
          <strong>{result.fileName}</strong>{' · '}
          {result.error ? messages[result.error] : `완료: ${result.outputName}`}
          {result.downloadUrl && <div className="mt-1">
            <a className="guide-button guide-button-secondary" href={result.downloadUrl} download={result.outputName}
              aria-label={`${result.outputName} 다운로드`}>이 파일 다운로드</a>
          </div>}
        </li>)}
      </ul>}
    </section>
  );
}
