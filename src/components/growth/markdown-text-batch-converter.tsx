'use client';

import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { createBatchDownloadUrls } from '@/lib/batch-download-urls';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import { checkTextBatch, convertTextBatch, type BatchTextError, type BatchTextRow } from '@/lib/markdown-text-batch';
import type { PrintLegacyEncoding } from '@/lib/markdown-print-file';
import { prepareMarkdownText } from '@/lib/markdown-text-browser';

type Failed = Extract<BatchTextRow, { error: BatchTextError }>;
type Download = { outputName: string; url: string; warning: boolean };
type Published = { entries: Download[]; zip?: string };

const failures: Record<BatchTextError, readonly [string, string]> = {
  format: ['.md 또는 .markdown만 변환합니다.', 'Use .md or .markdown.'],
  size: ['파일 또는 읽은 텍스트가 256 KiB를 넘습니다.', 'The file or decoded UTF-8 text exceeds 256 KiB.'],
  encoding: ['선택한 인코딩으로 읽을 수 없습니다.', 'The file could not be read with the selected encoding.'],
  empty: ['변환할 글자가 없습니다.', 'No text to convert.'],
  invalid: ['마크다운으로 읽을 수 없습니다.', 'Could not read this as Markdown.'],
  limit: ['구조가 복잡합니다. 파일을 나눠 보세요.', 'Content is too complex. Try splitting the file.'],
  output: ['결과 용량 한도에 도달했습니다. 이 파일은 따로 변환하세요.', 'Output limit reached. Convert this file separately.'],
  failed: ['파일을 읽거나 변환하지 못했습니다.', 'Could not read or convert this file.'],
};

export function MarkdownTextBatchConverter({ locale }: { locale: 'ko' | 'en' }) {
  const t = (ko: string, en: string) => locale === 'ko' ? ko : en;
  const [files, setFiles] = useState<File[]>([]);
  const [published, setPublished] = useState<Published>();
  const [current, setCurrent] = useState(false);
  const [issues, setIssues] = useState<Failed[]>([]);
  const [retryable, setRetryable] = useState<number[]>([]);
  const [encodings, setEncodings] = useState<ReadonlyMap<number, PrintLegacyEncoding>>(new Map());
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const job = useRef<AbortController | null>(null);
  const release = useRef<(() => void) | undefined>(undefined);

  useEffect(() => () => {
    const running = job.current;
    job.current = null;
    running?.abort();
    release.current?.();
  }, []);

  function select(next: File[]) {
    if (job.current || !next.length) return;
    const invalid = checkTextBatch(next);
    if (invalid) {
      setError(invalid === 'count'
        ? t('파일은 최대 10개까지 선택하세요. 이전 선택은 유지됩니다.', 'Choose up to 10 files. The previous selection was kept.')
        : t('파일 합계는 1 MiB 이하여야 합니다. 이전 선택은 유지됩니다.', 'Choose up to 1 MiB total. The previous selection was kept.'));
      return;
    }
    setFiles(next);
    setRetryable([]);
    setEncodings(new Map());
    setError('');
    setStatus('');
    setCurrent(false);
    setIssues([]);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (job.current) return;
    const result = readLocalFileDrop(event.dataTransfer);
    if (result.kind === 'files') select(result.files);
    else setError(t('폴더가 아닌 마크다운 파일을 놓아 주세요.', 'Drop Markdown files, not a folder.'));
  }

  async function convert(event: FormEvent) {
    event.preventDefault();
    if (job.current || !files.length) return;
    const controller = new AbortController();
    const { signal } = controller;
    job.current = controller;
    setBusy(true);
    setCurrent(false);
    setIssues([]);
    setError('');
    try {
      const rows = await convertTextBatch(files, { signal, encodings,
        write: (markdown, active) => prepareMarkdownText(markdown, false, active),
        onProgress: (done, total) => setStatus(t(total + '개 중 ' + done + '개 처리', 'Processed ' + done + ' of ' + total + ' files')),
      });
      const ready = rows.filter(row => 'outputName' in row);
      let zip: Blob | undefined;
      if (ready.length > 1) {
        try {
          const { default: JSZip } = await import('jszip');
          signal.throwIfAborted();
          const archive = new JSZip();
          for (const row of ready) archive.file(row.outputName, row.bytes);
          zip = await archive.generateAsync({ type: 'blob', compression: 'STORE' });
        } catch { signal.throwIfAborted(); }
      }
      signal.throwIfAborted();
      if (job.current !== controller) return;
      const failed = rows.filter((row): row is Failed => 'error' in row);
      if (ready.length) {
        const links = createBatchDownloadUrls(ready, row => new Blob([row.bytes], { type: 'text/plain;charset=utf-8' }));
        let archiveUrl: string | undefined;
        if (zip) {
          try { archiveUrl = URL.createObjectURL(zip); } catch { /* Keep individual TXT downloads. */ }
        }
        release.current?.();
        release.current = () => {
          links.release();
          if (archiveUrl) URL.revokeObjectURL(archiveUrl);
        };
        setPublished({ entries: ready.map(row => ({ outputName: row.outputName, warning: row.warning, url: links.urls.get(row.outputName)! })), zip: archiveUrl });
        setCurrent(true);
        if (ready.length > 1 && !archiveUrl) setError(t('ZIP을 만들지 못했습니다. 아래에서 TXT 파일을 하나씩 받으세요.', 'ZIP unavailable. Download the TXT files individually below.'));
      }
      setRetryable(previous => rows.flatMap((row, index) =>
        (('error' in row && row.canTryLegacy) || previous.includes(index)) ? [index] : []));
      setIssues(failed);
      setStatus(t('TXT ' + ready.length + '개 준비, ' + failed.length + '개 변환 실패.', ready.length + ' TXT files ready; ' + failed.length + ' not converted.'));
    } catch {
      if (job.current !== controller) return;
      if (signal.aborted) setStatus(t('변환을 취소했습니다.', 'Conversion canceled.'));
      else setError(t('일괄 변환을 완료하지 못했습니다. 이전 결과는 유지됩니다.', 'Could not complete the batch. Previous downloads are still available.'));
    } finally {
      if (job.current === controller) {
        job.current = null;
        setBusy(false);
      }
    }
  }

  return <section id="markdown-text-batch" className="guide-section mt-9 grid min-w-0 gap-4" aria-labelledby="markdown-text-batch-title">
    <h2 id="markdown-text-batch-title">{t('여러 마크다운 파일을 TXT로 변환', 'Convert multiple Markdown files to TXT')}</h2>
    <form onSubmit={convert} className="grid min-w-0 gap-3">
      <div className="rounded-lg border border-dashed border-[var(--color-border)] p-3"
        onDragOver={event => {
          if (!hasLocalFiles(event.dataTransfer)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = job.current ? 'none' : 'copy';
        }} onDrop={drop}>
        <label htmlFor="markdown-text-batch-file" className="block font-semibold">{t('파일 선택 또는 끌어놓기', 'Choose or drop files')}</label>
        <input id="markdown-text-batch-file" type="file" multiple accept=".md,.markdown,text/markdown" disabled={busy}
          className="mt-2 block w-full min-w-0 text-base" aria-describedby="markdown-text-batch-limits"
          onChange={event => {
            const next = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = '';
            select(next);
          }} />
      </div>
      <p id="markdown-text-batch-limits" className="text-sm">{t(
        '최대 10개 · 파일당 256 KiB · 합계 1 MiB. UTF-8 또는 BOM이 있는 UTF-16을 지원합니다. 파일은 업로드하지 않습니다.',
        'Up to 10 files, 256 KiB each, 1 MiB total. Supports UTF-8 and UTF-16 with a BOM. Files are not uploaded.')}</p>
      {files.length > 0 && <ul className="list-disc space-y-1 pl-5" aria-label={t('선택한 마크다운 파일', 'Selected Markdown files')}>
        {files.map((file, index) => <li key={index} className="break-all">
          <bdi>{file.name}</bdi>
          {retryable.includes(index) && <label className="mt-1 flex w-fit flex-wrap items-center gap-2 text-sm">
            {t('이 파일의 인코딩', 'Encoding for this file')} <span className="sr-only"><bdi>{file.name}</bdi> ({index + 1})</span>
            <select data-markdown-text-batch-encoding={index} disabled={busy} value={encodings.get(index) ?? ''}
              className="max-w-full rounded-md border border-[var(--color-border)] p-2 text-base"
              onChange={event => {
                const value = event.currentTarget.value;
                setEncodings(previous => {
                  const next = new Map(previous);
                  if (value === 'euc-kr' || value === 'windows-1252') next.set(index, value);
                  else next.delete(index);
                  return next;
                });
                setCurrent(false);
                setStatus(t('인코딩을 바꿨습니다. 다시 변환을 눌러 주세요.', 'Encoding changed. Convert again to apply it.'));
              }}>
              <option value="">{t('기본 (UTF-8 / UTF-16 BOM)', 'Default (UTF-8 / UTF-16 BOM)')}</option>
              <option value="euc-kr">{t('한국어 Windows (CP949)', 'Korean Windows (CP949)')}</option>
              <option value="windows-1252">{t('서유럽 Windows (1252)', 'Western Windows (1252)')}</option>
            </select>
          </label>}
        </li>)}
      </ul>}
      {retryable.length > 0 && <p className="text-sm">{t(
        '파일의 원래 인코딩을 아는 경우에만 해당 파일의 옵션을 선택한 뒤 다시 변환하세요. 다른 파일의 인코딩은 바뀌지 않습니다.',
        'If you know the original encoding, choose it for that file and convert again. Other files keep their own encoding choices.')}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="guide-button guide-button-primary disabled:opacity-50" disabled={!files.length || busy}>
          {t('TXT 일괄 변환', 'Convert files to TXT')}</button>
        {busy && <button type="button" className="guide-button guide-button-secondary" onClick={() => job.current?.abort()}>
          {t('취소', 'Cancel')}</button>}
      </div>
    </form>
    <p role="status">{status}</p>
    {error && <p role="alert" className="guide-note">{error}</p>}
    {issues.length > 0 && <ul aria-label={t('변환하지 못한 파일', 'Files not converted')} className="list-disc space-y-1 pl-5">
      {issues.map((row, i) => <li key={i} className="break-all"><bdi>{row.fileName}</bdi>: {row.canTryLegacy ? t('UTF-8로 읽지 못했습니다. 위에서 인코딩을 선택해 다시 변환할 수 있습니다.', 'Could not read as UTF-8. Choose an encoding above to retry.') : t(...failures[row.error])}</li>)}
    </ul>}
    {published && <div className="grid gap-2">
      {!current && <p className="guide-note">{t('이전 변환 결과입니다.', 'These are from the previous conversion.')}</p>}
      {published.zip && <a href={published.zip} download="MDView-Markdown-TXT.zip" className="guide-button guide-button-secondary w-fit">
        {t('TXT 결과 ZIP 다운로드', 'Download TXT results as ZIP')}</a>}
      <ul aria-label={t('TXT 다운로드', 'TXT downloads')} className="list-disc space-y-1 pl-5">
        {published.entries.map(row => <li key={row.outputName} className="break-all">
          <a className="guide-editor-link" href={row.url} download={row.outputName}><bdi>{row.outputName}</bdi></a>
          {row.warning && <span className="ml-2 text-sm">{t('일부 서식은 글자로 표시됩니다.', 'Some formatting is shown as text.')}</span>}
        </li>)}
      </ul>
    </div>}
  </section>;
}
