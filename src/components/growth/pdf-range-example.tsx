'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CopyMarkdownResult } from './copy-markdown-result';
import { loadPdfRangeSample, PDF_RANGE_SAMPLE, PDF_RANGE_SAMPLE_URL } from '@/lib/pdf-range-example';

type SampleOutput = { url: string; format: 'markdown'; markdown: string } | { url: string; format: 'docx' };

export function PdfRangeExample({ format = 'markdown' }: { format?: 'markdown' | 'docx' } = {}) {
  const word = format === 'docx';
  const id = useId();
  const active = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [status, setStatus] = useState<'idle' | 'busy' | 'error' | 'ready'>('idle');
  const [result, setResult] = useState<SampleOutput>();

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
      const [{ convertDirectPdf }, file] = await Promise.all([
        import('@/lib/pdf-direct'), loadPdfRangeSample(signal),
      ]);
      const parsed = await convertDirectPdf(file, {
        signal, range: PDF_RANGE_SAMPLE, locale: 'en', onProgress() {},
      });
      if (active.current !== controller) return;
      if (word) {
        if (parsed.noTextPageCount) throw new Error('No selectable text on the sample page');
        const [{ buildHwpWord }, { DOCX_MIME }] = await Promise.all([
          import('@/lib/hwp-word-browser'), import('@/lib/docx-input'),
        ]);
        const built = await buildHwpWord(parsed.markdown, signal, 'en');
        if (active.current !== controller) return;
        if (built.kind !== 'ready' || !built.bytes.byteLength || built.hasFallback) throw new Error('Sample Word export failed');
        const output = URL.createObjectURL(new Blob([built.bytes], { type: DOCX_MIME }));
        url.current = output;
        setResult({ url: output, format: 'docx' });
      } else {
        const output = URL.createObjectURL(new Blob([parsed.markdown], { type: 'text/markdown;charset=utf-8' }));
        url.current = output;
        setResult({ url: output, format: 'markdown', markdown: parsed.markdown });
      }
      setStatus('ready');
    } catch {
      controller.abort();
      if (active.current === controller) setStatus('error');
    } finally {
      if (active.current === controller) active.current = null;
    }
  }

  return <div id={word ? 'pdf-word-example' : undefined} className="guide-note grid min-w-0 gap-2">
    <p id={id + '-help'} className="text-sm">{word ? 'Try converting just page 2 of a two-page sample to Word. No file needed. It won’t change your file, page range, or result below.' : 'Try just page 2 of a two-page sample. It won’t change your file, page range, or result below.'}</p>
    <div className="flex flex-wrap gap-2">
      <button ref={trigger} type="button" onClick={() => void run()}
        aria-describedby={id + '-help'} aria-controls={id + '-result'} aria-expanded={!!result}
        aria-disabled={status === 'busy' || !!result} className="guide-button guide-button-secondary">{word ? 'Try sample page 2 in Word' : 'Try page 2 of a sample PDF'}</button>
      {(status === 'busy' || result) && <button type="button" onClick={close} className="guide-button guide-button-secondary">
        {status === 'busy' ? 'Cancel sample' : 'Close sample'}
      </button>}
    </div>
    <p role="status" className="text-sm empty:sr-only">{status === 'busy' ? 'Converting sample page 2…' : result ? 'Only page 2 was converted.' : ''}</p>
    {status === 'error' && <p role="alert" className="text-sm">Could not convert the sample. Try again or choose your own PDF below.</p>}
    <div id={id + '-result'} hidden={!result}>
      {result?.format === 'markdown' && <div className="grid min-w-0 gap-3">
        <label htmlFor={id + '-preview'} className="grid gap-1 text-sm font-semibold">Sample Markdown
          <textarea id={id + '-preview'} readOnly rows={6} value={result.markdown}
            className="min-w-0 w-full rounded-lg border border-[var(--color-border)] p-2 font-mono" />
        </label>
        <CopyMarkdownResult locale="en" markdown={result.markdown} label="Copy sample Markdown" />
        <div className="flex flex-wrap gap-2">
          <a href={result.url} download="mdview-sample-page-2.md" className="guide-button guide-button-primary">Download sample page 2 (.md)</a>
          <a href={PDF_RANGE_SAMPLE_URL} download className="guide-button guide-button-secondary">Download original two-page sample (.pdf)</a>
        </div>
      </div>}
      {result?.format === 'docx' && <div className="grid gap-3">
        <p className="text-sm">In the Word file, look for “Project Atlas: action items” and reference “00123”. The page 1 agenda is not included.</p>
        <div className="flex flex-wrap gap-2">
          <a href={result.url} download="mdview-word-sample-page-2.docx" className="guide-button guide-button-primary">Download sample page 2 (.docx)</a>
          <a href={PDF_RANGE_SAMPLE_URL} download className="guide-button guide-button-secondary">Download original two-page sample (.pdf)</a>
        </div>
      </div>}
    </div>
  </div>;
}
