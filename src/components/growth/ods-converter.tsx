'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { CopyMarkdownResult } from './copy-markdown-result';
import type { OdsBook, OdsResult } from '@/lib/ods-to-markdown';
import { ODS_BUNDLE_MAX_SHEETS } from '@/lib/ods-sheet-bundle';
import type { prepareOdsSheetBundle } from '@/lib/ods-sheet-bundle';
import type { ToolLocale } from '@/lib/locale-paths';

type Result = OdsResult & { url: string; name: string; source: string; sheet: string };
type BundleOutcomes = Awaited<ReturnType<typeof prepareOdsSheetBundle>>['outcomes'];
type Bundle = { url: string; filename: string; source: string; outcomes: BundleOutcomes };
type Translate = (en: string, ko: string) => string;
function describe(error: unknown, t: Translate) {
  switch (error instanceof Error ? error.message : '') {
    case 'ODS_EMPTY': return t('No supported visible sheet or cell data was found. Choose another sheet or file.', '변환할 수 있는 표시된 시트나 셀 내용이 없습니다. 다른 시트나 파일을 선택해 주세요.');
    case 'ODS_RANGE': return t('Enter a range like B2:D10, up to 501 rows and 50 columns, within the selected sheet.', '선택한 시트 안의 B2:D10 같은 범위를 입력하세요. 최대 501행·50열입니다.');
    case 'ODS_HEADER': return t('This selection has one row. Turn off “Use first row as headers” to keep it as data.', '변환할 범위에 한 행만 있습니다. ‘첫 행을 제목으로 사용’을 끄면 데이터를 유지할 수 있습니다.');
    case 'ODS_TYPE': return t('Choose a non-empty Calc .ods file.', '비어 있지 않은 Calc .ods 파일을 선택해 주세요.');
    case 'ODS_WORKBOOK_LIMIT': return t('This workbook expands beyond the reading limit. Save only the sheets you need in a new .ods workbook and try again.',
      '압축을 푼 통합 문서가 읽기 한도를 넘었습니다. 필요한 시트만 새 .ods 파일에 저장한 뒤 다시 시도해 주세요.');
    case 'ODS_LIMIT': return t('This workbook or sheet exceeds the size or table limit. Save a smaller copy and try again.', '파일이나 시트가 변환 한도를 넘었습니다. 더 작은 복사본을 저장해 다시 시도해 주세요.');
    case 'ODS_COMPLEX': return t('This content uses a feature such as merged cells, linked sheets, or hidden or grouped rows or columns. Copy just the visible cells you need to a new sheet and try again.', '병합 셀, 연결 시트, 숨김 또는 그룹 행·열 등 지원하지 않는 기능이 포함되어 있습니다. 필요한 표시 셀만 새 시트로 옮겨 다시 시도해 주세요.');
    case 'ODS_ENCRYPTED': return t('This tool does not open password-protected ODS files.', '이 도구는 암호가 있는 ODS 파일을 열 수 없습니다.');
    default: return t('Could not read this ODS file. Check that it opens normally in Calc.', 'ODS 파일을 읽지 못했습니다. Calc에서 정상적으로 열리는지 확인해 주세요.');
  }
}

function explainSkipped(reason: string, t: Translate) {
  switch (reason) {
    case 'empty': return t('No supported cell data.', '지원되는 셀 내용이 없습니다.');
    case 'complex': return t('Unsupported sheet structure.', '지원하지 않는 시트 구조입니다.');
    case 'limit': return t('Sheet or ZIP text limit reached.', '시트 또는 ZIP 텍스트 한도를 초과했습니다.');
    default: return t('Could not read the sheet.', '시트를 읽을 수 없습니다.');
  }
}
const allowPaint = () => new Promise<void>(resolve => setTimeout(resolve, 0));

export function OdsConverter({ locale, stagedFile }: { locale: ToolLocale; stagedFile?: File }) {
  const t: Translate = (en, ko) => locale === 'en' ? en : ko;
  const { opening, locked, openInEditor, openError, clearOpenError, discardSavedResult } = useOpenConvertedMarkdown('ods', locale);
  const request = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);
  const zipUrl = useRef<string | null>(null);
  const [staged, setStaged] = useState(stagedFile);
  const [source, setSource] = useState<{ book: OdsBook; name: string }>();
  const [sheet, setSheet] = useState(0);
  const [range, setRange] = useState('');
  const [header, setHeader] = useState(true);
  const [reading, setReading] = useState(false);
  const [packing, setPacking] = useState(false);
  const [selected, setSelected] = useState<number[]>([]);
  const [bundle, setBundle] = useState<Bundle>();
  const [bundlePrevious, setBundlePrevious] = useState(false);
  const [failedBundle, setFailedBundle] = useState<{ source: string; outcomes: BundleOutcomes }>();
  const [previous, setPrevious] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result>();

  useEffect(() => () => {
    request.current?.abort();
    request.current = null;
    if (url.current) URL.revokeObjectURL(url.current);
    if (zipUrl.current) URL.revokeObjectURL(zipUrl.current);
  }, []);

  function cancel() {
    request.current?.abort();
    request.current = null;
    setReading(false);
    setPacking(false);
    setStatus(t('Canceled. Your earlier selection and result were kept.', '취소했습니다. 이전 선택과 결과는 그대로입니다.'));
  }

  async function readFile(input: File | ((signal: AbortSignal) => Promise<File>)) {
    if (request.current || locked.current) return;
    const controller = new AbortController();
    request.current = controller;
    setError('');
    clearOpenError();
    setPrevious(!!result);
    setReading(true);
    setStatus(t('Reading visible sheets…', '표시된 시트를 읽는 중입니다…'));
    try {
      const next = typeof input === 'function' ? await input(controller.signal) : input;
      const { openOdsFile } = await import('@/lib/ods-to-markdown');
      const book = await openOdsFile(next, controller.signal);
      if (request.current !== controller) return;
      setStaged(undefined);
      setSource({ book, name: next.name });
      setSheet(0);
      setRange('');
      setSelected([]);
      setFailedBundle(undefined);
      setBundlePrevious(!!bundle);
      setPrevious(!!result);
      setStatus(t('Choose a sheet and convert it.', '시트를 고르고 변환하세요.'));
    } catch (problem) {
      if (request.current !== controller) return;
      setError(problem instanceof Error && problem.message === 'ODS_SAMPLE'
        ? t('The sample could not be loaded. Try again or choose an .ods file.', '예제를 불러오지 못했습니다. 다시 시도하거나 .ods 파일을 선택하세요.')
        : describe(problem, t));
      setStatus('');
    } finally {
      if (request.current === controller) {
        request.current = null;
        setReading(false);
      }
    }
  }

  function trySample() {
    if (source || staged || stagedFile || request.current) return;
    void readFile(async signal => {
      const name = 'mdview-calc-sample.ods';
      const response = await fetch('/examples/' + name, { signal }).catch(error => {
        signal.throwIfAborted();
        throw new Error('ODS_SAMPLE', { cause: error });
      });
      if (!response.ok) throw new Error('ODS_SAMPLE');
      return new File([await response.arrayBuffer()], name, { type: 'application/vnd.oasis.opendocument.spreadsheet' });
    });
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    if (request.current || locked.current) return;
    const selection = readLocalFileDrop(event.dataTransfer);
    if (selection.kind !== 'files' || selection.files.length !== 1) {
      setStatus('');
      setError(t('Drop one .ods workbook, not multiple files or a folder.', '폴더나 여러 파일 대신 .ods 파일 한 개를 놓아 주세요.'));
      return;
    }
    void readFile(selection.files[0]);
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const next = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (next) void readFile(next);
  }

  function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!source || request.current || locked.current) return;
    setError('');
    setStatus('');
    clearOpenError();
    try {
      const output = source.book.convert(sheet, header, locale, undefined, range);
      const stem = source.name.replace(/\.ods$/i, '').replace(/[\p{C}<>:"/\\|?*]/gu, '_').replace(/^[. ]+|[. ]+$/g, '');
      const name = (Array.from(stem).slice(0, output.range ? 50 : 60).join('') || 'spreadsheet') + '-sheet-' + (sheet + 1)
        + (output.range ? '-' + output.range.replace(':', '-') : '') + '.md';
      const next = URL.createObjectURL(new Blob([output.markdown], { type: 'text/markdown;charset=utf-8' }));
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = next;
      discardSavedResult();
      setResult({ ...output, url: next, name, source: source.name, sheet: source.book.names[sheet] });
      setPrevious(false);
      setStatus(t('Markdown is ready to copy or download.', '마크다운을 복사하거나 다운로드할 수 있습니다.'));
    } catch (problem) {
      setPrevious(!!result);
      setError(!range.trim() && problem instanceof Error && problem.message === 'ODS_LIMIT'
        ? t('This sheet exceeds the conversion limit. Try a smaller range such as B2:D10, or save a smaller copy.',
          '시트가 변환 한도를 넘었습니다. B2:D10처럼 작은 범위를 지정하거나 더 작은 복사본을 저장해 주세요.')
        : describe(problem, t));
    }
  }

  async function packageSheets() {
    if (!source || request.current || locked.current || selected.length < 2) return;
    const controller = new AbortController();
    request.current = controller;
    setPacking(true);
    setError('');
    setFailedBundle(undefined);
    setStatus(t('Preparing the selected sheets…', '선택한 시트를 준비하는 중입니다…'));
    try {
      const { prepareOdsSheetBundle } = await import('@/lib/ods-sheet-bundle');
      const { entries, outcomes } = await prepareOdsSheetBundle(source.book, selected, header, locale, controller.signal, allowPaint);
      if (request.current !== controller) return;
      if (!entries.length) {
        setFailedBundle({ source: source.name, outcomes });
        setStatus('');
        setError(t('None of the selected sheets could be converted. The previous downloads are unchanged.',
          '선택한 시트를 변환하지 못했습니다. 이전 다운로드는 그대로입니다.'));
        return;
      }
      const { default: JSZip } = await import('jszip');
      const zip = new JSZip();
      for (const entry of entries) zip.file(entry.filename, entry.bytes);
      const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' });
      if (request.current !== controller) return;
      const next = URL.createObjectURL(blob);
      if (zipUrl.current) URL.revokeObjectURL(zipUrl.current);
      zipUrl.current = next;
      const stem = Array.from(source.name.replace(/\.ods$/i, '').normalize('NFC').replace(/[\p{C}<>:"/\\|?*]/gu, '_')
        .replace(/^[. ]+|[. ]+$/g, '')).slice(0, 55).join('').replace(/[. ]+$/g, '');
      setBundle({ url: next, filename: 'ods-' + (stem || 'spreadsheet') + '-markdown.zip', outcomes, source: source.name });
      setBundlePrevious(false);
      setStatus(t(`${entries.length} of ${outcomes.length} selected sheets are ready in the ZIP.`,
        `선택한 시트 ${outcomes.length}개 중 ${entries.length}개를 ZIP에 담았습니다.`));
    } catch {
      if (request.current !== controller) return;
      setStatus('');
      setError(t('Could not prepare the ZIP. The previous downloads are unchanged.',
        'ZIP을 만들지 못했습니다. 이전 다운로드는 그대로입니다.'));
    } finally {
      if (request.current === controller) {
        request.current = null;
        setPacking(false);
      }
    }
  }

  const busy = reading || packing || opening;
  const sheetOutcomes = (outcomes: BundleOutcomes) => <ul className="list-disc space-y-1 pl-5">
    {outcomes.map(item => <li key={item.index} className="break-all">
      <bdi>{item.label}</bdi>{': '}{'skipped' in item ? explainSkipped(item.skipped, t) : <>
        <bdi>{item.filename}</bdi>{item.oneRowAsData && t(' (only row kept as data)', ' (한 행을 데이터로 보존)')}
        {item.warnings && t(' (check values against the original)', ' (원본과 값 비교 필요)')}
      </>}
    </li>)}
  </ul>;
  return <section className="guide-section grid gap-4" aria-labelledby="ods-heading">
    <h2 id="ods-heading">{t('Choose a Calc spreadsheet', 'Calc 스프레드시트 선택')}</h2>
    {staged && <div className="guide-note grid gap-2">
      <p className="break-all"><bdi>{staged.name}</bdi></p>
      <button type="button" disabled={busy} onClick={() => void readFile(staged)} data-ods-read-staged
        className="guide-button guide-button-primary w-fit disabled:opacity-50">{t('Read selected file', '선택한 파일 읽기')}</button>
    </div>}
    <form onSubmit={convert} className="grid gap-3">
      <div data-ods-file-drop className="grid min-w-0 gap-2 rounded-lg border border-dashed border-[var(--color-border)] p-3"
        onDragOver={event => {
          if (!hasLocalFiles(event.dataTransfer)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = request.current ? 'none' : 'copy';
        }} onDrop={drop}>
        <label htmlFor="ods-file">{t('Drop or choose a Calc spreadsheet (.ods)', 'Calc 스프레드시트(.ods) 하나를 놓거나 선택하세요')}</label>
        <input id="ods-file" type="file" accept=".ods,application/vnd.oasis.opendocument.spreadsheet" aria-describedby="ods-limit"
          onChange={choose} disabled={busy} className="block w-full min-w-0 rounded-lg border p-3 text-base" />
        <p id="ods-limit" className="text-sm">{t('One .ods up to 8 MiB. Convert one sheet at a time, up to 501 rows and 50 columns, subject to the text size limit.',
          '최대 8 MiB인 .ods 파일 하나. 한 번에 한 시트를 변환하며 최대 501행·50열과 텍스트 크기 제한이 적용됩니다.')}</p>
      </div>
      {!source && !stagedFile && <button type="button" onClick={trySample} disabled={busy} data-ods-try-sample
        className="guide-button guide-button-secondary w-fit disabled:opacity-50">
        {t('Try a Calc sample', 'Calc 예제로 체험')}
      </button>}
      {source && <p className="break-all text-sm"><bdi>{source.name}</bdi></p>}
      {source && <label className="grid gap-2">{t('Visible sheet', '표시된 시트')}
        <select id="ods-sheet" className="min-h-11 rounded-lg border bg-[var(--color-bg)] px-3 text-base"
          value={sheet} disabled={busy} onChange={event => { setSheet(Number(event.currentTarget.value)); setRange(''); setPrevious(!!result); setStatus(''); setError(''); }}>
          {source.book.names.map((name, i) => <option key={i} value={i}>{name}</option>)}
        </select>
      </label>}
      {source && <label className="grid gap-2" htmlFor="ods-range">{t('Cell range (optional)', '셀 범위 (선택)')}
        <input id="ods-range" type="text" value={range} maxLength={40} placeholder="B2:D10" autoComplete="off" spellCheck={false}
          aria-describedby="ods-range-help" disabled={busy} className="min-h-11 rounded-lg border bg-[var(--color-bg)] px-3 text-base"
          onChange={event => { setRange(event.currentTarget.value); setPrevious(!!result); setStatus(''); setError(''); }} />
        <span id="ods-range-help" className="text-sm">{t('Leave blank to convert the sheet. This range is only for the single Markdown download, not the multi-sheet ZIP.',
          '비워 두면 시트를 변환합니다. 이 범위는 단일 마크다운 다운로드에만 적용되며 여러 시트 ZIP에는 적용되지 않습니다.')}</span>
      </label>}
      <label className="flex min-h-11 items-center gap-2">
        <input id="ods-header" type="checkbox" checked={header} disabled={busy}
          onChange={event => { setHeader(event.currentTarget.checked); setPrevious(!!result); setBundlePrevious(!!bundle); setFailedBundle(undefined); setStatus(''); setError(''); }} />
        {t('Use first row as headers', '첫 행을 제목으로 사용')}
      </label>
      <div className="flex flex-wrap gap-2">
        <button type="submit" className="guide-button guide-button-primary disabled:opacity-50" disabled={!source || busy}>
          {t('Convert sheet', '시트 변환')}
        </button>
        {reading && <button type="button" className="guide-button guide-button-secondary" onClick={cancel}>{t('Cancel reading', '읽기 취소')}</button>}
      </div>
    </form>
    {source && source.book.names.length > 1 && <details className="rounded-lg border p-3">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">{t('Export several sheets as a ZIP', '여러 시트를 ZIP으로 내보내기')}</summary>
      <fieldset className="grid gap-2" disabled={busy}>
        <legend className="text-sm">{t('Select 2–10 visible sheets. The ZIP contains one .md per converted sheet (up to 2 MiB total). If a sheet has just one row, the ZIP keeps it as data even when headers are enabled.',
          '표시된 시트 2~10개를 선택하세요. 변환된 시트마다 .md 파일 하나가 ZIP에 담깁니다(텍스트 총 2 MiB). 제목 옵션을 켜도 한 행짜리 시트는 데이터를 그대로 담습니다.')}</legend>
        {source.book.names.map((name, i) => <label key={i} className="flex min-h-11 items-center gap-2">
          <input type="checkbox" checked={selected.includes(i)} disabled={!selected.includes(i) && selected.length >= ODS_BUNDLE_MAX_SHEETS}
            onChange={() => {
              setSelected(list => list.includes(i) ? list.filter(n => n !== i) : [...list, i]);
              setBundlePrevious(!!bundle); setFailedBundle(undefined); setStatus(''); setError('');
            }} />
          <bdi className="break-all">{name}</bdi>
        </label>)}
      </fieldset>
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={selected.length < 2 || busy} onClick={packageSheets}
          className="guide-button guide-button-primary disabled:opacity-50">{t('Prepare Markdown ZIP', '마크다운 ZIP 만들기')}</button>
        {packing && <button type="button" onClick={cancel} className="guide-button guide-button-secondary">{t('Cancel ZIP', 'ZIP 만들기 취소')}</button>}
      </div>
    </details>}
    <p role="status">{status}</p>
    {error && <p role="alert" className="guide-note">{error}</p>}
    {failedBundle && <div className="guide-note">
      <strong><bdi>{failedBundle.source}</bdi></strong>
      {sheetOutcomes(failedBundle.outcomes)}
    </div>}
    {bundle && <div id="ods-bundle-result" className="grid min-w-0 gap-3 rounded-lg border p-3">
      <h3 className="font-semibold">{t('Markdown ZIP', '마크다운 ZIP')}{' / '}<bdi>{bundle.source}</bdi></h3>
      {bundle.outcomes.some(item => 'skipped' in item) && <p className="guide-note">
        {t('Some sheets were skipped. Only converted sheets are in the ZIP.', '일부 시트가 제외됐습니다. ZIP에는 변환된 시트만 들어 있습니다.')}
      </p>}
      {sheetOutcomes(bundle.outcomes)}
      <a href={bundle.url} download={bundle.filename} className="guide-button guide-button-secondary w-fit">
        {bundlePrevious ? t('Download previous ZIP', '이전 ZIP 다운로드') : t('Download ZIP', 'ZIP 다운로드')}
      </a>
    </div>}
    {result && <div className="grid min-w-0 gap-3">
      <p className="break-all font-semibold"><bdi>{result.source}</bdi> / <bdi>{result.sheet}</bdi>{result.range && <> / <bdi data-ods-export-range>{result.range}</bdi></>}</p>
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
        <button type="button" disabled={busy || previous} aria-describedby="ods-editor-storage"
          className="guide-button guide-button-secondary disabled:opacity-50"
          onClick={() => { if (!request.current && !locked.current && !previous) void openInEditor(result); }}>
          {opening ? t('Saving Markdown…', '마크다운 저장 중…') : t('Open in Korean editor', '편집기에서 열기')}
        </button>
        {!previous && <CopyMarkdownResult key={result.url} markdown={result.markdown} locale={locale} />}
        <a href={result.url} download={result.name} aria-describedby={previous ? 'ods-previous' : undefined}
          className="guide-button guide-button-secondary">{previous ? t('Download previous .md', '이전 .md 다운로드') : t('Download .md', '.md 다운로드')}</a>
      </div>
      <p id="ods-editor-storage" className="text-sm">{t('Opening saves only this Markdown result as a new document in this browser. The editor is in Korean.',
        '편집기에서 열 때만 이 마크다운 결과를 현재 브라우저에 새 문서로 저장합니다.')}</p>
      {!previous && openError && <p role="alert" className="guide-note">{openError}</p>}
    </div>}
  </section>;
}
