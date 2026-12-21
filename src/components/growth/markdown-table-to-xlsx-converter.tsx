'use client';

import { useEffect, useRef, useState, type FormEvent, type ChangeEvent, type DragEvent } from 'react';
import { analytics } from '@/lib/analytics';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import { readBoundedMarkdownFile, type MarkdownLegacyEncoding } from '@/lib/text-import-encoding';
import { markdownTableXlsxDownloadName } from '@/lib/markdown-table-xlsx-download-name';
import type { ToolLocale } from '@/lib/locale-paths';
import type { MarkdownWorksheet, TableExportProblem } from '@/lib/markdown-table-to-xlsx';

import { MARKDOWN_TABLE_MAX_BYTES, markdownExceedsXlsxInputLimit } from '@/lib/markdown-xlsx-limits';
const SAMPLE = '| 항목 | 코드 | 기한 |\n| --- | --- | --- |\n| 초안 | 00123 | 12월 4일 |\n| 검수 | 00124 | 12월 7일 |';
const ERRORS: Record<TableExportProblem, string> = {
  empty: '마크다운 표를 붙여넣거나 파일을 열어 주세요.',
  table: '마크다운 표를 찾지 못했습니다. 제목 행과 하이픈으로 된 구분 행을 함께 넣어 주세요. 코드 블록 안의 표는 꺼내 주세요.',
  multiple: '표가 여러 개 있습니다. 변환할 표 하나만 남겨 주세요.',
  tableCount: '한 파일에는 표를 최대 12개까지 넣을 수 있습니다. 문서를 나누고 다시 시도해 주세요.',
  width: '각 표 행의 열 수를 제목과 맞춰 주세요. 빈 칸도 | 기호로 구분하고, 표 아래 문단 앞에는 빈 줄을 넣어 주세요.',
  limit: '입력은 UTF-8로 최대 256 KB, 각 표는 제목 포함 501행·50열, 파일 전체는 최대 50,000셀까지 지원합니다. 너무 긴 셀이나 복잡한 서식은 나누거나 단순화해 주세요.',
  inputSize: '엑셀로 변환할 입력은 UTF-8 기준 256 KB까지입니다. 표를 나눠 다시 시도하세요.',
  cellCount: '표를 합쳐 최대 50,000셀까지 변환할 수 있습니다. 표 몇 개를 다른 파일로 나눠 주세요.',
  rowCount: '표 하나는 제목 포함 최대 501행까지입니다. 표를 행 단위로 나눠 주세요.',
  characters: '엑셀에 저장할 수 없는 문자가 들어 있습니다. 원본의 제어 문자나 잘못된 문자를 제거해 주세요.',
};
const EN_SAMPLE = '| Item | Code | Due |\n| --- | --- | --- |\n| Draft | 00123 | 12/04 |\n| Review | 00124 | 12/07 |\n\n| Owner | Status |\n| --- | --- |\n| Alex | Ready |';
const EN_ERRORS: Record<TableExportProblem, string> = {
  empty: 'Paste a Markdown table or open a file.',
  table: 'No Markdown table found. Include the header and its hyphen separator row. Remove surrounding code fences.',
  multiple: 'Keep one table and try again.',
  tableCount: 'Use up to 12 tables per workbook. Split the document and try again.',
  width: 'Match each row to the header width. Use pipes for empty cells and leave a blank line before the next paragraph.',
  limit: 'Use up to 256 KiB of UTF-8, 501 rows and 50 columns per table, and 50,000 cells in total. Split large tables or simplify long or complex cells.',
  inputSize: 'Use up to 256 KiB of UTF-8. Split the Markdown and try again.',
  cellCount: 'Up to 50,000 cells can be converted in one workbook. Split the tables across files.',
  rowCount: 'Each table can have up to 501 rows including the header. Split the table by rows.',
  characters: 'Excel cannot store a character in this file. Remove control or invalid characters from the input.',
};
type Result = { url: string; sheets: MarkdownWorksheet[]; fromFence: boolean; paddedCells: number; source: string; sourceName?: string; example: boolean };
const short = (text: string) => text.length > 120 ? text.slice(0, 120) + '…' : text;

export function MarkdownTableToXlsxConverter({ locale = 'ko' }: { locale?: ToolLocale } = {}) {
  const english = locale === 'en';
  const t = (en: string, ko: string) => english ? en : ko;
  const sample = english ? EN_SAMPLE : SAMPLE;
  const errors = english ? EN_ERRORS : ERRORS;
  const inputKept = t(' Your current input was kept.', ' 기존 입력은 그대로 두었습니다.');
  const dimensions = (sheet: MarkdownWorksheet) => english
    ? sheet.rows.length + ' rows × ' + sheet.columns + ' columns'
    : sheet.rows.length + '행·' + sheet.columns + '열';
  const [source, setSource] = useState('');
  const [sourceName, setSourceName] = useState<string>();
  const [busy, setBusy] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState('');
  const [legacyFile, setLegacyFile] = useState<{ bytes: ArrayBuffer; name: string }>();
  const [unwrapped, setUnwrapped] = useState<string>();
  const [canPad, setCanPad] = useState<{ markdown: string; fromFence: boolean }>();
  const [result, setResult] = useState<Result>();
  const [sheetIndex, setSheetIndex] = useState(0);
  const [single, setSingle] = useState<{ index: number; url: string }>();
  const [packing, setPacking] = useState(false);
  const singleUrl = useRef<string | null>(null);
  const active = result?.sheets[sheetIndex];
  const previous = !!result && (busy || !!legacyFile || result.source !== source || result.sourceName !== sourceName);
  const generation = useRef(0);
  const url = useRef<string | null>(null);

  useEffect(() => () => {
    generation.current++;
    if (url.current) URL.revokeObjectURL(url.current);
    if (singleUrl.current) URL.revokeObjectURL(singleUrl.current);
  }, []);

  function clearSingle() {
    if (singleUrl.current) URL.revokeObjectURL(singleUrl.current);
    singleUrl.current = null;
    setSingle(undefined);
    setPacking(false);
  }

  function clearResult() {
    clearSingle();
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
    setResult(undefined);
    setSheetIndex(0);
  }

  function update(text: string, name?: string) {
    generation.current++;
    clearSingle();
    setBusy(false);
    setError('');
    setUnwrapped(undefined);
    setCanPad(undefined);
    setLegacyFile(undefined);
    setSource(text);
    setSourceName(name);
  }

  function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file && !busy && !packing) void openFile(file);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    setDragging(false);
    if (busy || packing) return;
    const selection = readLocalFileDrop(event.dataTransfer);
    if (selection.kind !== 'files' || selection.files.length !== 1) {
      setError(t('Drop one Markdown or text file, not a folder.', '폴더가 아닌 마크다운 또는 텍스트 파일 하나를 놓으세요.') + inputKept);
      return;
    }
    void openFile(selection.files[0]);
  }

  function fileProblem(problem: 'encoding' | 'empty' | 'limit') {
    if (problem === 'limit') return errors.inputSize + inputKept;
    if (problem === 'empty') return t('This file has no text.', '파일에 텍스트가 없습니다.') + inputKept;
    return t('Could not read this file. Try the other encoding or save a UTF-8 copy.',
      '파일을 읽지 못했습니다. 다른 인코딩을 고르거나 UTF-8 사본으로 저장해 다시 시도하세요.') + inputKept;
  }

  function openLegacy(encoding: MarkdownLegacyEncoding) {
    if (!legacyFile || busy || packing) return;
    const decoded = readBoundedMarkdownFile(legacyFile.bytes, MARKDOWN_TABLE_MAX_BYTES, encoding);
    if ('error' in decoded) { setError(fileProblem(decoded.error)); return; }
    update(decoded.text, legacyFile.name);
  }

  async function openFile(file: File) {
    setLegacyFile(undefined);
    if (!/\.(md|markdown|txt)$/i.test(file.name)) {
      setError(t('Choose an .md, .markdown, or .txt file.', '.md, .markdown, .txt 파일을 선택하세요.') + inputKept);
      return;
    }
    if (file.size > MARKDOWN_TABLE_MAX_BYTES) {
      setError(errors.inputSize + inputKept);
      return;
    }
    const id = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const bytes = await file.arrayBuffer();
      if (id !== generation.current) return;
      const decoded = readBoundedMarkdownFile(bytes, MARKDOWN_TABLE_MAX_BYTES);
      if ('error' in decoded) {
        if (decoded.canTryLegacy) setLegacyFile({ bytes, name: file.name });
        else setError(fileProblem(decoded.error));
        return;
      }
      update(decoded.text, file.name);
    } catch {
      if (id === generation.current) setError(fileProblem('encoding'));
    } finally {
      if (id === generation.current) setBusy(false);
    }
  }

  function convert(event: FormEvent) {
    event.preventDefault();
    void makeWorkbook(source);
  }

  async function makeWorkbook(markdown: string, fromFence = false, fillTrailingBlanks = false) {
    if (busy || packing || legacyFile) return;
    const id = ++generation.current;
    setError('');
    setUnwrapped(undefined);
    setCanPad(undefined);
    setBusy(true);
    let recovery: ((value: string) => string | undefined) | undefined;
    let canFill: ((value: string) => boolean) | undefined;
    try {
      const { markdownTablesToXlsx, recoverMarkdownTableFence, canFillMarkdownTableTrailingCells } = await import('@/lib/markdown-table-to-xlsx');
      if (id !== generation.current) return;
      recovery = recoverMarkdownTableFence;
      canFill = canFillMarkdownTableTrailingCells;
      const data = await markdownTablesToXlsx(markdown, locale, fillTrailingBlanks);
      if (id !== generation.current) return;
      const download = URL.createObjectURL(new Blob([data.bytes], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }));
      const old = url.current;
      url.current = download;
      if (old) URL.revokeObjectURL(old);
      clearSingle();
      setSheetIndex(0);
      setResult({ url: download, sheets: data.sheets, fromFence, paddedCells: data.paddedCells, source, sourceName, example: !sourceName && source === sample });
      if (source !== sample) analytics.markdownTableXlsxReady();
    } catch (problem) {
      if (id === generation.current) {
        const code = problem instanceof Error && problem.name === 'TableExportError' ? problem.message : '';
        const candidate = !fromFence && code === 'table' ? recovery?.(markdown) : undefined;
        if (candidate !== undefined) {
          setUnwrapped(candidate);
          return;
        }
        if (!fillTrailingBlanks && code === 'width' && canFill?.(markdown)) {
          setCanPad({ markdown, fromFence });
          return;
        }
        const index = problem && typeof problem === 'object' && 'tableIndex' in problem ? problem.tableIndex : undefined;
        const message = Object.hasOwn(errors, code) ? errors[code as TableExportProblem] : t('Could not create the Excel workbook. Your input was kept.', '엑셀 파일을 만들지 못했습니다. 입력은 그대로 두었습니다.');
        setError(typeof index === 'number' ? t('Table ', '표 ') + index + ': ' + message : message);
      }
    } finally {
      if (id === generation.current) setBusy(false);
    }
  }

  async function packSingle() {
    if (!result || !active || previous || packing || result.sheets.length < 2) return;
    const id = ++generation.current;
    setPacking(true);
    setError('');
    try {
      const { markdownPreviewSheetToXlsx } = await import('@/lib/markdown-table-to-xlsx');
      const bytes = await markdownPreviewSheetToXlsx(result.sheets, sheetIndex, locale);
      if (id !== generation.current) return;
      const next = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }));
      if (singleUrl.current) URL.revokeObjectURL(singleUrl.current);
      singleUrl.current = next;
      setSingle({ url: next, index: sheetIndex });
    } catch {
      if (id === generation.current) setError(t('Could not create this worksheet. Your full workbook is unchanged.',
        '이 시트의 파일을 만들지 못했습니다. 전체 엑셀 파일은 그대로입니다.'));
    } finally {
      if (id === generation.current) setPacking(false);
    }
  }

  return (
    <section className="guide-section grid min-w-0 gap-4" aria-labelledby="md-table-title">
      <h2 id="md-table-title">{t('Open a file or paste Markdown tables', '파일 열기 또는 마크다운 표 붙여넣기')}</h2>
      <form className="grid gap-4" onSubmit={convert}>
        <div data-dragging={dragging}
          className="grid min-w-0 gap-2 rounded-lg border border-dashed border-[var(--color-border)] p-3 data-[dragging=true]:border-[var(--color-accent)]"
          onDragOver={event => {
            if (!hasLocalFiles(event.dataTransfer)) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = busy || packing ? 'none' : 'copy';
            if (!busy && !packing) setDragging(true);
          }}
          onDragLeave={event => {
            if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
          }} onDrop={drop}>
          <label htmlFor="md-table-file" className="font-semibold">{t('Open a Markdown file', '마크다운 파일 열기')}</label>
          <input id="md-table-file" type="file" accept=".md,.markdown,.txt" onChange={choose} disabled={busy || packing}
            aria-describedby="md-table-file-encoding md-table-limits"
            className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
          <p id="md-table-file-encoding" className="text-sm">{t(
            'Choose or drop one .md, .markdown, or .txt file. Use UTF-8 or UTF-16 with a BOM. Both the file and its decoded UTF-8 text must fit within 256 KiB.',
            '.md, .markdown, .txt 파일 하나를 선택하거나 이곳에 놓으세요. UTF-8 또는 BOM이 있는 UTF-16을 지원하며 원본 파일과 읽은 텍스트(UTF-8 기준)는 각각 최대 256 KB입니다.',
          )}</p>
          {legacyFile && <div className="guide-note grid gap-2" role="group" aria-labelledby="md-table-legacy-title">
            <p id="md-table-legacy-title" className="break-all" role="status"><bdi>{legacyFile.name}</bdi>: {t(
              'Not valid UTF-8. Choose the encoding used to save the file. Your previous input and workbook are unchanged.',
              'UTF-8로 읽을 수 없습니다. 파일을 저장할 때 사용한 인코딩을 골라 주세요. 이전 입력과 엑셀 파일은 그대로입니다.',
            )}</p>
            <div className="flex flex-wrap gap-2">
              <button type="button" className="guide-button guide-button-secondary" data-md-table-legacy="euc-kr"
                onClick={() => openLegacy('euc-kr')}>{t('Open as Windows Korean (CP949)', 'Windows 한글(CP949)로 열기')}</button>
              <button type="button" className="guide-button guide-button-secondary" data-md-table-legacy="windows-1252"
                onClick={() => openLegacy('windows-1252')}>{t('Open as Western Windows (Windows-1252)', '서유럽 Windows(1252)로 열기')}</button>
              <button type="button" className="guide-button guide-button-secondary" data-md-table-legacy-cancel
                onClick={() => { setLegacyFile(undefined); setError(''); }}>{t('Cancel', '취소')}</button>
            </div>
          </div>}
        </div>
        <div>
          <label htmlFor="md-table-source" className="block font-semibold">{t('Markdown source', '마크다운 표 원문')}</label>
          <textarea id="md-table-source" rows={8} spellCheck={false} value={source}
            aria-describedby="md-table-limits"
            className="mt-2 block w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-base"
            onPaste={event => {
              const field = event.currentTarget;
              const text = event.clipboardData.getData('text/plain');
              if (text.length > MARKDOWN_TABLE_MAX_BYTES || markdownExceedsXlsxInputLimit(
                source.slice(0, field.selectionStart) + text.replace(/\r\n?/g, '\n') + source.slice(field.selectionEnd),
              )) {
                event.preventDefault();
                setError(errors.inputSize + inputKept);
              }
            }}
            onChange={event => {
              if (!markdownExceedsXlsxInputLimit(event.target.value)) update(event.target.value);
              else setError(errors.inputSize + inputKept);
            }} />
          {(!source || source === sample) && (!result || result.example) && <button type="button" className="guide-editor-link mt-2" onClick={() => update(sample)}>{t('Fill in an example', '예제 채우기')}</button>}
        </div>
        <p className="text-sm">{t(
          'Use <br> to start a new line within a cell. In inline code, it stays literal.',
          '셀 안에서 줄을 바꾸려면 <br>을 넣으세요. 인라인 코드 안에서는 문자 그대로 남습니다.',
        )}</p>
        <p id="md-table-limits" className="text-sm">{t('Up to 12 tables and 256 KiB · 501 rows including the header and 50 columns per table · 50,000 cells total · all cells are text', '최대 12개 표·256 KB · 표마다 제목 포함 501행·50열 · 통합 최대 50,000셀 · 모든 셀은 텍스트')}</p>
        <button type="submit" disabled={busy || packing || !!legacyFile} className="guide-button guide-button-primary justify-self-start disabled:opacity-50">{t('Create Excel workbook', '엑셀 파일 만들기')}</button>
      </form>
      <p role="status">{packing ? t('Creating the selected worksheet…', '선택한 시트 파일을 만드는 중입니다…') : busy ? t('Working…', '처리 중입니다.') : result && active && !previous ? (result.sheets.length > 1
        ? t(result.sheets.length + ' tables converted to ' + result.sheets.length + ' sheets.', '표 ' + result.sheets.length + '개를 시트 ' + result.sheets.length + '개로 변환했습니다.')
        : t(dimensions(active) + ' converted.', dimensions(active) + '을 변환했습니다.')) + t(' Ready to download.', ' 다운로드할 수 있습니다.') : ''}</p>
      {error && <p role="alert" className="guide-note">{error}</p>}
      {unwrapped !== undefined && <div className="guide-note grid gap-2">
        <p role="status">{t(
          'Your Markdown is wrapped in one code block. Convert the tables inside without changing the original text.',
          '마크다운 전체가 코드 블록 하나로 감싸져 있습니다. 원문은 그대로 두고 블록 안의 표를 변환할 수 있습니다.',
        )}</p>
        <button type="button" data-md-table-fence-export disabled={busy || packing || !!legacyFile}
          className="guide-button guide-button-secondary justify-self-start disabled:opacity-50"
          onClick={() => void makeWorkbook(unwrapped, true)}>{t('Convert tables inside the code block', '코드 블록 안의 표 변환')}</button>
      </div>}
      {canPad && <div className="guide-note grid gap-2">
        <p role="status">{t(
          'Some rows have fewer cells than the header. You can add empty cells at the end of those rows in Excel, without changing the Markdown.',
          '제목보다 칸이 적은 행이 있습니다. 마크다운 원문은 그대로 두고, 엑셀에서 해당 행의 오른쪽만 빈 셀로 채울 수 있습니다.',
        )}</p>
        <button type="button" data-md-table-pad-export disabled={busy || packing || !!legacyFile}
          className="guide-button guide-button-secondary justify-self-start disabled:opacity-50"
          onClick={() => void makeWorkbook(canPad.markdown, canPad.fromFence, true)}>{t('Fill trailing blanks and convert', '오른쪽 빈 셀을 채워 변환')}</button>
      </div>}
      {result && active && (
        <div className="grid min-w-0 gap-3">
          <h3 className="font-semibold">{t('Preview worksheet cells', '셀 내용 미리보기')}</h3>
          {previous && <p id="md-table-previous" className="guide-note">
            {t('This workbook is from the previous conversion, not the current input.', '아래 엑셀 파일은 현재 입력이 아니라 이전 변환 결과입니다.')}
          </p>}
          <p className="break-all text-sm">
            {result.sourceName ? <>{t('Converted file: ', '변환한 파일: ')}<bdi>{result.sourceName}</bdi></>
              : result.example ? t('Example result', '예제 결과') : t('Converted text input', '변환한 텍스트 입력')}
          </p>
          {result.fromFence && <p className="text-sm">{t('The workbook uses the tables inside the block. Your original Markdown was not changed.', '코드 블록 안의 표만 옮겼습니다. 마크다운 원문은 바뀌지 않았습니다.')}</p>}
          {result.paddedCells > 0 && <p className="text-sm" data-md-table-padded={result.paddedCells}>{t(
            `Added ${result.paddedCells} empty trailing cells in Excel only.`,
            `엑셀에만 행 끝의 빈 셀 ${result.paddedCells}개를 추가했습니다.`,
          )}</p>}
          {result.sheets.length > 1 && <div className="grid justify-items-start gap-2">
            <label htmlFor="md-table-sheet" className="font-semibold">{t('Worksheet to preview', '미리 볼 시트')}</label>
            <select id="md-table-sheet" value={sheetIndex} disabled={packing} onChange={event => setSheetIndex(Number(event.target.value))}
              className="max-w-full rounded-lg border border-[var(--color-border)] p-3 text-base">
              {result.sheets.map((sheet, i) => <option key={sheet.name} value={i}>{sheet.name} · {dimensions(sheet)}</option>)}
            </select>
          </div>}
          <p className="text-sm">{t('The preview shows up to 6 rows and 8 columns per sheet. The download includes every converted cell and its full text.', '시트마다 최대 6행·8열을 표시합니다. 긴 셀은 일부만 보여도 다운로드에는 전체 표가 포함됩니다.')}</p>
          <div className="overflow-x-auto" role="region" aria-label={t('Excel table preview', '엑셀 표 미리보기')} tabIndex={0}>
            <table className="w-max min-w-full border-collapse text-left text-sm">
              <thead><tr>{active.rows[0].slice(0, 8).map((cell, i) => <th scope="col" key={i} className="whitespace-pre-line border p-2">{short(cell)}</th>)}</tr></thead>
              <tbody>{active.rows.slice(1, 6).map((row, i) => <tr key={i}>{row.slice(0, 8).map((cell, j) => <td key={j} className="whitespace-pre-line border p-2">{short(cell)}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-2">
            <a href={result.url} download={markdownTableXlsxDownloadName(result.sourceName)} aria-describedby={previous ? 'md-table-previous' : undefined}
              className="guide-button guide-button-primary justify-self-start">
              {previous ? t('Download previous .xlsx', '이전 .xlsx 다운로드') : result.sheets.length > 1
                ? t('Download all sheets (.xlsx)', '전체 시트 다운로드 (.xlsx)') : t('Download .xlsx', '.xlsx 다운로드')}
            </a>
            {!previous && result.sheets.length > 1 && (single?.index === sheetIndex
              ? <a href={single.url} download={markdownTableXlsxDownloadName(result.sourceName, sheetIndex + 1)} data-md-table-single
                  className="guide-button guide-button-secondary">
                  {t(`Download only ${active.name} (.xlsx)`, `${active.name} 시트만 다운로드 (.xlsx)`)}
                </a>
              : <button type="button" disabled={packing} data-md-table-pack-single onClick={() => void packSingle()}
                  className="guide-button guide-button-secondary disabled:opacity-50">
                  {t(`Create .xlsx for ${active.name} only`, `${active.name} 시트만 .xlsx 만들기`)}
                </button>)}
            {previous && !busy && <button type="button" onClick={clearResult}
              className="guide-button guide-button-secondary">{t('Clear previous result', '이전 결과 지우기')}</button>}
          </div>
        </div>
      )}
    </section>
  );
}
