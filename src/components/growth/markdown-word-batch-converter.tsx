'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { createBatchDownloadUrls } from '@/lib/batch-download-urls';
import { DOCX_MIME } from '@/lib/docx-input';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import type { ToolLocale } from '@/lib/locale-paths';
import { checkMarkdownWordBatch, convertMarkdownWordBatch, type MarkdownWordBatchItem } from '@/lib/markdown-word-batch';

type Failed = Extract<MarkdownWordBatchItem, { error: unknown }>;
type Published = { rows: { name: string; warning: boolean; url: string }[]; archive?: string; keepWebLinks: boolean };

const errors: Record<Failed['error'], [string, string]> = {
  format: ['Choose a .md, .markdown or .txt file.', '.md, .markdown, .txt 파일을 선택하세요.'],
  size: ['The file or its UTF-8 text exceeds 256 KiB.', '원본 파일 또는 UTF-8로 읽은 텍스트가 256 KB를 초과했습니다.'],
  unreadable: ['Could not read this file. Save it as UTF-8 and retry.', '파일을 읽을 수 없습니다. UTF-8로 저장하고 다시 시도하세요.'],
  empty: ['No convertible content.', '변환할 본문이 없습니다.'],
  limit: ['Content is too complex. Split the file and try again.', '구조가 복잡합니다. 파일을 나눠 다시 시도하세요.'],
  failed: ['Could not create a Word file.', 'Word 파일을 만들지 못했습니다.'],
  'output-limit': ['The batch reached its 16 MiB output limit. Convert this file separately.', '결과 합계 16 MB 한도에 도달했습니다. 이 파일은 따로 변환하세요.'],
  timeout: ['This file took too long. Try a smaller file.', '변환 시간이 너무 길었습니다. 파일을 나눠 보세요.'],
  'no-text': ['No convertible content.', '변환할 본문이 없습니다.'],
};

export function MarkdownWordBatchConverter({ locale }: { locale: ToolLocale }) {
  const t = (en: string, ko: string) => locale === 'en' ? en : ko;
  const [files, setFiles] = useState<File[]>([]);
  const [published, setPublished] = useState<Published>();
  const [currentOutput, setCurrentOutput] = useState(false);
  const [issues, setIssues] = useState<Failed[]>([]);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [keepWebLinks, setKeepWebLinks] = useState(false);
  const [running, setRunning] = useState(false);
  const [stopping, setStopping] = useState(false);
  const job = useRef<AbortController | null>(null);
  const release = useRef<(() => void) | undefined>(undefined);
  useEffect(() => () => {
    const ongoing = job.current;
    job.current = null;
    ongoing?.abort();
    release.current?.();
  }, []);

  function select(next: File[]) {
    if (job.current || !next.length) return;
    const invalid = checkMarkdownWordBatch(next);
    if (invalid) {
      const message = invalid === 'count' ? t('Choose up to 10 files.', '파일을 최대 10개까지 선택하세요.')
        : t('The total selection must be 1 MiB or less.', '선택한 파일 합계는 1 MB 이하여야 합니다.');
      setError(message + t(' Your previous selection was kept.', ' 이전 선택은 그대로 두었습니다.'));
      return;
    }
    setError('');
    setStatus('');
    setCurrentOutput(false);
    setIssues([]);
    setFiles(next);
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const next = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    select(next);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (job.current) return;
    const next = readLocalFileDrop(event.dataTransfer);
    if (next.kind === 'files') select(next.files);
    else if (next.kind === 'directory') setError(t('Drop files, not folders.', '폴더가 아닌 파일을 놓아 주세요.'));
  }

  async function convert(event: FormEvent) {
    event.preventDefault();
    if (job.current || !files.length) return;
    const controller = new AbortController(), signal = controller.signal;
    job.current = controller;
    setRunning(true);
    setCurrentOutput(false);
    setStopping(false);
    setError('');
    setIssues([]);
    setStatus(t('Preparing conversion…', '변환 준비 중…'));
    try {
      const { writeBatchMarkdownWord } = await import('@/lib/markdown-word-batch-browser');
      const items = await convertMarkdownWordBatch(files, {
        signal, write: (text, active) => writeBatchMarkdownWord(text, active, locale, keepWebLinks),
        onProgress: (finished, total) => setStatus(t('Processed ' + finished + ' of ' + total + ' files.', '파일 ' + total + '개 중 ' + finished + '개 처리.')),
      });
      const good = items.flatMap(row => 'output' in row ? [row.output] : []);
      const failed = items.filter((row): row is Failed => 'error' in row);
      let blob: Blob | undefined;
      if (good.length > 1) {
        setStatus(t('Preparing ZIP…', 'ZIP 준비 중…'));
        try {
          const { zipHwpWordBatch } = await import('@/lib/hwp-word-batch');
          blob = await zipHwpWordBatch(items, signal);
        } catch { signal.throwIfAborted(); }
      }
      signal.throwIfAborted();
      if (job.current !== controller) return;
      if (good.length) {
        const perFile = createBatchDownloadUrls(good.map(row => ({ ...row, outputName: row.name })),
          row => new Blob([row.bytes], { type: DOCX_MIME }));
        let archive: string | undefined;
        if (blob) {
          try { archive = URL.createObjectURL(blob); } catch { /* Individual DOCX links remain usable. */ }
        }
        release.current?.();
        release.current = () => {
          perFile.release();
          if (archive) URL.revokeObjectURL(archive);
        };
        setPublished({ rows: good.map(({ name, warning }) => ({ name, warning, url: perFile.urls.get(name)! })), archive, keepWebLinks });
        setCurrentOutput(true);
        if (good.length > 1 && !archive) setError(t('ZIP is unavailable. Download the individual Word files below.', 'ZIP을 만들지 못했습니다. 아래에서 Word 파일을 하나씩 받으세요.'));
      }
      setIssues(failed);
      setStatus(t(good.length + ' Word files ready; ' + failed.length + ' not converted.', 'Word 파일 ' + good.length + '개 변환 완료, ' + failed.length + '개 변환 실패.'));
    } catch {
      if (job.current !== controller) return;
      if (signal.aborted) setStatus(t('Conversion canceled.', '변환을 취소했습니다.'));
      else setError(t('Could not complete the batch. Previous downloads are still available.', '일괄 변환을 완료하지 못했습니다. 이전 다운로드는 유지됩니다.'));
    } finally {
      if (job.current === controller) {
        job.current = null;
        setRunning(false);
        setStopping(false);
      }
    }
  }

  return <section className="guide-section grid gap-4 min-w-0" data-markdown-word-batch>
    <h2>{t('Choose Markdown files', '마크다운 파일 선택')}</h2>
    <form onSubmit={convert} className="grid gap-3">
      <div className="rounded-lg border border-dashed border-[var(--color-border)] p-3" data-markdown-word-batch-drop
        onDragOver={event => { if (!hasLocalFiles(event.dataTransfer)) return; event.preventDefault(); event.dataTransfer.dropEffect = job.current ? 'none' : 'copy'; }}
        onDrop={drop}>
        <label htmlFor="markdown-word-batch-file" className="block font-semibold">{t('Choose or drop up to 10 files', '파일 최대 10개 선택 또는 끌어놓기')}</label>
        <input id="markdown-word-batch-file" className="mt-2 block w-full min-w-0 text-base"
          type="file" accept=".md,.markdown,.txt" multiple onChange={choose} disabled={running} aria-describedby="markdown-word-batch-limits" />
      </div>
      <p id="markdown-word-batch-limits" className="text-sm">
        {t('Use .md, .markdown or .txt in UTF-8 or UTF-16 with a BOM. Up to 256 KiB per file (original and UTF-8 text), 1 MiB total input and 16 MiB total output.',
          '.md·.markdown·.txt(UTF-8 또는 BOM이 있는 UTF-16). 파일당 원본과 UTF-8로 읽은 텍스트 각 256 KB, 전체 입력 1 MB, 전체 결과 16 MB까지 지원합니다.')}
      </p>
      {!!files.length && <ol aria-label={t('Selected files', '선택한 파일')} className="list-decimal ps-5 text-sm">
        {files.map((file, index) => <li key={index} className="break-all">{file.name}</li>)}
      </ol>}
      <label className="flex min-h-11 w-fit items-center gap-2">
        <input id="markdown-word-batch-links" type="checkbox" checked={keepWebLinks} disabled={running}
          aria-describedby="markdown-word-batch-links-help" onChange={event => {
            if (job.current) return;
            setKeepWebLinks(event.currentTarget.checked);
            setCurrentOutput(false);
            setStatus('');
          }} />
        {t('Keep clickable HTTPS links', 'HTTPS 링크를 클릭할 수 있게 유지')}
      </label>
      <p id="markdown-word-batch-links-help" className="text-sm">
        {t('Off by default. When on, eligible HTTPS links stay clickable in each Word file. MDView does not visit them. Relative links, local files and other schemes are not carried over.',
          '기본값은 꺼짐입니다. 켜면 각 Word 파일에서 지원되는 HTTPS 링크를 클릭할 수 있습니다. MDView는 링크를 열지 않으며 상대 링크, 로컬 파일 및 그 밖의 주소 형식은 옮기지 않습니다.')}
      </p>
      <div className="flex flex-wrap gap-2">
        <button className="guide-button guide-button-primary disabled:opacity-50" type="submit" disabled={running || !files.length}>{t('Convert to Word files', 'Word 파일로 변환')}</button>
        {running && <button className="guide-button guide-button-secondary disabled:opacity-50" type="button" disabled={stopping} onClick={() => {
          setStopping(true);
          setStatus(t('Canceling…', '취소 중…'));
          job.current?.abort();
        }}>{t('Cancel', '취소')}</button>}
      </div>
    </form>
    <p role="status" aria-atomic="true" className="empty:sr-only">{status}</p>
    {error && <p role="alert">{error}</p>}
    {!!issues.length && <ul aria-label={t('Files not converted', '변환하지 못한 파일')} className="list-disc ps-5">
      {issues.map((row, index) => <li key={index} className="break-all">{row.file}: {t(...errors[row.error])}</li>)}
    </ul>}
    {published && <div className="grid gap-2">
      <h3>{!currentOutput ? t('Previous downloads', '이전 다운로드') : t('Download Word files', 'Word 파일 다운로드')}</h3>
      {published.keepWebLinks && <p className="text-sm" data-markdown-word-batch-links-output>{t('HTTPS link preservation was on for these downloads. Check the links before sharing.', '이 다운로드는 HTTPS 링크 유지 옵션을 켜고 만든 결과입니다. 공유 전에 링크를 확인하세요.')}</p>}
      {published.archive && <a className="guide-button guide-button-primary w-fit" href={published.archive} download="MDView-Markdown-Word.zip">{t('Download all Word files as ZIP', 'Word 파일 전체 ZIP 다운로드')}</a>}
      <ul className="list-disc ps-5">
        {published.rows.map(row => <li key={row.name} className="break-all">
          <a className="guide-button guide-button-secondary min-h-11 min-w-11 max-w-full" href={row.url} download={row.name}>{row.name}</a>
          {row.warning && <p className="text-sm">{t('Some elements were kept as plain text. Compare with the original.', '일부 요소는 일반 텍스트로 옮겼습니다. 원본과 비교해 주세요.')}</p>}
        </li>)}
      </ul>
    </div>}
  </section>;
}
