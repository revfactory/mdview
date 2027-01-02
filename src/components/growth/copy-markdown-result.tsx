'use client';

import { useLayoutEffect, useId, useRef, useState } from 'react';

type CopyState = 'idle' | 'copying' | 'copied' | 'manual';

// Render with key={result.url} so a replacement cannot inherit an older
// clipboard status. The caller keeps the download and editor actions.
export function CopyMarkdownResult({ markdown, disabled, onCopied, label, kind = 'markdown', locale = 'ko' }: {
  markdown: string;
  disabled?: boolean;
  label?: string;
  kind?: 'markdown' | 'plain' | 'html';
  locale?: 'ko' | 'en';
  onCopied?: () => void;
}) {
  const english = locale === 'en';
  const plain = kind === 'plain';
  const html = kind === 'html';
  const format = html ? '.html' : plain ? '.txt' : '.md';
  const id = useId();
  const [state, setState] = useState<CopyState>('idle');
  const manual = useRef<HTMLTextAreaElement>(null);
  const inFlight = useRef(false);
  const count = useRef(false);
  const active = useRef(false);

  useLayoutEffect(() => {
    active.current = true;
    return () => { active.current = false; };
  }, []);

  function selectAll() {
    manual.current?.focus();
    manual.current?.select();
  }

  async function copy() {
    if (disabled || inFlight.current || !markdown) return;
    inFlight.current = true;
    setState('copying');
    try {
      // Invoke immediately from a real user gesture; do not try automatically.
      await navigator.clipboard.writeText(markdown);
    } catch {
      if (active.current) setState('manual');
      return;
    } finally {
      inFlight.current = false;
    }
    if (!active.current) return;
    setState('copied');
    if (!count.current) {
      count.current = true;
      onCopied?.();
    }
  }

  return (
    <div className="grid min-w-0 gap-2">
      <button type="button" className="guide-button guide-button-secondary justify-self-start disabled:opacity-50"
        disabled={disabled || state === 'copying' || !markdown}
        aria-describedby={id + '-status'} onClick={() => void copy()}>
        {state === 'copying' ? (english ? 'Copying…' : '복사 중…') : label ?? (html ? (english ? 'Copy preview HTML code' : '미리보기 HTML 코드 복사') : plain ? (english ? 'Copy text' : '텍스트 전체 복사') : (english ? 'Copy Markdown' : '마크다운 전체 복사'))}
      </button>
      <p role="status" id={id + '-status'} className="text-sm empty:sr-only">
        {state === 'copied' ? (html ? (english ? 'HTML code copied.' : 'HTML 코드를 복사했습니다.') : plain ? (english ? 'Text copied.' : '텍스트 전체를 복사했습니다.') : (english ? 'Markdown copied.' : '마크다운 전체를 복사했습니다.')) :
          state === 'manual' ? (english ? `Could not copy automatically. Select the text below or download the ${format} file.` : `자동으로 복사하지 못했습니다. 아래에서 전체 내용을 선택해 복사하거나 ${format} 파일을 받으세요.`) : ''}
      </p>
      {state === 'manual' && !disabled && (
        <div>
          <label htmlFor={id}>{html ? (english ? 'HTML code to copy' : '복사할 HTML 코드') : plain ? (english ? 'Full plain text' : '복사할 텍스트 전체') : (english ? 'Full Markdown text' : '복사할 마크다운 전체')}</label>
          <textarea id={id} ref={manual} value={markdown} readOnly rows={6}
            spellCheck={false} className="block w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-sm" />
          <button type="button" className="guide-button guide-button-secondary mt-2" onClick={selectAll}>
            {english ? 'Select all' : '전체 선택'}
          </button>
        </div>
      )}
    </div>
  );
}
