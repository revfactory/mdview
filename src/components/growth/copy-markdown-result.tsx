'use client';

import { useLayoutEffect, useId, useRef, useState } from 'react';

type CopyState = 'idle' | 'copying' | 'copied' | 'manual';

// Render with key={result.url} so a replacement cannot inherit an older
// clipboard status. The caller keeps the download and editor actions.
export function CopyMarkdownResult({ markdown, disabled, onCopied, label = '마크다운 전체 복사' }: {
  markdown: string;
  disabled?: boolean;
  label?: string;
  onCopied?: () => void;
}) {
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
        {state === 'copying' ? '복사 중…' : label}
      </button>
      <p role="status" id={id + '-status'} className="text-sm empty:sr-only">
        {state === 'copied' ? '마크다운 전체를 복사했습니다.' :
          state === 'manual' ? '자동으로 복사하지 못했습니다. 아래에서 전체 내용을 선택해 복사하거나 .md 파일을 받으세요.' : ''}
      </p>
      {state === 'manual' && !disabled && (
        <div>
          <label htmlFor={id}>복사할 마크다운 전체</label>
          <textarea id={id} ref={manual} value={markdown} readOnly rows={6}
            spellCheck={false} className="block w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-sm" />
          <button type="button" className="guide-button guide-button-secondary mt-2" onClick={selectAll}>
            전체 선택
          </button>
        </div>
      )}
    </div>
  );
}
