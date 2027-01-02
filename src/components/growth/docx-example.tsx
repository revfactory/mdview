'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CopyMarkdownResult } from './copy-markdown-result';
import { loadDocxSample, DOCX_SAMPLE_URL } from '@/lib/docx-example';

export function DocxExample() {
  const id = useId();
  const active = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<'idle' | 'busy' | 'error' | 'ready'>('idle');
  const [result, setResult] = useState<{ url: string; markdown: string }>();

  function release() {
    active.current?.abort();
    active.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
  }

  useEffect(() => release, []);

  function close() {
    release();
    setStatus('idle');
    setResult(undefined);
    trigger.current?.focus();
  }

  async function run() {
    if (active.current || url.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    active.current = controller;
    setStatus('busy');
    try {
      const [{ convertDocxFile }, file] = await Promise.all([
        import('@/lib/docx-to-markdown'), loadDocxSample(signal),
      ]);
      const { markdown } = await convertDocxFile(file, signal, { headerLocale: 'en' });
      if (active.current !== controller) return;
      const output = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
      url.current = output;
      setResult({ url: output, markdown });
      setStatus('ready');
    } catch {
      controller.abort();
      if (active.current === controller) setStatus('error');
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  return <section id="word-to-markdown-example" aria-labelledby={id + '-title'} className="guide-section mt-9 grid min-w-0 gap-2">
    <h2 id={id + '-title'}>Try without a file</h2>
    <p id={id + '-help'} className="text-sm">Convert a sample Word document with a heading and a two-column table. It won’t change your own file or result.</p>
    <div className="flex flex-wrap gap-2">
      <button ref={trigger} type="button" onClick={() => void run()}
        aria-describedby={id + '-help'} aria-controls={id + '-result'} aria-expanded={!!result}
        aria-disabled={status === 'busy' || !!result} className="guide-button guide-button-secondary">Convert sample Word document</button>
      {(status === 'busy' || result) && <button type="button" onClick={close} className="guide-button guide-button-secondary">
        {status === 'busy' ? 'Cancel sample' : 'Close sample'}
      </button>}
    </div>
    <p role="status" className="text-sm empty:sr-only">{status === 'busy' ? 'Converting the sample document…' : result ? 'Sample Markdown is ready.' : ''}</p>
    {status === 'error' && <p role="alert" className="text-sm">Could not convert the sample. Try again or choose your own Word file.</p>}
    <div id={id + '-result'} hidden={!result}>
      {result && <div className="grid min-w-0 gap-3">
        <label htmlFor={id + '-preview'} className="grid gap-1 text-sm font-semibold">Sample Markdown
          <textarea id={id + '-preview'} readOnly rows={6} value={result.markdown}
            className="min-w-0 w-full rounded-lg border border-[var(--color-border)] p-2 font-mono" />
        </label>
        <CopyMarkdownResult locale="en" markdown={result.markdown} label="Copy sample Markdown" />
        <div className="flex flex-wrap gap-2">
          <a href={result.url} download="mdview-word-example.md" className="guide-button guide-button-primary">Download sample Markdown (.md)</a>
          <a href={DOCX_SAMPLE_URL} download className="guide-button guide-button-secondary">Download original sample (.docx)</a>
        </div>
      </div>}
    </div>
  </section>;
}
