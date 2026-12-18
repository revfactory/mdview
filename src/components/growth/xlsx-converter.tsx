'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { xlsxMarkdownDownloadName } from '@/lib/xlsx-markdown-download-name';
import { xlsxConverterMessages } from '@/lib/xlsx-converter-messages';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import type { ToolLocale } from '@/lib/locale-paths';
import { analytics } from '@/lib/analytics';
import { XlsxConverterExample } from '@/components/growth/xlsx-converter-example';
import { CopyMarkdownResult } from '@/components/growth/copy-markdown-result';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { delimitedToMarkdown, DelimitedTableError, type DelimitedMarkdownResult } from '@/lib/delimited-to-markdown';
import Link from 'next/link';
import { markdownXlsxLimitReport, type MarkdownXlsxLimitReport } from '@/lib/markdown-xlsx-limits';
import type { XlsxWorkbook } from '@/lib/xlsx-to-markdown';
import { XLSX_ALL_SHEET_LIMIT, workbookToMarkdown, XlsxSheetConversionError } from '@/lib/xlsx-workbook-markdown';

type Scope = 'single' | 'selected' | 'all';
type Output = DelimitedMarkdownResult & { oneRowAsData?: boolean; preserveCellLineBreaks: boolean; url: string; downloadName: string; sourceName: string; missingFormulas: number; merged: boolean; omittedVisuals?: number; zeroPadded?: number; calendarDates?: number; name: string; title: string; range?: string; reverseLimits: MarkdownXlsxLimitReport; workbook?: { converted: number; empty: number; singleRow: number; scope: 'selected' | 'all' } };
type Copy = typeof xlsxConverterMessages.ko;
function errorText(err: unknown, copy: Copy): string {
  if (err instanceof XlsxSheetConversionError) {
    if (err.cause instanceof Error && err.cause.message === 'XLSX_ZERO_STYLE') return copy.zeroFormatError;
    if (err.cause instanceof Error && err.cause.message === 'XLSX_DATE_STYLE') return copy.dateFormatError;
    return copy.sheetError(err.position, errorText(err.cause, copy));
  }
  const message = err instanceof Error ? err.message : '';
  if (message === 'XLSX_RANGE') return copy.cellRangeError;
  if (message === 'XLSX_RANGE_EMPTY') return copy.cellRangeEmpty;
  if (message === 'XLSX_SELECTION') return copy.selectionError;
  if (message === 'XLSX_WORKBOOK_LIMIT') return copy.workbookLimit;
  if (message === 'XLSX_ZERO_STYLE') return copy.zeroFormatError;
  if (message === 'XLSX_DATE_STYLE') return copy.dateFormatError;
  if (message === 'XLSX_TYPE') return copy.typeError;
  if (message === 'XLSX_LIMIT' || err instanceof DelimitedTableError && err.code === 'size') return copy.sizeError;
  if (message === 'XLSX_HIDDEN_ALIAS') return copy.aliasError;
  if (message === 'XLSX_HIDDEN_RANGE') return copy.hiddenRangeError;
  if (message === 'XLSX_HIDDEN') return copy.hiddenError;
  if (message === 'XLSX_EMPTY') return copy.emptyError;
  if (err instanceof DelimitedTableError && err.code === 'columns') return copy.columnsError;
  if (err instanceof DelimitedTableError && err.code === 'records') return copy.sizeError;
  if (err instanceof DelimitedTableError && err.code === 'control') return copy.controlError;
  if (message === 'DOCX_BROWSER') return copy.browserError;
  return copy.fallbackError;
}

export function XlsxTableConverter({ locale = 'ko' }: { locale?: ToolLocale } = {}) {
  const copy = xlsxConverterMessages[locale];
  const english = locale === 'en';
  const { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked } = useOpenConvertedMarkdown('xlsx');
  const job = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [source, setSource] = useState<{ book: XlsxWorkbook; name: string }>();
  const workbook = source?.book;
  const [sheet, setSheet] = useState(0);
  const [scope, setScope] = useState<Scope>('single');
  const [selected, setSelected] = useState<readonly number[]>([]);
  const [cellRange, setCellRange] = useState('');
  const [header, setHeader] = useState(true);
  const [keepZeroPadding, setKeepZeroPadding] = useState(false);
  const [formatCalendarDates, setFormatCalendarDates] = useState(false);
  const [preserveCellLineBreaks, setPreserveCellLineBreaks] = useState(false);
  const [output, setOutput] = useState<Output>();
  const [busy, setBusy] = useState(false);
  const [stale, setStale] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');

  useEffect(() => () => {
    job.current?.abort();
    job.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
  }, []);

  function restart({ markStale = true } = {}) {
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    clearOpenError();
    setError('');
    setStatus('');
    if (markStale) setStale(true);
    setBusy(true);
    return controller;
  }

  function finish(controller: AbortController) {
    if (job.current === controller) {
      job.current = null;
      setBusy(false);
    }
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void openFile(file);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    setDragging(false);
    // Do not interrupt an in-flight conversion or an editor write with a drop.
    if (job.current || locked.current) return;
    const selection = readLocalFileDrop(event.dataTransfer);
    if (selection.kind !== 'files' || selection.files.length !== 1) {
      setError(copy.dropOne + (workbook ? ' ' + copy.keptWorkbook : ''));
      return;
    }
    void openFile(selection.files[0]);
  }

  async function openFile(file: File) {
    if (locked.current) return;
    if (!/\.xlsx$/i.test(file.name) || file.size === 0) {
      if (!job.current) {
        const message = /\.xlsx$/i.test(file.name) ? copy.emptyFile : copy.typeError;
        setError(message + (workbook ? ' ' + copy.keptWorkbook : ''));
      }
      return;
    }
    // A replacement only becomes active after the workbook opens. Keep the
    // previous file, sheet options and result if the new file fails or is cancelled.
    const controller = restart({ markStale: false });
    try {
      const { openXlsxFile } = await import('@/lib/xlsx-to-markdown');
      const book = await openXlsxFile(file, controller.signal);
      if (job.current !== controller) return;
      setSource({ book, name: file.name });
      setSheet(0);
      setCellRange('');
      setScope('single');
      setSelected([]);
      setKeepZeroPadding(false);
      setFormatCalendarDates(false);
      setPreserveCellLineBreaks(false);
      setStale(true);
      setStatus(copy.opened);
    } catch (err) {
      if (job.current === controller) setError(errorText(err, copy) + (workbook ? ' ' + copy.keptWorkbook : ''));
    } finally { finish(controller); }
  }

  async function convert() {
    if (!source || job.current || locked.current) return;
    const { book: workbook, name: sourceName } = source;
    if (scope === 'selected' && !selected.length) return;
    const controller = restart();
    try {
      let result: Omit<Output, 'url' | 'downloadName' | 'sourceName' | 'preserveCellLineBreaks'>;
      if (scope !== 'single') {
        const converted = await workbookToMarkdown(workbook, header, controller.signal, locale, keepZeroPadding,
          scope === 'selected' ? selected : undefined, preserveCellLineBreaks, formatCalendarDates);
        const name = scope === 'selected' ? copy.selectedTitle : copy.workbookTitle;
        result = { ...converted, name, title: name, workbook: { converted: converted.converted, empty: converted.empty, singleRow: converted.singleRow, scope } };
      } else {
        const data = await workbook.load(sheet, controller.signal, keepZeroPadding, cellRange, formatCalendarDates);
        if (job.current !== controller) return;
        const name = workbook.sheets[sheet].name;
        const title = name.replace(/[\u0000-\u001f\u007f/\\]/g, '').trim().slice(0, 120) || copy.tableTitle;
        const oneRowAsData = header && data.rows === 1;
        const parsed = delimitedToMarkdown(data.csv, 'csv', header && !oneRowAsData, { allowSingleColumn: true, headerLanguage: locale, preserveCellLineBreaks });
        const bytes = new TextEncoder().encode(parsed.markdown).byteLength;
        const reverseLimits = markdownXlsxLimitReport(bytes, [{ bytes, rows: data.rows + Number(parsed.syntheticHeaders), columns: data.columns }]);
        result = { ...data, ...parsed, oneRowAsData, omittedVisuals: Number(!!data.omittedVisuals), reverseLimits, name, title };
      }
      if (job.current !== controller) return;
      const downloadName = xlsxMarkdownDownloadName(sourceName, result.workbook
        ? { workbook: result.workbook.scope, converted: result.workbook.converted }
        : { sheet: result.name, range: result.range });
      const next = URL.createObjectURL(new Blob([result.markdown], { type: 'text/markdown;charset=utf-8' }));
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = next;
      discardSavedResult();
      setOutput({ ...result, sourceName, downloadName, url: next, preserveCellLineBreaks });
      setStale(false);
      setStatus(scope === 'single' ? copy.ready : copy.readyWorkbook);
      analytics.xlsxMarkdownReady();
    } catch (err) {
      if (job.current === controller) setError(errorText(err, copy));
    } finally { finish(controller); }
  }

  // The rich editor's HTML-to-Markdown save path can flatten cell breaks.
  // The exported Markdown is lossless for these breaks; avoid offering a
  // lossy editable copy as if it were equivalent.
  const hasPreservedBreaks = !!output?.preserveCellLineBreaks && output.markdown.includes('<br>');
  return (
    <section className="guide-section grid gap-4" aria-labelledby="xlsx-converter">
      <h2 id="xlsx-converter">{copy.heading}</h2>
      <div data-xlsx-drop aria-busy={busy || opening}
        className={`rounded-lg border p-3 ${dragging ? 'border-[var(--color-accent)] bg-[var(--color-accent-light)]' : 'border-[var(--color-border)]'}`}
        onDragOver={event => {
          if (!hasLocalFiles(event.dataTransfer)) return;
          event.preventDefault();
          const blocked = !!job.current || locked.current;
          event.dataTransfer.dropEffect = blocked ? 'none' : 'copy';
          setDragging(!blocked);
        }}
        onDragLeave={event => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
        }}
        onDrop={drop}>
        <label htmlFor="xlsx-file" className="block font-semibold">{copy.file}</label>
        <input id="xlsx-file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="mt-2 block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base"
          aria-describedby="xlsx-limits xlsx-drop-help" onChange={choose} disabled={opening} />
        <p id="xlsx-limits" className="mt-2 text-sm">{copy.limits}</p>
        <p id="xlsx-drop-help" className="mt-2 text-sm">{copy.dropHelp}</p>
        {source && <p className="mt-2 break-all text-sm" data-xlsx-source>{copy.activeWorkbook(source.name)}</p>}
      </div>
      <XlsxConverterExample locale={locale} />
      {workbook && <form className="grid justify-items-start gap-3" onSubmit={event => { event.preventDefault(); void convert(); }}>
        {workbook.sheets.length > 1 && <>
          <label htmlFor="xlsx-scope" className="font-semibold">{copy.scope}</label>
          <select id="xlsx-scope" value={scope} disabled={busy || opening} aria-describedby="xlsx-all-limits"
            className="w-full max-w-md rounded-lg border border-[var(--color-border)] p-2 text-base"
            onChange={event => {
              if (locked.current) return;
              const value = event.target.value;
              if (value !== 'single' && value !== 'selected' && (value !== 'all' || workbook.sheets.length > XLSX_ALL_SHEET_LIMIT)) return;
              clearOpenError(); setScope(value); setStale(true); setError(''); setStatus('');
            }}>
            <option value="single">{copy.one}</option>
            <option value="selected">{copy.selected}</option>
            <option value="all" disabled={workbook.sheets.length > XLSX_ALL_SHEET_LIMIT}>{copy.all}</option>
          </select>
          <p id="xlsx-all-limits" className="text-sm">{copy.allLimits}</p>
        </>}
        {scope === 'selected' && <fieldset className="grid min-w-0 w-full max-w-md gap-1 rounded-lg border border-[var(--color-border)] p-3"
          disabled={busy || opening} aria-describedby="xlsx-selection-count">
          <legend className="font-semibold">{copy.sheetSelection}</legend>
          <p id="xlsx-selection-count" role="status" className="text-sm">{copy.selectionCount(selected.length)}</p>
          {workbook.sheets.map(({ name }, index) => {
            const checked = selected.includes(index);
            return <label className="flex min-h-11 items-center gap-2" key={index}>
              <input type="checkbox" value={index} checked={checked} disabled={!checked && selected.length >= XLSX_ALL_SHEET_LIMIT}
                onChange={event => {
                  if (locked.current || job.current) return;
                  const include = event.target.checked;
                  setSelected(current => include
                    ? current.length < XLSX_ALL_SHEET_LIMIT && !current.includes(index) ? [...current, index] : current
                    : current.filter(item => item !== index));
                  clearOpenError(); setStale(true); setError(''); setStatus('');
                }} />
              <bdi className="min-w-0 break-all">{name}</bdi>
            </label>;
          })}
        </fieldset>}
        {scope === 'single' && <>
        <label htmlFor="xlsx-sheet" className="font-semibold">{copy.sheet}</label>
        <select id="xlsx-sheet" value={sheet} disabled={busy || opening}
          className="max-w-full rounded-lg border border-[var(--color-border)] p-2 text-base"
          onChange={event => { if (locked.current) return; clearOpenError(); setSheet(Number(event.target.value)); setCellRange(''); setStale(true); setError(''); setStatus(''); }}>
          {workbook.sheets.map(({ name }, i) => <option key={i} value={i}>{name}</option>)}
        </select>
        <label htmlFor="xlsx-cell-range" className="font-semibold">{copy.cellRange}</label>
        <input id="xlsx-cell-range" type="text" className="w-full max-w-md rounded-lg border p-2 text-base"
          value={cellRange} maxLength={40} placeholder="B2:D20" autoComplete="off" spellCheck={false}
          disabled={busy || opening} aria-describedby="xlsx-cell-range-help"
          onChange={event => {
            if (locked.current) return;
            clearOpenError(); setCellRange(event.currentTarget.value); setStale(true); setError(''); setStatus('');
          }} />
        <p id="xlsx-cell-range-help" className="text-sm">{copy.cellRangeHelp}</p>
        </>}
        <label className="flex items-center gap-2 py-2">
          <input type="checkbox" checked={header} disabled={busy || opening}
            onChange={event => { if (locked.current) return; clearOpenError(); setHeader(event.target.checked); setStale(true); setError(''); setStatus(''); }} />{copy.header}
        </label>
        <label className="flex items-center gap-2 py-2">
          <input id="xlsx-keep-zeros" type="checkbox" checked={keepZeroPadding} disabled={busy || opening}
            aria-describedby="xlsx-keep-zeros-help"
            onChange={event => { if (locked.current) return; clearOpenError(); setKeepZeroPadding(event.target.checked); setStale(true); setError(''); setStatus(''); }} />{copy.keepZeros}
        </label>
        <p id="xlsx-keep-zeros-help" className="text-sm">{copy.zerosHelp}</p>
        <label className="flex items-center gap-2 py-2">
          <input id="xlsx-calendar-dates" type="checkbox" checked={formatCalendarDates} disabled={busy || opening}
            aria-describedby="xlsx-calendar-dates-help"
            onChange={event => { if (locked.current) return; clearOpenError(); setFormatCalendarDates(event.target.checked); setStale(true); setError(''); setStatus(''); }} />{copy.keepDates}
        </label>
        <p id="xlsx-calendar-dates-help" className="text-sm">{copy.datesHelp}</p>
        <label className="flex items-center gap-2 py-2">
          <input id="xlsx-cell-line-breaks" type="checkbox" checked={preserveCellLineBreaks} disabled={busy || opening}
            aria-describedby="xlsx-cell-line-breaks-help"
            onChange={event => { if (locked.current) return; clearOpenError(); setPreserveCellLineBreaks(event.target.checked); setStale(true); setError(''); setStatus(''); }} />{copy.keepLines}
        </label>
        <p id="xlsx-cell-line-breaks-help" className="text-sm">{copy.keepLinesHelp}</p>
        <button type="submit" disabled={busy || opening || (scope === 'selected' && !selected.length)}
          className="guide-button guide-button-primary disabled:opacity-50">{scope === 'all' ? copy.runAll : scope === 'selected' ? copy.runSelected : copy.run}</button>
      </form>}
      {busy && <button type="button" className="guide-button guide-button-secondary justify-self-start"
        onClick={() => {
          job.current?.abort();
          job.current = null;
          setBusy(false);
          setStatus(copy.cancelled);
        }}>{copy.cancel}</button>}
      <p role="status">{busy ? copy.loading : status}</p>
      {error && <p role="alert" className="guide-note">{error}</p>}
      {output && <div className="grid min-w-0 gap-3">
        {stale && <p id="xlsx-previous-result" className="guide-note">{copy.previous}</p>}
        <p className="break-all text-sm" data-xlsx-result-source>{copy.resultWorkbook} <bdi>{output.sourceName}</bdi></p>
        {output.workbook
          ? <p className="break-all font-semibold">{copy.converted(output.workbook.converted)}{output.workbook.empty > 0 && copy.empty(output.workbook.empty)}{output.workbook.singleRow > 0 && copy.single(output.workbook.singleRow)}</p>
          : <p className="break-all font-semibold">{copy.sheetName(output.name)}<span data-xlsx-range>{output.range}</span></p>}
        {output.oneRowAsData && <p className="guide-note" data-xlsx-single-row>{copy.oneRowAsData}</p>}
        {!!(output.missingFormulas || output.merged || output.normalizedWhitespaceCells || output.omittedVisuals) && <p className="guide-note">
          {output.missingFormulas > 0 && copy.missingFormula(output.missingFormulas)}
          {output.merged && copy.merged}
          {output.normalizedWhitespaceCells > 0 && (output.preserveCellLineBreaks ? copy.tabsNormalized : copy.whitespace)}
          {!!output.omittedVisuals && copy.visuals}
        </p>}
        {output.calendarDates !== undefined && <p className="text-sm" data-xlsx-date-count>{copy.dateResult(output.calendarDates)}</p>}
        {output.zeroPadded !== undefined && <p className="text-sm" data-xlsx-zero-count>{copy.zeroResult(output.zeroPadded)}</p>}
        {english ? <p className="text-sm">Other Excel display formats may look different. For other date formats, times, percentages, or complex number formats as shown in Excel, <Link href="/en/tools/csv-to-markdown" className="guide-editor-link">copy and paste the cells</Link> and check the result.</p> :
        <p className="text-sm">다른 날짜 서식이나 시간·백분율·복잡한 숫자 서식은 엑셀 화면과 다르게 보일 수 있습니다. 화면에 보이는 값이 중요하면 <Link href="/tools/csv-to-markdown" className="guide-editor-link">셀을 복사해 붙여넣은 뒤</Link> 미리보기에서 확인하세요.</p>}
        {!stale && <CopyMarkdownResult key={output.url} locale={locale} markdown={output.markdown} disabled={opening || busy}
          onCopied={() => analytics.officeMarkdownCopied('xlsx')} />}
        <div>
          <label htmlFor="xlsx-result" className="block font-semibold">{copy.preview}</label>
          <textarea id="xlsx-result" rows={8} readOnly value={output.markdown.slice(0, 12000)}
            className="mt-2 block w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-sm" />
          {output.markdown.length > 12000 && <p className="text-sm">{copy.truncation}</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={output.url} download={output.downloadName} className={stale ? "guide-button guide-button-secondary" : "guide-button guide-button-primary"}
            aria-describedby={stale ? "xlsx-previous-result" : undefined}>{stale ? copy.previousDownload(output.range) : copy.download}</a>
          {!english && !hasPreservedBreaks && <button type="button" disabled={busy || stale || opening}
            onClick={() => { if (!job.current && !stale) void openInEditor(output); }}
            className="guide-button guide-button-secondary disabled:opacity-50" aria-describedby="xlsx-edit-storage">
            {opening ? '문서를 저장하는 중…' : '편집기에서 열기'}
          </button>}
        </div>
        {!english && (output.reverseLimits.bytes || output.reverseLimits.cells || output.reverseLimits.rows) && <p className="guide-note" data-xlsx-reverse-limit>
          .md 파일은 전체를 받을 수 있습니다. 다만 <Link href="/tools/markdown-table-to-xlsx" className="guide-editor-link">다시 엑셀로 변환</Link>할 때는{' '}
          {[output.reverseLimits.bytes && '256 KB', output.reverseLimits.cells && '전체 50,000셀', output.reverseLimits.rows && '표당 501행'].filter(Boolean).join(', ')} 제한을 넘습니다.{' '}
          {output.workbook && output.reverseLimits.sheetsOverLimit === 0
            ? '필요한 시트를 하나씩 골라 .md로 받으세요.'
            : '제한을 넘는 표는 행 또는 열을 나눠 변환하세요.'}
        </p>}
        {!english && hasPreservedBreaks && <p className="guide-note" data-xlsx-breaks-editor>{copy.keepLinesEditor}</p>}
        {!english && !hasPreservedBreaks && <p id="xlsx-edit-storage" className="text-sm">편집기에서 열 때만 현재 브라우저의 새 문서로 저장합니다.</p>}
        {!english && openError && <p role="alert" className="guide-note">{openError}</p>}
      </div>}
    </section>
  );
}
