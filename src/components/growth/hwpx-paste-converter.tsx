'use client';

import { useEffect, useRef, useState } from 'react';
import { convertHwpxBatch, HWPX_BATCH_MAX_FILE_BYTES } from '@/lib/hwpx-batch';
import { generateBatchHwpx } from '@/lib/hwpx-batch-browser';
import type { ToolLocale } from '@/lib/locale-paths';

const limitKiB = HWPX_BATCH_MAX_FILE_BYTES / 1024;
type PasteIssue = 'size' | 'empty' | 'encoding' | 'output' | 'unreadable';
const messages = {
  ko: {
    size: `붙여넣은 내용이 ${limitKiB}KB를 넘습니다. 나눠서 변환해 주세요.`,
    empty: '변환할 마크다운 텍스트를 입력해 주세요.',
    encoding: '한글 문서에 넣을 수 없는 제어 문자가 있습니다. 원본 텍스트를 확인해 주세요.',
    output: '변환 결과가 너무 큽니다. 내용을 나눠서 변환해 주세요.',
    unreadable: 'HWPX 파일을 만들지 못했습니다. 원본 텍스트는 그대로 있습니다.',
  },
  en: {
    size: `The pasted text exceeds ${limitKiB} KiB. Split it into smaller parts and try again.`,
    empty: 'Enter some Markdown text first.',
    encoding: 'The text contains control characters that HWPX cannot store. Check the original text and try again.',
    output: 'The result is too large. Split the text into smaller parts and try again.',
    unreadable: 'The HWPX file could not be created. Your text is still here.',
  },
} satisfies Record<ToolLocale, Record<PasteIssue, string>>;

export function HwpxPasteConverter({ locale }: { locale: ToolLocale }) {
  const ui = (ko: string, en: string) => locale === 'en' ? en : ko;
  const [text, setText] = useState('');
  const [running, setRunning] = useState(false);
  const [issue, setIssue] = useState<PasteIssue>();
  const [result, setResult] = useState<{ url: string; name: string }>();
  const [previous, setPrevious] = useState(false);
  const job = useRef<AbortController | null>(null);
  const currentUrl = useRef<string | undefined>(undefined);

  useEffect(() => () => {
    job.current?.abort();
    job.current = null;
    if (currentUrl.current) URL.revokeObjectURL(currentUrl.current);
    currentUrl.current = undefined;
  }, []);

  async function convert() {
    if (job.current) return;
    setIssue(undefined);
    if (text.length > HWPX_BATCH_MAX_FILE_BYTES) { setIssue('size'); return; }
    if (!text.trim()) { setIssue('empty'); return; }
    const input = new File([text], 'MDView-Markdown.md', { type: 'text/markdown' });
    if (input.size > HWPX_BATCH_MAX_FILE_BYTES) { setIssue('size'); return; }
    const controller = new AbortController();
    job.current = controller;
    setRunning(true);
    try {
      const [item] = await convertHwpxBatch([input], generateBatchHwpx, { signal: controller.signal });
      if (job.current !== controller || controller.signal.aborted) return;
      if (!item?.outputName) {
        const error = item?.error;
        setIssue(error === 'output-limit' ? 'output' :
          error === 'size' || error === 'empty' || error === 'encoding' ? error : 'unreadable');
        return;
      }
      const url = URL.createObjectURL(new Blob([item.buffer], { type: 'application/hwp+zip' }));
      if (currentUrl.current) URL.revokeObjectURL(currentUrl.current);
      currentUrl.current = url;
      setResult({ url, name: item.outputName });
      setPrevious(false);
    } catch {
      if (job.current === controller && !controller.signal.aborted) setIssue('unreadable');
    } finally {
      if (job.current === controller) {
        job.current = null;
        setRunning(false);
      }
    }
  }

  return (
    <section id="paste-markdown" className="guide-note mt-8 scroll-mt-6" aria-labelledby="hwpx-paste-title">
      <h2 id="hwpx-paste-title">{ui('마크다운 붙여넣기', 'Paste Markdown')}</h2>
      <p id="hwpx-paste-limit">{ui(
        `파일로 저장하지 않고 바로 한글 HWPX 한 개를 만들 수 있습니다. 최대 ${limitKiB}KB입니다.`,
        `Create one editable HWPX file without saving the input first. The limit is ${limitKiB} KiB.`,
      )}</p>
      <label htmlFor="hwpx-paste-input" className="mt-4 block font-semibold">{ui('마크다운 텍스트', 'Markdown text')}</label>
      <textarea id="hwpx-paste-input" rows={7} value={text} disabled={running} spellCheck={false}
        aria-describedby="hwpx-paste-limit"
        className="mt-2 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 font-mono text-base"
        onChange={event => {
          setText(event.currentTarget.value);
          if (result) setPrevious(true);
          setIssue(undefined);
        }} />
      <div className="guide-actions mt-4">
        <button type="button" className="guide-button disabled:opacity-50" disabled={running || !text} onClick={() => void convert()}>
          {ui('붙여넣은 텍스트를 HWPX로 변환', 'Convert pasted text to HWPX')}
        </button>
        {result && <a className="guide-button guide-button-secondary" href={result.url} download={result.name}>{previous
          ? ui('이전에 만든 HWPX 다운로드', 'Download previous HWPX')
          : ui('변환한 HWPX 다운로드', 'Download converted HWPX')}</a>}
      </div>
      <p role="status" className="mt-3 empty:sr-only">{running ? ui('HWPX 파일을 만드는 중입니다.', 'Creating the HWPX file…') :
        result && !previous ? ui('변환이 완료되었습니다.', 'The HWPX file is ready.') : ''}</p>
      {issue && <p role="alert" className="mt-3 font-bold">{messages[locale][issue]}</p>}
    </section>
  );
}
