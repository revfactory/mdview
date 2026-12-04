'use client';

import { useId, useState } from 'react';
import { localizedAlternates, type ToolLocale } from '@/lib/locale-paths';

export function CopyMixedToolLink({ locale }: { locale: ToolLocale }) {
  const en = locale === 'en';
  // Only the public locale-specific tool URL. Never use the current query,
  // referrer, file name, result download URL, or other document state.
  const url = localizedAlternates('mixedToMarkdown', locale).canonical;
  const id = useId();
  const [state, setState] = useState<'idle' | 'copying' | 'copied' | 'manual'>('idle');

  async function copy() {
    if (state === 'copying') return;
    setState('copying');
    try {
      await navigator.clipboard.writeText(url);
      setState('copied');
    } catch {
      setState('manual');
    }
  }

  return (
    <div className="grid min-w-0 gap-2 rounded-lg border border-[var(--color-border)] p-3">
      <button type="button" onClick={() => void copy()} disabled={state === 'copying'}
        aria-describedby={id + '-help ' + id + '-status'}
        className="guide-button guide-button-secondary justify-self-start disabled:opacity-50">
        {en ? 'Copy tool link' : '도구 링크 복사'}
      </button>
      <p id={id + '-help'} className="text-sm">
        {en ? 'Share the converter, not your files or results.' : '파일이나 변환 결과 없이 도구 주소만 공유합니다.'}
      </p>
      <p id={id + '-status'} role="status" className="text-sm empty:sr-only">
        {state === 'copied' ? (en ? 'Tool link copied.' : '도구 주소를 복사했습니다.')
          : state === 'manual' ? (en ? 'Automatic copy is unavailable. Copy the link below.' : '자동으로 복사하지 못했습니다. 아래 주소를 복사해 주세요.') : ''}
      </p>
      {state === 'manual' && <div>
        <label htmlFor={id} className="block text-sm font-semibold">{en ? 'Public tool link' : '공개 도구 주소'}</label>
        <input id={id} type="url" readOnly value={url} onFocus={event => event.currentTarget.select()}
          className="mt-1 block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-2 text-base" />
      </div>}
    </div>
  );
}
