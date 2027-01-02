'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import type { ToolLocale } from '@/lib/locale-paths';
import { analytics } from '@/lib/analytics';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import { WORD_HWPX_MIME, wordHwpxDetails } from '@/lib/word-to-hwpx-input';

type Selection = { id: number; file: File; names: ReturnType<typeof wordHwpxDetails> };
const sampleName = 'word-to-markdown-sample.docx';
type FileSource = Pick<Selection, 'file' | 'names'> & { id?: number };
type Output = { isSample: boolean; kind: 'hwpx' | 'markdown'; href: string; name: string; selectionId: number | undefined; formatWarning: boolean };

function describe(error: unknown, english: boolean) {
  const t = (ko: string, en: string) => english ? en : ko;
  switch (error instanceof Error ? error.message : '') {
    case 'DOCX_TYPE': return t('Word .docx 파일을 선택해 주세요. 예전 .doc 형식은 지원하지 않습니다.', 'Choose a Word .docx file. Older .doc files are not supported.');
    case 'DOCX_SIZE': return t('파일이 비어 있거나 크기 한도를 넘었습니다. 문서를 나누어 다시 시도해 주세요.', 'This file is empty or over the size limit. If it is too large, split it and try again.');
    case 'DOCX_EMPTY': return t('읽을 수 있는 본문 텍스트를 찾지 못했습니다.', 'No readable body text was found.');
    case 'DOCX_BROWSER': return t('이 브라우저에서 Word 파일의 압축을 풀 수 없습니다. 최신 브라우저로 다시 시도해 주세요.', 'This browser cannot unpack Word files. Try a current browser.');
    case 'HWPX_SIZE': return t('한글 파일이 너무 큽니다. 문서를 나누어 다시 시도해 주세요.', 'The HWPX output would be too large. Split the document and try again.');
    default: return t('파일을 읽거나 변환하지 못했습니다. 손상되지 않고 암호가 없는 Word 파일인지 확인해 주세요.', 'Could not read or convert the file. Check that it is a valid Word file without password protection.');
  }
}

export function WordHwpxConverter({ locale = 'ko' }: { locale?: ToolLocale } = {}) {
  const english = locale === 'en';
  const t = (ko: string, en: string) => english ? en : ko;
  const [selection, setSelection] = useState<Selection>();
  const [output, setOutput] = useState<Output>();
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const nextSelection = useRef(0);
  const previousOutput = output !== undefined && output.selectionId !== selection?.id;
  const job = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const clicked = useRef(false);

  useEffect(() => () => {
    job.current?.abort();
    job.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);

  function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) selectFile(file);
  }

  function selectFile(file: File) {
    try {
      const names = wordHwpxDetails(file);
      job.current?.abort();
      job.current = null;
      setBusy(false);
      setSelection({ id: ++nextSelection.current, file, names });
      setNotice('');
      setError('');
    } catch (problem) {
      setError(describe(problem, english));
    }
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    setDragging(false);
    const selection = readLocalFileDrop(event.dataTransfer);
    if (selection.kind !== 'files' || selection.files.length !== 1) {
      setError(t('폴더나 여러 파일 대신 Word .docx 파일 하나를 놓아 주세요. 기존 선택과 결과는 그대로 두었습니다.',
        'Drop one Word .docx file, not a folder or multiple files. Your previous selection and result were kept.'));
      return;
    }
    selectFile(selection.files[0]);
  }

  function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selection) void convertFile(() => selection);
  }

  function trySample() {
    if (selection || output || job.current) return;
    void convertFile(async signal => {
      const response = await fetch('/examples/' + sampleName, { signal });
      if (!response.ok) throw new Error('WORD_HWPX_SAMPLE');
      const file = new File([await response.arrayBuffer()], sampleName);
      return { file, names: wordHwpxDetails(file) };
    }, true);
  }

  async function convertFile(getSource: (signal: AbortSignal) => FileSource | Promise<FileSource>, isSample = false) {
    if (job.current) return;
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setError('');
    setNotice(isSample ? t('Word 예제를 변환하는 중입니다.', 'Converting the sample Word file…')
      : t('Word 파일을 변환하는 중입니다.', 'Converting your Word file…'));
    try {
      const { id: selectionId, file, names } = await getSource(controller.signal);
      controller.signal.throwIfAborted();
      const { convertWordToHwpx } = await import('@/lib/word-to-hwpx');
      const result = await convertWordToHwpx(file, controller.signal);
      if (job.current !== controller) return;
      const isHwpx = result.kind === 'hwpx';
      if (isSample && !isHwpx) throw new Error('WORD_HWPX_SAMPLE');
      const nextBlob = isHwpx ? new Blob([result.bytes], { type: WORD_HWPX_MIME })
        : new Blob([result.markdown], { type: 'text/markdown;charset=utf-8' });
      // Selection, cancellation and failed decoding must not revoke the last
      // usable download. Replace it only after a new result has its own URL.
      const href = URL.createObjectURL(nextBlob);
      const oldUrl = objectUrl.current;
      objectUrl.current = href;
      clicked.current = false;
      setOutput({
        isSample, kind: result.kind, href, name: isSample ? 'mdview-word-sample.hwpx' : isHwpx ? names.hwpx : names.markdown,
        selectionId, formatWarning: isHwpx && result.hasFormattingLimits,
      });
      if (oldUrl) URL.revokeObjectURL(oldUrl);
      if (isHwpx) {
        setNotice(t('변환이 완료되었습니다. 한글 파일을 받을 수 있습니다.', 'Your HWPX is ready to download.'));
        if (!isSample) analytics.docxHwpxReady();
      } else {
        setNotice('');
        setError(result.reason === 'size'
          ? t('본문이 변환 한도를 넘어 HWPX를 만들지 않았습니다. 읽어낸 내용을 마크다운으로 받을 수 있습니다.', 'The content exceeds the conversion limit. No HWPX was created. Download the extracted Markdown instead.')
          : t('그림·복잡한 표·변경 내용 등 옮기지 못하는 요소가 있어 HWPX를 만들지 않았습니다. 읽어낸 내용을 마크다운으로 받을 수 있습니다.', 'Some content such as images, complex tables, or tracked changes could not be carried over. No HWPX was created. You can still download the extracted Markdown.'));
      }
    } catch (problem) {
      if (job.current === controller) {
        setError(isSample ? t('예제를 변환하지 못했습니다. 다시 시도하거나 직접 Word 파일을 선택하세요.',
          'Could not convert the sample. Try again or choose your own Word file.') : describe(problem, english));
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
      <h2 id="word-hwpx-title">{t('Word 파일 선택', 'Choose a Word file')}</h2>
      <form onSubmit={convert} aria-busy={busy} className="grid gap-3">
        <div data-word-hwpx-drop
          className={`rounded-lg border border-dashed p-3 ${dragging ? 'border-[var(--color-accent)] bg-[var(--color-accent-light)]' : 'border-[var(--color-border)]'}`}
          onDragOver={event => {
            if (!hasLocalFiles(event.dataTransfer)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
            setDragging(true);
          }}
          onDragLeave={event => {
            if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
          }}
          onDrop={drop}>
          <label className="sr-only" htmlFor="word-hwpx-file">{t('변환할 Word 파일', 'Word file to convert')}</label>
          <input id="word-hwpx-file" type="file" accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            onChange={select} aria-describedby="word-hwpx-limits word-hwpx-drop-help"
            className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
          <p id="word-hwpx-drop-help" className="mt-2 text-sm">{t('Word 파일을 여기에 끌어놓거나 파일 선택 버튼을 이용하세요.', 'Drop a Word file here or use the file picker.')}</p>
        </div>
        <p id="word-hwpx-limits" className="text-sm">{t('.docx 파일 한 개 · 최대 16 MB · 변환할 본문 최대 256 KB', 'One .docx file · up to 16 MB · up to 256 KB of convertible content')}</p>
        {selection && <p className="break-all text-sm">{t('선택한 파일: ', 'Selected file: ')}<bdi>{selection.file.name}</bdi></p>}
        <div className="flex flex-wrap gap-3">
          <button type="submit" className="guide-button guide-button-primary disabled:opacity-50" disabled={!selection || busy}>{t('한글로 변환', 'Convert to HWPX')}</button>
          {!selection && !output && <button type="button" data-word-hwpx-sample disabled={busy}
            className="guide-button guide-button-secondary disabled:opacity-50" onClick={trySample}>
            {t('Word 예제로 체험', 'Try a sample Word file')}
          </button>}
          {busy && <button type="button" className="guide-button guide-button-secondary" onClick={() => {
            job.current?.abort();
            job.current = null;
            setBusy(false);
            setError('');
            setNotice(t('변환을 취소했습니다.', 'Conversion canceled.'));
          }}>{t('변환 취소', 'Cancel conversion')}</button>}
        </div>
      </form>
      <p role="status">{notice}</p>
      {error && <p className="guide-note" role="alert">{error}</p>}
      {output && <section className="grid gap-3" aria-labelledby="word-hwpx-result">
        <h3 id="word-hwpx-result" className="font-semibold">
          {previousOutput ? t('이전 변환 결과', 'Previous conversion result')
            : output.isSample ? t('예제 변환 결과', 'Sample conversion result') : t('변환 결과', 'Conversion result')}
        </h3>
        <p className="break-all font-semibold">{output.name}</p>
        {output.formatWarning && <p className="guide-note">{t('링크 주소, 목록 번호 등 일부 서식은 옮기지 못했습니다. 결과를 원본과 비교해 주세요.', 'Some formatting, such as link destinations or list numbering, could not be carried over. Compare the result with the original.')}</p>}
        <a className="guide-button guide-button-primary justify-self-start" href={output.href} download={output.name}
          onClick={() => {
            if (output.kind === 'hwpx' && !output.isSample && !clicked.current) {
              clicked.current = true;
              analytics.docxHwpxDownload();
            }
          }}>{output.kind === 'hwpx' ? t('한글 .hwpx 다운로드', 'Download HWPX') : t('읽어낸 .md 다운로드', 'Download extracted Markdown')}</a>
      </section>}
    </section>
  );
}
