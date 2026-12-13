'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { SLIDE_MARKDOWN_MAX_BYTES } from '@/lib/markdown-slide-limits';
import type { SlideOutline } from '@/lib/markdown-slide-outline';

type Result = {
  text: string;
  source: string;
  url: string;
  name: string;
  outline: SlideOutline;
};

export function MarkdownPptxConverter({ locale }: { locale: 'ko' | 'en' }) {
  const t = (ko: string, en: string) => locale === 'ko' ? ko : en;
  const [text, setText] = useState('');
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
    if (code === 'FILE_TYPE') return t('UTF-8로 저장한 .md 또는 .markdown 파일을 선택해 주세요.', 'Choose a .md or .markdown file saved as UTF-8.');
    if (code === 'FILE_ENCODING') return t('파일을 UTF-8 마크다운으로 저장하거나 텍스트를 붙여넣어 주세요.', 'Save the file as UTF-8 Markdown or paste the text directly.');
    return t('PowerPoint 파일을 만들지 못했습니다. 입력을 확인하고 다시 시도해 주세요.', 'Could not create the PowerPoint file. Check the source and try again.');
  }

  async function read(file: File) {
    const job = begin('read');
    try {
      if (!/\.(?:md|markdown)$/i.test(file.name)) throw new Error('FILE_TYPE');
      if (file.size > SLIDE_MARKDOWN_MAX_BYTES) throw new Error('SLIDE_MARKDOWN_LIMIT');
      const contents = await file.arrayBuffer();
      if (!owns(job)) return;
      let decoded: string;
      try {
        decoded = new TextDecoder('utf-8', { fatal: true }).decode(contents);
        if (decoded.includes('\0')) throw new Error();
      } catch { throw new Error('FILE_ENCODING'); }
      if (!decoded.trim()) throw new Error('SLIDE_MARKDOWN_EMPTY');
      setText(decoded);
      setSource(file.name);
    } catch (err) {
      if (owns(job)) setError(message(err instanceof Error ? err.message : ''));
    } finally { finish(job); }
  }

  async function convert(event: FormEvent) {
    event.preventDefault();
    if (current.current) return;
    const job = begin('convert');
    try {
      const { exportMarkdownPptx, MARKDOWN_PPTX_MIME } = await import('@/lib/markdown-to-pptx');
      if (!owns(job)) return;
      const { bytes, outline } = await exportMarkdownPptx(text, locale, job.signal);
      if (!owns(job)) return;
      const name = (source.replace(/\.(?:md|markdown)$/i, '').replace(/[\u0000-\u001f\u007f\\/]/g, '').trim().slice(0, 100) || 'markdown-slides') + '.pptx';
      const next = URL.createObjectURL(new Blob([bytes], { type: MARKDOWN_PPTX_MIME }));
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = next;
      setResult({ text, source, url: next, name, outline });
    } catch (err) {
      if (owns(job)) setError(message(err instanceof Error ? err.message : ''));
    } finally { finish(job); }
  }

  const stale = result && (result.text !== text || result.source !== source);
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
      <form className="grid gap-3" onSubmit={convert}>
        <label htmlFor="markdown-pptx-text" className="font-semibold">{t('발표 초안 붙여넣기', 'Paste a slide draft')}</label>
        <textarea id="markdown-pptx-text" className="w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 font-mono text-base"
          value={text} rows={8} aria-describedby="markdown-pptx-help"
          onChange={e => { stop(); setText(e.currentTarget.value); setError(''); }} />
        <p className="text-sm" id="markdown-pptx-help">{t('맨 앞의 # 또는 ## 제목마다 새 슬라이드가 시작됩니다. 내용이 길면 다음 장으로 이어집니다.', 'Each top-level # or ## heading starts a new slide. Long sections continue on the next slide.')}</p>
        <label className="grid gap-1 text-sm">
          {t('또는 UTF-8 마크다운 파일 열기', 'Or open a UTF-8 Markdown file')}
          <input id="markdown-pptx-file" type="file" accept=".md,.markdown,text/markdown" className="w-full min-w-0 rounded-lg border border-[var(--color-border)] p-2 text-base"
            onChange={e => { const file = e.currentTarget.files?.[0]; e.currentTarget.value = ''; if (file) void read(file); }} />
        </label>
        {source && <p className="break-all text-sm">{t('선택한 파일:', 'Loaded file:')} {source}</p>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={!!busy || !text.trim()} className="guide-button guide-button-primary disabled:opacity-50">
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
        {stale && <p className="guide-note">{t('아래 파일은 수정하기 전 입력으로 만든 결과입니다.', 'The file below was made from the previous input.')}</p>}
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
