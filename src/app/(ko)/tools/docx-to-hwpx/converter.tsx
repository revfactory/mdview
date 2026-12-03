'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { analytics } from '@/lib/analytics';
import { WORD_HWPX_MIME, wordHwpxDetails } from '@/lib/word-to-hwpx-input';

type Selection = { file: File; names: ReturnType<typeof wordHwpxDetails> };
type Output = { kind: 'hwpx' | 'markdown'; href: string; name: string };

function describe(error: unknown) {
  switch (error instanceof Error ? error.message : '') {
    case 'DOCX_TYPE': return 'Word .docx 파일을 선택해 주세요. 예전 .doc 형식은 지원하지 않습니다.';
    case 'DOCX_SIZE': return '파일이 비어 있거나 크기 한도를 넘었습니다. 문서를 나누어 다시 시도해 주세요.';
    case 'DOCX_EMPTY': return '읽을 수 있는 본문 텍스트를 찾지 못했습니다.';
    case 'DOCX_BROWSER': return '이 브라우저에서 Word 파일의 압축을 풀 수 없습니다. 최신 브라우저로 다시 시도해 주세요.';
    case 'HWPX_SIZE': return '한글 파일이 너무 큽니다. 문서를 나누어 다시 시도해 주세요.';
    default: return '파일을 읽거나 변환하지 못했습니다. 손상되지 않고 암호가 없는 Word 파일인지 확인해 주세요.';
  }
}

export function WordHwpxConverter() {
  const [selection, setSelection] = useState<Selection>();
  const [output, setOutput] = useState<Output>();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [formatWarning, setFormatWarning] = useState(false);
  const job = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const clicked = useRef(false);

  useEffect(() => () => {
    job.current?.abort();
    job.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);

  function clearOutput() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    clicked.current = false;
    setOutput(undefined);
    setFormatWarning(false);
  }

  function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    try {
      const names = wordHwpxDetails(file);
      job.current?.abort();
      job.current = null;
      setBusy(false);
      clearOutput();
      setSelection({ file, names });
      setNotice('');
      setError('');
    } catch (problem) {
      setError(describe(problem));
    }
  }

  async function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selection || job.current) return;
    const { file, names } = selection;
    const controller = new AbortController();
    job.current = controller;
    clearOutput();
    setBusy(true);
    setError('');
    setNotice('Word 파일을 변환하는 중입니다.');
    try {
      const { convertWordToHwpx } = await import('@/lib/word-to-hwpx');
      const result = await convertWordToHwpx(file, controller.signal);
      if (job.current !== controller) return;
      if (result.kind === 'hwpx') {
        const href = URL.createObjectURL(new Blob([result.bytes], { type: WORD_HWPX_MIME }));
        objectUrl.current = href;
        setOutput({ kind: 'hwpx', href, name: names.hwpx });
        setFormatWarning(result.hasFormattingLimits);
        setNotice('변환이 완료되었습니다. 한글 파일을 받을 수 있습니다.');
        analytics.docxHwpxReady();
      } else {
        const href = URL.createObjectURL(new Blob([result.markdown], { type: 'text/markdown;charset=utf-8' }));
        objectUrl.current = href;
        setOutput({ kind: 'markdown', href, name: names.markdown });
        setNotice('');
        setError(result.reason === 'size'
          ? '본문이 변환 한도를 넘어 HWPX를 만들지 않았습니다. 읽어낸 내용을 마크다운으로 받을 수 있습니다.'
          : '그림·복잡한 표·변경 내용 등 옮기지 못하는 요소가 있어 HWPX를 만들지 않았습니다. 읽어낸 내용을 마크다운으로 받을 수 있습니다.');
      }
    } catch (problem) {
      if (job.current === controller) {
        setError(describe(problem));
        setNotice('');
      }
    } finally {
      if (job.current === controller) {
        job.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <section className="guide-section grid gap-4" aria-labelledby="word-hwpx-title">
      <h2 id="word-hwpx-title">Word 파일 선택</h2>
      <form onSubmit={convert} aria-busy={busy} className="grid gap-3">
        <label className="sr-only" htmlFor="word-hwpx-file">변환할 Word 파일</label>
        <input id="word-hwpx-file" type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={select} aria-describedby="word-hwpx-limits" className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
        <p id="word-hwpx-limits" className="text-sm">.docx 파일 한 개 · 최대 16 MB · 변환할 본문 최대 256 KB</p>
        {selection && <p className="break-all text-sm">선택한 파일: {selection.file.name}</p>}
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="guide-button guide-button-primary disabled:opacity-50" disabled={!selection || busy}>한글로 변환</button>
          {busy && <button type="button" className="guide-button guide-button-secondary" onClick={() => {
            job.current?.abort();
            job.current = null;
            setBusy(false);
            setError('');
            setNotice('변환을 취소했습니다.');
          }}>변환 취소</button>}
        </div>
      </form>
      <p role="status">{notice}</p>
      {error && <p className="guide-note" role="alert">{error}</p>}
      {output && <div className="grid gap-3">
        <p className="break-all font-semibold">{output.name}</p>
        {formatWarning && <p className="guide-note">링크 주소, 목록 번호 등 일부 서식은 옮기지 못했습니다. 결과를 원본과 비교해 주세요.</p>}
        <a className="guide-button guide-button-primary justify-self-start" href={output.href} download={output.name}
          onClick={() => {
            if (output.kind === 'hwpx' && !clicked.current) {
              clicked.current = true;
              analytics.docxHwpxDownload();
            }
          }}>{output.kind === 'hwpx' ? '한글 .hwpx 다운로드' : '읽어낸 .md 다운로드'}</a>
      </div>}
    </section>
  );
}
