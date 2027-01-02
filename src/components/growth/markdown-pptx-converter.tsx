'use client';

import { useEffect, useMemo, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { readSlideMarkdownBytes, slidePptxFilename, type SlideLegacyEncoding } from '@/lib/markdown-slide-file';
import { markdownSlideSample } from '@/lib/markdown-slide-sample';
import { SLIDE_MARKDOWN_MAX_BYTES } from '@/lib/markdown-slide-limits';
import { docxBodyWithoutFrontMatter, docxMarkdownFence } from '@/lib/docx-input';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import type { SlideOutline, SlideSplit } from '@/lib/markdown-slide-outline';

type Result = {
  text: string;
  source: string;
  url: string;
  name: string;
  outline: SlideOutline;
  split: SlideSplit;
  unwrapFence: boolean;
  skipFrontMatter: boolean;
};

export function MarkdownPptxConverter({ locale }: { locale: 'ko' | 'en' }) {
  const t = (ko: string, en: string) => locale === 'ko' ? ko : en;
  const [text, setText] = useState('');
  const [split, setSplit] = useState<SlideSplit>('headings');
  const [unwrapFence, setUnwrapFence] = useState(false);
  const [skipFrontMatter, setSkipFrontMatter] = useState(false);
  const unwrapped = useMemo(() => text.length <= SLIDE_MARKDOWN_MAX_BYTES ? docxMarkdownFence(text) : undefined, [text]);
  const readAsMarkdown = unwrapFence && unwrapped !== undefined;
  const canSkipFrontMatter = useMemo(() => text.length <= SLIDE_MARKDOWN_MAX_BYTES &&
    docxBodyWithoutFrontMatter((readAsMarkdown ? unwrapped : undefined) ?? text) !== undefined, [readAsMarkdown, text, unwrapped]);
  const omitFrontMatter = skipFrontMatter && canSkipFrontMatter;
  const [legacyDraft, setLegacyDraft] = useState<{ name: string; bytes: ArrayBuffer }>();
  const [source, setSource] = useState('');
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'read' | 'convert'>();
  const current = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);

  useEffect(() => () => {
    current.current?.abort();
    current.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
  }, []);

  function stop() {
    current.current?.abort();
    current.current = null;
    setBusy(undefined);
  }

  function begin(kind: 'read' | 'convert') {
    current.current?.abort();
    const job = new AbortController();
    current.current = job;
    setBusy(kind);
    setError('');
    return job;
  }

  function owns(job: AbortController) {
    return current.current === job && !job.signal.aborted;
  }

  function finish(job: AbortController) {
    if (!owns(job)) return;
    current.current = null;
    setBusy(undefined);
  }

  function message(code: string) {
    if (code === 'SLIDE_MARKDOWN_EMPTY') return t('슬라이드에 넣을 제목이나 본문을 입력해 주세요.', 'Enter a title or body text for a slide.');
    if (code === 'SLIDE_MARKDOWN_LIMIT') return t('96 KiB 이내, 변환 후 슬라이드 64장까지만 지원합니다. 긴 초안은 나눠서 변환해 주세요.', 'Use up to 96 KiB of Markdown and up to 64 output slides. Split a long draft into smaller files.');
    if (code === 'FILE_TYPE') return t('.md 또는 .markdown 파일을 선택해 주세요.', 'Choose a .md or .markdown file.');
    if (code === 'FILE_ENCODING') return t('파일을 UTF-8 마크다운으로 저장하거나 텍스트를 붙여넣어 주세요.', 'Save the file as UTF-8 Markdown or paste the text directly.');
    return t('PowerPoint 파일을 만들지 못했습니다. 입력을 확인하고 다시 시도해 주세요.', 'Could not create the PowerPoint file. Check the source and try again.');
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (current.current) return;
    const selection = readLocalFileDrop(event.dataTransfer);
    if (selection.kind !== 'files' || selection.files.length !== 1) {
      setError(t('마크다운 파일 한 개를 놓으세요. 폴더는 열 수 없습니다.', 'Drop one Markdown file, not a folder.'));
      return;
    }
    void read(selection.files[0]);
  }

  function assignDraft(text: string, name: string) {
    setUnwrapFence(false);
    setSkipFrontMatter(false);
    setText(text);
    setSource(name);
  }

  async function read(file: File) {
    const job = begin('read');
    setLegacyDraft(undefined);
    try {
      if (!/\.(?:md|markdown)$/i.test(file.name)) throw new Error('FILE_TYPE');
      if (file.size > SLIDE_MARKDOWN_MAX_BYTES) throw new Error('SLIDE_MARKDOWN_LIMIT');
      const bytes = await file.arrayBuffer();
      if (!owns(job)) return;
      try {
        assignDraft(readSlideMarkdownBytes(bytes), file.name);
      } catch (problem) {
        if (problem instanceof Error && problem.message === 'FILE_LEGACY') setLegacyDraft({ name: file.name, bytes });
        else throw problem;
      }
    } catch (err) {
      if (owns(job)) setError(message(err instanceof Error ? err.message : ''));
    } finally { finish(job); }
  }

  function readAsLegacy(encoding: SlideLegacyEncoding) {
    if (!legacyDraft || current.current) return;
    try {
      assignDraft(readSlideMarkdownBytes(legacyDraft.bytes, encoding), legacyDraft.name);
      setLegacyDraft(undefined);
      setError('');
    } catch (err) {
      setError(err instanceof Error && err.message === 'FILE_ENCODING'
        ? t('이 문자 인코딩으로 읽을 수 없습니다. 다른 인코딩을 시도하거나 파일 선택을 취소하세요.', 'This encoding could not read the file. Try the other encoding or cancel this file.')
        : message(err instanceof Error ? err.message : ''));
    }
  }

  function convert(event: FormEvent) {
    event.preventDefault();
    if (current.current || legacyDraft) return;
    void createPowerPoint({ text, source, split, unwrapFence: readAsMarkdown, skipFrontMatter: omitFrontMatter });
  }

  function trySample() {
    if (current.current || legacyDraft || text !== '' || source || result) return;
    const sample = markdownSlideSample[locale];
    assignDraft(sample, '');
    setSplit('headings');
    void createPowerPoint({
      text: sample, source: '', split: 'headings', unwrapFence: false, skipFrontMatter: false,
    }, 'mdview-sample-slides.pptx');
  }

  async function createPowerPoint(input: Pick<Result, 'text' | 'source' | 'split' | 'unwrapFence' | 'skipFrontMatter'>, sampleName?: string) {
    const job = begin('convert');
    try {
      const { exportMarkdownPptx, MARKDOWN_PPTX_MIME } = await import('@/lib/markdown-to-pptx');
      if (!owns(job)) return;
      const { bytes, outline } = await exportMarkdownPptx(input.text, locale, job.signal, {
        split: input.split, unwrapFence: input.unwrapFence, skipFrontMatter: input.skipFrontMatter,
      });
      if (!owns(job)) return;
      const name = sampleName ?? slidePptxFilename(input.source);
      const next = URL.createObjectURL(new Blob([bytes], { type: MARKDOWN_PPTX_MIME }));
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = next;
      setResult({ ...input, url: next, name, outline });
    } catch (err) {
      if (owns(job)) setError(message(err instanceof Error ? err.message : ''));
    } finally { finish(job); }
  }

  const stale = result && (!!legacyDraft || result.text !== text || result.source !== source || result.split !== split || result.unwrapFence !== readAsMarkdown || result.skipFrontMatter !== omitFrontMatter);
  const notices: Record<SlideOutline['warnings'][number], string> = {
    links: t('링크는 표시 글자만 옮겼습니다.', 'Links retain their labels, not their destinations.'),
    images: t('이미지는 넣지 않고 대체 텍스트만 옮겼습니다.', 'Images are not embedded; only the alt text is kept.'),
    tables: t('표는 편집 가능한 일반 텍스트 줄로 옮겼습니다.', 'Tables become editable lines of text.'),
    html: t('HTML은 실행하지 않고 글자로 옮겼습니다.', 'HTML is kept as literal text, not run.'),
    nesting: t('깊게 중첩된 목록은 들여쓰기를 줄였습니다.', 'Deeply nested lists use fewer indentation levels.'),
  };

  return (
    <section className="guide-section grid gap-4" aria-labelledby="markdown-pptx-heading">
      <h2 id="markdown-pptx-heading">{t('마크다운 입력', 'Enter Markdown')}</h2>
      {!text && !source && !result && !legacyDraft && <div className="guide-note grid gap-2">
        <p>{t('파일 없이 예제를 변환해 보세요. 제목과 목록이 편집 가능한 슬라이드 3장으로 바뀝니다.',
          'Try without a file. Headings and lists become three editable slides.')}</p>
        <button type="button" data-markdown-pptx-sample onClick={trySample} disabled={!!busy}
          className="guide-button guide-button-secondary w-fit disabled:opacity-50">{t('예제로 PowerPoint 만들기', 'Create PowerPoint from a sample')}</button>
      </div>}
      <form className="grid gap-3" onSubmit={convert}>
        <label htmlFor="markdown-pptx-text" className="font-semibold">{t('발표 초안 붙여넣기', 'Paste a slide draft')}</label>
        <textarea id="markdown-pptx-text" className="w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 font-mono text-base"
          value={text} rows={8} aria-describedby="markdown-pptx-help"
          onChange={e => { stop(); setLegacyDraft(undefined); setUnwrapFence(false); setSkipFrontMatter(false); setText(e.currentTarget.value); setError(''); }} />
        <p className="text-sm" id="markdown-pptx-help">{t('내용이 길면 다음 장으로 이어집니다.', 'Long sections continue on the next slide.')}</p>
        <label className="grid gap-1 text-sm">
          {t('슬라이드 나누기', 'Split slides at')}
          <select id="markdown-pptx-split" className="w-full min-w-0 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-2 text-base"
            value={split} onChange={e => { stop(); setSplit(e.currentTarget.value === 'rules' ? 'rules' : 'headings'); setError(''); }}>
            <option value="headings">{t('# 또는 ## 제목', '# or ## headings')}</option>
            <option value="rules">{t('한 줄짜리 --- 구분선', 'Standalone --- separators')}</option>
          </select>
        </label>
        {split === 'rules' ? <p className="text-sm">{t('구분선 위아래에 빈 줄을 넣으세요. 코드 블록 안의 ---는 그대로 남습니다.', 'Leave a blank line before and after each separator. --- inside code blocks stays as text.')}</p> : null}
        {unwrapped !== undefined ? <label className="flex min-w-0 items-start gap-2 rounded border border-[var(--color-border)] p-2 text-sm">
          <input id="markdown-pptx-unwrap" type="checkbox" className="mt-1" checked={unwrapFence}
            onChange={e => { stop(); setUnwrapFence(e.currentTarget.checked); setSkipFrontMatter(false); setError(''); }} />
          {t('바깥쪽 마크다운 코드 블록 표시만 빼고 변환', 'Convert the Markdown inside the outer code fence')}
        </label> : null}
        {canSkipFrontMatter ? <div className="grid gap-1 rounded border border-[var(--color-border)] p-2 text-sm">
          <label className="flex min-w-0 items-start gap-2">
            <input id="markdown-pptx-front-matter" type="checkbox" className="mt-1" checked={omitFrontMatter}
              aria-describedby="markdown-pptx-front-matter-help"
              onChange={e => { stop(); setSkipFrontMatter(e.currentTarget.checked); setError(''); }} />
            {t('문서 맨 위 YAML 설정은 슬라이드에서 빼기', 'Skip the leading YAML metadata')}
          </label>
          <p id="markdown-pptx-front-matter-help">{t('원본은 그대로 유지되며 Marp 테마나 스타일은 적용되지 않습니다.',
            'The source stays unchanged. Marp themes and styles are not applied.')}</p>
          <button type="button" className="guide-button guide-button-secondary w-fit"
            data-marp-draft-settings aria-disabled={omitFrontMatter && split === 'rules'}
            onClick={() => {
              if (omitFrontMatter && split === 'rules') return;
              stop(); setSplit('rules'); setSkipFrontMatter(true); setError('');
            }}>
            {t('Marp 초안 설정: ---로 나누고 YAML 빼기', 'Use Marp draft settings: split at --- and skip YAML')}
          </button>
        </div> : null}
        <div data-markdown-pptx-drop className="grid min-w-0 gap-1 rounded-lg border border-dashed border-[var(--color-border)] p-3"
          onDragOver={event => {
            if (!hasLocalFiles(event.dataTransfer)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = current.current ? 'none' : 'copy';
          }}
          onDrop={drop}>
          <label className="grid gap-1 text-sm">
            {t('마크다운 파일 한 개를 여기로 끌어다 놓거나 선택하세요.', 'Drop one Markdown file here or choose a file.')}
            <input id="markdown-pptx-file" type="file" accept=".md,.markdown,text/markdown" className="w-full min-w-0 rounded-lg border border-[var(--color-border)] p-2 text-base"
              aria-describedby="markdown-pptx-file-encoding"
              onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (file) void read(file); }} />
          </label>
          <p id="markdown-pptx-file-encoding" className="text-sm">
            {t('UTF-8 또는 BOM이 있는 UTF-16 파일을 열 수 있습니다.', 'Supports UTF-8 and UTF-16 files with a BOM.')}
          </p>
        </div>
        {legacyDraft && <div data-pptx-legacy-draft className="guide-note grid gap-2">
          <p role="status" className="break-all text-sm"><bdi>{legacyDraft.name}</bdi>: {t(
            'UTF-8로 읽히지 않습니다. 파일을 저장할 때 사용한 문자 인코딩을 선택한 뒤 입력 내용을 확인하세요. 읽기에 성공하기 전까지 기존 초안은 그대로이며, 이전 다운로드도 유지합니다.',
            'This file cannot be read as UTF-8. Choose the encoding used to save it, then check the text before converting. Your current draft stays unchanged until a choice succeeds; the previous download remains available.')}</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className="guide-button guide-button-primary" onClick={() => readAsLegacy('euc-kr')}>
              {t('한국어 Windows (CP949)로 열기', 'Open as Korean Windows (CP949)')}
            </button>
            <button type="button" className="guide-button guide-button-primary" onClick={() => readAsLegacy('windows-1252')}>
              {t('서유럽 Windows (Windows-1252)로 열기', 'Open as Western Windows (Windows-1252)')}
            </button>
            <button type="button" className="guide-button guide-button-secondary" onClick={() => { setLegacyDraft(undefined); setError(''); }}>
              {t('이 파일 취소', 'Cancel this file')}
            </button>
          </div>
        </div>}
        {source && <p className="break-all text-sm">{t('선택한 파일:', 'Loaded file:')} {source}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={!!busy || !!legacyDraft || !text.trim()} className="guide-button guide-button-primary disabled:opacity-50">
            {t('PowerPoint 만들기', 'Create PowerPoint')}
          </button>
          {busy ? <button type="button" onClick={stop} className="guide-button guide-button-secondary">{t('취소', 'Cancel')}</button> : null}
        </div>
      </form>
      <p role="status">{busy === 'read' ? t('파일을 읽고 있습니다.', 'Reading the file.') : busy === 'convert'
        ? t('PowerPoint를 만들고 있습니다.', 'Creating the PowerPoint.') : result && !stale ? t('PowerPoint를 받을 수 있습니다.', 'Your PowerPoint is ready to download.') : ''}</p>
      {error && <p role="alert" className="guide-note">{error}</p>}
      {result && <div className="grid min-w-0 gap-3" data-markdown-pptx-result>
        <p className="break-all">{result.name} · {result.outline.slides.length}{t('장', ' slides')}</p>
        {stale && <p className="guide-note">{t('아래 파일은 이전 입력이나 설정으로 만든 결과입니다.', 'The file below was made from the previous input or settings.')}</p>}
        {result.outline.warnings.length > 0 ? <ul className="guide-note list-inside list-disc">
          {result.outline.warnings.map(key => <li key={key}>{notices[key]}</li>)}
        </ul> : null}
        <details>
          <summary className="font-semibold">{t('앞부분 슬라이드 목차 확인', 'Preview the first slide titles')}</summary>
          <ol className="list-inside list-decimal break-words">
            {result.outline.slides.slice(0, 8).map((slide, i) => <li key={i}>{slide.title}{slide.continued ? t(' (계속)', ' (continued)') : ''}</li>)}
          </ol>
        </details>
        <a href={result.url} download={result.name} className="guide-button guide-button-primary w-fit">
          {stale ? t('이전 PowerPoint 다운로드', 'Download previous PowerPoint') : t('PowerPoint 다운로드 (.pptx)', 'Download PowerPoint (.pptx)')}
        </a>
      </div>}
    </section>
  );
}
