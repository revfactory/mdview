'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { analytics } from '@/lib/analytics';
import { CopyMarkdownResult } from '@/components/growth/copy-markdown-result';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import type { pptxToMarkdown } from '@/lib/pptx-to-markdown';

type Result = Awaited<ReturnType<typeof pptxToMarkdown>> & { name: string; url: string };

function errorText(code: string) {
  if (code === 'PPTX_TYPE') return 'PowerPoint의 .pptx 파일을 선택하세요. .ppt·.pptm은 지원하지 않습니다.';
  if (code === 'PPTX_LIMIT') return '16 MB·100장 한도를 확인하세요. 슬라이드 하나의 내용이 너무 많으면 자료를 나눠 저장한 뒤 다시 시도하세요.';
  if (code === 'PPTX_EMPTY') return '옮길 수 있는 슬라이드 글자나 표가 없습니다. 이미지에 들어 있는 글자와 숨긴 슬라이드는 읽지 않습니다.';
  if (code === 'PPTX_TABLES_UNSUPPORTED') return '옮길 수 있는 글자가 없고, 표도 변환할 수 없었습니다. 병합한 셀이나 큰 표, 비어 있는 표는 옮기지 않습니다.';
  if (code === 'DOCX_BROWSER') return '이 브라우저는 .pptx 압축 풀기를 지원하지 않습니다. 최신 브라우저에서 다시 시도해 주세요.';
  return '이 PowerPoint 파일을 읽지 못했습니다. 손상되었거나 암호가 걸렸거나 지원하지 않는 형식일 수 있습니다.';
}

export function PptxImportConverter() {
  const { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked } = useOpenConvertedMarkdown('pptx');
  const current = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>();
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => () => {
    current.current?.abort();
    current.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);

  async function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || locked.current) return;
    clearOpenError();
    current.current?.abort();
    const job = new AbortController();
    current.current = job;
    const live = () => current.current === job && !job.signal.aborted;
    setBusy(true);
    setStale(true);
    setError('');
    setNotice('PowerPoint 슬라이드를 읽는 중입니다.');
    try {
      const { pptxToMarkdown } = await import('@/lib/pptx-to-markdown');
      const data = await pptxToMarkdown(file, job.signal);
      if (!live()) return;
      const name = (file.name.replace(/\.pptx$/i, '').replace(/[\u0000-\u001F\u007F/\\]/g, '').trim().slice(0, 120) || 'slides') + '.md';
      const url = URL.createObjectURL(new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' }));
      const old = objectUrl.current;
      objectUrl.current = url;
      if (old) URL.revokeObjectURL(old);
      discardSavedResult();
      setResult({ ...data, name, url });
      setStale(false);
      setNotice('마크다운 파일을 받을 수 있습니다.');
      analytics.pptxMarkdownReady();
    } catch (problem) {
      if (live()) {
        setError(problem instanceof Error ? problem.message : 'PPTX_INVALID');
        setNotice('');
      }
    } finally {
      if (current.current === job) {
        current.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <section className="guide-section grid gap-4" aria-labelledby="pptx-import-title">
      <div>
        <h2 id="pptx-import-title">PowerPoint 파일 선택</h2>
        <label className="sr-only" htmlFor="pptx-import-file">변환할 PowerPoint 파일</label>
        <input id="pptx-import-file" type="file"
          accept=".pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation"
          onChange={select} disabled={opening} aria-describedby="pptx-import-limits"
          className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
        <p id="pptx-import-limits" className="mt-2 text-sm">.pptx 파일 한 개 · 최대 16 MB·100장 · .ppt·.pptm 미지원</p>
      </div>
      <p role="status">{notice}</p>
      {busy && <button type="button" className="guide-button guide-button-secondary justify-self-start"
        onClick={() => {
          current.current?.abort();
          current.current = null;
          setBusy(false);
          setNotice('변환을 취소했습니다.');
        }}>변환 취소</button>}
      {error && <div className="guide-note">
        <p role="alert">{errorText(error)}</p>
        {error === 'PPTX_EMPTY' && <p>이미지로 된 글자라면 슬라이드를 PNG 또는 JPG로 저장한 뒤{' '}
          <Link href="/tools/image-to-text" className="guide-editor-link">이미지 글자 추출</Link>을 이용하세요.</p>}
      </div>}
      {result && <div className="grid min-w-0 gap-3">
        <p className="break-all font-semibold">{result.name}</p>
        {stale && <p className="guide-note">아래는 이전에 변환한 파일의 결과입니다.</p>}
        <p className="text-sm">슬라이드 {result.count}장의 내용을 옮겼습니다.
          {result.hidden > 0 && ` 숨긴 슬라이드 ${result.hidden}장은 제외했습니다.`}
          {result.withoutText > 0 && ` 옮길 내용이 없는 ${result.withoutText}장은 건너뛰었습니다.`}
          {result.tables > 0 && ` 표 ${result.tables}개를 포함했습니다.`}
          {result.skippedTables > 0 && ` 병합, 크기, 빈 표 또는 형식 제한으로 표 ${result.skippedTables}개는 건너뛰었습니다.`}
        </p>
        {!stale && <CopyMarkdownResult key={result.url} markdown={result.markdown} disabled={opening}
          onCopied={() => analytics.officeMarkdownCopied('pptx')} />}
        <div>
          <label htmlFor="pptx-import-preview" className="block font-semibold">마크다운 미리보기</label>
          <textarea id="pptx-import-preview" className="mt-2 w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-sm"
            readOnly value={result.markdown.slice(0, 12000)} rows={8} />
          {result.markdown.length > 12000 && <p className="text-sm">미리보기는 처음 12,000자이며, .md 파일에는 전체 결과가 들어 있습니다.</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={result.url} download={result.name} className="guide-button guide-button-primary">.md 다운로드</a>
          <button type="button" onClick={() => { if (!current.current && !stale) void openInEditor(result); }} disabled={busy || stale || opening}
            className="guide-button guide-button-secondary disabled:opacity-50" aria-describedby="pptx-edit-storage">
            {opening ? '문서를 저장하는 중…' : '편집기에서 열기'}
          </button>
        </div>
        <p id="pptx-edit-storage" className="text-sm">편집기에서 열 때만 변환 결과를 현재 브라우저의 새 문서로 저장합니다.</p>
        {openError && <p role="alert" className="guide-note">{openError}</p>}
      </div>}
    </section>
  );
}
