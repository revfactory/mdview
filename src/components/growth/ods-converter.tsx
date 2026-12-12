'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { CopyMarkdownResult } from './copy-markdown-result';
import type { OdsBook, OdsResult } from '@/lib/ods-to-markdown';
import type { ToolLocale } from '@/lib/locale-paths';

type Result = OdsResult & { url: string; filename: string; source: string; sheet: string };
type Translate = (en: string, ko: string) => string;
function describe(error: unknown, t: Translate) {
  switch (error instanceof Error ? error.message : '') {
    case 'ODS_EMPTY': return t('No supported visible sheet or cell data was found. Choose another sheet or file.', '변환할 수 있는 표시된 시트나 셀 내용이 없습니다. 다른 시트나 파일을 선택해 주세요.');
    case 'ODS_HEADER': return t('This sheet has one row. Turn off “Use first row as headers” to keep it as data.', '이 시트에는 한 행만 있습니다. ‘첫 행을 제목으로 사용’을 끄면 데이터를 유지할 수 있습니다.');
    case 'ODS_TYPE': return t('Choose a non-empty Calc .ods file.', '비어 있지 않은 Calc .ods 파일을 선택해 주세요.');
    case 'ODS_WORKBOOK_LIMIT': return t('This workbook expands beyond the reading limit. Save only the sheets you need in a new .ods workbook and try again.',
      '압축을 푼 통합 문서가 읽기 한도를 넘었습니다. 필요한 시트만 새 .ods 파일에 저장한 뒤 다시 시도해 주세요.');
    case 'ODS_LIMIT': return t('This workbook or sheet exceeds the size or table limit. Save a smaller copy and try again.', '파일이나 시트가 변환 한도를 넘었습니다. 더 작은 복사본을 저장해 다시 시도해 주세요.');
    case 'ODS_COMPLEX': return t('This content uses a feature such as merged cells, linked sheets, or hidden or grouped rows or columns. Copy just the visible cells you need to a new sheet and try again.', '병합 셀, 연결 시트, 숨김 또는 그룹 행·열 등 지원하지 않는 기능이 포함되어 있습니다. 필요한 표시 셀만 새 시트로 옮겨 다시 시도해 주세요.');
    case 'ODS_ENCRYPTED': return t('This tool does not open password-protected ODS files.', '이 도구는 암호가 있는 ODS 파일을 열 수 없습니다.');
    default: return t('Could not read this ODS file. Check that it opens normally in Calc.', 'ODS 파일을 읽지 못했습니다. Calc에서 정상적으로 열리는지 확인해 주세요.');
  }
}

export function OdsConverter({ locale }: { locale: ToolLocale }) {
  const t: Translate = (en, ko) => locale === 'en' ? en : ko;
  const request = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);
  const [source, setSource] = useState<{ book: OdsBook; name: string }>();
  const [sheet, setSheet] = useState(0);
  const [header, setHeader] = useState(true);
  const [reading, setReading] = useState(false);
  const [previous, setPrevious] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result>();

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
  }, []);

  function cancel() {
    request.current?.abort();
    request.current = null;
    setReading(false);
    setStatus(t('Canceled. Your earlier selection and result were kept.', '취소했습니다. 이전 선택과 결과는 그대로입니다.'));
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const next = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!next || request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError('');
    setReading(true);
    setStatus(t('Reading visible sheets…', '표시된 시트를 읽는 중입니다…'));
    try {
      const { openOdsFile } = await import('@/lib/ods-to-markdown');
      const book = await openOdsFile(next, controller.signal);
      if (request.current !== controller) return;
      setSource({ book, name: next.name });
      setSheet(0);
      setPrevious(!!result);
      setStatus(t('Choose a sheet and convert it.', '시트를 고르고 변환하세요.'));
    } catch (problem) {
      if (request.current !== controller) return;
      setError(describe(problem, t));
      setStatus('');
    } finally {
      if (request.current === controller) {
        request.current = null;
        setReading(false);
      }
    }
  }

  function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!source || request.current) return;
    setError('');
    setStatus('');
    try {
      const output = source.book.convert(sheet, header, locale);
      const stem = source.name.replace(/\.ods$/i, '').replace(/[\p{C}<>:"/\\|?*]/gu, '_').replace(/^[. ]+|[. ]+$/g, '');
      const name = (Array.from(stem).slice(0, 60).join('') || 'spreadsheet') + '-sheet-' + (sheet + 1) + '.md';
      const next = URL.createObjectURL(new Blob([output.markdown], { type: 'text/markdown;charset=utf-8' }));
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = next;
      setResult({ ...output, url: next, filename: name, source: source.name, sheet: source.book.names[sheet] });
      setPrevious(false);
      setStatus(t('Markdown is ready to copy or download.', '마크다운을 복사하거나 다운로드할 수 있습니다.'));
    } catch (problem) {
      setError(describe(problem, t));
    }
  }

  return <section className="guide-section grid gap-4" aria-labelledby="ods-heading">
    <h2 id="ods-heading">{t('Choose a Calc spreadsheet', 'Calc 스프레드시트 선택')}</h2>
    <form onSubmit={convert} className="grid gap-3">
      <label htmlFor="ods-file">{t('OpenDocument spreadsheet (.ods)', 'OpenDocument 스프레드시트 (.ods)')}</label>
      <input id="ods-file" type="file" accept=".ods,application/vnd.oasis.opendocument.spreadsheet" aria-describedby="ods-limit"
        onChange={choose} disabled={reading} className="block w-full min-w-0 rounded-lg border p-3 text-base" />
      <p id="ods-limit" className="text-sm">{t('One .ods up to 8 MiB. Convert one sheet at a time, up to 501 rows and 50 columns, subject to the text size limit.',
        '최대 8 MiB인 .ods 파일 하나. 한 번에 한 시트를 변환하며 최대 501행·50열과 텍스트 크기 제한이 적용됩니다.')}</p>
      {source && <p className="break-all text-sm"><bdi>{source.name}</bdi></p>}
      {source && <label className="grid gap-2">{t('Visible sheet', '표시된 시트')}
        <select id="ods-sheet" className="min-h-11 rounded-lg border bg-[var(--color-bg)] px-3 text-base"
          value={sheet} disabled={reading} onChange={event => { setSheet(Number(event.currentTarget.value)); setPrevious(!!result); setStatus(''); setError(''); }}>
          {source.book.names.map((name, i) => <option key={i} value={i}>{name}</option>)}
        </select>
      </label>}
      <label className="flex min-h-11 items-center gap-2">
        <input id="ods-header" type="checkbox" checked={header} disabled={reading}
          onChange={event => { setHeader(event.currentTarget.checked); setPrevious(!!result); setStatus(''); setError(''); }} />
        {t('Use first row as headers', '첫 행을 제목으로 사용')}
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="guide-button guide-button-primary disabled:opacity-50" disabled={!source || reading}>
          {t('Convert sheet', '시트 변환')}
        </button>
        {reading && <button type="button" className="guide-button guide-button-secondary" onClick={cancel}>{t('Cancel reading', '읽기 취소')}</button>}
      </div>
    </form>
    <p role="status">{status}</p>
    {error && <p role="alert" className="guide-note">{error}</p>}
    {result && <div className="grid min-w-0 gap-3">
      <p className="break-all font-semibold"><bdi>{result.source}</bdi> / <bdi>{result.sheet}</bdi></p>
      {previous && <p id="ods-previous" className="guide-note">{t('This is the previous result.', '이전 변환 결과입니다.')}</p>}
      {result.warnings && <p className="guide-note">{t('Some formatting, links, notes or cell values could not be preserved. Compare with the original.',
        '일부 서식, 링크, 메모 또는 셀 값을 그대로 옮기지 못했습니다. 원본과 비교해 주세요.')}</p>}
      {result.tablePreview && <div className="grid min-w-0 gap-2">
        <h3 id="ods-table-preview" className="font-semibold">{t('Table preview', '표 미리보기')}</h3>
        <p id="ods-table-preview-size" className="text-sm">{t(
          `Showing ${result.tablePreview.rows.length} of ${result.tablePreview.totalRows} data rows and ${result.tablePreview.headers.length} of ${result.tablePreview.totalColumns} columns. Copy or download for the full result.`,
          `데이터 ${result.tablePreview.totalRows}행 중 처음 ${result.tablePreview.rows.length}행, ${result.tablePreview.totalColumns}열 중 처음 ${result.tablePreview.headers.length}열을 표시합니다. 복사·다운로드에는 전체 결과가 들어 있습니다.`,
        )}{result.tablePreview.clippedCells && t(' Some long cells are shortened here.', ' 긴 셀은 미리보기에서만 줄여 표시합니다.')}</p>
        <div role="region" aria-labelledby="ods-table-preview" aria-describedby="ods-table-preview-size" tabIndex={0}
          className="min-w-0 overflow-x-auto rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-2">
          <table className="w-full border-collapse text-left text-sm" data-ods-rendered-preview>
            <thead className="bg-[var(--color-sidebar)]"><tr>{result.tablePreview.headers.map((cell, column) =>
              <th key={column} scope="col" aria-label={cell ? undefined : t(`Column ${column + 1}`, `열 ${column + 1}`)}
                className="min-w-28 whitespace-pre-wrap border p-2 align-top [overflow-wrap:anywhere]">{cell}</th>)}</tr></thead>
            <tbody>{result.tablePreview.rows.map((row, index) =>
              <tr key={index}>{row.map((cell, column) =>
                <td key={column} className="min-w-28 whitespace-pre-wrap border p-2 align-top [overflow-wrap:anywhere]">{cell}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </div>}
      <details key={result.url}>
        <summary className="cursor-pointer py-2 font-semibold">{t('Show Markdown source', '마크다운 원문 보기')}</summary>
        <textarea id="ods-preview" aria-label={t('Markdown source', '마크다운 원문')} rows={9} readOnly value={result.markdown.slice(0, 12000)}
          className="block w-full min-w-0 rounded-lg border p-3 font-mono text-sm" />
        {result.markdown.length > 12000 && <p className="text-sm">{t('Copy or download for the full result.', '복사·다운로드에는 전체 결과가 들어 있습니다.')}</p>}
      </details>
      <div className="flex flex-wrap gap-3">
        {!previous && <CopyMarkdownResult key={result.url} markdown={result.markdown} locale={locale} />}
        <a href={result.url} download={result.filename} aria-describedby={previous ? 'ods-previous' : undefined}
          className="guide-button guide-button-secondary">{previous ? t('Download previous .md', '이전 .md 다운로드') : t('Download .md', '.md 다운로드')}</a>
      </div>
    </div>}
  </section>;
}
