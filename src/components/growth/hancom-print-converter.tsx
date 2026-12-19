'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type ReactNode } from 'react';
import { reserveBatchOutputName } from '@/lib/hwp-batch';
import { hancomNeedsTableReading, hancomPrintFileError, hancomPrintTextError } from '@/lib/hancom-print-input';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import type { PrintDocument, PrintReply } from '@/lib/markdown-print-input';
import type { ToolLocale } from '@/lib/locale-paths';
import { renderPrintElements } from './markdown-print-converter';
import { CopyMarkdownResult } from './copy-markdown-result';
import { PreviewTextFind } from './preview-text-find';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';

type PickerSource = 'guide' | 'repeat';
type ReadingGuide = { id: string; title: string; action: string; content: ReactNode };
type Preview = { id: number; name: string; markdown: string; document: PrintDocument; limitations: boolean; readOnly: boolean; example: boolean };

function preparePreview(source: string, signal: AbortSignal, readOnly: boolean) {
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
    const failed = () => finish(() => reject(new Error('Print preview failed')));
    const timeout = setTimeout(failed, 12_000);
    signal.addEventListener('abort', cancel, { once: true });
    worker.onmessage = event => {
      if (!event.isTrusted || event.origin !== '' || event.source !== null) return;
      finish(() => resolve(event.data as PrintReply));
    };
    worker.onerror = failed;
    worker.onmessageerror = failed;
    try { worker.postMessage(readOnly ? { source, hancomReadOnly: true } : source); } catch { failed(); }
  });
}

export function HancomPrintConverter({ locale = 'ko', readingGuide, favorite }: { locale?: ToolLocale; readingGuide?: ReadingGuide; favorite?: ReactNode } = {}) {
  const t = (ko: string, en: string) => locale === 'en' ? en : ko;
  const [preview, setPreview] = useState<Preview>();
  const [busy, setBusy] = useState(false);
  const [currentPreview, setCurrentPreview] = useState(false);
  const { locked, opening, openInEditor, openError, clearOpenError, discardSavedResult } = useOpenConvertedMarkdown('hancom', locale);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const job = useRef<AbortController | null>(null);
  const previewId = useRef(0);
  const article = useRef<HTMLElement>(null);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const repeatPicker = useRef<HTMLInputElement>(null);
  const guidePicker = useRef<HTMLInputElement>(null);
  const focusPreviewId = useRef<number | null>(null);
  const [pickerSource, setPickerSource] = useState<PickerSource>();
  useEffect(() => {
    if (!preview || focusPreviewId.current !== preview.id) return;
    focusPreviewId.current = null;
    resultHeading.current?.focus({ preventScroll: true });
    resultHeading.current?.scrollIntoView({ block: 'center', behavior: 'instant' });
  }, [preview]);
  const [downloadError, setDownloadError] = useState('');
  const download = useRef<{ preview: Preview; url: string } | null>(null);

  useEffect(() => {
    return () => {
      if (download.current && download.current.preview === preview) {
        URL.revokeObjectURL(download.current.url);
        download.current = null;
      }
    };
  }, [preview]);

  function downloadMarkdown() {
    if (!preview || preview.readOnly) return;
    setDownloadError('');
    try {
      if (download.current?.preview !== preview) {
        const url = URL.createObjectURL(new Blob([preview.markdown], { type: 'text/markdown;charset=utf-8' }));
        if (download.current) URL.revokeObjectURL(download.current.url);
        download.current = { preview, url };
      }
      const link = document.createElement('a');
      link.href = download.current.url;
      link.download = reserveBatchOutputName(preview.name, new Set());
      document.body.appendChild(link);
      try { link.click(); } finally { link.remove(); }
    } catch {
      setDownloadError(t('마크다운을 내려받지 못했습니다. 미리보기는 그대로입니다.', 'Could not download the Markdown file. The preview is still available.'));
    }
  }

  useEffect(() => () => {
    const pending = job.current;
    job.current = null;
    pending?.abort();
  }, []);

  function invalidateEditorPreview() {
    setCurrentPreview(false);
    clearOpenError();
    discardSavedResult();
  }

  function cancel() {
    const pending = job.current;
    job.current = null;
    pending?.abort();
    setBusy(false);
    setError('');
    setStatus(preview ? t('취소했습니다. 이전 미리보기는 그대로입니다.', 'Canceled. The previous preview is still available.') : t('취소했습니다. 다시 파일을 선택할 수 있습니다.', 'Canceled. You can select another file.'));
  }

  async function select(input: File | 'example', source?: PickerSource) {
    if (locked.current) return;
    setPickerSource(source);
    invalidateEditorPreview();
    job.current?.abort();
    job.current = null;
    const example = input === 'example';
    const invalid = example ? null : hancomPrintFileError(input, locale);
    if (invalid) { setBusy(false); setStatus(''); setError(invalid); return; }
    const controller = new AbortController();
    job.current = controller;
    const signal = controller.signal;
    setBusy(true);
    setError('');
    setStatus(example ? t('예제 한글 파일을 불러오는 중…', 'Loading the example Hancom file…')
      : t('한글 본문과 표를 읽는 중…', 'Reading text and tables…'));
    try {
      const file = example ? await (await import('@/lib/mixed-markdown-samples')).loadHancomViewerSample(signal, locale) : input;
      if (job.current !== controller) return;
      const { parseMixedBatchHwpFile } = await import('@/lib/hwp-batch-browser');
      const result = await parseMixedBatchHwpFile(file, signal);
      if (job.current !== controller) return;
      const readOnly = /\.hwpx$/i.test(file.name) && hancomNeedsTableReading(result.content, result.hasNestedTables);
      const issue = hancomPrintTextError(result.content, result.hasNestedTables, locale, readOnly);
      if (issue) { setError(issue); setStatus(''); return; }
      setStatus(readOnly ? t('읽기 전용 미리보기를 만드는 중…', 'Preparing a read-only preview…')
        : t('인쇄 미리보기를 만드는 중…', 'Preparing the print preview…'));
      const document = await preparePreview(result.content, signal, readOnly);
      if (job.current !== controller) return;
      if ('error' in document) {
        setError(readOnly ? t('복합 표를 안전하게 표시할 수 없습니다. 한글 프로그램에서 원본을 열어 주세요.', 'These complex tables could not be displayed. Open the original in Hancom Office.')
          : document.error === 'limit' ? t('본문이나 표가 너무 복잡합니다. 문서를 나누어 다시 시도해 주세요.', 'The text or tables are too complex. Split the document and try again.')
          : t('인쇄할 본문을 준비하지 못했습니다.', 'Could not prepare the text for printing.'));
        setStatus('');
        return;
      }
      setDownloadError('');
      const id = ++previewId.current;
      focusPreviewId.current = source || example ? id : null;
      setPickerSource(undefined);
      setCurrentPreview(true);
      setPreview({ id, name: file.name, markdown: readOnly ? '' : result.content, document, readOnly, example, limitations: result.omittedPictures === true || result.warnings.length > 0 || document.hasFallback });
      setStatus(readOnly ? t('읽기 전용으로 본문과 표를 열었습니다.', 'The text and tables are ready to read.')
        : t('본문을 읽을 수 있습니다. PDF 저장은 선택 사항입니다.', 'The document is ready to read. Saving as PDF is optional.'));
    } catch {
      if (job.current !== controller) return;
      if (example) setError(t('예제를 열지 못했습니다. 다시 시도하거나 내 파일을 선택해 주세요.', 'Could not open the example. Try again or choose your own file.'));
      else setError(t('파일을 읽거나 인쇄 미리보기를 만들지 못했습니다. 암호가 없고 정상적으로 열리는 한글 파일인지 확인해 주세요.', 'Could not read the file or prepare a print preview. Check that it opens normally and is not password-protected.'));
      setStatus('');
    } finally {
      if (job.current === controller) { job.current = null; setBusy(false); }
    }
  }

  function choose(event: ChangeEvent<HTMLInputElement>, source?: PickerSource) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void select(file, source);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (locked.current) return;
    const entry = readLocalFileDrop(event.dataTransfer);
    if (entry.kind !== 'files' || entry.files.length !== 1) {
      invalidateEditorPreview();
      job.current?.abort();
      job.current = null;
      setBusy(false);
      setStatus('');
      setPickerSource(undefined);
      setError(t('폴더나 여러 파일 대신 한글 파일 한 개를 놓아 주세요.', 'Drop one Hancom file, not a folder or multiple files.'));
      return;
    }
    void select(entry.files[0]);
  }

  const errorWithContext = error + (preview ? t(' 이전 미리보기는 바뀌지 않았습니다.', ' The previous preview has not changed.') : '');
  function shortcutFeedback(source: PickerSource) {
    return pickerSource === source && <>
      {status && <p role="status" className="text-sm">{status}</p>}
      {error && <p role="alert" className="guide-note">{errorWithContext}</p>}
    </>;
  }

  const previewTitle = preview?.readOnly ? t('읽기 전용 미리보기', 'Read-only preview') : t('인쇄 미리보기', 'Print preview');
  return <>
    <section className="guide-section md-print-screen">
      <h2>{t('한글 파일 열기', 'Open a Hancom file')}</h2>
      <div data-hancom-print-drop className="rounded-lg border border-dashed border-[var(--color-border)] p-3"
        onDragOver={event => {
          if (!hasLocalFiles(event.dataTransfer)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }} onDrop={drop}>
        <label className="grid gap-2 font-semibold" htmlFor="hancom-print-file">{t('HWP·HWPX 파일 선택', 'Choose an HWP or HWPX file')}</label>
        <input id="hancom-print-file" type="file" accept=".hwp,.hwpx" aria-describedby="hancom-print-limits"
          className="mt-2 block w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-base"
          disabled={opening} onChange={event => choose(event)} />
        <p id="hancom-print-limits" className="mt-2 text-sm">{t('파일 한 개, 최대 20 MB. 추출한 본문은 최대 256 KB. 파일을 여기에 끌어다 놓아도 됩니다.', 'One file, up to 20 MB. Extracted text is limited to 256 KB. You can also drop a file here.')}</p>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {!preview && <button data-hancom-print-example className="guide-button guide-button-secondary disabled:opacity-50"
          type="button" disabled={busy} onClick={() => { if (!job.current && !preview) void select('example'); }}>
          {t('예제 한글 파일 열기', 'Open an example Hancom file')}
        </button>}
        {busy && <button className="guide-button guide-button-secondary" type="button" onClick={cancel}>{t('취소', 'Cancel')}</button>}
        {preview && <a href="#hancom-print-result" className="guide-editor-link">{t('본문으로 이동', 'Go to document text')}</a>}
      </div>
      <p role={pickerSource ? undefined : "status"} className="text-sm">{status}</p>
      {error && <p role={pickerSource ? undefined : "alert"} className="guide-note">{errorWithContext}</p>}
    </section>
    {preview && <section id="hancom-print-result" className="guide-section md-print-result" aria-label={previewTitle}>
      <div className="md-print-screen">
        <h2 ref={resultHeading} tabIndex={-1}>{previewTitle}</h2>
        <p className="break-all text-sm">{t('미리보기 원본: ', 'Preview of: ')}<bdi>{preview.name}</bdi></p>
        {preview.example && <p className="guide-note" data-hancom-print-example-preview>{t(
          '이 화면은 내 문서가 아닌 예제입니다. 인쇄 창에서 PDF로 저장하는 흐름까지 체험할 수 있습니다.',
          'This is a sample, not your document. Try the print dialog to see how saving as PDF works.')}</p>}
        {preview.limitations && <p className="guide-note">{t('그림, 링크 또는 일부 서식을 유지하지 못했습니다. 미리보기와 원본을 비교해 주세요.', 'Pictures, links, or some formatting could not be preserved. Compare the preview with the original.')}</p>}
        {preview.readOnly ? <p className="guide-note">{t(
          '병합 셀이 있는 표는 읽기 전용으로 보여드립니다. 인쇄·다운로드는 사용할 수 없습니다. 원본 서식이나 제출 내용은 한글 프로그램에서 확인하세요.',
          'Tables with merged cells are shown for reading only. Printing and downloads are unavailable. Check the original layout and submission details in Hancom Office.',
        )}</p> : <>
        <p>{t('인쇄 창에서 ‘PDF로 저장’을 선택하세요. 버튼을 누르면 바로 파일이 내려받아지는 것은 아닙니다.', 'Choose “Save as PDF” in the print dialog. The button does not download a file directly.')}</p>
        <div className="flex flex-wrap gap-2">
          <button className="guide-button guide-button-primary" type="button" disabled={busy} onClick={() => {
            try { window.print(); }
            catch { setError(t('인쇄 창을 열지 못했습니다. 브라우저의 인쇄 메뉴를 이용해 주세요.', 'Could not open the print dialog. Use your browser’s Print menu.')); }
          }}>{t('인쇄 창 열기', 'Open print dialog')}</button>
          <button className="guide-button guide-button-secondary" type="button" onClick={downloadMarkdown}
            aria-describedby="hancom-markdown-download-help">{t('마크다운 (.md) 받기', 'Download Markdown (.md)')}</button>
        </div>
        <div data-hancom-copy-markdown className="mt-2">
          <CopyMarkdownResult key={preview.id} markdown={preview.markdown} locale={locale} disabled={busy} />
        </div>
        {!preview.example && <div className="mt-2">
          <button type="button" data-hancom-open-editor aria-describedby="hancom-editor-help"
            className="guide-button guide-button-secondary disabled:opacity-50"
            disabled={busy || opening || !currentPreview} onClick={() => {
              if (!busy && currentPreview && !job.current && !locked.current) {
                void openInEditor({ name: reserveBatchOutputName(preview.name, new Set()), markdown: preview.markdown });
              }
            }}>{opening ? t('마크다운을 저장하는 중…', 'Saving Markdown…') : t('편집기에서 열기', 'Open in Korean editor')}</button>
          <p id="hancom-editor-help" className="text-sm">{currentPreview
            ? t('이 버튼을 누를 때만 표시된 본문을 마크다운 사본으로 이 브라우저에 저장합니다. 원본은 변경하지 않습니다.',
              'Only this button saves an editable Markdown copy in this browser. The original file stays unchanged.')
            : t('이전 미리보기입니다. 파일을 다시 열면 편집기로 보낼 수 있습니다.',
              'This is an earlier preview. Open the file again to send it to the editor.')}</p>
          {openError && <p role="alert" className="guide-note">{openError}</p>}
        </div>}
        <p id="hancom-markdown-download-help" className="text-sm">{t('지금 표시된 파일의 본문과 기본 표를 마크다운으로 복사하거나 .md로 받을 수 있습니다. 파일을 다시 선택할 필요는 없습니다.', 'Copy or download the text and basic tables shown here as Markdown. No need to select the file again.')}</p>
        {downloadError && <p role="alert" className="guide-note">{downloadError}</p>}
        </>}
      </div>
      <PreviewTextFind tool="hancom" key={`find-${preview.id}`} article={article} locale={locale} />
      <article key={`article-${preview.id}`} id="hancom-preview-text" ref={article} className={preview.readOnly ? 'md-print-paper md-print-screen' : 'md-print-paper'}>{renderPrintElements(preview.document.nodes, locale === 'en')}</article>
      {favorite && <div className="md-print-screen mt-3 grid gap-1">
        {favorite}
        <p className="text-sm">{t('즐겨찾기에는 뷰어 주소만 저장됩니다. 문서는 저장하지 않습니다.', 'Only the viewer address is saved to favorites, not your document.')}</p>
      </div>}
      <details className="md-print-screen mt-3">
        <summary className="guide-editor-link">{t('다른 문서를 읽거나 미리보기 지우기', 'Read another document or clear the preview')}</summary>
        <div className="mt-2 flex flex-wrap gap-2">
          <input ref={repeatPicker} hidden type="file" accept=".hwp,.hwpx" onChange={event => choose(event, 'repeat')} />
          <button type="button" data-hancom-repeat-picker className="guide-button guide-button-secondary" disabled={busy || opening}
            onClick={() => repeatPicker.current?.click()}>{t('다른 파일 열기', 'Open another file')}</button>
          {busy && pickerSource === 'repeat' && <button type="button" className="guide-button guide-button-secondary"
            onClick={cancel}>{t('취소', 'Cancel')}</button>}
          <button type="button" className="guide-button guide-button-secondary" disabled={busy || opening} onClick={() => {
            invalidateEditorPreview();
            setPreview(undefined);
            setPickerSource(undefined);
            setDownloadError('');
            setError('');
            setStatus(t('이 탭에서 미리보기를 지웠습니다.', 'The preview was cleared from this tab.'));
            document.getElementById('hancom-print-file')?.focus();
          }}>{t('미리보기 지우기', 'Clear preview')}</button>
        </div>
        {shortcutFeedback('repeat')}
      </details>
    </section>}
    {readingGuide && <section id={readingGuide.id} aria-labelledby={readingGuide.id + '-title'}
      className="guide-section mt-9 scroll-mt-4 md-print-screen">
      <h2 id={readingGuide.id + '-title'}>{readingGuide.title}</h2>
      <input ref={guidePicker} hidden type="file" accept=".hwp,.hwpx" onChange={event => choose(event, 'guide')} />
      <div className="flex flex-wrap gap-2">
        <button type="button" data-hancom-guide-picker className="guide-button guide-button-primary" disabled={busy || opening}
          onClick={() => guidePicker.current?.click()}>{readingGuide.action}</button>
        {busy && pickerSource === 'guide' && <button type="button" className="guide-button guide-button-secondary"
          onClick={cancel}>{t('취소', 'Cancel')}</button>}
      </div>
      {shortcutFeedback('guide')}
      {readingGuide.content}
    </section>}
  </>;
}
