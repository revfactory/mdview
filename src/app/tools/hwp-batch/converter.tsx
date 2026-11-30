'use client';

import { analytics } from '@/lib/analytics';
import { createBatchDownloadUrls } from '@/lib/batch-download-urls';
import { useEffect, useRef, useState } from 'react';
import { convertHwpBatch, HWP_BATCH_MAX_FILES, HWP_BATCH_MAX_FILE_BYTES, HWP_BATCH_MAX_INPUT_BYTES,
  HwpBatchLimitError, validateHwpBatch } from '@/lib/hwp-batch';
import { HWP_SOURCE_BUNDLE_MAX_BYTES, makeHwpSourceBundle } from '@/lib/hwp-batch-source-bundle';
import { createHwpBatchZip, parseBatchHwpFile } from '@/lib/hwp-batch-browser';

const messages = {
  format: 'HWP 또는 HWPX 파일이 아닙니다.',
  size: '빈 파일이거나 파일당 20MB 제한을 넘었습니다.',
  empty: '변환할 본문을 찾지 못했습니다.',
  'output-limit': '전체 마크다운 출력 용량을 초과했습니다.',
  unreadable: '변환하지 못했습니다. 파일이 정상적으로 열리는지와 암호 설정을 확인하세요.',
};
type ResultSummary = { fileName: string; outputName?: string; downloadUrl?: string; error?: keyof typeof messages; warnings?: string[] };
const toMB = (bytes: number) => bytes / (1024 * 1024);

export function HwpBatchConverter() {
  const [files, setFiles] = useState<File[]>([]);
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [results, setResults] = useState<ResultSummary[]>([]);
  const [archive, setArchive] = useState<string>();
  const [bundle, setBundle] = useState<string>();
  const [bundleTooLarge, setBundleTooLarge] = useState(false);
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
  useEffect(() => () => { if (bundle) URL.revokeObjectURL(bundle); }, [bundle]);

  function select(list: File[]) {
    if (job.current) return;
    clearRowDownloads();
    setArchive(undefined);
    setBundle(undefined);
    setBundleTooLarge(false);
    setResults([]);
    setError('');
    setStatus('');
    setDone(0);
    try {
      validateHwpBatch(list);
      setFiles(list);
    } catch (err) {
      setFiles([]);
      if (err instanceof HwpBatchLimitError) {
        setError(err.code === 'count' ? `파일은 ${HWP_BATCH_MAX_FILES}개까지 고를 수 있습니다.`
          : `한 번에 선택한 파일의 합계는 ${toMB(HWP_BATCH_MAX_INPUT_BYTES)}MB까지입니다.`);
      }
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
    setBundle(undefined);
    setBundleTooLarge(false);
    setError('');
    setStatus('파일을 읽고 있습니다.');
    setDone(0);
    try {
      const items = await convertHwpBatch(files, { parse: parseBatchHwpFile, signal: controller.signal,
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
        try { zip = await createHwpBatchZip(items); } catch { /* Publish the individual files even if packaging fails. */ }
      }
      controller.signal.throwIfAborted();
      if (job.current !== controller) return;
      const { urls, release } = createBatchDownloadUrls(outputs, item =>
        new Blob([item.markdown], { type: 'text/markdown;charset=utf-8' }));
      rowDownloads.current = release;
      setResults(items.map(({ fileName, outputName, warnings, error }) => ({
        fileName, outputName, warnings, error, downloadUrl: outputName === undefined ? undefined : urls.get(outputName),
      })));
      let archiveUrl: string | undefined;
      if (zip) {
        try { archiveUrl = URL.createObjectURL(zip); } catch { /* Per-file downloads remain available. */ }
      }
      if (archiveUrl) {
        setArchive(archiveUrl);
        analytics.hwpBatchZipReady();
      } else if (outputs.length) {
        setError('ZIP을 만들지 못했습니다. 변환된 파일을 아래에서 하나씩 받을 수 있습니다.');
      }
      try {
        const combined = makeHwpSourceBundle(items);
        if (combined.kind === 'ready') {
          const file = new Blob(combined.parts, { type: 'text/markdown;charset=utf-8' });
          setBundle(URL.createObjectURL(file));
        } else if (combined.kind === 'size') setBundleTooLarge(true);
      } catch { /* Do not disturb ZIP or per-file links. */ }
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
      <h2 id="batch-title">여러 한글 파일 변환하기</h2>
      <p id="batch-limits">최대 {HWP_BATCH_MAX_FILES}개 · 파일당 {toMB(HWP_BATCH_MAX_FILE_BYTES)}MB · 전체 {toMB(HWP_BATCH_MAX_INPUT_BYTES)}MB</p>
      <label className="mt-4 block text-sm font-bold" htmlFor="hwp-batch-files">HWP·HWPX 파일 선택</label>
      <input id="hwp-batch-files" type="file" multiple accept=".hwp,.hwpx" aria-describedby="batch-limits"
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
          onClick={() => void convert()}>마크다운으로 변환</button>
        {running && <button type="button" className="guide-button guide-button-secondary" onClick={() => job.current?.abort()}>취소</button>}
        {archive && <a className="guide-button guide-button-secondary" href={archive} download="MDView-Markdown.zip">변환 결과 ZIP 다운로드</a>}
        {bundle && <a className="guide-button guide-button-secondary" href={bundle} download="MDView-Sources.md"
          aria-describedby="hwp-source-bundle-note" onClick={() => analytics.hwpBatchBundleDownload()}>본문 묶음 .md 다운로드</a>}
      </div>
      {bundle && <p id="hwp-source-bundle-note" className="mt-2 text-sm">변환에 성공한 본문과 원본 파일명을 선택 순서대로 한 파일에 담습니다. 각 본문은 텍스트 블록으로 표시되며, 표 서식을 편집하려면 개별 .md를 이용하세요.</p>}
      {bundleTooLarge && <p className="mt-2 text-sm">본문 묶음은 {toMB(HWP_SOURCE_BUNDLE_MAX_BYTES)}MB까지입니다. ZIP 또는 개별 파일은 받을 수 있습니다.</p>}
      {running && <progress className="mt-3 block max-w-full" max={files.length} value={done} aria-label="변환 진행률" />}
      <p role="status" className="mt-3">{status}</p>
      {results.length > 0 && <ul aria-label="파일별 변환 결과" className="mt-3 space-y-2 text-sm [overflow-wrap:anywhere]">
        {results.map((result, index) => <li key={index}>
          <strong>{result.fileName}</strong>{' · '}
          {result.error ? messages[result.error] : <>완료: {result.outputName}{result.warnings?.length ? ` (경고 ${result.warnings.length}건)` : ''}</>}
          {result.downloadUrl && <div className="mt-1">
            <a className="guide-button guide-button-secondary" href={result.downloadUrl} download={result.outputName}
              aria-label={`${result.outputName} 다운로드`}>이 파일 다운로드</a>
          </div>}
          {result.warnings && result.warnings.length > 0 && <details><summary>경고 보기</summary><ul className="ml-5 list-disc">
            {result.warnings.slice(0, 8).map((warning, i) => <li key={i}>{warning}</li>)}
            {result.warnings.length > 8 && <li>나머지 경고는 개별 파일을 열어 확인하세요.</li>}
          </ul></details>}
        </li>)}
      </ul>}
    </section>
  );
}
