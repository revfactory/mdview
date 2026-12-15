'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent, type ReactNode } from 'react';
import { copiedSpreadsheet, type CopiedSpreadsheet } from '@/lib/clipboard-spreadsheet';
import { TABLE_MAX_BYTES, type TableInputFormat } from '@/lib/delimited-to-markdown';
import { defaultDelimitedFileSelection, delimitedTableFileInput, type DelimitedFileSelection } from '@/lib/delimited-table-file';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import type { ToolLocale } from '@/lib/locale-paths';
import { decodeImportedText, decodeLegacyDelimitedText, type DelimitedLegacyEncoding } from '@/lib/text-import-encoding';

type Selection = DelimitedFileSelection | 'lines';
type Source = { file: File; bytes: ArrayBuffer; text?: string; encoding?: DelimitedLegacyEncoding; delimiter: DelimitedFileSelection; preamble: boolean; pipeColumns?: number };
type Input = { kind: 'file'; source: Source } | { kind: 'paste'; text: string };
const delimiterNames = { tsv: ['탭', 'tab'], csv: ['쉼표', 'comma'], semicolon: ['세미콜론', 'semicolon'], pipe: ['세로줄', 'vertical bar'] } as const;
type Result = { input: Input; selection: Selection; delimiter: TableInputFormat; url: string; name: string; rows: number; columns: number };
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
function sourceText(file: File, bytes: ArrayBuffer, text: string, encoding?: DelimitedLegacyEncoding): Source {
  return { file, bytes, encoding, ...delimitedTableFileInput(file.name, text) };
}

export function DelimitedXlsxConverter({ locale, favorite }: { locale: ToolLocale; favorite?: ReactNode }) {
  const t = (ko: string, en: string) => locale === 'en' ? en : ko;
  const [mode, setMode] = useState<Input['kind']>('file');
  const [pasted, setPasted] = useState('');
  const [copied, setCopied] = useState<CopiedSpreadsheet>();
  const [pasteFormat, setPasteFormat] = useState<Selection>('auto');
  const [source, setSource] = useState<Source>();
  const [format, setFormat] = useState<Selection>('csv');
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState<'reading' | 'writing'>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [rejectedReplacement, setRejectedReplacement] = useState(false);
  const [dragging, setDragging] = useState(false);
  const current = useRef<symbol | null>(null);
  const currentUrl = useRef<string | null>(null);

  useEffect(() => () => {
    current.current = null;
    if (currentUrl.current) URL.revokeObjectURL(currentUrl.current);
    currentUrl.current = null;
  }, []);

  function invalid(message: string) {
    setError(message);
    setNotice('');
    setRejectedReplacement(true);
  }

  function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void open(file);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    setDragging(false);
    if (current.current) return;
    const selection = readLocalFileDrop(event.dataTransfer);
    if (selection.kind !== 'files' || selection.files.length !== 1) {
      invalid(t('폴더나 여러 파일 대신 CSV·TSV·TXT 하나를 놓아 주세요.', 'Drop one CSV, TSV or TXT file, not multiple files or a folder.'));
      return;
    }
    void open(selection.files[0]);
  }

  function apply(next: Source) {
    if (!next.text?.trim()) {
      invalid(t('표에 넣을 텍스트가 없습니다. 이전 파일과 결과는 그대로 두었습니다.', 'No table text was found. Your previous file and result were kept.'));
      return;
    }
    if (new TextEncoder().encode(next.text).byteLength > TABLE_MAX_BYTES) {
      invalid(t('텍스트로 읽은 결과가 256 KB를 넘습니다.', 'The decoded text exceeds 256 KiB.'));
      return;
    }
    setSource(next);
    setFormat(next.delimiter);
    setRejectedReplacement(false);
    setError('');
    setNotice(t('구분 기호와 아래 텍스트를 확인한 뒤 변환하세요.', 'Check the delimiter and the text below, then convert.'));
  }

  async function open(file: File) {
    if (current.current) return;
    if (!/\.(csv|tsv|txt)$/i.test(file.name) || !file.size || file.size > TABLE_MAX_BYTES) {
      invalid(t('비어 있지 않은 256 KB 이하 CSV·TSV·TXT 파일을 선택하세요.', 'Choose a non-empty CSV, TSV or TXT file up to 256 KiB.'));
      return;
    }
    const job = Symbol();
    current.current = job;
    setBusy('reading');
    setError('');
    setNotice('');
    try {
      const bytes = await file.arrayBuffer();
      if (current.current !== job) return;
      const decoded = decodeImportedText(bytes);
      if (decoded.kind === 'decoded') apply(sourceText(file, bytes, decoded.text));
      else if (decoded.kind === 'needs-encoding') {
        const delimiter = defaultDelimitedFileSelection(file.name);
        setSource({ file, bytes, delimiter, preamble: false });
        setFormat(delimiter);
        setRejectedReplacement(false);
        setError(t('UTF-8로 읽히지 않습니다. 저장할 때 사용한 인코딩을 선택하세요.', 'Could not read as UTF-8. Choose the encoding used to save this file.'));
      } else {
        invalid(t('지원하지 않거나 손상된 텍스트 인코딩입니다.', 'The text encoding is unsupported or invalid.'));
      }
    } catch {
      if (current.current === job) invalid(t('파일을 읽지 못했습니다.', 'Could not read this file.'));
    } finally {
      if (current.current === job) { current.current = null; setBusy(undefined); }
    }
  }

  function retry(encoding: DelimitedLegacyEncoding) {
    if (!source || current.current) return;
    const decoded = decodeLegacyDelimitedText(source.bytes, encoding);
    if (decoded.kind === 'decoded') apply(sourceText(source.file, source.bytes, decoded.text, encoding));
    else setError(t('선택한 인코딩으로 읽지 못했습니다. 다른 인코딩을 선택하거나 UTF-8로 저장해 주세요.', 'That encoding could not read the file. Try another encoding or re-save it as UTF-8.'));
  }

  function chooseMode(next: Input['kind']) {
    if (current.current || mode === next) return;
    setMode(next);
    setDragging(false);
    setError('');
    setNotice('');
  }

  const activeFormat = mode === 'paste' ? pasteFormat : format;
  const plainListAvailable = mode === 'paste' || source?.delimiter === 'auto';
  const activeText = mode === 'paste' ? pasted : source?.text;

  async function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (current.current || !activeText || (mode === 'paste' && !activeText.trim())) return;
    const input: Input | undefined = mode === 'paste'
      ? { kind: 'paste', text: activeText }
      : source && { kind: 'file', source };
    if (!input) return;
    if (input.kind === 'paste' && (activeText.length > TABLE_MAX_BYTES || new TextEncoder().encode(activeText).byteLength > TABLE_MAX_BYTES)) {
      setNotice('');
      setError(t('붙여넣은 표가 256 KiB를 넘습니다. 표를 나누어 다시 시도하세요.', 'The pasted table exceeds 256 KiB. Split it and try again.'));
      return;
    }
    const job = Symbol();
    current.current = job;
    setBusy('writing');
    setError('');
    setNotice('');
    try {
      const { delimitedToXlsx, resolvePastedXlsxDelimiter } = await import('@/lib/delimited-to-xlsx');
      if (current.current !== job) return;
      const delimiter = activeFormat === 'auto' ? resolvePastedXlsxDelimiter(activeText) : activeFormat;
      if (!delimiter) {
        invalid(t('구분 기호를 하나로 정할 수 없습니다. 원본에 맞는 구분 기호를 선택하세요. 일반 목록이면 ‘줄마다 값 하나’를 선택하세요.', 'Could not identify one delimiter. Choose the source delimiter, or “One value per line” for a plain text list.'));
        return;
      }
      const data = await delimitedToXlsx(activeText, delimiter);
      if (current.current !== job) return;
      const name = input.kind === 'paste' ? 'pasted-table.xlsx' : (input.source.file.name.replace(/\.(csv|tsv|txt)$/i, '').replace(/[\u0000-\u001F\u007F/\\]/g, '').trim().slice(0, 120) || 'table') + '.xlsx';
      const url = URL.createObjectURL(new Blob([data.bytes], { type: MIME }));
      const old = currentUrl.current;
      currentUrl.current = url;
      if (old) URL.revokeObjectURL(old);
      setResult({ input, selection: activeFormat, delimiter, url, name, rows: data.rows.length, columns: data.columns });
      setRejectedReplacement(false);
      setNotice(t('엑셀 파일을 받을 수 있습니다.', 'Your Excel file is ready to download.'));
    } catch (problem) {
      if (current.current !== job) return;
      const code = problem && typeof problem === 'object' && 'code' in problem ? problem.code : undefined;
      const record = problem && typeof problem === 'object' && 'record' in problem && typeof problem.record === 'number' ? problem.record : undefined;
      setError(code === 'shape' || code === 'quote'
        ? t(`구분 기호와 ${record ?? ''}번째 레코드의 열 수 또는 따옴표를 확인하세요.`, `Check the delimiter and the column count or quotes in record ${record ?? ''}.`)
        : code === 'limit' || code === 'columns' || code === 'records'
          ? t('501행·50열·셀당 32,767자 한도 안으로 파일을 나누어 주세요.', 'Split the file to stay within 501 rows, 50 columns and 32,767 characters per cell.')
          : code === 'characters' || code === 'control'
            ? t('엑셀에 넣을 수 없는 문자가 있습니다. 원본의 제어 문자나 깨진 글자를 확인하세요.', 'A character cannot be stored in Excel. Check the source for control characters or corrupted text.')
            : t('엑셀 파일을 만들지 못했습니다. 파일과 구분 기호를 확인하고 다시 시도하세요.', 'Could not make an Excel file. Check the source and delimiter and try again.'));
    } finally {
      if (current.current === job) { current.current = null; setBusy(undefined); }
    }
  }

  function cancel() {
    current.current = null;
    setBusy(undefined);
    setRejectedReplacement(true);
    setNotice(t('취소했습니다. 이전에 만든 파일은 그대로 두었습니다.', 'Canceled. Your previous download was kept.'));
  }

  const previous = !!result && (busy === 'reading' || rejectedReplacement || mode !== result.input.kind ||
    activeFormat !== result.selection || (result.input.kind === 'file' ? source !== result.input.source : pasted !== result.input.text));
  return (
    <section className="guide-section grid min-w-0 gap-4" aria-labelledby="csv-xlsx-input-title">
      <form onSubmit={convert} className="grid min-w-0 gap-3">
        <fieldset className="flex flex-wrap gap-x-4 gap-y-1" disabled={!!busy}>
          <legend id="csv-xlsx-input-title">{t('표 가져오기', 'Add your table')}</legend>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
            <input type="radio" name="csv-xlsx-input" checked={mode === 'file'} onChange={() => chooseMode('file')} />
            {t('파일 선택', 'Choose a file')}
          </label>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-2">
            <input type="radio" name="csv-xlsx-input" checked={mode === 'paste'} onChange={() => chooseMode('paste')} />
            {t('표 붙여넣기', 'Paste a table')}
          </label>
        </fieldset>
        {mode === 'file' ? <>
          <div data-csv-xlsx-drop
            className={`rounded-lg border border-dashed p-3 ${dragging ? 'border-[var(--color-accent)] bg-[var(--color-accent-light)]' : 'border-[var(--color-border)]'}`}
            onDragOver={event => { if (!hasLocalFiles(event.dataTransfer)) return; event.preventDefault(); event.dataTransfer.dropEffect = current.current ? 'none' : 'copy'; setDragging(!current.current); }}
            onDragLeave={event => { if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDragging(false); }}
            onDrop={drop}>
            <h2>{t('표 파일 선택', 'Choose a table file')}</h2>
            <label className="sr-only" htmlFor="csv-xlsx-file">{t('변환할 CSV·TSV·TXT 파일', 'CSV, TSV or TXT file to convert')}</label>
            <input id="csv-xlsx-file" className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base"
              type="file" accept=".csv,.tsv,.txt" onChange={select} disabled={!!busy} aria-describedby="csv-xlsx-limits" />
            <p id="csv-xlsx-limits" className="mt-2 text-sm">{t('끌어놓기 또는 파일 선택 · UTF-8 또는 BOM이 있는 UTF-16 · 256 KB·501행·50열까지', 'Drop or choose one file · UTF-8 or UTF-16 with BOM · Up to 256 KiB, 501 rows and 50 columns')}</p>
          </div>
          {source && <p className="break-all text-sm">{t('선택한 파일: ', 'Selected file: ')}<bdi>{source.file.name}</bdi></p>}
          {source && (source.text === undefined || source.encoding) && <div className="flex flex-wrap gap-2">
            <button className="guide-button guide-button-secondary" type="button" disabled={!!busy} onClick={() => retry('euc-kr')}>CP949</button>
            <button className="guide-button guide-button-secondary" type="button" disabled={!!busy} onClick={() => retry('shift_jis')}>Shift_JIS / Windows-31J</button>
            <button className="guide-button guide-button-secondary" type="button" disabled={!!busy} onClick={() => retry('windows-1252')}>{t('서유럽 Windows (Windows-1252)', 'Western European Windows (Windows-1252)')}</button>
          </div>}
          {source?.delimiter === 'auto' && source.text && <p className="text-sm">{t(
            'TXT 파일은 탭·쉼표·세미콜론 중 하나로 읽을 수 있을 때만 자동으로 열을 나눕니다. 구분 기호를 직접 선택할 수도 있습니다.',
            'For TXT, auto-detect splits columns only when one delimiter fits: tab, comma, or semicolon. You can also choose it yourself.',
          )}</p>}
          {source?.preamble && <p className="text-sm">{t('첫 줄 sep= 설정은 워크시트에서 제외합니다.', 'The first-line sep= setting is not included in the worksheet.')}</p>}
          {source?.text && <div className="grid gap-2">
            <label htmlFor="csv-xlsx-preview">{t('변환 전 텍스트 (처음 2,000자)', 'Source text before conversion (first 2,000 characters)')}</label>
            <textarea id="csv-xlsx-preview" className="w-full min-w-0 rounded-lg border p-2 font-mono text-sm" rows={5} readOnly value={source.text.slice(0, 2000)} />
          </div>}
        </> : <div className="grid min-w-0 gap-2">
          <label htmlFor="csv-xlsx-paste">{t('붙여넣을 표 텍스트', 'Table text to paste')}</label>
          <textarea id="csv-xlsx-paste" className="w-full min-w-0 rounded-lg border p-2 font-mono text-base"
            rows={5} value={pasted} disabled={!!busy} spellCheck={false} aria-describedby="csv-xlsx-paste-help"
            onPaste={event => {
              if (current.current) return;
              const table = copiedSpreadsheet(event.clipboardData.getData('text/html'));
              setCopied(table);
              if (!table) return;
              // Keep ordinary plain paste and make the cell-shaped alternative explicit.
              event.preventDefault();
              const input = event.currentTarget;
              const plain = event.clipboardData.getData('text/plain');
              const next = pasted.slice(0, input.selectionStart) + plain + pasted.slice(input.selectionEnd);
              if (plain && next.length <= TABLE_MAX_BYTES && new TextEncoder().encode(next).length <= TABLE_MAX_BYTES) {
                setPasted(next);
                const position = input.selectionStart + plain.length;
                requestAnimationFrame(() => input.setSelectionRange(position, position));
              }
              setError('');
              setNotice('');
            }}
            onChange={event => { setPasted(event.currentTarget.value); setCopied(undefined); setError(''); setNotice(''); }} />
          {copied && <div className="grid gap-2">
            <p className="text-sm">{t(
              `복사한 표에서 ${copied.rows}행 × ${copied.columns}열을 찾았습니다. 아래 버튼을 누르면 현재 입력을 이 표의 셀 텍스트로 바꿉니다. 서식은 포함하지 않습니다.`,
              `Found a copied table with ${copied.rows} rows × ${copied.columns} columns. Use it to replace the current input with the cell text. Formatting is not included.`,
            )}</p>
            <button type="button" className="guide-button guide-button-secondary w-fit" disabled={!!busy} onClick={() => {
              setPasted(copied.tsv); setPasteFormat('tsv'); setCopied(undefined); setError(''); setNotice('');
            }}>{t('복사한 표 구조 사용', 'Use copied table structure')}</button>
          </div>}
          <p id="csv-xlsx-paste-help" className="text-sm">{t(
            '스프레드시트에서 복사한 셀은 보통 탭으로 구분됩니다. 앞자리 0은 복사된 텍스트에 있을 때만 보존됩니다. 최대 256 KiB·501행·50열.',
            'Spreadsheet cells often paste with tabs between them. Leading zeros are preserved only if present in the pasted text. Up to 256 KiB, 501 rows and 50 columns.',
          )}</p>
        </div>}
        <label className="flex w-fit flex-wrap items-center gap-2">{t('구분 방식', 'Input layout')}
          <select id="csv-xlsx-delimiter" className="rounded-lg border p-2 text-base" value={activeFormat} disabled={!!busy}
            onChange={event => { const value = event.currentTarget.value; if ((plainListAvailable && (value === 'auto' || value === 'lines')) || value === 'csv' || value === 'tsv' || value === 'semicolon' || value === 'pipe') { if (mode === 'paste') setPasteFormat(value); else setFormat(value); setError(''); setNotice(''); } }}>
            {plainListAvailable && <option value="auto">{t('자동 감지', 'Auto-detect')}</option>}
            <option value="csv">{t('쉼표 (,)', 'Comma (,)')}</option>
            <option value="tsv">{t('탭', 'Tab')}</option>
            <option value="semicolon">{t('세미콜론 (;)', 'Semicolon (;)')}</option>
            <option value="pipe">{t('세로줄 (|)', 'Vertical bar (|)')}</option>
            {plainListAvailable && <option value="lines">{t('줄마다 값 하나', 'One value per line')}</option>}
          </select>
        </label>
        {mode === 'file' && activeFormat === 'csv' && source?.pipeColumns && !busy && <div className="grid gap-2">
          <p className="text-sm">{t(
            `쉼표로는 표를 만들 수 없습니다. 세로줄(|)로 나누면 ${source.pipeColumns}열입니다. 원본과 일치하는지 확인하세요.`,
            `This CSV does not form a comma-separated table. Vertical bars (|) would give ${source.pipeColumns} columns. Check that this matches the source.`,
          )}</p>
          <button type="button" className="guide-button guide-button-secondary w-fit" onClick={() => {
            setFormat('pipe'); setError(''); setNotice('');
          }}>{t('세로줄(|) 사용', 'Use vertical bars (|)')}</button>
        </div>}
        {activeFormat === 'lines' && <p className="text-sm">{t(
          '각 줄을 엑셀 A열의 셀 하나에 저장합니다. 쉼표·탭·따옴표를 나누거나 없애지 않으며, 빈 줄도 행으로 남깁니다.',
          'Each line becomes one cell in column A. Commas, tabs and quotation marks stay as text, and blank lines stay as rows.',
        )}</p>}
        <button type="submit" className="guide-button guide-button-primary justify-self-start disabled:opacity-50" disabled={!!busy || !activeText || (mode === 'paste' && !activeText.trim())}>{t('엑셀로 변환', 'Convert to Excel')}</button>
      </form>
      <p role="status">{busy === 'reading' ? t('파일을 읽는 중입니다.', 'Reading file…') : busy === 'writing' ? t('엑셀 파일을 만드는 중입니다.', 'Creating the Excel file…') : notice}</p>
      {busy && <button type="button" className="guide-button guide-button-secondary w-fit" onClick={cancel}>{t('취소', 'Cancel')}</button>}
      {error && <p role="alert" className="guide-note">{error}</p>}
      {result && <div className="grid gap-2">
        {previous && <p id="csv-xlsx-previous" className="guide-note">{t('아래 파일은 이전 변환 결과입니다.', 'The download below is from the previous conversion.')}</p>}
        <p className="break-all"><bdi>{result.name}</bdi> · {t(`${result.rows}행 × ${result.columns}열`, `${result.rows} rows × ${result.columns} columns`)}</p>
        <a className="guide-button guide-button-primary w-fit" href={result.url} download={result.name}
          aria-describedby={previous ? 'csv-xlsx-previous' : undefined}>{previous ? t('이전 .xlsx 다운로드', 'Download previous .xlsx') : t('.xlsx 다운로드', 'Download .xlsx')}</a>
        {!previous && result.selection === 'auto' && result.delimiter !== 'lines' && result.columns > 1 && <p className="text-sm">
          {t(`감지한 구분 기호: ${delimiterNames[result.delimiter][0]}`, `Detected delimiter: ${delimiterNames[result.delimiter][1]}`)}
        </p>}
        {!previous && favorite}
      </div>}
    </section>
  );
}
