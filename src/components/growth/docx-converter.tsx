'use client';

import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent, type ReactNode } from 'react';
import { analytics } from '@/lib/analytics';
import { readBoundedMarkdownFile, type MarkdownLegacyEncoding } from '@/lib/text-import-encoding';
import { docxConverterMessages, type ToolLocale } from '@/lib/docx-converter-messages';
import { checkDocxInput, DOCX_FILE_PATTERN, DOCX_MAX_INPUT, DOCX_MIME, docxFilename, docxMarkdownFence, docxBodyWithoutFrontMatter } from '@/lib/docx-input';

const field = 'block w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-base';
type Ready = { url: string; name: string; hasFallback: boolean };
type WorkerResult = { bytes: ArrayBuffer; hasFallback: boolean } | { error: string };

export function DocxConverter({ locale = 'ko', favorite }: { locale?: ToolLocale; favorite?: ReactNode } = {}) {
  const copy = docxConverterMessages[locale];
  const [input, setInput] = useState('');
  const [keepWebLinks, setKeepWebLinks] = useState(false);
  const [omitFrontMatter, setOmitFrontMatter] = useState(false);
  const metadataBody = useMemo(() => docxBodyWithoutFrontMatter(input), [input]);
  const conversionSource = omitFrontMatter && metadataBody !== undefined ? metadataBody : input;
  const [fileName, setFileName] = useState<string>();
  const [busy, setBusy] = useState<'reading' | 'converting'>();
  const [fenceInner, setFenceInner] = useState<string>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState<Ready>();
  const [exampleReady, setExampleReady] = useState<Ready>();
  const [stale, setStale] = useState(false);
  const [legacyFile, setLegacyFile] = useState<{ bytes: ArrayBuffer; name: string; preview?: { encoding: MarkdownLegacyEncoding; text: string } }>();
  const generation = useRef(0);
  const worker = useRef<Worker | null>(null);
  const objectUrl = useRef<string | null>(null);
  const exampleUrl = useRef<string | null>(null);

  useEffect(() => () => {
    ++generation.current;
    worker.current?.terminate();
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    if (exampleUrl.current) URL.revokeObjectURL(exampleUrl.current);
  }, []);

  function restartOperation() {
    const id = ++generation.current;
    worker.current?.terminate();
    worker.current = null;
    setBusy(undefined);
    setFenceInner(undefined);
    setLegacyFile(undefined);
    setError('');
    setNotice('');
    return id;
  }

  function clearResult() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    setReady(undefined);
  }

  function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void readFile(file);
  }

  function dropFile(event: DragEvent<HTMLDivElement>) {
    if (!event.dataTransfer.types.includes('Files')) return;
    event.preventDefault();
    const files = event.dataTransfer.files;
    if (files.length !== 1 || !files[0]) {
      setLegacyFile(undefined);
      setError(copy.oneFile);
      return;
    }
    void readFile(files[0]);
  }

  async function readFile(file: File) {
    const id = restartOperation();
    if (!DOCX_FILE_PATTERN.test(file.name)) {
      setError(copy.fileFormat);
      return;
    }
    if (file.size > DOCX_MAX_INPUT) {
      setError(copy.fileLimitKept);
      return;
    }
    setBusy('reading');
    try {
      const bytes = await file.arrayBuffer();
      if (id !== generation.current) return;
      const reading = readBoundedMarkdownFile(bytes, DOCX_MAX_INPUT);
      if ('text' in reading) acceptText(reading.text, file.name);
      else if (reading.canTryLegacy) setLegacyFile({ bytes, name: file.name });
      else setError(reading.error === 'empty' ? copy.fileEmpty
        : reading.error === 'limit' ? copy.fileLimitKept : copy.fileUnreadable);
    } catch {
      if (id === generation.current) setError(copy.fileUnreadable);
    } finally {
      if (id === generation.current) setBusy(undefined);
    }
  }

  function acceptText(text: string, name: string) {
    try {
      checkDocxInput(text);
    } catch {
      setError(copy.fileLimitKept);
      return;
    }
    if (!text.trim()) {
      setError(copy.fileEmpty);
      return;
    }
    setStale(true);
    setInput(text);
    setOmitFrontMatter(false);
    setKeepWebLinks(false);
    setFileName(name);
    setNotice(copy.loaded);
  }

  function readLegacy(encoding: MarkdownLegacyEncoding) {
    if (!legacyFile) return;
    const { bytes, name } = legacyFile;
    const reading = readBoundedMarkdownFile(bytes, DOCX_MAX_INPUT, encoding);
    if ('error' in reading) {
      setLegacyFile({ bytes, name });
      setError(reading.error === 'limit' ? copy.fileLimitKept : reading.error === 'empty' ? copy.fileEmpty : copy.legacyRetry);
      return;
    }
    setError('');
    setLegacyFile({ bytes, name, preview: { encoding, text: reading.text } });
  }

  function useLegacyPreview() {
    if (!legacyFile?.preview) return;
    const { name, preview } = legacyFile;
    restartOperation();
    acceptText(preview.text, name);
  }

  function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || legacyFile || fenceInner !== undefined) return;
    try {
      checkDocxInput(input);
      const inner = docxMarkdownFence(conversionSource);
      if (inner !== undefined) {
        restartOperation();
        setStale(true);
        setFenceInner(inner);
        return;
      }
    } catch {
      startConversion(input, fileName, false); // Report the localized error against the full source.
      return;
    }
    startConversion(conversionSource, fileName, false);
  }

  function startConversion(source: string, sourceName: string | undefined, isExample: boolean) {
    const id = restartOperation();
    if (!isExample) setStale(true);
    if (!source.trim()) {
      setError(copy.noInput);
      return;
    }
    try {
      checkDocxInput(source);
    } catch {
      setError(copy.fileLimit);
      return;
    }
    const fail = (message: string) => {
      if (id !== generation.current) return;
      restartOperation();
      setError(message);
    };
    try {
      const job = new Worker(new URL('../../workers/markdown-to-docx.worker.ts', import.meta.url));
      worker.current = job;
      job.onmessage = ({ data }: MessageEvent<WorkerResult>) => {
        if (id !== generation.current) return;
        if ('error' in data) {
          fail(data.error === 'limit' ? copy.structure
            : data.error === 'empty' ? copy.noBody : copy.generationFailed);
          return;
        }
        try {
          const url = URL.createObjectURL(new Blob([data.bytes], { type: DOCX_MIME }));
          const target = isExample ? exampleUrl : objectUrl;
          const oldUrl = target.current;
          target.current = url;
          if (oldUrl) URL.revokeObjectURL(oldUrl);
          const next = { url, name: docxFilename(sourceName), hasFallback: data.hasFallback };
          if (isExample) setExampleReady(next);
          else {
            setReady(next);
            setStale(false);
          }
          setNotice(isExample ? copy.exampleReady
            : copy.ready);
          setBusy(undefined);
          job.terminate();
          worker.current = null;
          if (!isExample) analytics.docxReady();
        } catch {
          fail(copy.preparationFailed);
        }
      };
      job.onerror = () => fail(copy.startupFailed);
      job.onmessageerror = () => fail(copy.resultFailed);
      job.postMessage({ source, locale, keepWebLinks: !isExample && keepWebLinks });
      setBusy('converting');
    } catch {
      fail(copy.unsupported);
    }
  }

  const previous = stale || busy === 'reading' || !!legacyFile;

  return (
    <form className="guide-section grid gap-4" onSubmit={convert} aria-label={copy.form}>
      <div className="rounded-lg border border-dashed border-[var(--color-border)] p-3" data-docx-file-drop
        onDragOver={event => {
          if (!event.dataTransfer.types.includes('Files')) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
        }}
        onDrop={dropFile}>
        <label htmlFor="docx-file" className="mb-2 block text-sm font-semibold">{copy.choose}</label>
        <input className={field + ' min-w-0'} id="docx-file" type="file" accept=".md,.markdown,.txt" aria-describedby="docx-help docx-drop-help" onChange={selectFile} />
        {fileName && <p className="mt-2 break-all text-sm">{copy.sourceFile}: <bdi>{fileName}</bdi></p>}
        <p id="docx-help" className="mt-2 text-sm">{copy.help}</p>
        <p id="docx-drop-help" className="mt-1 text-sm">{copy.drop}</p>
        {legacyFile && <div className="guide-note mt-3 grid gap-2" aria-labelledby="docx-legacy-notice">
          <p id="docx-legacy-notice" className="break-all text-sm" role="status"><bdi>{legacyFile.name}</bdi>: {copy.legacyNotice}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="guide-button guide-button-primary" onClick={() => readLegacy('euc-kr')}>{copy.legacyChoose}</button>
            <button type="button" className="guide-button guide-button-secondary" onClick={() => readLegacy('windows-1252')}>{copy.legacyChooseWestern}</button>
            <button type="button" className="guide-button guide-button-secondary" onClick={() => {
              restartOperation();
              setNotice(copy.cancelled);
            }}>{copy.cancel}</button>
          </div>
          {legacyFile.preview && <div className="grid gap-2">
            <label htmlFor="docx-legacy-preview" className="font-semibold">{copy.legacyPreview}: {legacyFile.preview.encoding === 'euc-kr' ? 'CP949' : 'Windows-1252'}</label>
            <textarea id="docx-legacy-preview" className={field + ' font-mono'} rows={5} readOnly value={legacyFile.preview.text} />
            <button type="button" className="guide-button guide-button-primary w-fit" onClick={useLegacyPreview}>{copy.legacyApply}</button>
          </div>}
        </div>}
      </div>
      <div>
        <label htmlFor="docx-source" className="mb-2 block text-sm font-semibold">{copy.input}</label>
        <textarea id="docx-source" className={field + ' min-h-32 resize-y sm:min-h-56 font-mono'} value={input}
          spellCheck={false} aria-describedby="docx-help"
          placeholder={copy.placeholder}
          onChange={(event) => {
            const next = event.currentTarget.value;
            restartOperation();
            setStale(true);
            if (!next.trim()) { setFileName(undefined); setKeepWebLinks(false); }
            setOmitFrontMatter(false);
            setInput(next);
          }} />
      </div>
      {metadataBody !== undefined && <div className="grid gap-1">
        <label className="flex items-start gap-2 text-sm font-semibold">
          <input type="checkbox" className="mt-1" checked={omitFrontMatter}
            disabled={!!busy || !!legacyFile || fenceInner !== undefined}
            aria-describedby="docx-front-matter-help" onChange={event => {
              setOmitFrontMatter(event.currentTarget.checked);
              setStale(true);
              setNotice('');
            }} />
          {copy.omitFrontMatter}
        </label>
        <p id="docx-front-matter-help" className="text-sm">{copy.frontMatterHelp}</p>
      </div>}
      <div className="grid gap-1">
        <label className="flex items-start gap-2 text-sm font-semibold">
          <input className="mt-1" type="checkbox" checked={keepWebLinks} disabled={!!busy || !!legacyFile || !input.trim()}
            aria-describedby="docx-web-link-help" onChange={event => {
              setKeepWebLinks(event.currentTarget.checked);
              setStale(true);
              setNotice('');
            }} />
          {copy.keepWebLinks}
        </label>
        <p id="docx-web-link-help" className="text-sm">{copy.webLinkHelp}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="guide-button guide-button-primary disabled:opacity-50" type="submit" disabled={!!busy || !!legacyFile || !input.trim()} aria-disabled={fenceInner !== undefined || undefined}>
          {copy.convert}
        </button>
        {busy && <button className="guide-button guide-button-secondary" type="button" onClick={() => {
          restartOperation();
          setNotice(copy.cancelled);
        }}>{copy.cancel}</button>}
        {ready && <a className="guide-button guide-button-secondary" href={ready.url} download={ready.name}
          aria-describedby={previous ? 'docx-previous-result' : undefined}>{previous ? copy.previousDownload : copy.download}</a>}
        {ready && previous && <button className="guide-button guide-button-secondary" type="button"
          onClick={clearResult}>{copy.discardPrevious}</button>}
      </div>
      {ready && !previous && favorite}
      {ready && previous && <p id="docx-previous-result" className="guide-note text-sm break-all">{copy.previousResult} <bdi>{ready.name}</bdi></p>}
      <p className="text-sm" role="status">{busy === 'reading' ? copy.reading : busy === 'converting' ? copy.converting : notice}</p>
      {fenceInner !== undefined && <div className="guide-note grid gap-2" aria-labelledby="docx-fence-choice">
        <p id="docx-fence-choice" role="status">{copy.fenceChoice}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="guide-button guide-button-primary" onClick={() => startConversion(fenceInner, fileName, false)}>{copy.fenceFormat}</button>
          <button type="button" className="guide-button guide-button-secondary" onClick={() => startConversion(conversionSource, fileName, false)}>{copy.fenceKeep}</button>
        </div>
      </div>}
      {error && <p className="rounded-lg border border-red-500/50 px-3 py-2 text-sm" role="alert">{error}</p>}
      {ready?.hasFallback && <p className="guide-note text-sm">{copy.fallback}</p>}
      {!input && <div className="guide-note grid gap-2" aria-labelledby="docx-example-heading">
        <h2 id="docx-example-heading">{copy.exampleHeading}</h2>
        <p>{copy.exampleHelp}</p>
        <button type="button" className="guide-button guide-button-secondary w-fit disabled:opacity-50" disabled={!!busy || !!legacyFile}
          onClick={() => startConversion(copy.example, copy.exampleFilename, true)}>{copy.exampleButton}</button>
        {exampleReady && <a className="guide-button guide-button-secondary w-fit" href={exampleReady.url} download={exampleReady.name}>
          {copy.exampleDownload}
        </a>}
        {exampleReady?.hasFallback && <p className="text-sm">{copy.fallback}</p>}
      </div>}
    </form>
  );
}
