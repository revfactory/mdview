'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { copiedSpreadsheet, insertClipboardPlainText, type CopiedSpreadsheet } from '@/lib/clipboard-spreadsheet';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import { analytics } from '@/lib/analytics';
import { DelimitedTableExample } from './delimited-table-example';
import { CopyMarkdownResult } from '@/components/growth/copy-markdown-result';
import { decodeImportedText, decodeLegacyDelimitedText, type DelimitedLegacyEncoding } from '@/lib/text-import-encoding';
import { DelimitedTableError, delimitedToMarkdown, detectPastedDelimiter, TABLE_MAX_BYTES, type DelimitedMarkdownResult, type TableDelimiter, type TableInputFormat } from '@/lib/delimited-to-markdown';

import { delimitedMarkdownFilename, delimitedTableFileInput } from '@/lib/delimited-table-file';

const englishDelimiterLabels: Record<TableDelimiter, string> = { tsv: 'Tabs', csv: 'Commas', semicolon: 'Semicolons', pipe: 'Vertical bars' };
const delimiterLabels: Record<TableDelimiter, string> = { tsv: '탭', csv: '쉼표(,)', semicolon: '세미콜론(;)', pipe: '세로줄(|)' };
const legacyLabels: Record<DelimitedLegacyEncoding, string> = { 'euc-kr': 'CP949', shift_jis: 'Shift_JIS / Windows-31J', 'windows-1252': 'Windows-1252' };
type FormatSelection = TableInputFormat | 'auto' | 'csv-single';
type LegacyFile = { bytes: ArrayBuffer; name: string; previewEncoding?: DelimitedLegacyEncoding };
type Result = DelimitedMarkdownResult & { url: string; name: string; title: string; keptCellLineBreaks: boolean };

function errorMessage(error: unknown, english: boolean) {
  if (english) {
    if (!(error instanceof DelimitedTableError)) return 'Could not read the table. Your input was kept.';
    switch (error.code) {
      case 'empty': return 'Paste a table or choose a CSV, TSV, or TXT file.';
      case 'size': return 'The table is too large. Split it into parts under 256 KB.';
      case 'columns': return 'Choose the source delimiter for 2–50 columns. For a one-column CSV, choose “CSV (allow one column)”. For plain text, choose “One value per line”.';
      case 'records': return 'Include at least one data row and no more than 501 rows including the header.';
      case 'shape': return `Record ${error.record} has a different number of columns from the first row (${error.expectedColumns}). Include empty cells so the column counts match.`;
      case 'quote': return `Check the quotes and delimiter in record ${error.record}.`;
      case 'control': return 'The table contains control characters. Save it as plain text and try again.';
    }
  }
  if (!(error instanceof DelimitedTableError)) return '표를 읽지 못했습니다. 입력은 그대로 두었습니다.';
  switch (error.code) {
    case 'empty': return '표를 붙여넣거나 CSV·TSV·TXT 파일을 선택하세요.';
    case 'size': return '표가 너무 큽니다. 256 KB보다 작게 나누어 변환해 주세요.';
    case 'columns': return '2~50열이면 원본 구분 기호를 확인하세요. 한 열짜리 CSV는 ‘CSV (1열 허용)’, 일반 텍스트 목록은 ‘줄마다 값 하나’를 선택하세요.';
    case 'records': return '표는 데이터 행이 최소 하나 있어야 하며, 제목을 포함해 최대 501행까지 변환할 수 있습니다.';
    case 'shape': return `${error.record}번째 레코드의 열 수가 첫 행(${error.expectedColumns}개)과 다릅니다. 빈 칸까지 같은 열 수를 유지해 주세요.`;
    case 'quote': return `${error.record}번째 레코드의 큰따옴표 짝이나 구분 기호를 확인하세요.`;
    case 'control': return '일반 텍스트가 아닌 제어 문자가 들어 있습니다. 표 파일을 다시 저장해 주세요.';
  }
}

export function TableConverter({ locale = 'ko' }: { locale?: 'ko' | 'en' }) {
  const english = locale === 'en';
  const { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked } = useOpenConvertedMarkdown('table', locale);
  const [input, setInput] = useState('');
  const [copied, setCopied] = useState<CopiedSpreadsheet>();
  const [sourceName, setSourceName] = useState('');
  const [formatSelection, setFormatSelection] = useState<{ value: FormatSelection; fromFile?: boolean; pipeColumns?: number; copiedSingleColumn?: boolean }>({ value: 'auto' });
  const format = formatSelection.value;
  const [header, setHeader] = useState(true);
  const [keepCellLineBreaks, setKeepCellLineBreaks] = useState(false);
  const [reading, setReading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [legacyFile, setLegacyFile] = useState<LegacyFile>();
  const awaitingEncoding = !!legacyFile && !legacyFile.previewEncoding;
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<Result>();
  const [stale, setStale] = useState(false);
  const activeUrl = useRef<string | null>(null);
  const generation = useRef(0);

  useEffect(() => () => {
    generation.current++;
    if (activeUrl.current) URL.revokeObjectURL(activeUrl.current);
  }, []);

  function restart(keepLegacyFile = false) {
    generation.current++;
    clearOpenError();
    setCopied(undefined);
    setReading(false);
    if (!keepLegacyFile) setLegacyFile(undefined);
    setError('');
    setStatus('');
    setStale(true);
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
    if (reading || locked.current) return;
    const selection = readLocalFileDrop(event.dataTransfer);
    if (selection.kind !== 'files' || selection.files.length !== 1) {
      setError(english ? 'Drop one CSV, TSV, or TXT file, not a folder. Your previous input was kept.'
        : '폴더가 아닌 CSV·TSV·TXT 파일 하나를 놓으세요. 기존 입력은 그대로 두었습니다.');
      return;
    }
    void openFile(selection.files[0]);
  }

  async function openFile(file: File) {
    if (reading || locked.current) return;
    if (!/\.(csv|tsv|txt)$/i.test(file.name)) {
      setError(english ? 'Choose a CSV, TSV, or TXT file. For .xlsx files, use Excel to Markdown.' : 'CSV·TSV·TXT 파일을 선택하세요. .xlsx 파일은 엑셀 파일 변환 도구에서 여세요.');
      return;
    }
    if (!file.size || file.size > TABLE_MAX_BYTES) {
      setError(english ? 'Choose a non-empty CSV, TSV, or TXT file of up to 256 KB. Your previous input was kept.'
        : '비어 있지 않은 256 KB 이하의 CSV·TSV·TXT 파일을 선택하세요. 기존 입력은 그대로 두었습니다.');
      return;
    }
    const id = ++generation.current;
    setCopied(undefined);
    setError('');
    setStatus('');
    setReading(true);
    try {
      const bytes = await file.arrayBuffer();
      if (generation.current !== id) return;
      const decoded = decodeImportedText(bytes);
      if (decoded.kind === 'needs-encoding') {
        setLegacyFile({ bytes, name: file.name });
        setError(english ? 'Could not read as UTF-8. Choose the encoding used when saving the file, re-export it as UTF-8, or paste the cells from your spreadsheet.' : 'UTF-8로 읽을 수 없습니다. 파일을 저장한 인코딩을 선택하거나 UTF-8로 다시 저장해 주세요. 스프레드시트에서 셀을 복사해 붙여넣어도 됩니다.');
      } else if (decoded.kind === 'decoded') {
        if (applyFileText(decoded.text, file.name)) setLegacyFile(undefined);
      } else {
        setError(english ? 'File encoding is invalid or unsupported. Your previous input was kept.' : '파일의 인코딩이 손상되었거나 지원되지 않습니다. 기존 입력은 그대로 두었습니다.');
      }
    } catch {
      if (generation.current === id) setError(english ? 'Could not open the file. Your previous input was kept.' : '파일을 읽지 못했습니다. 기존 입력은 그대로 두었습니다.');
    } finally {
      if (generation.current === id) setReading(false);
    }
  }

  function applyFileText(value: string, name: string) {
    if (!value.trim()) {
      setError(english ? 'The file has no table text. Your previous input was kept.'
        : '파일에 표 텍스트가 없습니다. 기존 입력은 그대로 두었습니다.');
      return false;
    }
    if (new TextEncoder().encode(value).byteLength > TABLE_MAX_BYTES) {
      setError(english ? 'The decoded text exceeds 256 KB. Your previous input was kept.' : '파일을 텍스트로 읽은 결과가 256 KB를 초과합니다. 기존 입력은 그대로 두었습니다.');
      return false;
    }
    const { text, delimiter, preamble, pipeColumns } = delimitedTableFileInput(name, value);
    restart(true);
    setInput(text);
    setSourceName(name);
    setFormatSelection({ value: delimiter, fromFile: true, pipeColumns });
    if (preamble) {
      setStatus(english
        ? 'Used the first-line sep= setting. That line is not part of the table. Check the preview before converting.'
        : '첫 줄의 sep= 설정으로 구분 기호를 선택했습니다. 설정 줄은 표에 포함하지 않습니다. 변환 전에 내용을 확인하세요.');
    } else if (delimiter === 'auto') {
      setStatus(english
        ? 'TXT file loaded. Convert to detect tabs, commas, or semicolons, or choose the delimiter yourself.'
        : 'TXT를 불러왔습니다. 변환할 때 탭·쉼표·세미콜론을 감지하거나, 구분 기호를 직접 고를 수 있습니다.');
    } else if (delimiter === 'semicolon') {
      setStatus(english
        ? 'Semicolon-separated CSV detected. Check the delimiter and header options before converting.'
        : '세미콜론(;)으로 구분된 CSV로 읽었습니다. 구분 기호와 첫 행 설정을 확인하고 표를 변환하세요.');
    } else {
      setStatus(english
        ? 'File loaded. Check the delimiter and header options before converting.'
        : '파일을 불러왔습니다. 구분 기호와 첫 행 설정을 확인하고 표를 변환하세요.');
    }
    return true;
  }

  function retryEncoding(encoding: DelimitedLegacyEncoding) {
    if (!legacyFile || reading || locked.current) return;
    const { bytes, name } = legacyFile;
    const decoded = decodeLegacyDelimitedText(bytes, encoding);
    if (decoded.kind === 'decoded' && applyFileText(decoded.text, name)) {
      setLegacyFile({ bytes, name, previewEncoding: encoding });
      return;
    }
    if (decoded.kind !== 'decoded') {
      setError(english
        ? 'Could not read as ' + legacyLabels[encoding] + '. Your previous input was kept.'
        : legacyLabels[encoding] + '로 읽을 수 없습니다. 기존 입력은 그대로 두었습니다.');
    }
  }

  function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reading || awaitingEncoding || locked.current) return;
    generation.current++;
    clearOpenError();
    setError('');
    setStatus('');
    try {
      const allowSingleColumn = format === 'csv-single' || (format === 'tsv' && formatSelection.copiedSingleColumn);
      // The only record is data even when the header preference is on.
      const delimiter = format === 'auto' ? detectPastedDelimiter(input, false) : format === 'csv-single' ? 'csv' : format;
      if (delimiter === 'ambiguous' || delimiter === 'unknown') {
        setStale(true);
        setError(!input.trim() ? errorMessage(new DelimitedTableError('empty'), english) : delimiter === 'ambiguous'
          ? english ? 'More than one delimiter fits. Select the delimiter used in the source and retry.' : '여러 구분 기호로 해석할 수 있습니다. 원본의 실제 구분 기호를 선택하고 다시 변환하세요.'
          : english ? 'Could not detect the delimiter. Choose one that matches the source, or choose One value per line for a plain-text list.' : '구분 기호를 확인하지 못했습니다. 원본에 맞는 기호를 고르거나 일반 텍스트 목록이면 ‘줄마다 값 하나’를 선택하세요.');
        return;
      }
      const preserveCellLineBreaks = delimiter !== 'lines' && keepCellLineBreaks;
      const data = delimitedToMarkdown(input, delimiter, header, { allowSingleColumn, headerLanguage: locale, preserveCellLineBreaks, keepOnlyRowAsData: true });
      const keptCellLineBreaks = preserveCellLineBreaks && data.markdown.includes('<br>');
      const url = URL.createObjectURL(new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' }));
      if (activeUrl.current) URL.revokeObjectURL(activeUrl.current);
      activeUrl.current = url;
      discardSavedResult();
      setResult({ ...data, url, name: delimitedMarkdownFilename(sourceName), title: english ? 'Markdown table' : '마크다운 표', keptCellLineBreaks });
      setStale(false);
      setStatus(format === 'auto' && delimiter !== 'lines'
        ? english ? englishDelimiterLabels[delimiter] + ' detected. Markdown is ready.' : delimiterLabels[delimiter] + ' 구분 기호로 변환했습니다.'
        : english ? 'Markdown table is ready.' : '마크다운 표가 준비되었습니다.');
      analytics.tableMarkdownReady();
    } catch (err) {
      setStale(true);
      setError(errorMessage(err, english));
    }
  }

  return (
    <section className="guide-section grid gap-4" aria-labelledby="table-converter-title">
      <h2 id="table-converter-title">{english ? 'Paste cells or choose a file' : '셀을 붙여넣거나 파일 선택'}</h2>
      <form className="grid gap-4" onSubmit={convert} aria-describedby="table-converter-limits">
        <fieldset disabled={opening} className="grid min-w-0 gap-4">
          <div data-table-drop aria-busy={reading || opening}
            className={`rounded-lg border p-3 ${dragging ? 'border-[var(--color-accent)] bg-[var(--color-accent-light)]' : 'border-[var(--color-border)]'}`}
            onDragOver={event => {
              if (!hasLocalFiles(event.dataTransfer)) return;
              event.preventDefault();
              const blocked = reading || locked.current;
              event.dataTransfer.dropEffect = blocked ? 'none' : 'copy';
              setDragging(!blocked);
            }}
            onDragLeave={event => {
              if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false);
            }}
            onDrop={drop}>
            <label htmlFor="table-file" className="block font-semibold">{english ? 'Open a CSV, TSV, or TXT file' : 'CSV·TSV·TXT 파일 열기'}</label>
            <input id="table-file" type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" onChange={choose}
              aria-describedby="table-drop-help table-converter-limits" disabled={reading}
              className="mt-2 block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
            <p id="table-drop-help" className="mt-2 text-sm">{english
              ? 'Drop one local file here, or use the file picker. Check the table before converting.'
              : '이곳에 파일 하나를 끌어놓거나 파일 선택을 누르세요. 변환 전에 표 내용을 확인할 수 있습니다.'}</p>
          </div>
          <div>
            <label htmlFor="table-source" className="block font-semibold">{english ? 'Spreadsheet cells or CSV text' : '스프레드시트 셀 또는 CSV 텍스트'}</label>
            <textarea id="table-source" rows={7} value={input} spellCheck={false}
              onPaste={(event) => {
                if (locked.current) { event.preventDefault(); return; }
                const text = event.clipboardData.getData('text/plain');
                const field = event.currentTarget;
                const whole = field.selectionStart === 0 && field.selectionEnd === field.value.length;
                const table = whole ? copiedSpreadsheet(event.clipboardData.getData('text/html')) : undefined;
                setCopied(table);
                if (table) {
                  // Keep plain paste unchanged in meaning; only the button may use the cell structure.
                  event.preventDefault();
                  const next = insertClipboardPlainText(field.value, 0, field.value.length, text);
                  if (next) {
                    restart();
                    setCopied(table);
                    setInput(next.value);
                    setSourceName('');
                    setFormatSelection(selection => selection.fromFile || selection.copiedSingleColumn
                      ? { value: 'auto' } : selection);
                    requestAnimationFrame(() => field.setSelectionRange(next.caret, next.caret));
                  } else if (text) {
                    setError(english ? 'The pasted table is too large. Your previous input was kept.' : '붙여넣을 표가 너무 큽니다. 기존 입력은 그대로 두었습니다.');
                  }
                  return;
                }
                const total = input.length - (field.selectionEnd - field.selectionStart) + text.length;
                if (total > TABLE_MAX_BYTES) {
                  event.preventDefault();
                  setError(english ? 'The pasted table is too large. Your previous input was kept.' : '붙여넣을 표가 너무 큽니다. 기존 입력은 그대로 두었습니다.');
                  return;
                }
                // A full paste starts a new table; an edit or a manual choice does not.
                if (text && whole) {
                  setSourceName('');
                  if (formatSelection.fromFile || formatSelection.copiedSingleColumn) setFormatSelection({ value: 'auto' });
                }
              }}
              onChange={(event) => {
                if (locked.current) return;
                const text = event.target.value;
                if (text.length > TABLE_MAX_BYTES) {
                  setError(english ? 'The table is too large. Your previous input was kept.' : '표가 너무 큽니다. 기존 입력은 그대로 두었습니다.');
                  return;
                }
                restart();
                if (!text) setSourceName('');
                setFormatSelection(selection => !text && (selection.fromFile || selection.copiedSingleColumn)
                  ? { value: 'auto' }
                  : selection.pipeColumns ? { ...selection, pipeColumns: undefined } : selection);
                setInput(text);
              }}
              className="mt-2 block w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-base" />
          </div>
          {copied && <div className="grid gap-2">
            <p role="status" className="text-sm">{english
              ? `Found ${copied.rows} rows × ${copied.columns} columns in the clipboard. Replace the current input with the copied cell text, without formatting.`
              : `클립보드에서 ${copied.rows}행 × ${copied.columns}열을 찾았습니다. 현재 입력을 복사한 셀 텍스트로 바꿀 수 있습니다. 셀 서식은 포함하지 않습니다.`}</p>
            <button type="button" className="guide-button guide-button-secondary w-fit" disabled={reading} onClick={() => {
              if (reading || locked.current) return;
              restart();
              setInput(copied.tsv);
              setSourceName('');
              setFormatSelection({ value: 'tsv', copiedSingleColumn: copied.columns === 1 });
              setKeepCellLineBreaks(true);
            }}>{english ? 'Use copied table structure' : '복사한 표 구조 사용'}</button>
          </div>}
          {legacyFile && <div className="grid gap-2">
            <div className="flex flex-wrap gap-3">
              <button type="button" className="guide-button guide-button-secondary" onClick={() => retryEncoding('euc-kr')}>{english ? 'Retry with Korean Windows encoding (CP949)' : '한글 Windows 인코딩(CP949)으로 다시 읽기'}</button>
              <button type="button" className="guide-button guide-button-secondary" onClick={() => retryEncoding('shift_jis')}>{english ? 'Retry with Japanese encoding (Shift_JIS / Windows-31J)' : '일본어 인코딩(Shift_JIS / Windows-31J)으로 다시 읽기'}</button>
              <button type="button" className="guide-button guide-button-secondary" onClick={() => retryEncoding('windows-1252')}>{english ? 'Retry with Western European Windows encoding (Windows-1252)' : '서유럽 Windows 인코딩(Windows-1252)으로 다시 읽기'}</button>
              <button type="button" className="guide-button guide-button-secondary" onClick={() => { if (!locked.current) { setLegacyFile(undefined); setError(''); } }}>{legacyFile.previewEncoding ? english ? 'Keep current text' : '현재 텍스트 유지' : english ? 'Cancel opening file' : '파일 읽기 취소'}</button>
            </div>
            {legacyFile.previewEncoding && <p role="status" className="text-sm">{english
              ? 'Read as ' + legacyLabels[legacyFile.previewEncoding] + '. Check the text above before converting. You can still choose another encoding.'
              : legacyLabels[legacyFile.previewEncoding] + '로 읽었습니다. 위 텍스트를 확인한 후 변환하세요. 다른 인코딩으로 다시 읽을 수도 있습니다.'}</p>}
          </div>}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <label className="flex items-center gap-2 font-semibold">{english ? 'Delimiter' : '구분 기호'}
              <select value={format} onChange={event => { if (locked.current) return; restart(true); const value = event.target.value; setFormatSelection({ value: value === 'csv' || value === 'semicolon' || value === 'pipe' || value === 'tsv' || value === 'lines' || value === 'csv-single' ? value : 'auto' }); }}
                className="min-h-11 max-w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-base">
                <option value="auto">{english ? 'Auto-detect' : '자동 감지'}</option><option value="tsv">{english ? 'Tabs (TSV)' : '탭 (TSV)'}</option><option value="csv">{english ? 'Commas (CSV)' : '쉼표 (CSV)'}</option><option value="semicolon">{english ? 'Semicolons (;)' : '세미콜론 (;)'}</option>
                <option value="pipe">{english ? 'Vertical bar (|)' : '세로줄 (|)'}</option>
                <option value="csv-single">{english ? 'CSV (allow one column)' : 'CSV (1열 허용)'}</option>
                <option value="lines">{english ? 'One value per line' : '줄마다 값 하나'}</option>
              </select>
            </label>
            <label className="flex items-center gap-2 py-2"><input type="checkbox" checked={header}
              onChange={event => { if (locked.current) return; restart(true); setHeader(event.target.checked); }} />{english ? 'Use the first row as column headers' : '첫 행을 제목으로 사용'}</label>
          </div>
          {format === 'csv' && formatSelection.pipeColumns && !reading && !awaitingEncoding && <div className="grid gap-2">
            <p className="text-sm">{english
              ? `This CSV does not form a comma-separated table. Vertical bars (|) would give ${formatSelection.pipeColumns} columns. Check that this matches the source.`
              : `쉼표로는 표를 만들 수 없습니다. 세로줄(|)로 나누면 ${formatSelection.pipeColumns}열입니다. 원본과 일치하는지 확인하세요.`}</p>
            <button type="button" className="guide-button guide-button-secondary w-fit" onClick={() => {
              if (locked.current) return;
              restart(true);
              setFormatSelection({ value: 'pipe', fromFile: true });
            }}>{english ? 'Use vertical bars (|)' : '세로줄(|) 사용'}</button>
          </div>}
          {format === 'csv-single' && <p className="text-sm">{english ? 'Quoted commas and line breaks do not create extra columns or rows. Unquoted commas separate columns.' : '큰따옴표 안의 쉼표나 줄바꿈은 열이나 행을 나누지 않습니다. 따옴표 밖의 쉼표는 열을 나눕니다.'}</p>}
          {format === 'lines' && <p className="text-sm">{english ? 'Each line is one cell. Quotes, commas, and semicolons are kept as text. Turn off the header option if the first line is data.' : '한 줄을 셀 하나로 처리합니다. 따옴표·쉼표·세미콜론은 글자로 유지합니다. 첫 줄부터 데이터라면 첫 행 제목 옵션을 끄세요.'}</p>}
          {format !== 'lines' && <div className="grid gap-1">
            <label htmlFor="table-cell-line-breaks" className="flex min-h-11 w-fit items-center gap-2">
              <input id="table-cell-line-breaks" type="checkbox" checked={keepCellLineBreaks} disabled={reading}
                aria-describedby="table-cell-line-breaks-help"
                onChange={event => { if (locked.current) return; restart(true); setKeepCellLineBreaks(event.currentTarget.checked); }} />
              {english ? 'Keep line breaks inside cells' : '셀 안의 줄바꿈 유지'}
            </label>
            <p id="table-cell-line-breaks-help" className="text-sm">{english
              ? 'Use a Markdown viewer that supports HTML line breaks. Tabs inside cells still become spaces.'
              : 'HTML 줄바꿈을 지원하는 마크다운 뷰어에서 볼 수 있습니다. 셀 안의 탭은 여전히 공백으로 바뀝니다.'}</p>
          </div>}
          <p id="table-converter-limits" className="text-sm">{english ? 'UTF-8 or UTF-16 with BOM · CP949, Shift_JIS and Windows-1252 (manual retry) · Up to 256 KB, 501 rows including headers, and 2–50 columns (or one column in CSV and plain-text line modes)' : 'UTF-8 · BOM이 있는 UTF-16 · CP949·Shift_JIS·Windows-1252(수동으로 다시 읽기) · 최대 256 KB · 제목 포함 501행 · 2~50열 (CSV 1열 허용 및 줄마다 값 하나 모드에서 1열 가능)'}</p>
          <button type="submit" disabled={reading || awaitingEncoding} className="guide-button guide-button-primary justify-self-start disabled:opacity-50">{english ? 'Convert to Markdown' : '마크다운 표로 변환'}</button>
        </fieldset>
      </form>
      <p role="status">{reading ? english ? 'Reading file…' : '파일을 읽는 중입니다.' : status}</p>
      {error && <p role="alert" className="guide-note">{error}</p>}
      {result && <div className="grid min-w-0 gap-3">
        {(stale || awaitingEncoding) && <p id="table-stale-result" className="guide-note">{english ? 'This is the previous table. Convert again to use your new input.' : '아래는 이전에 변환한 표입니다. 새 입력을 반영하려면 다시 변환하세요.'}</p>}
        {result.keptOnlyRowAsData && <p className="guide-note">{english
          ? 'Only one row was provided. It stays as data under numbered column headers.'
          : '한 행만 있어 제목 대신 데이터로 유지하고 열 번호를 붙였습니다.'}</p>}
        {result.normalizedWhitespaceCells > 0 && <p className="guide-note">{result.keptCellLineBreaks
          ? (english ? 'Tabs within cells were replaced with spaces.' : '셀 안의 탭을 공백으로 바꿨습니다.')
          : (english ? 'Line breaks or tabs within cells were replaced with spaces to fit the table format.' : '표 형식에 맞춰 셀 안의 줄바꿈이나 탭을 공백으로 바꿨습니다.')}</p>}
        <div>
          <label htmlFor="table-result" className="block font-semibold">{english ? 'Markdown result' : '마크다운 결과'}</label>
          <textarea id="table-result" rows={8} readOnly value={result.markdown.slice(0, 12000)}
            className="mt-2 block w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-sm" />
          {result.markdown.length > 12000 && <p className="text-sm">{english ? 'Preview shows the first 12,000 characters. The download contains the full table.' : '미리보기는 처음 12,000자입니다. 다운로드 파일에는 전체 표가 들어 있습니다.'}</p>}
        </div>
        {!stale && !awaitingEncoding && <CopyMarkdownResult key={result.url} markdown={result.markdown} locale={locale} disabled={reading || opening} />}
        <div className="flex flex-wrap gap-3">
          <a href={result.url} download={result.name} className="guide-button guide-button-primary"
            aria-describedby={stale || awaitingEncoding ? 'table-stale-result' : undefined}>{english ? (stale || awaitingEncoding ? 'Download previous .md' : 'Download .md') : (stale || awaitingEncoding ? '이전 .md 다운로드' : '.md 다운로드')}</a>
          <button type="button" disabled={stale || awaitingEncoding || reading || opening || result.keptCellLineBreaks}
            onClick={() => { if (!stale && !awaitingEncoding && !reading && !result.keptCellLineBreaks) void openInEditor(result); }}
            className="guide-button guide-button-secondary disabled:opacity-50" aria-describedby="table-edit-storage">
            {opening ? (english ? 'Saving Markdown…' : '문서를 저장하는 중…') : (english ? 'Open in Korean editor' : '편집기에서 열기')}
          </button>
        </div>
        <p id="table-edit-storage" className="text-sm">{english
          ? (result.keptCellLineBreaks
            ? 'Download the .md file to preserve cell line breaks. To open in the editor, turn off “Keep line breaks inside cells” and convert again.'
            : 'Saved as a new document in this browser only when you open it.')
          : result.keptCellLineBreaks
          ? '줄바꿈을 보존하려면 .md 파일로 받으세요. 편집기에서 열려면 줄바꿈 유지 옵션을 끄고 다시 변환하세요.'
          : '편집기에서 열 때만 현재 브라우저의 새 문서로 저장합니다.'}</p>
        {openError && <p role="alert" className="guide-note">{openError}</p>}
      </div>}
      <DelimitedTableExample locale={locale} />
    </section>
  );
}
