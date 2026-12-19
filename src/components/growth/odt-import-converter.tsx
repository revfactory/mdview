'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import { CopyMarkdownResult } from './copy-markdown-result';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import type { OdtMarkdownResult } from '@/lib/odt-to-markdown';
import { localePaths, type ToolLocale } from '@/lib/locale-paths';

type Output = OdtMarkdownResult & { name: string; url: string; isSample: boolean };
const sampleFile = 'mdview-writer-sample.odt';
type Translate = (en: string, ko: string) => string;

function errorLabel(error: unknown, t: Translate) {
  switch (error instanceof Error ? error.message : '') {
    case 'ODT_TYPE': return t('Choose a Writer .odt file, or a Writer/Web .oth template for recovery help.', 'Writer .odt 파일을 선택해 주세요. Writer/Web .oth 파일은 복구 안내를 확인할 수 있습니다.');
    case 'ODT_SIZE': return t('The file is too large or its contents exceed the conversion limit.', '파일 크기 또는 문서의 내용이 변환 한도를 넘었습니다.');
    case 'ODT_EMPTY': return t('No supported body text was found.', '변환할 수 있는 본문을 찾지 못했습니다.');
    case 'ODT_ENCRYPTED': return t('Password-protected files are not supported.', '암호가 걸린 파일은 지원하지 않습니다.');
    case 'ODT_WRITER_WEB': return t('This is a Writer/Web template, not a standard Writer .odt. In LibreOffice, save a separate Word (.docx) copy, then convert that copy. Keep the original.', '일반 Writer .odt가 아닌 Writer/Web 서식 파일입니다. LibreOffice에서 Word(.docx) 복사본을 따로 저장해 변환하세요. 원본은 그대로 두세요.');
    case 'ODT_REVISIONS': return t('This file has tracked changes. Accept or reject them in a copy in Writer, then convert the copy.', '변경 내용이 추적 중인 파일입니다. Writer에서 복사본을 만들어 변경을 수락하거나 거부한 뒤 다시 변환해 주세요.');
    case 'ODT_HIDDEN_STYLE': return t('This file uses a hidden text style. Review it in Writer and convert a copy without hidden text.', '숨김 글자 서식이 있는 파일입니다. Writer에서 확인한 뒤 숨김 텍스트가 없는 복사본을 변환해 주세요.');
    case 'ODT_BROWSER': return t('This browser cannot unpack .odt files. Try an updated browser.', '이 브라우저는 .odt 압축을 풀 수 없습니다. 최신 브라우저에서 시도해 주세요.');
    default: return t('Could not read this file. Check that it opens in LibreOffice Writer.', '파일을 읽지 못했습니다. LibreOffice Writer에서 정상적으로 열리는지 확인해 주세요.');
  }
}

export function OdtImportConverter({ locale }: { locale: ToolLocale }) {
  const t: Translate = (en, ko) => locale === 'en' ? en : ko;
  const request = useRef<AbortController | null>(null);
  const currentOutput = useRef<Output | undefined>(undefined);
  const { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked } = useOpenConvertedMarkdown('odt', locale);
  const url = useRef<string | null>(null);
  const [output, setOutput] = useState<Output>();
  const [dropActive, setDropActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [writerWeb, setWriterWeb] = useState(false);
  const [status, setStatus] = useState('');
  const [previous, setPrevious] = useState(false);

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
  }, []);

  function cancel() {
    request.current?.abort();
    request.current = null;
    setBusy(false);
    setStatus(t('Canceled.', '변환을 취소했습니다.'));
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) start(file);
  }

  function markPrevious() {
    currentOutput.current = undefined;
    discardSavedResult();
    clearOpenError();
    setPrevious(!!output);
  }

  function start(file: File) {
    if (request.current || locked.current) return;
    if (!/\.(?:odt|oth)$/i.test(file.name)) {
      markPrevious();
      setWriterWeb(false);
      setError(errorLabel(new Error('ODT_TYPE'), t));
      setStatus('');
      return;
    }
    void convert(() => file);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    setDropActive(false);
    if (request.current || locked.current) return;
    const selection = readLocalFileDrop(event.dataTransfer);
    if (selection.kind !== 'files' || selection.files.length !== 1) {
      markPrevious();
      setWriterWeb(false);
      setError(t('Drop one Writer file, not a folder or several files.', '폴더나 여러 파일 대신 Writer 파일 하나만 놓아 주세요.'));
      setStatus('');
      return;
    }
    start(selection.files[0]);
  }

  function trySample() {
    if (request.current || locked.current || output) return;
    void convert(async signal => {
      const response = await fetch('/examples/' + sampleFile, { signal });
      if (!response.ok) throw new Error('ODT_SAMPLE');
      return new File([await response.arrayBuffer()], sampleFile, { type: 'application/vnd.oasis.opendocument.text' });
    }, true);
  }

  async function convert(getFile: (signal: AbortSignal) => File | Promise<File>, isSample = false) {
    const job = new AbortController();
    request.current = job;
    setBusy(true);
    markPrevious();
    setError('');
    setWriterWeb(false);
    setStatus(isSample ? t('Reading the sample…', '예제 문서를 읽는 중입니다.') : t('Reading your document…', '문서를 읽는 중입니다.'));
    try {
      const file = await getFile(job.signal);
      const { convertOdtFile } = await import('@/lib/odt-to-markdown');
      const result = await convertOdtFile(file, job.signal, locale);
      if (request.current !== job) return;
      const clean = file.name.replace(/\.odt$/i, '').replace(/[\p{C}<>:"/\\|?*]/gu, '_').replace(/^[. ]+|[. ]+$/g, '').trim();
      const base = Array.from(clean).slice(0, 60).join('');
      const name = (base && !/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:[.]|$)/i.test(base) ? base : 'writer') + '.md';
      const next = URL.createObjectURL(new Blob([result.markdown], { type: 'text/markdown;charset=utf-8' }));
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = next;
      const completed = { ...result, url: next, name, isSample };
      currentOutput.current = completed;
      setOutput(completed);
      setPrevious(false);
      setStatus(isSample ? t('The sample Markdown is ready.', '예제 마크다운을 받을 수 있습니다.') : t('Your Markdown download is ready.', '마크다운 파일을 받을 수 있습니다.'));
    } catch (error) {
      if (request.current !== job) return;
      setWriterWeb(!isSample && error instanceof Error && error.message === 'ODT_WRITER_WEB');
      setError(isSample ? t('Could not open the sample. Try again or choose your own .odt file.', '예제를 열지 못했습니다. 다시 시도하거나 직접 .odt 파일을 선택해 주세요.') : errorLabel(error, t));
      setStatus('');
    } finally {
      if (request.current === job) {
        request.current = null;
        setBusy(false);
      }
    }
  }

  return <section className="guide-section grid gap-4" aria-labelledby="odt-heading">
    <h2 id="odt-heading">{t('Choose a Writer file', 'Writer 파일 선택')}</h2>
    <div data-odt-import-drop aria-busy={busy}
      className={`min-w-0 rounded-lg border p-3 ${dropActive ? 'border-[var(--color-accent)] bg-[var(--color-accent-light)]' : 'border-[var(--color-border)]'}`}
      onDragOver={event => {
        if (!hasLocalFiles(event.dataTransfer)) return;
        event.preventDefault();
        const enabled = !request.current && !locked.current;
        event.dataTransfer.dropEffect = enabled ? 'copy' : 'none';
        setDropActive(enabled);
      }}
      onDragLeave={event => {
        if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropActive(false);
      }}
      onDrop={drop}>
      <label htmlFor="odt-file" className="sr-only">{t('Writer document or Writer/Web template', 'Writer 문서 또는 Writer/Web 서식 파일')}</label>
      <input id="odt-file" type="file" accept=".odt,.oth,application/vnd.oasis.opendocument.text,application/vnd.oasis.opendocument.text-web" aria-describedby="odt-drop-help odt-limit"
        onChange={choose} disabled={busy || opening} className="block w-full min-w-0 rounded-lg border p-3 text-base" />
      <p id="odt-drop-help" className="mt-2 text-sm">{t('Drop a Writer .odt here, or a .oth template for recovery help.', 'Writer .odt 파일을 여기에 놓으세요. .oth 서식 파일은 복구 안내를 받을 수 있습니다.')}</p>
      <p id="odt-limit" className="mt-2 text-sm">{t('One file up to 16 MiB. Your original is not changed.', '파일 한 개, 최대 16 MiB. 원본은 변경되지 않습니다.')}</p>
    </div>
    {(!output || output.isSample) && <div className="guide-note grid gap-2">
      <p>{t('No .odt file handy? See how a heading, checklist and table convert.', '.odt 파일이 없다면 예제로 제목, 목록, 표가 어떻게 바뀌는지 확인해 보세요.')}</p>
      {!output && <button type="button" disabled={busy} onClick={trySample}
        className="guide-button guide-button-secondary w-fit disabled:opacity-50">{t('Convert a sample .odt', '예제 .odt 변환')}</button>}
      {output?.isSample && <a href={'/examples/' + sampleFile} download={sampleFile}
        className="guide-editor-link w-fit">{t('Download the original sample .odt', '예제 원본 .odt 받기')}</a>}
    </div>}
    {busy && <button type="button" className="guide-button guide-button-secondary justify-self-start" onClick={cancel}>{t('Cancel conversion', '변환 취소')}</button>}
    <p role="status">{status}</p>
    {error && <p role="alert" className="guide-note">{error}</p>}
    {writerWeb && <Link href={localePaths.wordToMarkdown[locale]} prefetch={false} target="_blank" rel="noopener noreferrer"
      className="guide-editor-link w-fit">{t('Open Word to Markdown in a new tab', '새 탭에서 Word → 마크다운 열기')}</Link>}
    {output && <div className="grid min-w-0 gap-3">
      <p className="break-all font-semibold">{output.isSample && t('Sample result: ', '예제 결과: ')}<bdi>{output.name}</bdi></p>
      {previous && <p id="odt-previous" className="guide-note">{t('This result is from your previous file.', '아래는 이전에 변환한 파일의 결과입니다.')}</p>}
      {!!output.warnings.length && <p className="guide-note">
        {output.warnings.includes('list') && t('Unsupported list formats were copied as plain text. ', '지원하지 않는 목록 형식은 일반 텍스트로 옮겼습니다. ')}
        {output.warnings.includes('table') && t('Some tables were copied only as readable text where possible. ', '복잡한 표는 옮길 수 있는 셀 내용만 일반 텍스트로 옮겼습니다. ')}
        {output.warnings.includes('hidden') && t('Hidden or conditional content was skipped. ', '숨김 또는 조건부 내용은 건너뛰었습니다. ')}
        {t('Some content or formatting may be missing. Compare the result with the original.', '일부 내용이나 서식이 빠졌을 수 있습니다. 원본과 비교해 주세요.')}
      </p>}
      {output.synthesizedTableHeaders && <p className="text-sm">{t('Missing table headers were added; the original first row remains data.', '제목 행이 없는 표에 열 이름을 추가했습니다. 원본 첫 행은 데이터로 남겼습니다.')}</p>}
      <label htmlFor="odt-preview" className="font-semibold">{t('Markdown preview', '마크다운 미리보기')}</label>
      <textarea id="odt-preview" rows={9} readOnly value={output.markdown.slice(0, 12000)}
        className="block w-full min-w-0 rounded-lg border p-3 font-mono text-sm" />
      {output.markdown.length > 12000 && <p className="text-sm">{t('The preview is shortened. Copy or download for the full result.', '미리보기는 일부만 표시합니다. 복사·다운로드에는 전체 결과가 들어 있습니다.')}</p>}
      <div className="flex flex-wrap gap-3">
        {!previous && <CopyMarkdownResult key={output.url} markdown={output.markdown} locale={locale} disabled={opening} />}
        <a href={output.url} download={output.name} aria-describedby={previous ? 'odt-previous' : undefined}
          className={previous ? 'guide-button guide-button-secondary' : 'guide-button guide-button-primary'}>
          {previous ? t('Download previous .md', '이전 .md 다운로드') : t('Download .md', '.md 다운로드')}</a>
        {!output.isSample && <button type="button" disabled={busy || previous || opening} aria-describedby="odt-editor-storage"
          className="guide-button guide-button-secondary disabled:opacity-50"
          onClick={() => { if (!request.current && !locked.current && currentOutput.current === output) void openInEditor(output); }}>
          {opening ? t('Saving Markdown…', '마크다운을 저장하는 중…') : t('Open in Korean editor', '편집기에서 열기')}
        </button>}
      </div>
      {!output.isSample && <p id="odt-editor-storage" className="text-sm">
        {t('Only the converted Markdown is saved to this browser when you open it in the Korean editor.',
          '편집기에서 열기를 누를 때만 변환된 마크다운을 현재 브라우저에 새 문서로 저장합니다.')}
        {!!output.warnings.length && t(' Review any missing content above before opening.', ' 열기 전에 위의 누락 안내를 확인하세요.')}
      </p>}
      {openError && <p role="alert" className="guide-note">{openError}</p>}
    </div>}
  </section>;
}
