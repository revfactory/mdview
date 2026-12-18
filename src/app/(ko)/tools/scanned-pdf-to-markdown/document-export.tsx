'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { analytics } from '@/lib/analytics';
import { DOCX_MIME } from '@/lib/docx-input';
import type { ScanPage } from '@/lib/pdf-scan-output';
import { scanDocumentSource } from '@/lib/pdf-scan-document';
import type { HwpWordWorkerResult } from '@/lib/hwp-word-result';
import type { ToolLocale } from '@/lib/locale-paths';

const formats = ['docx', 'hwpx'] as const;
type Format = typeof formats[number];
type Builder = (markdown: string, signal: AbortSignal, locale: ToolLocale) => Promise<HwpWordWorkerResult>;
const output: Record<Format, { label: string; mime: string; load: () => Promise<Builder>; ready: () => void; download: () => void }> = {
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

export function ScanDocumentExport({
  pages, markdownName, locale = 'ko', requestedFormat, scanPending = false, previousDownloadsOnly = false,
}: {
  pages: ScanPage[]; markdownName: string; locale?: ToolLocale; requestedFormat?: Format;
  scanPending?: boolean; previousDownloadsOnly?: boolean;
}) {
  const ui = (ko: string, en: string) => locale === 'en' ? en : ko;
  const supportedFormats: readonly Format[] = requestedFormat ? [requestedFormat] : formats;
  const englishExport = (format: Format) => format === 'hwpx' ? 'HWPX' : 'Word';
  const englishTarget = requestedFormat ? englishExport(requestedFormat) : 'Word or HWPX';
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

  useLayoutEffect(() => {
    if (!previousDownloadsOnly) return;
    // Once superseded, keep completed downloads but never finish a stale build.
    const pending = active.current;
    active.current = null;
    pending?.abort();
  }, [previousDownloadsOnly]);

  async function makeFile(format: Format) {
    if (previousDownloadsOnly || scanPending || active.current || objectUrls.current[format] || !canExport) return;
    const { label, mime, load, ready } = output[format];
    setError('');
    setStatus('');
    const input = scanDocumentSource(pages, locale);
    if (input.kind !== 'ready') {
      setError(input.kind === 'limit'
        ? ui(`글자가 너무 많아 ${label} 파일을 만들지 못했습니다. 페이지 범위를 줄이거나 마크다운을 받으세요.`, `There is too much text for ${englishExport(format)}. Choose fewer pages or download Markdown.`)
        : ui('확인이 필요한 페이지가 있습니다. 마크다운으로 받거나 다시 인식해 주세요.', 'Some pages need review. Download Markdown or run OCR again.'));
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setWorking(format);
    setStatus(ui(`${label} 파일을 만드는 중…`, `Creating the ${englishExport(format)} file…`));
    try {
      const build = await load();
      if (active.current !== controller) return;
      const result = await build(input.markdown, controller.signal, locale);
      if (active.current !== controller) return;
      if (result.kind !== 'ready' || !result.bytes.byteLength || result.hasFallback) {
        setError(result.kind === 'limit'
          ? ui(`${label} 파일 한도를 넘었습니다. 페이지 범위를 줄이거나 마크다운을 받아 주세요.`, `The ${englishExport(format)} file exceeds the export limit. Choose fewer pages or download Markdown.`)
          : ui(`${label} 파일을 만들지 못했습니다. 마크다운을 받거나 다시 시도해 주세요.`, `Could not create the ${englishExport(format)} file. Download Markdown or try again.`));
        setStatus('');
        return;
      }
      const next = URL.createObjectURL(new Blob([result.bytes], { type: mime }));
      objectUrls.current[format] = next;
      setUrls(previous => ({ ...previous, [format]: next }));
      setStatus(ui(`${label} 파일을 받을 수 있습니다.`, `Your ${englishExport(format)} file is ready to download.`));
      ready();
    } catch {
      if (active.current === controller) {
        setError(ui(`${label} 파일을 만들지 못했습니다. 마크다운을 받거나 다시 시도해 주세요.`, `Could not create the ${englishExport(format)} file. Download Markdown or try again.`));
        setStatus('');
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setWorking(undefined);
      }
    }
  }

  function downloadLink(format: Format, url: string) {
    const { label, download } = output[format];
    return <a key={format} href={url} download={markdownName.replace(/\.md$/, `.${format}`)}
      className="guide-button guide-button-secondary" onClick={() => {
        if (clicked.current.has(format)) return;
        clicked.current.add(format);
        download();
      }}>{ui(`${label} 파일 받기 (.${format})`, `Download ${englishExport(format)} (.${format})`)}</a>;
  }

  if (previousDownloadsOnly) {
    const links = supportedFormats.flatMap(format => {
      const url = urls[format];
      return url ? [downloadLink(format, url)] : [];
    });
    if (!canExport || !links.length) return null;
    const title = ui('이전 스캔에서 만든 파일', 'Downloads from the previous scan');
    return <div className="guide-note grid gap-2" role="group" aria-label={title}>
      <p className="font-semibold">{title}</p>
      <p className="break-all text-sm"><bdi>{markdownName.replace(/\.md$/, '')}</bdi></p>
      <div className="flex flex-wrap gap-3">{links}</div>
    </div>;
  }

  if (!canExport) return <p className="guide-note text-sm">{ui("확인이 필요한 페이지가 있어 전체 Word·한글 파일을 만들지 않습니다. 마크다운으로 읽어낸 글자를 확인하거나 페이지 범위를 줄여 다시 인식하세요.", `Some pages need review, so MDView won’t create a file in ${englishTarget} format. Check the Markdown or run OCR on fewer pages.`)}</p>;

  return (
    <div className="grid gap-2 py-2" role="group" aria-label={ui("인식한 글자를 Word·한글 파일로 저장", `Save recognized text as ${englishTarget}`)}>
      <p className="text-sm">{ui("Word나 한컴오피스 한글에서 인식한 글자를 편집할 수 있습니다. 표, 그림, 원래 페이지 배치는 복원하지 않습니다.", `Edit the recognized text in ${requestedFormat === 'hwpx' ? 'Hancom Office' : requestedFormat === 'docx' ? 'Word' : 'Word or Hancom Office'}. Tables, images, and the original layout are not recreated.`)}</p>
      <div className="flex flex-wrap gap-3">
        {supportedFormats.map(format => {
          const { label } = output[format];
          const url = urls[format];
          return url ? downloadLink(format, url)
            : <button key={format} type="button" className="guide-button guide-button-secondary disabled:opacity-50"
              disabled={scanPending || !!working} onClick={() => void makeFile(format)}>{ui(`${label} 파일 만들기`, `Create ${englishExport(format)} file`)}</button>;
        })}
        {working && <button type="button" className="guide-button guide-button-secondary" onClick={() => {
          const pending = active.current;
          active.current = null;
          pending?.abort();
          setWorking(undefined);
          setStatus(ui(`${output[working].label} 만들기를 취소했습니다.`, `${englishExport(working)} export canceled.`));
        }}>{ui(`${output[working].label} 작업 취소`, `Cancel ${englishExport(working)} export`)}</button>}
      </div>
      <p role="status" className="text-sm">{status}</p>
      {error && <p role="alert" className="text-sm">{error}</p>}
    </div>
  );
}
