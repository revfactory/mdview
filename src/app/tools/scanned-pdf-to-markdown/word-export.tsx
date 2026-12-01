'use client';

import { useEffect, useRef, useState } from 'react';
import { analytics } from '@/lib/analytics';
import { DOCX_MIME } from '@/lib/docx-input';
import type { ScanPage } from '@/lib/pdf-scan-output';
import { scanWordSource } from '@/lib/pdf-scan-word';

export function ScanWordExport({ pages, markdownName }: { pages: ScanPage[]; markdownName: string }) {
  const [working, setWorking] = useState(false);
  const [url, setUrl] = useState<string>();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const clicked = useRef(false);
  const canExport = pages.length > 0 && pages.every(page => page.state === 'original' || page.state === 'recognized');

  useEffect(() => () => {
    const pending = active.current;
    active.current = null;
    pending?.abort();
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);

  async function makeWord() {
    if (active.current || objectUrl.current || !canExport) return;
    setError('');
    setStatus('');
    const input = scanWordSource(pages);
    if (input.kind !== 'ready') {
      setError(input.kind === 'limit'
        ? '글자가 너무 많아 Word 파일을 만들지 못했습니다. 페이지 범위를 줄이거나 마크다운을 받으세요.'
        : '확인이 필요한 페이지가 있습니다. 마크다운으로 받거나 다시 인식해 주세요.');
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setWorking(true);
    setStatus('Word 파일을 만드는 중…');
    try {
      const { buildHwpWord } = await import('@/lib/hwp-word-browser');
      if (active.current !== controller) return;
      const result = await buildHwpWord(input.markdown, controller.signal);
      if (active.current !== controller) return;
      if (result.kind !== 'ready' || !result.bytes.byteLength || result.hasFallback) {
        setError(result.kind === 'limit'
          ? 'Word 파일 한도를 넘었습니다. 페이지 범위를 줄이거나 마크다운을 받아 주세요.'
          : 'Word 파일을 만들지 못했습니다. 마크다운을 받거나 다시 시도해 주세요.');
        setStatus('');
        return;
      }
      const next = URL.createObjectURL(new Blob([result.bytes], { type: DOCX_MIME }));
      objectUrl.current = next;
      clicked.current = false;
      setUrl(next);
      setStatus('Word 파일을 받을 수 있습니다.');
      analytics.scannedPdfWordReady();
    } catch {
      if (active.current === controller) {
        setError('Word 파일을 만들지 못했습니다. 마크다운을 받거나 다시 시도해 주세요.');
        setStatus('');
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setWorking(false);
      }
    }
  }

  if (!canExport) return <p className="guide-note text-sm">확인이 필요한 페이지가 있어 전체 Word 파일을 만들지 않습니다. 마크다운으로 읽어낸 글자를 확인하거나 페이지 범위를 줄여 다시 인식하세요.</p>;

  return (
    <div className="grid gap-2 py-2" role="group" aria-label="인식한 글자를 Word로 저장">
      <p className="text-sm">Word에서 인식한 글자를 편집할 수 있습니다. 표, 그림, 원래 페이지 배치는 복원하지 않습니다.</p>
      <div className="flex flex-wrap gap-3">
        {!url && <button type="button" className="guide-button guide-button-secondary disabled:opacity-50"
          disabled={working} onClick={() => void makeWord()}>Word 파일 만들기</button>}
        {working && <button type="button" className="guide-button guide-button-secondary" onClick={() => {
          const pending = active.current;
          active.current = null;
          pending?.abort();
          setWorking(false);
          setStatus('Word 만들기를 취소했습니다.');
        }}>Word 작업 취소</button>}
        {url && <a href={url} download={markdownName.replace(/\.md$/, '.docx')}
          className="guide-button guide-button-secondary" onClick={() => {
            if (clicked.current) return;
            clicked.current = true;
            analytics.scannedPdfWordDownload();
          }}>Word 파일 받기 (.docx)</a>}
      </div>
      <p role="status" className="text-sm">{status}</p>
      {error && <p role="alert" className="text-sm">{error}</p>}
    </div>
  );
}
