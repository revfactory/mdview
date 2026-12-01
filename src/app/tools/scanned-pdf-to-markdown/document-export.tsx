'use client';

import { useEffect, useRef, useState } from 'react';
import { analytics } from '@/lib/analytics';
import { DOCX_MIME } from '@/lib/docx-input';
import type { ScanPage } from '@/lib/pdf-scan-output';
import { scanDocumentSource } from '@/lib/pdf-scan-document';

const formats = ['docx', 'hwpx'] as const;
type Format = typeof formats[number];
const output = {
  docx: {
    label: 'Word', mime: DOCX_MIME,
    load: async () => (await import('@/lib/hwp-word-browser')).buildHwpWord,
    ready: analytics.scannedPdfWordReady, download: analytics.scannedPdfWordDownload,
  },
  hwpx: {
    label: '한글', mime: 'application/hwp+zip',
    load: async () => (await import('@/lib/pdf-hwpx-browser')).buildPdfHwpx,
    ready: analytics.scannedPdfHwpxReady, download: analytics.scannedPdfHwpxDownload,
  },
};

export function ScanDocumentExport({ pages, markdownName }: { pages: ScanPage[]; markdownName: string }) {
  const [working, setWorking] = useState<Format>();
  const [urls, setUrls] = useState<Partial<Record<Format, string>>>({});
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  const objectUrls = useRef<Partial<Record<Format, string>>>({});
  const clicked = useRef(new Set<Format>());
  const canExport = pages.length > 0 && pages.every(page => page.state === 'original' || page.state === 'recognized');

  useEffect(() => {
    const ownedUrls = objectUrls.current;
    return () => {
      const pending = active.current;
      active.current = null;
      pending?.abort();
      for (const url of Object.values(ownedUrls)) URL.revokeObjectURL(url);
      objectUrls.current = {};
    };
  }, []);

  async function makeFile(format: Format) {
    if (active.current || objectUrls.current[format] || !canExport) return;
    const { label, mime, load, ready } = output[format];
    setError('');
    setStatus('');
    const input = scanDocumentSource(pages);
    if (input.kind !== 'ready') {
      setError(input.kind === 'limit'
        ? `글자가 너무 많아 ${label} 파일을 만들지 못했습니다. 페이지 범위를 줄이거나 마크다운을 받으세요.`
        : '확인이 필요한 페이지가 있습니다. 마크다운으로 받거나 다시 인식해 주세요.');
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setWorking(format);
    setStatus(`${label} 파일을 만드는 중…`);
    try {
      const build = await load();
      if (active.current !== controller) return;
      const result = await build(input.markdown, controller.signal);
      if (active.current !== controller) return;
      if (result.kind !== 'ready' || !result.bytes.byteLength || result.hasFallback) {
        setError(result.kind === 'limit'
          ? `${label} 파일 한도를 넘었습니다. 페이지 범위를 줄이거나 마크다운을 받아 주세요.`
          : `${label} 파일을 만들지 못했습니다. 마크다운을 받거나 다시 시도해 주세요.`);
        setStatus('');
        return;
      }
      const next = URL.createObjectURL(new Blob([result.bytes], { type: mime }));
      objectUrls.current[format] = next;
      setUrls(previous => ({ ...previous, [format]: next }));
      setStatus(`${label} 파일을 받을 수 있습니다.`);
      ready();
    } catch {
      if (active.current === controller) {
        setError(`${label} 파일을 만들지 못했습니다. 마크다운을 받거나 다시 시도해 주세요.`);
        setStatus('');
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setWorking(undefined);
      }
    }
  }

  if (!canExport) return <p className="guide-note text-sm">확인이 필요한 페이지가 있어 전체 Word·한글 파일을 만들지 않습니다. 마크다운으로 읽어낸 글자를 확인하거나 페이지 범위를 줄여 다시 인식하세요.</p>;

  return (
    <div className="grid gap-2 py-2" role="group" aria-label="인식한 글자를 Word·한글 파일로 저장">
      <p className="text-sm">Word나 한컴오피스 한글에서 인식한 글자를 편집할 수 있습니다. 표, 그림, 원래 페이지 배치는 복원하지 않습니다.</p>
      <div className="flex flex-wrap gap-3">
        {formats.map(format => {
          const { label, download } = output[format];
          const url = urls[format];
          return url ? <a key={format} href={url} download={markdownName.replace(/\.md$/, `.${format}`)}
            className="guide-button guide-button-secondary" onClick={() => {
              if (clicked.current.has(format)) return;
              clicked.current.add(format);
              download();
            }}>{label} 파일 받기 (.{format})</a>
            : <button key={format} type="button" className="guide-button guide-button-secondary disabled:opacity-50"
              disabled={!!working} onClick={() => void makeFile(format)}>{label} 파일 만들기</button>;
        })}
        {working && <button type="button" className="guide-button guide-button-secondary" onClick={() => {
          const pending = active.current;
          active.current = null;
          pending?.abort();
          setWorking(undefined);
          setStatus(`${output[working].label} 만들기를 취소했습니다.`);
        }}>{output[working].label} 작업 취소</button>}
      </div>
      <p role="status" className="text-sm">{status}</p>
      {error && <p role="alert" className="text-sm">{error}</p>}
    </div>
  );
}
