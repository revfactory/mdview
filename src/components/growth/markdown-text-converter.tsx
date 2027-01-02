'use client';

import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import { docxBodyWithoutFrontMatter, docxMarkdownFence } from '@/lib/docx-input';
import { PRINT_INPUT_MAX } from '@/lib/markdown-print-input';
import { decodeImportedText, decodeLegacyText } from '@/lib/text-import-encoding';
import { CopyMarkdownResult } from './copy-markdown-result';
import { prepareMarkdownText } from '@/lib/markdown-text-browser';

const TXT_EXAMPLE = {
  ko: '# 회의 메모\n\n- **담당:** 지민\n- **다음 작업:** 검토 요청\n\n| 항목 | 상태 |\n| --- | --- |\n| 초안 | 완료 |',
  en: '# Meeting notes\n\n- **Owner:** Jamie\n- **Next step:** Request review\n\n| Item | Status |\n| --- | --- |\n| Draft | Done |',
} as const;

type Result = { text: string; input: string; inputName: string; unwrapped: boolean; omittedMetadata: boolean; keepWebAddresses: boolean; name: string; url: string; windowsUrl: string; hasFallback: boolean };

function fileStem(name: string) {
  const normalized = name.normalize('NFC').replace(/\.(?:md|markdown)$/i, '')
    .replace(/[\p{C}<>:"/\\|?*]/gu, '_').replace(/^[. ]+|[. ]+$/g, '');
  const stem = Array.from(normalized).slice(0, 55).join('').replace(/[. ]+$/g, '');
  return !stem || /^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:[.]|$)/i.test(stem) ? 'markdown' : stem;
}

export function MarkdownTextConverter({ locale }: { locale: 'ko' | 'en' }) {
  const t = (ko: string, en: string) => locale === 'en' ? en : ko;
  const [input, setInput] = useState('');
  const [inputName, setInputName] = useState('');
  const [unwrap, setUnwrap] = useState(false);
  const [omitMetadata, setOmitMetadata] = useState(false);
  const [keepWebAddresses, setKeepWebAddresses] = useState(false);
  const fencedBody = useMemo(() => input.length <= PRINT_INPUT_MAX ? docxMarkdownFence(input) : undefined, [input]);
  const unwrapped = unwrap && fencedBody !== undefined;
  const activeSource = unwrapped ? fencedBody : input;
  const metadataBody = useMemo(() => docxBodyWithoutFrontMatter(activeSource), [activeSource]);
  const omittedMetadata = omitMetadata && metadataBody !== undefined;
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const [legacyFile, setLegacyFile] = useState<{ bytes: ArrayBuffer; name: string; convertOnOpen: boolean }>();
  const [busy, setBusy] = useState<'read' | 'convert'>();
  const active = useRef<AbortController | null>(null);
  const resultUrls = useRef<string[]>([]);
  function releaseResultUrls() {
    for (const url of resultUrls.current) URL.revokeObjectURL(url);
    resultUrls.current = [];
  }
  useEffect(() => () => {
    active.current?.abort();
    active.current = null;
    releaseResultUrls();
  }, []);
  function stop() {
    active.current?.abort();
    active.current = null;
    setBusy(undefined);
    setLegacyFile(undefined);
  }
  async function run(kind: 'read' | 'convert', work: (signal: AbortSignal) => Promise<void>) {
    active.current?.abort();
    const job = new AbortController();
    active.current = job;
    setBusy(kind);
    setError('');
    try {
      await work(job.signal);
    } catch (error) {
      if (active.current !== job || job.signal.aborted) return;
      const code = error instanceof Error ? error.message : '';
      setError(code === 'empty' ? t('옮길 글자가 없습니다.', 'No text to convert.')
        : code === 'limit' ? t('파일은 최대 256 KiB입니다. 너무 복잡한 문서는 나눠서 변환해 주세요.', 'Use up to 256 KiB. Split long or complex documents and retry.')
          : code === 'type' ? t('.md 또는 .markdown 파일을 선택하세요.', 'Choose a .md or .markdown file.')
            : code === 'encoding' ? t('UTF-8로 저장하거나 텍스트를 붙여넣어 주세요.', 'Save the file as UTF-8 or paste the text instead.')
              : t('텍스트를 준비하지 못했습니다. 입력을 확인하고 다시 시도해 주세요.', 'Could not prepare the text. Check your input and try again.'));
    } finally {
      if (active.current === job) {
        active.current = null;
        setBusy(undefined);
      }
    }
  }
  function acceptText(text: string, name: string) {
    if (new TextEncoder().encode(text).length > PRINT_INPUT_MAX) throw new Error('limit');
    if (!text.trim()) throw new Error('empty');
    setInput(text);
    setUnwrap(false);
    setOmitMetadata(false);
    setInputName(name);
  }
  async function openFileText(text: string, name: string, convertOnOpen: boolean, signal: AbortSignal) {
    acceptText(text, name);
    setLegacyFile(undefined);
    if (convertOnOpen) {
      setBusy('convert');
      await updateResult(text, name, text, false, false, keepWebAddresses, signal);
    }
  }
  function read(file: File, convertOnOpen = false) {
    setLegacyFile(undefined);
    return run('read', async signal => {
      if (!/\.(?:md|markdown)$/i.test(file.name)) throw new Error('type');
      if (file.size > PRINT_INPUT_MAX) throw new Error('limit');
      const bytes = await file.arrayBuffer();
      signal.throwIfAborted();
      const decoded = decodeImportedText(bytes);
      if (decoded.kind === 'needs-encoding') {
        setLegacyFile({ bytes, name: file.name, convertOnOpen });
        return;
      }
      if (decoded.kind !== 'decoded') throw new Error('encoding');
      await openFileText(decoded.text, file.name, convertOnOpen, signal);
    });
  }
  function retryEncoding(encoding: 'euc-kr' | 'windows-1252') {
    if (!legacyFile || active.current) return;
    const { bytes, name, convertOnOpen } = legacyFile;
    void run('read', async signal => {
      const decoded = decodeLegacyText(bytes, encoding);
      if (decoded.kind !== 'decoded') throw new Error('encoding');
      await openFileText(decoded.text, name, convertOnOpen, signal);
    });
  }
  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (active.current) return;
    const selection = readLocalFileDrop(event.dataTransfer);
    if (selection.kind !== 'files' || selection.files.length !== 1) {
      setError(t('폴더가 아닌 마크다운 파일 한 개를 놓아 주세요.', 'Drop one Markdown file, not a folder.'));
      return;
    }
    void read(selection.files[0], true);
  }
  async function updateResult(input: string, inputName: string, source: string, unwrapped: boolean,
    omittedMetadata: boolean, keepWebAddresses: boolean, signal: AbortSignal) {
    if (input.length > PRINT_INPUT_MAX || new TextEncoder().encode(input).length > PRINT_INPUT_MAX) throw new Error('limit');
    const r = await prepareMarkdownText(source, keepWebAddresses, signal);
    signal.throwIfAborted();
    if ('error' in r) throw new Error(r.error);
    const type = 'text/plain;charset=utf-8';
    releaseResultUrls();
    const url = URL.createObjectURL(new Blob([r.text], { type }));
    resultUrls.current.push(url);
    const windowsUrl = URL.createObjectURL(new Blob(['\uFEFF', r.text.replace(/\r\n|[\r\n]/g, '\r\n')], { type }));
    resultUrls.current.push(windowsUrl);
    setResult({ ...r, input, inputName, unwrapped, omittedMetadata, keepWebAddresses, name: fileStem(inputName) + '.txt', url, windowsUrl });
  }
  function convert(event: FormEvent) {
    event.preventDefault();
    if (active.current || legacyFile) return;
    void run('convert', signal => updateResult(input, inputName, omittedMetadata ? metadataBody : activeSource, unwrapped, omittedMetadata, keepWebAddresses, signal));
  }
  const stale = result && (result.input !== input || result.inputName !== inputName || result.unwrapped !== unwrapped || result.omittedMetadata !== omittedMetadata || result.keepWebAddresses !== keepWebAddresses);
  return <section className="guide-section grid gap-4" aria-labelledby="markdown-text-title">
    <h2 id="markdown-text-title">{t('마크다운 입력', 'Enter Markdown')}</h2>
    <form onSubmit={convert} className="grid gap-3">
      <label htmlFor="markdown-text-input">{t('마크다운 붙여넣기', 'Paste Markdown')}</label>
      <textarea id="markdown-text-input" value={input} rows={8} className="w-full min-w-0 rounded-lg border p-3 font-mono text-base"
        aria-describedby="markdown-text-limits"
        onPaste={event => {
          const field = event.currentTarget;
          // A full paste starts a new source; an edit inside an opened file keeps its name.
          if (inputName && field.selectionStart === 0 && field.selectionEnd === field.value.length
            && event.clipboardData.getData('text/plain').length > 0) setInputName('');
        }}
        onChange={event => {
          const value = event.currentTarget.value;
          stop();
          setInput(value);
          if (value === '') setInputName('');
          setUnwrap(false);
          setOmitMetadata(false);
          setError('');
        }} />
      <div data-markdown-text-drop className="grid min-w-0 gap-1 rounded-lg border border-dashed border-[var(--color-border)] p-3"
        onDragOver={event => {
          if (!hasLocalFiles(event.dataTransfer)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = active.current ? 'none' : 'copy';
        }} onDrop={drop}>
        <label className="grid gap-1 text-sm">
          {t('마크다운 파일 한 개를 끌어놓으면 TXT 미리보기가 만들어집니다. 파일을 선택해 먼저 편집할 수도 있습니다.', 'Drop one Markdown file to preview plain text, or choose a file to edit it first.')}
          <input id="markdown-text-file" type="file" accept=".md,.markdown,text/markdown" className="w-full min-w-0 rounded-lg border p-2 text-base"
            aria-describedby="markdown-text-limits"
            onChange={e => {
              const file = e.currentTarget.files?.[0];
              e.currentTarget.value = '';
              if (file && !active.current) void read(file);
            }} />
        </label>
      </div>
      {legacyFile && <div className="guide-note grid gap-2" data-markdown-text-encoding>
        <p role="status">{t('UTF-8로 읽지 못했습니다. 파일의 원래 인코딩을 아는 경우에만 골라 다시 열어 주세요. 기존 입력과 결과는 그대로입니다.',
          'This file could not be read as UTF-8. Retry only if you know its original encoding. Your existing input and results are unchanged.')}</p>
        <p className="break-all"><bdi>{legacyFile.name}</bdi></p>
        <div className="flex flex-wrap gap-2">
          <button type="button" data-markdown-text-cp949 disabled={!!busy} className="guide-button guide-button-secondary"
            onClick={() => retryEncoding('euc-kr')}>{t('한국어 Windows (CP949)로 열기', 'Open as Korean Windows (CP949)')}</button>
          <button type="button" data-markdown-text-win1252 disabled={!!busy} className="guide-button guide-button-secondary"
            onClick={() => retryEncoding('windows-1252')}>{t('서유럽 Windows (1252)로 열기', 'Open as Western Windows (1252)')}</button>
          <button type="button" className="guide-button guide-button-secondary" onClick={() => { setLegacyFile(undefined); setError(''); }}>
            {t('기존 입력 유지', 'Keep current input')}</button>
        </div>
      </div>}
      {inputName && <p className="break-all text-sm">{t('파일:', 'File:')} <bdi>{inputName}</bdi></p>}
      <p id="markdown-text-limits" className="text-sm">{t('UTF-8 또는 BOM이 있는 UTF-16을 열 수 있습니다. 최대 256 KiB이며 원본을 수정하거나 업로드하지 않습니다.', 'Supports UTF-8 and UTF-16 with a BOM. Up to 256 KiB. The original is not changed or uploaded.')}</p>
      {fencedBody !== undefined && <label className="flex items-start gap-2 text-sm">
        <input id="markdown-text-unwrap" type="checkbox" className="mt-1" checked={unwrap} disabled={!!busy}
          onChange={e => { setUnwrap(e.currentTarget.checked); setOmitMetadata(false); setError(''); }} />
        {t('바깥쪽 마크다운 코드 블록 안의 글을 변환', 'Convert Markdown inside the outer code fence')}
      </label>}
      {metadataBody !== undefined && <div className="grid gap-1">
        <label className="flex min-h-11 items-center gap-2 text-sm">
          <input id="markdown-text-omit-metadata" type="checkbox" checked={omitMetadata} disabled={!!busy || !!legacyFile}
            aria-describedby="markdown-text-metadata-help" onChange={e => { setOmitMetadata(e.currentTarget.checked); setError(''); }} />
          {t('TXT에서 맨 위 문서 속성 빼기', 'Omit leading metadata from TXT')}
        </label>
        <p id="markdown-text-metadata-help" className="text-sm">{t(
          'Obsidian 속성처럼 맨 위에 적힌 메타데이터만 복사·다운로드에서 뺍니다. 입력과 원본 파일은 그대로입니다.',
          'Only the leading metadata, such as Obsidian properties, is left out of copied text and downloads. The source is unchanged.',
        )}</p>
      </div>}
      <label className="flex min-h-11 items-center gap-2 text-sm">
        <input id="markdown-text-web-addresses" type="checkbox" checked={keepWebAddresses} disabled={!!busy}
          onChange={e => { setKeepWebAddresses(e.currentTarget.checked); setError(''); }} />
        {t('링크 이름 옆에 웹 주소 남기기', 'Keep web addresses beside link labels')}
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="guide-button guide-button-primary disabled:opacity-50" disabled={!!busy || !!legacyFile || !input.trim()}>
          {t('일반 텍스트로 변환', 'Convert to plain text')}</button>
        {!input && !result && !busy && !legacyFile && <button type="button" data-markdown-text-example
          className="guide-button guide-button-secondary" onClick={() => {
            if (active.current || input || result || legacyFile) return;
            setError('');
            acceptText(TXT_EXAMPLE[locale], '');
          }}>{t('예제 마크다운 넣기', 'Use example Markdown')}</button>}
        {busy && <button type="button" className="guide-button guide-button-secondary" onClick={stop}>{t('취소', 'Cancel')}</button>}
      </div>
    </form>
    <p role="status">{busy === 'read' ? t('파일을 읽는 중입니다.', 'Reading the file.')
      : busy === 'convert' ? t('변환 중입니다.', 'Converting.')
        : result && !stale ? t('일반 텍스트가 준비됐습니다.', 'Plain text is ready.') : ''}</p>
    {error && <p role="alert" className="guide-note">{error}</p>}
    {result && <div className="grid min-w-0 gap-3">
      {stale && <p id="markdown-text-previous" className="guide-note">{t('아래는 이전 입력의 결과입니다.', 'This result is from the previous input.')}</p>}
      {result.hasFallback && <p className="text-sm">{result.keepWebAddresses
        ? t('HTTP(S) 링크 주소는 글자로만 옮깁니다. 이미지 주소와 지원하지 않는 링크 주소는 제외합니다. 원문의 HTML은 실행하지 않습니다.',
          'HTTP(S) link addresses are copied as text only. Image addresses and unsupported link destinations are left out. Source HTML stays inert.')
        : t('링크 주소는 제외하고 이미지의 대체 텍스트만 옮깁니다. 원문의 HTML은 실행하지 않습니다.', 'Only link labels and image alt text are kept. Source HTML stays inert as text.')}</p>}
      <label htmlFor="markdown-text-output">{t('텍스트 미리보기', 'Text preview')}</label>
      <textarea id="markdown-text-output" readOnly value={result.text.slice(0, 16000)} rows={8} className="w-full min-w-0 rounded-lg border p-3 font-mono text-base" />
      {result.text.length > 16000 && <p className="text-sm">{t('미리보기는 일부만 표시합니다. 복사·다운로드에는 전체가 포함됩니다.', 'The preview is shortened. Copy or download for the full text.')}</p>}
      {!stale && <CopyMarkdownResult key={result.url} markdown={result.text} kind="plain" disabled={!!busy} locale={locale} />}
      <div className="flex flex-wrap gap-2">
        <a href={result.url} download={result.name} className="guide-button guide-button-primary w-fit" aria-describedby={stale ? 'markdown-text-previous' : undefined}>
          {stale ? t('이전 .txt 다운로드', 'Download previous .txt') : t('텍스트 다운로드 (.txt)', 'Download text (.txt)')}</a>
        <a href={result.windowsUrl} download={result.name.replace(/\.txt$/, '-windows.txt')} className="guide-button guide-button-secondary w-fit"
          aria-describedby={stale ? 'markdown-text-previous markdown-text-windows-help' : 'markdown-text-windows-help'}>
          {stale ? t('이전 Windows용 .txt', 'Previous Windows-compatible .txt') : t('Windows용 .txt', 'Windows-compatible .txt')}</a>
      </div>
      <p id="markdown-text-windows-help" className="text-sm">{t('일부 Windows 도구가 요구하는 UTF-8 BOM과 CRLF 줄바꿈을 사용합니다. 복사할 텍스트와 기본 .txt는 바뀌지 않습니다.',
        'Uses a UTF-8 BOM and CRLF line endings for tools that require them. The copied text and standard .txt are unchanged.')}</p>
    </div>}
  </section>;
}
