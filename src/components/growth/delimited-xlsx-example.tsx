'use client';

import { useEffect, useRef, useState } from 'react';
import { delimitedXlsxExample } from '@/lib/delimited-xlsx-example';
import type { ToolLocale } from '@/lib/locale-paths';

export function DelimitedXlsxExample({ locale }: { locale: ToolLocale }) {
  const en = locale === 'en';
  const source = delimitedXlsxExample[locale];
  const job = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [download, setDownload] = useState<string>();
  const [failed, setFailed] = useState(false);

  useEffect(() => () => {
    job.current?.abort();
    job.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
  }, []);

  async function convert() {
    if (job.current || url.current) return;
    const controller = new AbortController();
    job.current = controller;
    setBusy(true);
    setFailed(false);
    try {
      const { delimitedToXlsx } = await import('@/lib/delimited-to-xlsx');
      if (controller.signal.aborted) return;
      const { bytes } = await delimitedToXlsx(source, 'csv');
      if (controller.signal.aborted) return;
      const next = URL.createObjectURL(new Blob([bytes], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }));
      url.current = next;
      setDownload(next);
    } catch {
      if (!controller.signal.aborted) setFailed(true);
    } finally {
      if (job.current === controller) {
        job.current = null;
        setBusy(false);
      }
    }
  }

  return <details className="min-w-0 rounded-lg border border-[var(--color-border)] p-3" id="csv-xlsx-example">
    <summary className="min-h-11 cursor-pointer py-2 font-semibold">
      {en ? 'Try a CSV-to-Excel example' : '파일 없이 CSV → 엑셀 체험'}
    </summary>
    <div className="grid min-w-0 gap-3">
      <p className="text-sm">{en
        ? 'Download a real Excel workbook and check the leading zeros, quoted comma and blank cell. Your own input and result stay unchanged.'
        : '실제 엑셀 파일을 받아 코드의 앞자리 0, 쉼표가 든 셀과 빈 셀을 확인하세요. 내 입력과 변환 결과는 그대로입니다.'}</p>
      <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-[var(--color-border)] p-3 text-sm">{source}</pre>
      <button className="guide-button guide-button-secondary justify-self-start" type="button"
        onClick={() => void convert()} aria-disabled={busy || !!download}>{en ? 'Convert example' : '예제 변환'}</button>
      <p className="sr-only" role="status">{busy ? (en ? 'Converting the example…' : '예제를 변환하는 중입니다.')
        : download ? (en ? 'Example Excel workbook is ready.' : '예제 엑셀 파일을 받을 수 있습니다.') : ''}</p>
      {failed && <p role="alert" className="guide-note">{en ? 'Could not convert the example. Try again.' : '예제를 변환하지 못했습니다. 다시 시도해 주세요.'}</p>}
      {download && <a className="guide-button guide-button-primary justify-self-start"
        download="mdview-csv-example.xlsx" href={download}>{en ? 'Download example (.xlsx)' : '예제 .xlsx 다운로드'}</a>}
    </div>
  </details>;
}
