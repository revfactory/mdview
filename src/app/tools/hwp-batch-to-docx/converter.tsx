'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { analytics } from '@/lib/analytics';
import { DOCX_MIME } from '@/lib/docx-input';
import { HwpBatchLimitError, validateHwpBatch } from '@/lib/hwp-batch';
import { parseBatchHwpFile } from '@/lib/hwp-batch-browser';
import { buildHwpWord } from '@/lib/hwp-word-browser';
import type { HwpWordBatchError } from '@/lib/hwp-word-batch';

const issue: Record<HwpWordBatchError, string> = {
  format: 'HWP 또는 HWPX가 아닙니다.',
  size: '비어 있거나 20 MB를 초과했습니다.',
  unreadable: '파일을 읽지 못했습니다. 암호나 손상 여부를 확인하세요.',
  empty: '옮길 수 있는 본문이 없습니다.',
  limit: '본문이 너무 크거나 구조가 복잡합니다. 문서를 나눠 다시 시도하세요.',
  failed: 'Word 파일을 만들지 못했습니다.',
  'output-limit': '결과 합계 16 MiB 한도에 도달했습니다. 이 파일만 따로 변환해 보세요.',
};
type Row = { file: string; error: HwpWordBatchError }
  | { file: string; kind: 'docx' | 'markdown'; name: string; url: string; warning: boolean };
type Output = { rows: Row[]; archive?: string; words: number; recovered: number };

export function HwpWordBatchConverter() {
  const [files, setFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState(false);
  const [stopRequested, setStopRequested] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [output, setOutput] = useState<Output>();
  const job = useRef<AbortController | null>(null);
  const urls = useRef<string[]>([]);
  const archiveClicked = useRef(false);

  useEffect(() => () => {
    job.current?.abort();
    job.current = null;
    for (const url of urls.current) URL.revokeObjectURL(url);
    urls.current = [];
  }, []);

  function clearOutput() {
    for (const url of urls.current) URL.revokeObjectURL(url);
    urls.current = [];
    archiveClicked.current = false;
    setOutput(undefined);
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const next = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    if (!next.length || job.current) return;
    try {
      validateHwpBatch(next);
    } catch (problem) {
      setError(problem instanceof HwpBatchLimitError && problem.code === 'count'
        ? '한 번에 최대 10개까지 선택할 수 있습니다. 기존 선택은 유지했습니다.'
        : '파일 합계는 50 MB 이하로 선택하세요. 기존 선택은 유지했습니다.');
      return;
    }
    clearOutput();
    setFiles(next);
    setNotice(`${next.length}개 파일을 선택했습니다.`);
    setError('');
  }

  async function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!files.length || job.current) return;
    const controller = new AbortController();
    job.current = controller;
    const signal = controller.signal;
    const current = () => job.current === controller && !signal.aborted;
    function makeUrl(blob: Blob) {
      const next = URL.createObjectURL(blob);
      urls.current.push(next);
      return next;
    }
    clearOutput();
    setBusy(true);
    setStopRequested(false);
    setNotice('한글 파일을 읽는 중입니다.');
    setError('');
    try {
      const { convertHwpWordBatch, zipHwpWordBatch } = await import('@/lib/hwp-word-batch');
      if (!current()) return;
      const items = await convertHwpWordBatch(files, { parse: parseBatchHwpFile, write: buildHwpWord, signal,
        onProgress: (done, total) => { if (current()) setNotice(`${total}개 중 ${done}개를 처리했습니다.`); } });
      if (!current()) return;
      const words = items.filter(item => 'output' in item && item.output.kind === 'docx').length;
      const recovered = items.filter(item => 'output' in item && item.output.kind === 'markdown').length;
      let archiveBlob: Blob | undefined;
      if (words + recovered > 0) {
        setNotice('결과 ZIP을 만드는 중입니다.');
        try {
          archiveBlob = await zipHwpWordBatch(items, signal);
        } catch {
          if (current()) setError('ZIP을 만들지 못했습니다. 아래에서 파일을 하나씩 받을 수 있습니다.');
        }
      }
      if (!current()) return;
      const rows: Row[] = items.map(item => {
        if ('error' in item) return item;
        const { bytes, ...entry } = item.output;
        return { file: item.file, ...entry, url: makeUrl(new Blob([bytes],
          { type: entry.kind === 'docx' ? DOCX_MIME : 'text/markdown;charset=utf-8' })) };
      });
      const failed = files.length - words - recovered;
      const archive = archiveBlob && makeUrl(archiveBlob);
      setOutput({ rows, archive, words, recovered });
      setNotice(words || recovered
        ? `Word ${words}개 · 복구 마크다운 ${recovered}개 · 변환 실패 ${failed}개`
        : `Word나 복구 마크다운을 만들지 못했습니다. ${failed}개 파일의 상태를 확인하세요.`);
      if (archive && words) analytics.hwpWordBatchReady();
    } catch {
      if (current()) {
        clearOutput();
        setError('변환을 마치지 못했습니다. 같은 파일을 다시 선택하거나 파일 수를 줄여 보세요.');
        setNotice('');
      }
    } finally {
      if (job.current === controller) {
        job.current = null;
        setBusy(false);
        setStopRequested(false);
      }
    }
  }

  return (
    <form className="guide-section grid min-w-0 gap-4" aria-label="한글 일괄 Word 변환" onSubmit={convert}>
      <div>
        <label htmlFor="hwp-word-batch-file" className="mb-2 block font-semibold">변환할 한글 파일 선택</label>
        <input id="hwp-word-batch-file" type="file" multiple
          accept=".hwp,.hwpx,application/x-hwp,application/hwp+zip" disabled={busy}
          onChange={choose} aria-describedby="hwp-word-batch-limits"
          className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
        <p id="hwp-word-batch-limits" className="mt-2 text-sm">최대 10개 · 파일당 20 MB · 전체 50 MB · 결과 합계 16 MiB</p>
      </div>
      {files.length > 0 && !output && <ul className="list-disc space-y-1 pl-5" aria-label="선택한 파일">
        {files.map((file, i) => <li key={i} className="break-all"><bdi>{file.name}</bdi></li>)}
      </ul>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="guide-button guide-button-primary disabled:opacity-50" disabled={!files.length || busy}>Word 일괄 변환</button>
        {busy && <button type="button" className="guide-button guide-button-secondary" disabled={stopRequested}
          onClick={() => {
            job.current?.abort();
            setStopRequested(true);
            setNotice('변환을 취소했습니다. 선택한 파일로 다시 시도할 수 있습니다.');
          }}>취소</button>}
      </div>
      <p role="status">{notice}</p>
      {error && <p role="alert" className="guide-note">{error}</p>}
      {output && <section aria-label="파일별 일괄 변환 결과" className="grid min-w-0 gap-3">
        {output.archive && <a href={output.archive} className="guide-button guide-button-primary justify-self-start"
          download={output.words ? 'MDView-Word.zip' : 'MDView-Recovered-Markdown.zip'}
          onClick={() => {
            if (!output.words || archiveClicked.current) return;
            archiveClicked.current = true;
            analytics.hwpWordBatchDownload();
          }}>{output.words ? '변환 결과 ZIP 다운로드' : '복구 마크다운 ZIP 다운로드'}</a>}
        {output.recovered > 0 && <p className="guide-note">복잡한 표는 Word로 바꾸지 않았습니다. 읽어낸 본문은 .md 파일로 따로 받을 수 있습니다.</p>}
        <ol className="grid min-w-0 gap-3">
          {output.rows.map((row, i) => <li key={i} className="grid min-w-0 gap-2 rounded-lg border border-[var(--color-border)] p-3">
            <p className="break-all font-semibold"><bdi>{row.file}</bdi></p>
            {'error' in row ? <p>변환 실패: {issue[row.error]}</p> : <>
              <p className="break-all">{row.kind === 'docx' ? 'Word' : '복구 마크다운'}: <bdi>{row.name}</bdi></p>
              {row.warning && <p className="text-sm">옮기지 못한 서식이나 내용이 있을 수 있습니다. 원본과 비교해 주세요.</p>}
              <a href={row.url} download={row.name} className="guide-button guide-button-secondary justify-self-start"
                aria-label={`${row.name} 받기`}>{row.kind === 'docx' ? 'Word 받기' : '복구 마크다운 받기'}</a>
            </>}
          </li>)}
        </ol>
      </section>}
    </form>
  );
}
