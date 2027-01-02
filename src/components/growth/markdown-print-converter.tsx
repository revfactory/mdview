'use client';

import { Fragment, useEffect, useEffectEvent, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ChangeEvent, type DragEvent, type FormEvent, type ReactNode } from 'react';
import { PreviewTextFind } from './preview-text-find';
import { ViewerCopyControl } from './viewer-copy-control';
import { CopyMarkdownResult } from './copy-markdown-result';
import { analytics } from '@/lib/analytics';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import { buildViewerOutline } from '@/lib/markdown-viewer-outline';
import { markdownPreviewHtml, markdownPreviewHtmlFragment } from '@/lib/markdown-preview-html';
import { docxBodyWithoutFrontMatter, docxMarkdownFence as taggedMarkdownFence, markdownExportFilename } from '@/lib/docx-input';
import { fitsMarkdownPrintInput, readMarkdownPrintFile, type PrintLegacyEncoding } from '@/lib/markdown-print-file';
import { PRINT_FILE_PATTERN, PRINT_INPUT_MAX, type PrintDocument, type PrintNode, type PrintReply } from '@/lib/markdown-print-input';

const control = 'block w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-base';
export function renderPrintElements(nodes: PrintNode[], english: boolean, ids?: ReturnType<typeof buildViewerOutline>['ids'], viewer = false): ReactNode {
  return nodes.map((node, i) => {
    if (typeof node === 'string') return <Fragment key={i}>{node}</Fragment>;
    const children = renderPrintElements(node.children, english, ids, viewer);
    // Keep the view's own explicit allowlist, independent of the Worker's parser.
    switch (node.tag) {
      case 'h1':
      case 'h2':
      case 'h3':
      case 'h4':
      case 'h5':
      case 'h6': {
        const Heading = node.tag;
        const id = ids?.get(node);
        return <Heading key={i} id={id} tabIndex={id ? -1 : undefined}>{children}</Heading>;
      }
      case 'p': return <p key={i}>{children}</p>;
      case 'strong': return <strong key={i}>{children}</strong>;
      case 'em': return <em key={i}>{children}</em>;
      case 'del': return <del key={i}>{children}</del>;
      case 'code': return <code key={i}>{children}</code>;
      case 'pre': return <pre key={i}>{children}</pre>;
      case 'blockquote': return <blockquote key={i}>{children}</blockquote>;
      case 'ol': return <ol key={i} start={node.start}>{children}</ol>;
      case 'ul': return <ul key={i}>{children}</ul>;
      case 'li': return <li key={i}>{children}</li>;
      case 'table': {
        const head = node.children[0];
        const firstRow = typeof head === 'object' && head.tag === 'thead' ? head.children[0] : undefined;
        const columns = typeof firstRow === 'object' && firstRow.tag === 'tr' ? firstRow.children.length : 0;
        if (viewer && columns > 20 && columns <= 50) {
          const label = english ? 'Wide table, scroll horizontally' : '넓은 표, 가로로 스크롤';
          return <div key={i} className="md-view-wide-table" role="region" aria-label={label} tabIndex={0}
            style={{ '--md-view-table-min': (columns * 4) + 'rem' } as CSSProperties}>
            <table>{children}</table>
          </div>;
        }
        return <table key={i}>{children}</table>;
      }
      case 'thead': return <thead key={i}>{children}</thead>;
      case 'tbody': return <tbody key={i}>{children}</tbody>;
      case 'tr': return <tr key={i}>{children}</tr>;
      case 'th': case 'td': {
        const Cell = node.tag;
        const align = node.align === 'left' || node.align === 'center' || node.align === 'right' ? node.align : undefined;
        const colSpan = typeof node.colSpan === 'number' && Number.isInteger(node.colSpan) && node.colSpan >= 2 && node.colSpan <= 20 ? node.colSpan : undefined;
        const rowSpan = typeof node.rowSpan === 'number' && Number.isInteger(node.rowSpan) && node.rowSpan >= 2 && node.rowSpan <= 501 ? node.rowSpan : undefined;
        return <Cell key={i} data-print-align={align} colSpan={colSpan} rowSpan={rowSpan}>{children}</Cell>;
      }
      case 'hr': return <hr key={i} />;
      case 'br': return <br key={i} />;
      case 'imagePlaceholder': return <span key={i}>[{english ? 'Image' : '이미지'}{node.children.length ? ': ' : ''}{children}]</span>;
      case 'span': return <span key={i}>{children}</span>;
    }
  });
}

type Status = 'reading' | 'preparing';
type PreviewReplacement = { text: string; name?: string };
type FenceChoice = { inner: string; original: string; replacement?: PreviewReplacement };

const subscribeToClipboard = () => () => {};
const canReadClipboard = () => typeof navigator.clipboard?.readText === 'function';
const serverClipboardCapability = () => false;

const viewerExample = {
  en: '# Meeting notes\n\n## Next steps\n\n- Review the draft\n\n| Code | Status |\n| --- | --- |\n| 00123 | Ready |',
  ko: '# 회의 요약\n\n## 다음 할 일\n\n- 초안 검토\n\n| 코드 | 상태 |\n| --- | --- |\n| 00123 | 완료 |',
};

export function MarkdownPrintConverter({ locale = 'ko', mode = 'print', allowPrint = true, initialPreviewFile }: {
  locale?: 'ko' | 'en'; mode?: 'print' | 'view'; allowPrint?: boolean; initialPreviewFile?: File;
}) {
  const english = locale === 'en';
  const viewer = mode === 'view';
  const previewHeading = viewer ? (english ? 'Markdown preview' : '마크다운 미리보기') : (english ? 'Print preview' : '인쇄 미리보기');
  const fileError = english ? 'Choose a .md, .markdown, or .txt file up to 256 KB. Your previous input was kept.'
    : '256 KB 이하의 .md, .markdown, .txt 파일을 선택해 주세요. 기존 입력은 그대로 두었습니다.';
  const encodingError = english ? 'Save the file as UTF-8 or UTF-16 with a byte order mark (BOM) and try again. Your previous input was kept.'
    : '파일을 UTF-8 또는 BOM이 있는 UTF-16으로 저장한 뒤 다시 선택해 주세요. 기존 입력은 그대로 두었습니다.';
  const textLimitError = english ? 'Split the text into UTF-8 parts of up to 256 KB and try again.' : 'UTF-8 기준 256 KB 이하로 나누어 다시 시도해 주세요.';
  const [input, setInput] = useState('');
  const [viewerExampleSelected, setViewerExampleSelected] = useState(false);
  const [ready, setReady] = useState<PrintDocument>();
  const [formattedCopySource, setFormattedCopySource] = useState<string>();
  const [metadataOmitted, setMetadataOmitted] = useState(false);
  const printableBody = useMemo(() => !viewer && ready ? docxBodyWithoutFrontMatter(input) : undefined, [input, ready, viewer]);
  const [previewId, setPreviewId] = useState(0);
  const article = useRef<HTMLElement>(null);
  const [sourceFilename, setSourceFilename] = useState<string>();
  const outline = useMemo(() => viewer && ready ? buildViewerOutline(ready.nodes) : undefined, [ready, viewer]);
  const htmlFragment = useMemo(() => viewer && ready ? markdownPreviewHtmlFragment(ready.nodes, locale) : '', [locale, ready, viewer]);
  const [fence, setFence] = useState<FenceChoice>();
  const [legacyFile, setLegacyFile] = useState<{ bytes: ArrayBuffer; name: string; autoPreview: boolean }>();
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState('');
  const [printError, setPrintError] = useState('');
  const [htmlError, setHtmlError] = useState('');
  const [markdownError, setMarkdownError] = useState('');
  const [htmlLanguage, setHtmlLanguage] = useState(locale);
  const htmlDownload = useRef<{ document: PrintDocument; language: 'ko' | 'en'; url: string } | null>(null);
  const markdownDownload = useRef<{ document: PrintDocument; url: string } | null>(null);
  const worker = useRef<Worker | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const generation = useRef(0);
  const clipboardAvailable = useSyncExternalStore(subscribeToClipboard, canReadClipboard, serverClipboardCapability);
  const clipboardPending = useRef(false);
  const [readingClipboard, setReadingClipboard] = useState(false);

  async function previewClipboard() {
    if (!viewer || input || status || fence || legacyFile || clipboardPending.current) return;
    const id = generation.current;
    clipboardPending.current = true;
    setReadingClipboard(true);
    setError('');
    try {
      const plain = await navigator.clipboard.readText();
      if (id !== generation.current) return;
      const text = plain.replace(/\r\n?/g, '\n');
      if (!text.trim()) {
        setError(english ? 'The clipboard has no text to preview.' : '클립보드에 미리 볼 텍스트가 없습니다.');
        return;
      }
      prepareText(text, { text });
    } catch {
      if (id === generation.current) setError(english
        ? 'Could not read the clipboard. Paste directly into the text box.'
        : '클립보드를 읽지 못했습니다. 입력란에 직접 붙여넣어 주세요.');
    } finally {
      clipboardPending.current = false;
      setReadingClipboard(false);
    }
  }

  function stop() {
    worker.current?.terminate();
    worker.current = null;
    clearTimeout(timer.current);
    timer.current = undefined;
  }
  useEffect(() => () => {
    generation.current++;
    stop();
    if (htmlDownload.current) URL.revokeObjectURL(htmlDownload.current.url);
  }, []);

  function downloadHtml() {
    if (!viewer || !ready || status || fence || legacyFile) return;
    setHtmlError('');
    try {
      if (htmlDownload.current?.document !== ready || htmlDownload.current.language !== htmlLanguage) {
        const page = markdownPreviewHtml(ready.nodes, htmlLanguage, outline?.entries[0]?.label);
        const url = URL.createObjectURL(new Blob([page], { type: 'text/html;charset=utf-8' }));
        if (htmlDownload.current) URL.revokeObjectURL(htmlDownload.current.url);
        htmlDownload.current = { document: ready, language: htmlLanguage, url };
      }
      const link = document.createElement('a');
      link.href = htmlDownload.current.url;
      link.download = markdownExportFilename(sourceFilename, 'html');
      document.body.appendChild(link);
      try { link.click(); } finally { link.remove(); }
    } catch {
      setHtmlError(english ? 'Could not download the HTML file. Your preview was kept.' : 'HTML 파일을 내려받지 못했습니다. 미리보기는 그대로 두었습니다.');
    }
  }

  useEffect(() => () => {
    if (markdownDownload.current?.document === ready && markdownDownload.current) {
      URL.revokeObjectURL(markdownDownload.current.url);
      markdownDownload.current = null;
    }
  }, [ready]);

  function downloadMarkdown() {
    if (!viewer || !ready || status || fence || legacyFile || viewerExampleSelected || !input.trim()) return;
    setMarkdownError('');
    try {
      if (markdownDownload.current?.document !== ready) {
        const url = URL.createObjectURL(new Blob([input], { type: 'text/markdown;charset=utf-8' }));
        if (markdownDownload.current) URL.revokeObjectURL(markdownDownload.current.url);
        markdownDownload.current = { document: ready, url };
      }
      const link = document.createElement('a');
      link.href = markdownDownload.current.url;
      link.download = markdownExportFilename(sourceFilename, 'md');
      document.body.appendChild(link);
      try { link.click(); } finally { link.remove(); }
    } catch {
      setMarkdownError(english ? 'Could not download the Markdown file. Your preview was kept.' : '마크다운 파일을 내려받지 못했습니다. 미리보기는 그대로 두었습니다.');
    }
  }

  function reset(keepReady = false) {
    stop();
    setStatus(undefined);
    if (!keepReady) {
      setReady(undefined);
      setFormattedCopySource(undefined);
    }
    setFence(undefined);
    setLegacyFile(undefined);
    setError('');
    setPrintError('');
    setHtmlError('');
    setMarkdownError('');
    return ++generation.current;
  }
  function chooseFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void readFile(file);
  }
  function dropFile(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    const selection = readLocalFileDrop(event.dataTransfer);
    if (selection.kind !== 'files' || selection.files.length !== 1) {
      reset(true);
      setError(english ? 'Drop one Markdown file at a time.' : '마크다운 파일은 한 번에 하나만 놓아 주세요.');
      return;
    }
    void readFile(selection.files[0], true);
  }
  async function readFile(file: File, autoPreview = viewer) {
    const id = reset(true);
    if (!PRINT_FILE_PATTERN.test(file.name) || file.size > PRINT_INPUT_MAX) {
      setError(fileError);
      return;
    }
    setStatus('reading');
    try {
      const bytes = await file.arrayBuffer();
      if (id !== generation.current) return;
      const result = readMarkdownPrintFile(bytes);
      if ('error' in result) {
        if (result.canTryLegacy) setLegacyFile({ bytes, name: file.name, autoPreview });
        else reportFileError(result.error);
        return;
      }
      acceptFile(result.text, file.name, autoPreview);
    } catch {
      if (id === generation.current) setError(english ? 'Could not read the file. Your previous input was kept.' : '파일을 읽지 못했습니다. 기존 입력은 그대로 두었습니다.');
    } finally {
      if (id === generation.current) setStatus(undefined);
    }
  }
  function reportFileError(reason: 'encoding' | 'empty' | 'limit') {
    setError(reason === 'empty' ? (english ? 'The file is empty. Your previous input was kept.' : '빈 파일입니다. 기존 입력은 그대로 두었습니다.')
      : reason === 'limit' ? textLimitError : encodingError);
  }

  function acceptFile(text: string, name: string, autoPreview: boolean) {
    // Keep the last result until the replacement preview succeeds.
    if (autoPreview) prepareText(text, { text, name });
    else { setReady(undefined); setInput(text); }
  }

  const previewInitialFile = useEffectEvent((file: File) => {
    if (viewer) void readFile(file);
  });
  useEffect(() => {
    if (initialPreviewFile) previewInitialFile(initialPreviewFile);
  }, [initialPreviewFile]);

  function readLegacyFile(encoding: PrintLegacyEncoding) {
    if (!legacyFile) return;
    const { bytes, name, autoPreview } = legacyFile;
    const result = readMarkdownPrintFile(bytes, encoding);
    if ('error' in result) {
      if (result.error === 'encoding') setError(english
        ? 'This encoding could not read the file. Try the other option or cancel.'
        : '이 인코딩으로 읽을 수 없습니다. 다른 방식으로 열거나 취소하세요.');
      else reportFileError(result.error);
      return;
    }
    reset(true);
    acceptFile(result.text, name, autoPreview);
  }

  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status || fence || legacyFile) return;
    prepareText(input);
  }

  function prepareText(text: string, replacement?: PreviewReplacement) {
    const keepPrevious = replacement !== undefined;
    if (!text.trim()) {
      reset(keepPrevious);
      setError(english ? 'Enter Markdown to preview.' : '변환할 마크다운을 입력해 주세요.');
      return;
    }
    if (!fitsMarkdownPrintInput(text)) {
      reset(keepPrevious);
      setError(textLimitError);
      return;
    }
    const inner = taggedMarkdownFence(text);
    if (inner !== undefined) {
      reset(keepPrevious);
      setFence({ inner, original: text, replacement });
      return;
    }
    preview(text, replacement);
  }
  function preview(text: string, replacement?: PreviewReplacement, omitMetadata = false) {
    const keepPrevious = replacement !== undefined;
    const original = replacement?.text ?? input;
    const id = reset(keepPrevious);
    function fail(message: string) {
      if (id !== generation.current) return;
      reset(keepPrevious);
      setError(message);
    }
    try {
      const job = new Worker(new URL('../../workers/markdown-print.worker.ts', import.meta.url));
      worker.current = job;
      job.onmessage = (event: MessageEvent<PrintReply>) => {
        if (id !== generation.current || !event.isTrusted || event.origin !== '' || event.source !== null) return;
        const { data } = event;
        if ('error' in data) {
          fail(data.error === 'empty' ? (viewer ? (english ? 'There is nothing to preview.' : '미리 볼 내용을 찾지 못했습니다.') : (english ? 'There is no printable content.' : '인쇄할 내용을 찾지 못했습니다.')) : data.error === 'limit'
            ? (english ? 'A table or list is too large or complex. Split the document and try again.' : '표나 목록이 너무 크거나 복잡합니다. 문서를 나누어 다시 시도해 주세요.')
            : (english ? 'Could not prepare the document. Your previous input was kept.' : viewer ? '미리보기를 만들지 못했습니다. 기존 입력은 그대로 두었습니다.' : '인쇄용 문서를 만들지 못했습니다. 기존 입력은 그대로 두었습니다.'));
          return;
        }
        stop();
        setStatus(undefined);
        if (replacement) {
          setInput(replacement.text);
          setSourceFilename(replacement.name);
          setViewerExampleSelected(false);
        }
        setReady(data);
        setMetadataOmitted(omitMetadata);
        if (viewer) setFormattedCopySource(text !== original ? text : undefined);
        // Do not reset the language on a rejected replacement. Only a new
        // successful preview starts with the interface language again.
        if (viewer) {
          setPreviewId(id);
          setHtmlLanguage(locale);
        }
        if (!viewer) analytics.markdownPrintReady();
      };
      job.onerror = () => fail(viewer ? (english ? 'This browser could not prepare the preview.' : '이 브라우저에서 미리보기를 만들지 못했습니다.') : (english ? 'This browser could not prepare the print preview.' : '이 브라우저에서 인쇄용 문서를 준비하지 못했습니다.'));
      job.onmessageerror = () => fail(english ? 'Could not read the preview.' : '문서 결과를 읽지 못했습니다.');
      timer.current = setTimeout(() => fail(english ? 'The preview took too long. Split the document and try again.' : '문서를 읽는 데 너무 오래 걸립니다. 문서를 나누어 다시 시도해 주세요.'), 12_000);
      setStatus('preparing');
      job.postMessage(viewer ? { mode: 'viewer', source: text } : text);
    } catch {
      fail(english ? 'This browser could not start the preview.' : '이 브라우저에서 변환을 시작하지 못했습니다.');
    }
  }
  return (
    <>
      <section className="guide-section md-print-screen" aria-labelledby="md-print-input-heading">
        <h2 id="md-print-input-heading">{english ? 'Markdown input' : '마크다운 입력'}</h2>
        <form onSubmit={prepare} className="grid gap-3">
          <div data-md-print-file-drop className="grid gap-2 rounded-lg border border-dashed border-[var(--color-border)] p-3"
            onDragOver={event => {
              if (!hasLocalFiles(event.dataTransfer)) return;
              event.preventDefault();
              event.dataTransfer.dropEffect = 'copy';
            }}
            onDrop={dropFile}>
            <label className="grid gap-1">{english ? 'Choose a Markdown file' : '마크다운 파일 선택'}
              <input className={control} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" onChange={chooseFile}
                aria-describedby="md-view-drop-hint md-print-file-encoding" />
            </label>
            <p id="md-print-file-encoding" className="text-sm">{english ? 'UTF-8 or BOM-marked UTF-16 files, up to 256 KB.' : '최대 256 KB의 UTF-8 또는 BOM이 있는 UTF-16 파일을 지원합니다.'}</p>
            {legacyFile && <div className="guide-note grid gap-2" role="group" aria-labelledby="md-print-legacy-choice">
              <p id="md-print-legacy-choice" className="break-all" role="status"><bdi>{legacyFile.name}</bdi>: {english
                ? 'This file is not valid UTF-8. If you know how it was saved, choose an encoding below. Your previous preview is unchanged.'
                : 'UTF-8로 읽을 수 없습니다. 파일을 저장할 때 사용한 인코딩을 알고 있다면 아래에서 선택하세요. 기존 미리보기는 그대로입니다.'}</p>
              <div className="flex flex-wrap gap-2">
                <button className="guide-button guide-button-secondary" type="button"
                  onClick={() => readLegacyFile('euc-kr')}>{english ? 'Open as Windows Korean (CP949)' : 'Windows 한글(CP949)로 열기'}</button>
                <button className="guide-button guide-button-secondary" type="button" data-md-open-windows-1252
                  onClick={() => readLegacyFile('windows-1252')}>{english ? 'Open as Western Windows (Windows-1252)' : '서유럽 Windows(Windows-1252)로 열기'}</button>
                <button className="guide-button guide-button-secondary" type="button"
                  onClick={() => reset(true)}>{english ? 'Cancel' : '취소'}</button>
              </div>
            </div>}
            <p id="md-view-drop-hint" className="text-sm">{viewer
              ? (english ? 'Or drop one Markdown file here to preview it.' : '또는 여기에 마크다운 파일 하나를 놓아 미리 볼 수 있습니다.')
              : (english ? 'Drop one Markdown file to create a print preview without opening the print dialog.'
                : '마크다운 파일 하나를 놓으면 인쇄 창을 열지 않고 미리보기를 만듭니다.')}</p>
          </div>
          <label className="grid gap-1">{english ? 'File contents or pasted Markdown' : '파일 내용 또는 붙여넣기'}
            <textarea className={control + ' min-h-40 resize-y font-mono'} value={input}
              onChange={event => { reset(); setSourceFilename(undefined); setViewerExampleSelected(false); setInput(event.currentTarget.value); }}
              aria-describedby="md-print-input-limit" placeholder={english ? "# Meeting summary" : "# 회의 요약"} />
          </label>
          <p id="md-print-input-limit" className="text-sm">{english ? (allowPrint ? 'Up to 256 KB of UTF-8 text. Typing, previewing and printing do not save or upload your input.' : 'Up to 256 KB of UTF-8 text. Typing and previewing do not save or upload your input.') : 'UTF-8 기준 최대 256 KB입니다. 입력·미리보기·인쇄만으로는 저장하거나 업로드하지 않습니다.'}</p>
          <div className="flex flex-wrap gap-3">
            <button className="guide-button guide-button-primary" type="submit" disabled={!!status || !!legacyFile} aria-disabled={!!fence || undefined}>{viewer ? (english ? 'Preview Markdown' : '마크다운 미리보기') : (english ? 'Create print preview' : '인쇄 미리보기 만들기')}</button>
            {viewer && clipboardAvailable && !input && !status && !legacyFile && !fence && (
              <button className="guide-button guide-button-secondary" type="button" data-md-preview-clipboard
                disabled={readingClipboard} onClick={() => void previewClipboard()}>
                {readingClipboard ? (english ? 'Reading clipboard…' : '클립보드 읽는 중…') : (english ? 'Preview clipboard text' : '클립보드 텍스트 미리보기')}
              </button>
            )}
            {viewer && !input.trim() && !status && !legacyFile && <button className="guide-button guide-button-secondary" type="button" onClick={() => {
              const sample = viewerExample[locale];
              setViewerExampleSelected(true);
              setInput(sample);
              prepareText(sample);
            }}>{english ? 'Try an example' : '예제로 미리보기'}</button>}
            {viewer && ready && <a className="guide-editor-link self-center" href="#markdown-rendered-preview">{english ? 'Jump to preview' : '미리보기로 이동'}</a>}
            {status && <button className="guide-button guide-button-secondary" type="button" onClick={() => { reset(viewer || status === 'reading'); }}>{english ? 'Cancel' : '취소'}</button>}
          </div>
          {fence && <div className="guide-note grid gap-2" role="group" aria-labelledby="md-print-fence-choice">
            <p id="md-print-fence-choice" role="status">{fence.replacement?.name !== undefined
              ? (english ? 'The new file is a single Markdown code block. Choose how to preview it, or cancel to keep your previous view.'
                : '새 파일 전체가 마크다운 코드 블록입니다. 미리보기 방식을 고르거나 취소해 이전 화면을 유지하세요.')
              : fence.replacement
                ? (english ? 'The clipboard text is a single Markdown code block. Choose how to preview it, or cancel to keep your previous view.'
                  : '클립보드 텍스트 전체가 마크다운 코드 블록입니다. 미리보기 방식을 고르거나 취소해 이전 화면을 유지하세요.')
              : (english ? 'The entire input is a tagged Markdown code block. Preview its contents with formatting, or keep it as a code block. Your input stays unchanged.'
                : '입력 전체가 마크다운 코드 블록입니다. 안쪽 내용에 제목·표 서식을 적용하거나 코드 블록 그대로 볼 수 있습니다. 입력 원문은 바뀌지 않습니다.')}</p>
            <div className="flex flex-wrap gap-2">
              <button className="guide-button guide-button-primary" type="button" data-print-fence-format
                onClick={() => preview(fence.inner, fence.replacement)}>{english ? 'Format the contents' : '안쪽 마크다운에 서식 적용'}</button>
              <button className="guide-button guide-button-secondary" type="button" data-print-fence-literal
                onClick={() => preview(fence.original, fence.replacement)}>{english ? 'Keep as a code block' : '코드 블록 그대로 유지'}</button>
              <button className="guide-button guide-button-secondary" type="button"
                onClick={() => { reset(fence.replacement !== undefined); }}>{english ? 'Cancel' : '취소'}</button>
            </div>
          </div>}
          <p role="status" className="text-sm">{status === 'reading' ? (english ? 'Reading file…' : '파일을 읽는 중…') : status === 'preparing'
            ? (english ? 'Preparing preview…' : '미리보기를 준비하는 중…') : ready ? (viewer ? (english ? 'Markdown preview is ready.' : '마크다운 미리보기가 준비되었습니다.') : (english ? 'Print preview is ready.' : '인쇄 미리보기가 준비되었습니다.')) : ''}</p>
          {error && <p role="alert">{error}</p>}
        </form>
      </section>
      {ready && (
        <section id={viewer ? 'markdown-rendered-preview' : undefined} tabIndex={viewer ? -1 : undefined} className="guide-section md-print-result" aria-label={previewHeading}>
          <div className="md-print-screen">
            <h2>{previewHeading}</h2>
            {allowPrint && <p id="md-print-dialog-help">{english
              ? 'Only the document below is printed. Choose Save as PDF in the print dialog to keep a copy.'
              : '아래 문서만 인쇄됩니다. PDF 사본이 필요하면 인쇄 창에서 ‘PDF로 저장’을 선택하세요.'}</p>}
            {printableBody !== undefined && <div className="guide-note grid gap-2">
              <button type="button" className="guide-button guide-button-secondary w-fit"
                data-print-toggle-metadata disabled={!!status || !!fence || !!legacyFile}
                aria-describedby="md-print-metadata-help" onClick={() => {
                  if (status || fence || legacyFile) return;
                  preview(metadataOmitted ? input : printableBody, { text: input, name: sourceFilename }, !metadataOmitted);
                }}>{metadataOmitted
                  ? (english ? 'Restore metadata in preview' : '미리보기에 문서 속성 다시 넣기')
                  : (english ? 'Omit leading metadata from PDF' : 'PDF에서 맨 위 문서 속성 빼기')}</button>
              <p id="md-print-metadata-help">{english
                ? 'Use this for a leading block such as Obsidian properties. It changes the preview and PDF only, not your input or source file.'
                : 'Obsidian 속성처럼 문서 맨 위 구분선 사이의 제목·태그를 뺄 수 있습니다. 미리보기와 PDF에만 적용되며 원본은 그대로입니다.'}</p>
            </div>}
            {ready.hasFallback && <p className="guide-note">{english ? 'Images use alternative text. Links and HTML are shown without being activated.' : '이미지는 대체 글자로, 링크와 HTML은 활성화하지 않고 글자로 표시했습니다.'}</p>}
            <div className="flex flex-wrap gap-3">
              {allowPrint && <button className="guide-button guide-button-primary" type="button" disabled={!!status || !!fence || !!legacyFile}
                aria-describedby="md-print-dialog-help" onClick={() => {
                  setPrintError('');
                  try {
                    window.print();
                    if (!viewer) analytics.markdownPrintClick();
                  } catch {
                    setPrintError(english ? 'Could not open the print dialog. Use the Print option in your browser menu.' : '인쇄 창을 열지 못했습니다. 브라우저의 인쇄 메뉴를 이용해 주세요.');
                  }
                }}>{english ? 'Open print dialog' : '인쇄 창 열기'}</button>}
              {viewer && <div className="flex flex-wrap items-end gap-3">
                <label className="grid gap-1 text-sm font-medium">
                  {english ? 'HTML document language' : 'HTML 문서 언어'}
                  <select id="md-html-language" className={control + ' min-h-11'} value={htmlLanguage} disabled={!!status || !!fence || !!legacyFile}
                    aria-describedby="md-html-language-help" onChange={event => {
                      setHtmlLanguage(event.target.value === 'en' ? 'en' : 'ko');
                      setHtmlError('');
                    }}>
                    <option value="ko" lang="ko">한국어</option>
                    <option value="en" lang="en">English</option>
                  </select>
                </label>
                <button className="guide-button guide-button-secondary" type="button" disabled={!!status || !!fence || !!legacyFile}
                  aria-describedby="md-html-download-help" onClick={downloadHtml}>{english ? 'Download HTML' : 'HTML 다운로드'}</button>
              </div>}
            </div>
            {viewer && <p id="md-html-language-help" className="text-sm">{english
              ? 'Choose the language of the document for screen readers. This does not translate the text.'
              : '화면 읽기 도구를 위해 문서에 쓰인 언어를 선택하세요. 본문을 번역하지는 않습니다.'}</p>}
            {viewer && <p id="md-html-download-help" className="text-sm">{english
              ? 'The HTML file opens offline. Links are text and images use alternative text, just like the preview.'
              : 'HTML 파일은 오프라인에서 열 수 있습니다. 미리보기처럼 링크와 이미지는 글자로 표시합니다.'}</p>}
            {viewer && <div className="my-2 grid min-w-0 gap-1">
              <CopyMarkdownResult key={`html-${previewId}`} kind="html" markdown={htmlFragment} locale={locale}
                disabled={!!status || !!fence || !!legacyFile} />
              <p className="text-sm">{english
                ? 'Copy just the preview’s content as code, for places that accept HTML source. Links stay as text and images use alternative text.'
                : '미리보기의 본문만 HTML 코드로 복사합니다. HTML 소스를 입력할 수 있는 곳에 붙여넣을 수 있으며, 링크와 이미지는 글자로 남습니다.'}</p>
            </div>}
            {viewer && !viewerExampleSelected && <>
              <div className="my-2 grid gap-1">
                <button className="guide-button guide-button-secondary w-fit" type="button" data-md-download-source
                  disabled={!!status || !!fence || !!legacyFile} aria-describedby="md-source-download-help"
                  onClick={downloadMarkdown}>{english ? 'Download Markdown (.md)' : '마크다운(.md) 다운로드'}</button>
                <p id="md-source-download-help" className="text-sm">{english
                  ? 'Download the source shown in the input box as a UTF-8 file. This does not save it to MDView’s document list.'
                  : '입력란의 원문을 UTF-8 파일로 내려받습니다. MDView 문서 목록에는 저장하지 않습니다.'}</p>
              </div>
              <ViewerCopyControl content={input} formattedContent={formattedCopySource} filename={sourceFilename} locale={locale}
                disabled={!!status || !!fence || !!legacyFile} />
            </>}
            {markdownError && <p role="alert">{markdownError}</p>}
            {htmlError && <p role="alert">{htmlError}</p>}
            {printError && <p role="alert">{printError}</p>}
          </div>
          {outline && outline.entries.length > 1 && <details className="md-view-outline md-print-screen mt-3">
            <summary className="cursor-pointer py-2 font-semibold">{english ? 'On this page' : '문서 목차'}</summary>
            <nav aria-label={english ? 'Document headings' : '문서 제목 목록'}>
              <ol className="grid gap-1">
                {outline.entries.map(({ id, label, level }) => <li key={id} style={{ paddingInlineStart: Math.min(level - 1, 3) * 0.75 + 'rem' }}>
                  <button type="button" className="guide-editor-link min-h-11 text-start [overflow-wrap:anywhere]" onClick={() => {
                    const target = document.getElementById(id);
                    target?.focus({ preventScroll: true });
                    target?.scrollIntoView({ block: 'start', behavior: 'instant' });
                  }}>{label}</button>
                </li>)}
              </ol>
              {outline.limited && <p className="mt-2 text-sm">{english ? 'Only the first 80 headings are listed. The full preview is below.' : '처음 80개 제목을 목차에 표시합니다. 본문 전체는 아래에서 볼 수 있습니다.'}</p>}
            </nav>
          </details>}
          {viewer && <PreviewTextFind tool="markdown" key={`find-${previewId}`} article={article} locale={locale} />}
          <article key={`article-${previewId}`} id={viewer ? 'markdown-preview-text' : undefined} ref={article}
            className="md-print-paper">{renderPrintElements(ready.nodes, english, outline?.ids, viewer)}</article>
        </section>
      )}
    </>
  );
}
