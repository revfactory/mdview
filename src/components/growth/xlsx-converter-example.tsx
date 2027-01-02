'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { CopyMarkdownResult } from '@/components/growth/copy-markdown-result';
import type { ToolLocale } from '@/lib/locale-paths';
import { workbookToMarkdown } from '@/lib/xlsx-workbook-markdown';

const samplePath = '/examples/excel-to-markdown-sample.xlsx';
const messages = {
  ko: {
    run: '예제 엑셀 변환하기',
    help: '파일 없이 재고 예제의 시트 두 개를 한 마크다운으로 바꿔 보세요. 내 파일과 결과는 바뀌지 않습니다.',
    loading: '예제 파일을 변환하는 중입니다.',
    ready: '공개 예제의 시트 두 개를 변환했습니다.',
    error: '예제를 변환하지 못했습니다. 다시 시도해 주세요.',
    close: '예제 닫기',
    preview: '예제 마크다운',
    copy: '예제 마크다운 복사',
    download: '예제 .md 다운로드',
    source: '원본 예제 .xlsx 다운로드',
  },
  en: {
    run: 'Try an Excel example',
    help: 'Convert two sheets from a sample inventory workbook without choosing a file. Your own file and result stay untouched.',
    loading: 'Converting the example workbook…',
    ready: 'Two sample sheets converted.',
    error: 'Could not convert the example. Please try again.',
    close: 'Close example',
    preview: 'Example Markdown',
    copy: 'Copy example Markdown',
    download: 'Download example Markdown (.md)',
    source: 'Download the example workbook (.xlsx)',
  },
};

export function XlsxConverterExample({ locale }: { locale: ToolLocale }) {
  const id = useId();
  const copy = messages[locale];
  const job = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  const [result, setResult] = useState<{ markdown: string; url: string }>();

  function close() {
    job.current?.abort();
    job.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    setBusy(false);
    setError(false);
    setResult(undefined);
    trigger.current?.focus();
  }

  useEffect(() => () => {
    job.current?.abort();
    job.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);

  async function run() {
    if (job.current || objectUrl.current) return;
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setError(false);
    try {
      const [{ openXlsxWorkbook }, response] = await Promise.all([
        import('@/lib/xlsx-to-markdown'),
        fetch(samplePath, { signal: controller.signal }),
      ]);
      if (!response.ok) throw new Error('EXAMPLE_UNAVAILABLE');
      const workbook = await openXlsxWorkbook(await response.arrayBuffer(), controller.signal);
      const { markdown } = await workbookToMarkdown(workbook, true, controller.signal, locale);
      if (job.current !== controller) return;
      const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
      objectUrl.current = url;
      setResult({ markdown, url });
    } catch {
      if (job.current === controller) setError(true);
    } finally {
      if (job.current === controller) {
        job.current = null;
        setBusy(false);
      }
    }
  }

  return <div className="grid min-w-0 gap-2 rounded-lg border border-[var(--color-border)] p-3">
    <p id={id + '-help'} className="text-sm">{copy.help}</p>
    <div className="flex flex-wrap gap-2">
      <button ref={trigger} type="button" className="guide-button guide-button-secondary disabled:opacity-50"
        aria-describedby={id + '-help'} aria-controls={id + '-result'} aria-expanded={!!result}
        aria-disabled={busy || !!result}
        onClick={() => void run()}>{copy.run}</button>
      {(busy || result) && <button type="button" className="guide-button guide-button-secondary" onClick={close}>{copy.close}</button>}
    </div>
    <p role="status" className="text-sm empty:sr-only">{busy ? copy.loading : result ? copy.ready : ''}</p>
    {error && <p role="alert" className="guide-note">{copy.error}</p>}
    <div id={id + '-result'} hidden={!result}>
      {result && <div className="grid min-w-0 gap-3">
        <div>
          <label htmlFor={id + '-preview'} className="block font-semibold">{copy.preview}</label>
          <textarea id={id + '-preview'} readOnly rows={8} value={result.markdown}
            className="mt-2 block w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-sm" />
        </div>
        <CopyMarkdownResult markdown={result.markdown} locale={locale} label={copy.copy} />
        <div className="flex flex-wrap gap-3">
          <a href={result.url} download="mdview-excel-example.md" className="guide-button guide-button-primary">{copy.download}</a>
          <a href={samplePath} download className="guide-button guide-button-secondary">{copy.source}</a>
        </div>
      </div>}
    </div>
  </div>;
}
