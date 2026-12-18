'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import { analytics } from '@/lib/analytics';
import { DOCX_MIME } from '@/lib/docx-input';
import { parseBatchHwpFile } from '@/lib/hwp-batch-browser';
import { buildHwpWord } from '@/lib/hwp-word-browser';
import type { HwpWordWorkerResult } from '@/lib/hwp-word-result';
import { HwpWordInputError, hwpWordFileDetails } from '@/lib/hwp-word-input';

type FileDetails = ReturnType<typeof hwpWordFileDetails>;
type FileSource = { file: File; details: FileDetails };
type Selection = FileSource & { id: number };
type Output = {
  kind: 'docx' | 'markdown'; url: string; name: string; hasFallback: boolean;
  selectionId?: number; isSample: boolean; sourceName: string; format: FileDetails['format'];
};

export function HwpWordConverter({ locale = 'ko' }: { locale?: 'ko' | 'en' }) {
  const t = (ko: string, en: string) => locale === 'en' ? en : ko;
  const [selection, setSelection] = useState<Selection>();
  const [stage, setStage] = useState<'sample' | 'reading' | 'writing'>();
  const [output, setOutput] = useState<Output>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const job = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const countedUrl = useRef<string | null>(null);
  const nextSelectionId = useRef(0);

  useEffect(() => () => {
    const pending = job.current;
    job.current = null;
    pending?.abort();
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) selectFile(file);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (job.current) return;
    const dropped = readLocalFileDrop(event.dataTransfer);
    if (dropped.kind !== 'files' || dropped.files.length !== 1) {
      setError(t('폴더나 여러 파일 대신 한글 파일 하나를 놓아 주세요. 기존 선택과 결과는 그대로입니다.',
        'Drop one Hancom file, not a folder or multiple files. Your previous selection and result are unchanged.'));
      return;
    }
    selectFile(dropped.files[0]);
  }

  function selectFile(file: File) {
    try {
      const details = hwpWordFileDetails(file);
      const pending = job.current;
      job.current = null;
      pending?.abort();
      setSelection({ id: ++nextSelectionId.current, file, details });
      setStage(undefined);
      setError('');
      setNotice(t('파일을 선택했습니다.', 'File selected.'));
    } catch (problem) {
      setError(problem instanceof HwpWordInputError && problem.code === 'format'
        ? t('.hwp 또는 .hwpx 파일을 선택해 주세요. 기존 선택은 그대로 두었습니다.', 'Choose an .hwp or .hwpx file. Your previous selection is unchanged.')
        : t('비어 있지 않은 20 MB 이하 파일을 선택해 주세요. 기존 선택은 그대로 두었습니다.', 'Choose a nonempty file up to 20 MB. Your previous selection is unchanged.'));
    }
  }

  function makeOutput(source: FileSource, selectionId: number | undefined, data: Blob, kind: Output['kind'], name: string, hasFallback = false) {
    const url = URL.createObjectURL(data);
    const previous = objectUrl.current;
    objectUrl.current = url;
    setOutput({
      kind, url, name, hasFallback,
      selectionId, isSample: selectionId === undefined, sourceName: source.file.name, format: source.details.format,
    });
    if (previous) URL.revokeObjectURL(previous);
  }

  async function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selection) await convertSource(() => selection, selection.id);
  }

  async function trySample() {
    if (selection || output) return;
    await convertSource(async signal => {
      const { loadHancomViewerSample } = await import('@/lib/mixed-markdown-samples');
      const file = await loadHancomViewerSample(signal, locale);
      return { file, details: hwpWordFileDetails(file) };
    });
  }

  async function convertSource(getSource: (signal: AbortSignal) => FileSource | Promise<FileSource>, selectionId?: number) {
    if (job.current) return;
    const isSample = selectionId === undefined;
    const controller = new AbortController();
    job.current = controller;
    setError('');
    setNotice('');
    setStage(isSample ? 'sample' : 'reading');
    try {
      const source = await getSource(controller.signal);
      if (job.current !== controller) return;
      const { file, details } = source;
      setStage('reading');
      const parsed = await parseBatchHwpFile(file, controller.signal);
      if (job.current !== controller) return;
      // No parser diagnostics or document bytes leave the browser.
      setStage('writing');
      const result: HwpWordWorkerResult = parsed.hasNestedTables
        ? { kind: 'complex-table' } : await buildHwpWord(parsed.content, controller.signal, locale);
      if (job.current !== controller) return;
      if (isSample && result.kind !== 'ready') throw new Error('Example could not be converted to Word');
      if (result.kind === 'ready') {
        makeOutput(source, selectionId, new Blob([result.bytes], { type: DOCX_MIME }), 'docx', details.docxName,
          result.hasFallback || parsed.warnings.length > 0);
        setNotice(isSample ? t('예제 Word 파일을 받을 수 있습니다.', 'The sample Word document is ready.')
          : t('변환이 완료되었습니다. Word 파일을 받을 수 있습니다.', 'Conversion complete. Your Word document is ready.'));
        if (!isSample) analytics.hwpWordReady(details.format);
      } else if (result.kind === 'complex-table') {
        makeOutput(source, selectionId, new Blob([parsed.content], { type: 'text/markdown;charset=utf-8' }), 'markdown', details.markdownName);
        setError(t('지원하지 않는 복잡한 표가 있어 Word 파일을 만들지 않았습니다. 읽어낸 내용을 마크다운으로 받을 수 있습니다.', 'A complex table could not be converted to Word. You can still download the extracted Markdown.'));
      } else if (result.kind === 'empty') {
        setError(t('읽을 수 있는 본문이 없습니다. 문서가 그림으로만 되어 있다면 이 도구로 변환할 수 없습니다.', 'No readable text was found. This tool cannot convert documents made only of images.'));
      } else if (result.kind === 'limit') {
        setError(t('변환할 본문이 너무 크거나 구조가 복잡합니다. 문서를 나눈 후 다시 시도해 주세요.', 'The document text is too large or complex. Split the document and try again.'));
      } else {
        setError(t('Word 파일을 만들지 못했습니다. 같은 파일로 다시 시도하거나 다른 파일을 선택해 주세요.', 'Could not create a Word document. Try again or choose another file.'));
      }
    } catch {
      if (job.current === controller) {
        setError(isSample ? t('예제를 변환하지 못했습니다. 다시 시도하거나 직접 한글 파일을 선택하세요.',
          'Could not convert the sample. Try again or choose your own Hancom file.')
          : t('파일을 읽거나 변환하지 못했습니다. 암호나 손상이 없는 한글 파일인지 확인해 주세요.', 'Could not read or convert this file. Check that it is a valid, unencrypted Hancom document.'));
      }
    } finally {
      if (job.current === controller) { job.current = null; setStage(undefined); }
    }
  }

  function cancel() {
    const pending = job.current;
    if (!pending) return;
    job.current = null;
    pending.abort();
    setStage(undefined);
    setNotice(selection ? t('취소했습니다. 선택한 파일로 다시 시도할 수 있습니다.', 'Canceled. You can try again with the selected file.')
      : t('예제 변환을 취소했습니다.', 'Sample conversion canceled.'));
  }

  return (
    <form className="guide-section grid gap-4" onSubmit={convert} aria-label={t('한글 Word 변환', 'Hancom to Word converter')} aria-busy={!!stage}>
      <div data-hwp-word-drop className="rounded-lg border border-dashed border-[var(--color-border)] p-3"
        onDragOver={event => {
          if (!hasLocalFiles(event.dataTransfer)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = job.current ? 'none' : 'copy';
        }} onDrop={drop}>
        <label htmlFor="hwp-word-file" className="mb-2 block font-semibold">{t('한글 파일 열기', 'Choose a Hancom file')}</label>
        <input id="hwp-word-file" type="file" accept=".hwp,.hwpx" aria-describedby="hwp-word-limits hwp-word-drop-help"
          className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-base"
          onChange={choose} />
        <p id="hwp-word-limits" className="mt-2 text-sm">{t('.hwp 또는 .hwpx 한 개 · 파일 20 MB 이하 · 읽어낸 본문 256 KB 이하', 'One .hwp or .hwpx file · Up to 20 MB · Up to 256 KB of extracted text')}</p>
        <p id="hwp-word-drop-help" className="mt-1 text-sm">{t('또는 한글 파일 하나를 여기에 놓으세요.', 'Or drop one Hancom file here.')}</p>
      </div>
      {selection && <p className="min-w-0 break-all text-sm">{t('선택한 파일:', 'Selected file:')} {selection.file.name}</p>}
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" className="guide-button guide-button-primary disabled:opacity-50" disabled={!selection || !!stage}>
          {t('Word로 변환', 'Convert to Word')}
        </button>
        {!selection && !output && <button type="button" data-hwp-word-sample disabled={!!stage}
          className="guide-button guide-button-secondary disabled:opacity-50" onClick={trySample}>
          {t('한글 예제로 체험하기', 'Try a sample Hancom file')}
        </button>}
        {stage && <button type="button" className="guide-button guide-button-secondary" onClick={cancel}>{t('취소', 'Cancel')}</button>}
      </div>
      <p role="status" className="text-sm">{stage === 'sample' ? t('한글 예제를 불러오는 중…', 'Loading the sample Hancom file…') : stage === 'reading' ? t('한글 파일을 읽는 중…', 'Reading the Hancom file…') : stage === 'writing' ? t('Word 파일을 만드는 중…', 'Creating the Word document…') : notice}</p>
      {error && <p role="alert" className="rounded-lg border border-red-500/50 px-3 py-2 text-sm">{error}</p>}
      {output && <div className="grid min-w-0 justify-items-start gap-2">
        <p id="hwp-word-output-source" className="min-w-0 break-all text-sm">
          {output.isSample ? t('예제 변환 결과:', 'Sample result:') : t('마지막 변환 결과의 원본:', 'Source of the last result:')} {output.sourceName}
        </p>
        {selection && output.selectionId !== selection.id && <p className="text-sm">
          {t('새로 선택한 파일의 결과가 아닙니다. 이전 파일의 다운로드는 그대로 사용할 수 있습니다.', 'This is not the newly selected file. The previous download is still available.')}
        </p>}
        <a className="guide-button guide-button-secondary" aria-describedby="hwp-word-output-source" href={output.url} download={output.name}
          onClick={() => {
            if (output.isSample || output.kind !== 'docx' || countedUrl.current === output.url) return;
            countedUrl.current = output.url;
            analytics.hwpWordDownload(output.format);
          }}>{output.kind === 'docx' ? t('Word 파일 받기 (.docx)', 'Download Word (.docx)') : t('읽어낸 마크다운 받기 (.md)', 'Download extracted Markdown (.md)')}</a>
        {output.hasFallback && <p className="guide-note text-sm">{t('일부 요소가 글자로 바뀌거나 빠질 수 있습니다. 원본과 결과를 비교해 주세요.', 'Some elements may be converted to text or omitted. Compare the result with your original.')}</p>}
      </div>}
    </form>
  );
}
