'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { hancomPrintFileError, hancomPrintTextError } from '@/lib/hancom-print-input';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import type { PrintDocument, PrintReply } from '@/lib/markdown-print-input';
import { renderPrintElements } from './markdown-print-converter';

type Preview = { name: string; document: PrintDocument; limitations: boolean };

function preparePreview(source: string, signal: AbortSignal) {
  return new Promise<PrintReply>((resolve, reject) => {
    signal.throwIfAborted();
    const worker = new Worker(new URL('../../workers/markdown-print.worker.ts', import.meta.url));
    let settled = false;
    function finish(action: () => void) {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      signal.removeEventListener('abort', cancel);
      worker.terminate();
      action();
    }
    const cancel = () => finish(() => reject(signal.reason));
    const failed = () => finish(() => reject(new Error('인쇄 미리보기를 만들지 못했습니다.')));
    const timeout = setTimeout(failed, 12_000);
    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = event => {
      if (!event.isTrusted || event.origin !== '' || event.source !== null) return;
      finish(() => resolve(event.data as PrintReply));
    };
    worker.onerror = failed;
    worker.onmessageerror = failed;
    try { worker.postMessage(source); } catch { failed(); }
  });
}

export function HancomPrintConverter() {
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const job = useRef<AbortController | null>(null);

  useEffect(() => () => {
    const pending = job.current;
    job.current = null;
    pending?.abort();
  }, []);

  function cancel() {
    const pending = job.current;
    job.current = null;
    pending?.abort();
    setBusy(false);
    setError('');
    setStatus(preview ? '취소했습니다. 이전 미리보기는 그대로입니다.' : '취소했습니다. 다시 파일을 선택할 수 있습니다.');
  }

  async function select(file: File) {
    const invalid = hancomPrintFileError(file);
    if (invalid) { setError(invalid); return; }
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    const signal = controller.signal;
    setBusy(true);
    setError('');
    setStatus('한글 본문과 표를 읽는 중…');
    try {
      const { parseMixedBatchHwpFile } = await import('@/lib/hwp-batch-browser');
      const result = await parseMixedBatchHwpFile(file, signal);
      if (job.current !== controller) return;
      const issue = hancomPrintTextError(result.content, result.hasNestedTables);
      if (issue) { setError(issue); setStatus(''); return; }
      setStatus('인쇄 미리보기를 만드는 중…');
      const document = await preparePreview(result.content, signal);
      if (job.current !== controller) return;
      if ('error' in document) {
        setError(document.error === 'limit' ? '본문이나 표가 너무 복잡합니다. 문서를 나누어 다시 시도해 주세요.'
          : '인쇄할 본문을 준비하지 못했습니다.');
        setStatus('');
        return;
      }
      setPreview({ name: file.name, document, limitations: result.omittedPictures === true || result.warnings.length > 0 || document.hasFallback });
      setStatus('새 인쇄 미리보기가 준비되었습니다.');
    } catch {
      if (job.current !== controller) return;
      setError('파일을 읽거나 인쇄 미리보기를 만들지 못했습니다. 암호가 없고 정상적으로 열리는 한글 파일인지 확인해 주세요.');
      setStatus('');
    } finally {
      if (job.current === controller) { job.current = null; setBusy(false); }
    }
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void select(file);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    const entry = readLocalFileDrop(event.dataTransfer);
    if (entry.kind !== 'files' || entry.files.length !== 1) {
      setError('폴더나 여러 파일 대신 한글 파일 한 개를 놓아 주세요.');
      return;
    }
    void select(entry.files[0]);
  }

  return <>
    <section className="guide-section md-print-screen">
      <h2>한글 파일 열기</h2>
      <div data-hancom-print-drop className="rounded-lg border border-dashed border-[var(--color-border)] p-3"
        onDragOver={event => {
          if (!hasLocalFiles(event.dataTransfer)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }} onDrop={drop}>
        <label className="grid gap-2 font-semibold" htmlFor="hancom-print-file">HWP·HWPX 파일 선택</label>
        <input id="hancom-print-file" type="file" accept=".hwp,.hwpx" aria-describedby="hancom-print-limits"
          className="mt-2 block w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-base"
          onChange={choose} />
        <p id="hancom-print-limits" className="mt-2 text-sm">파일 한 개, 최대 20 MB. 추출한 본문은 최대 256 KB. 파일을 여기에 끌어다 놓아도 됩니다.</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {busy && <button className="guide-button guide-button-secondary" type="button" onClick={cancel}>취소</button>}
        {preview && <a href="#hancom-print-result" className="guide-editor-link">인쇄 미리보기로 이동</a>}
      </div>
      <p role="status" className="text-sm">{status}</p>
      {error && <p role="alert" className="guide-note">{error}{preview && ' 이전 미리보기는 바뀌지 않았습니다.'}</p>}
    </section>
    {preview && <section id="hancom-print-result" className="guide-section md-print-result" aria-label="인쇄 미리보기">
      <div className="md-print-screen">
        <h2>인쇄 미리보기</h2>
        <p className="break-all text-sm">미리보기 원본: <bdi>{preview.name}</bdi></p>
        {preview.limitations && <p className="guide-note">그림, 링크 또는 일부 서식을 유지하지 못했습니다. 미리보기와 원본을 비교해 주세요.</p>}
        <p>인쇄 창에서 ‘PDF로 저장’을 선택하세요. 버튼을 누르면 바로 파일이 내려받아지는 것은 아닙니다.</p>
        <button className="guide-button guide-button-primary" type="button" disabled={busy} onClick={() => {
          try { window.print(); }
          catch { setError('인쇄 창을 열지 못했습니다. 브라우저의 인쇄 메뉴를 이용해 주세요.'); }
        }}>인쇄 창 열기</button>
      </div>
      <article className="md-print-paper">{renderPrintElements(preview.document.nodes, false)}</article>
    </section>}
  </>;
}
