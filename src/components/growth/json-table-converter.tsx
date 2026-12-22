'use client';

import { useEffect, useRef, useState } from 'react';
import { CopyMarkdownResult } from './copy-markdown-result';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { IMPORT_CHUNK_THRESHOLD } from '@/lib/import-document';
import { JSON_TABLE_MAX_BYTES, JSON_TABLE_MAX_ROWS, JsonTableError, jsonToMarkdown, findJsonRecordArrays, validJsonRecordRange, type JsonRecordRange, type JsonTableFormat, type JsonArrayChoice, type JsonTableErrorCode } from '@/lib/json-to-markdown';
import type { ToolLocale } from '@/lib/locale-paths';

const examples = {
  en: '[\n  {"status": "Ready", "code": "00123", "count": 0},\n  {"status": "Review", "code": "00456", "note": "No upload"}\n]',
  ko: '[\n  {"상태": "완료", "코드": "00123", "개수": 0},\n  {"상태": "검토", "코드": "00456", "메모": "파일 업로드 없음"}\n]',
};
const jsonLinesExamples = {
  en: '{"status":"Ready","code":"00123","count":0}\n{"status":"Review","code":"00456","note":"No upload"}',
  ko: '{"상태":"완료","코드":"00123","개수":0}\n{"상태":"검토","코드":"00456","메모":"파일 업로드 없음"}',
};
const errors: Record<JsonTableErrorCode, [string, string]> = {
  empty: ['Paste JSON or choose a UTF-8 .json file.', 'JSON을 붙여넣거나 UTF-8 .json 파일을 선택하세요.'],
  syntax: ['Check the JSON syntax, including commas and double quotes.', '쉼표와 큰따옴표를 포함해 JSON 문법을 확인하세요.'],
  duplicate: ['An object has duplicate field names. Keep one value per name before converting.', '한 객체 안에 이름이 같은 필드가 있습니다. 이름마다 값 하나만 남겨 주세요.'],
  shape: ['Supply a nonempty array of objects with at least one field. If your response wraps a list, copy just that list.', '필드가 하나 이상 있는 객체 배열을 넣으세요. 응답이 배열을 감싸고 있다면 배열 부분만 복사하세요.'],
  size: ['Use up to 256 KiB of JSON and split any result larger than 1 MiB.', 'JSON은 256 KiB 이하로 넣고, 결과가 1 MiB를 넘으면 입력을 나눠 주세요.'],
  rows: ['Use up to 500 records at a time.', '한 번에 레코드 500개까지 넣을 수 있습니다.'],
  columns: ['Use up to 50 distinct field names across the records.', '전체 레코드에서 서로 다른 필드 이름을 50개 이하로 줄여 주세요.'],
  choices: ['There are more than 50 lists. Paste a smaller part of the response.', '배열이 50개를 넘습니다. 응답의 일부만 붙여넣어 주세요.'],
  depth: ['The JSON is too deeply nested. Select a smaller array of records.', 'JSON 구조가 너무 깊습니다. 더 단순한 레코드 배열을 골라 주세요.'],
};
type Result = ReturnType<typeof jsonToMarkdown> & { url: string; name: string; source: string; label?: string; range?: JsonRecordRange; format: JsonTableFormat };
// Bound direct editor handoff separately from conversion and download.
const editorCellLimit = 2_000;
const field = 'block min-w-0 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 font-mono text-sm';

const previewCell = 'min-w-28 whitespace-pre-wrap border p-2 align-top [overflow-wrap:anywhere]';

export function JsonTableConverter({ locale }: { locale: ToolLocale }) {
  const t = (en: string, ko: string) => locale === 'en' ? en : ko;
  const { opening, locked, openInEditor, openError, clearOpenError, discardSavedResult } = useOpenConvertedMarkdown('json', locale);
  const [input, setInput] = useState('');
  const [format, setFormat] = useState<JsonTableFormat>('json');
  const [filename, setFilename] = useState('');
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const [choices, setChoices] = useState<JsonArrayChoice[]>([]);
  const [choice, setChoice] = useState('');
  const selected = choice === '' ? undefined : choices[Number(choice)];
  const [rootRowCount, setRootRowCount] = useState<number>();
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const rowCount = selected?.rows ?? rootRowCount ?? 0;
  const requiresRange = rowCount > JSON_TABLE_MAX_ROWS;
  const requestedRange = { first: Number(first), last: Number(last) };
  const range = requiresRange && validJsonRecordRange(requestedRange, rowCount) ? requestedRange : undefined;
  const previous = !!result && (failed || input !== result.source || selected?.label !== result.label
    || result.range?.first !== range?.first || result.range?.last !== range?.last
    || result.format !== format || (requiresRange && !range));
  const findArrays = format === 'json' && !choices.length && input.replace(/^\uFEFF/, '').trimStart().startsWith('{');
  const tooLargeForEditor = !!result && (result.markdown.length > IMPORT_CHUNK_THRESHOLD || (result.rows + 1) * result.columns > editorCellLimit);
  const canConvertChoice = !choices.length || !!selected;
  function resetRange() {
    setFirst('');
    setLast('');
  }
  function resetChoices() {
    setChoices([]);
    setChoice('');
    setRootRowCount(undefined);
    resetRange();
  }
  const active = useRef(false);
  const reading = useRef(false);
  const download = useRef('');
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (download.current) URL.revokeObjectURL(download.current);
      download.current = '';
    };
  }, []);

  async function readFile(file: File) {
    if (reading.current || locked.current) return;
    reading.current = true;
    setBusy(true);
    setError('');
    clearOpenError();
    try {
      if (!/\.(json|jsonl|ndjson)$/i.test(file.name) || file.size > JSON_TABLE_MAX_BYTES) {
        setError(t('Choose a .json, .jsonl or .ndjson file up to 256 KiB. The previous input was kept.', '256 KiB 이하의 .json, .jsonl 또는 .ndjson 파일을 선택하세요. 이전 입력은 그대로입니다.'));
        setFailed(true);
        return;
      }
      const bytes = await file.arrayBuffer();
      if (!active.current) return;
      const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      resetChoices();
      setFilename(file.name);
      setFormat(/\.(jsonl|ndjson)$/i.test(file.name) ? 'jsonl' : 'json');
      setInput(source);
      setFailed(false);
    } catch {
      if (active.current) {
        setFailed(true);
        setError(t('Could not read the file as UTF-8. The previous input was kept.', 'UTF-8로 읽을 수 없습니다. 이전 입력은 그대로입니다.'));
      }
    } finally {
      reading.current = false;
      if (active.current) setBusy(false);
    }
  }

  function convert() {
    if (reading.current || locked.current) return;
    setError('');
    clearOpenError();
    try {
      if (findArrays) {
        const found = findJsonRecordArrays(input);
        if (!found.length) throw new JsonTableError('shape');
        setChoices(found);
        return;
      }
      if (!canConvertChoice || (requiresRange && !range)) return;
      const data = jsonToMarkdown(input, selected?.path, range, format);
      const url = URL.createObjectURL(new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' }));
      if (download.current) URL.revokeObjectURL(download.current);
      download.current = url;
      discardSavedResult();
      setResult({ ...data, source: input, name: range ? `${format}-rows-${range.first}-${range.last}.md` : `${format}-table.md`, label: selected?.label, range, format, url });
      setFailed(false);
    } catch (cause) {
      setFailed(true);
      if (!requiresRange && !choices.length && cause instanceof JsonTableError && cause.code === 'rows' &&
          cause.recordCount !== undefined && cause.recordCount > JSON_TABLE_MAX_ROWS) {
        setRootRowCount(cause.recordCount);
        resetRange();
        return;
      }
      if (cause instanceof JsonTableError && format === 'jsonl' && cause.lineNumber !== undefined) {
        const prefix = t(`Line ${cause.lineNumber}: `, `${cause.lineNumber}번째 줄: `);
        const issue = cause.code === 'shape'
          ? t('Use one JSON object per line.', '한 줄에 JSON 객체 하나를 넣으세요.')
          : t(...errors[cause.code]);
        setError(prefix + issue);
        return;
      }
      setError(cause instanceof JsonTableError ? t(...errors[cause.code]) :
        t('Could not convert this JSON. Your previous result is unchanged.', '이 JSON을 변환하지 못했습니다. 이전 결과는 그대로입니다.'));
    }
  }

  return (
    <section className="guide-section grid min-w-0 gap-4" aria-labelledby="json-converter-title">
      <h2 id="json-converter-title">{t('Convert your JSON', 'JSON 변환하기')}</h2>
      <form onSubmit={event => { event.preventDefault(); convert(); }} className="grid min-w-0 gap-3">
        <label className="grid gap-1">{t('Open a UTF-8 JSON or JSON Lines file', 'UTF-8 JSON 또는 JSON Lines 파일 열기')}
          <input className={field} type="file" accept=".json,.jsonl,.ndjson,application/json,application/x-ndjson" disabled={busy || opening} onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void readFile(file);
          }} />
        </label>
        {filename && <p className="break-all text-sm">{t('Input from: ', '입력 파일: ')}<bdi>{filename}</bdi></p>}
        <label className="grid gap-1">{t('Input format', '입력 형식')}
          <select id="json-table-format" className={field} value={format} disabled={busy || opening}
            onChange={event => {
              setFormat(event.currentTarget.value === 'jsonl' ? 'jsonl' : 'json');
              resetChoices(); setError(''); clearOpenError(); setFailed(false);
            }}>
            <option value="json">{t('JSON array or API response', 'JSON 배열 또는 API 응답')}</option>
            <option value="jsonl">JSON Lines (.jsonl / .ndjson)</option>
          </select>
        </label>
        {format === 'jsonl' && <p className="text-sm">{t('Use one object per line. Blank lines are ignored; row ranges count records, not physical lines.', '한 줄에 객체 하나를 넣으세요. 빈 줄은 건너뛰며, 행 범위는 파일 줄 번호가 아니라 레코드 순서로 셉니다.')}</p>}
        <label className="grid gap-1">{t('Or paste JSON', '또는 JSON 붙여넣기')}
          <textarea className={field} id="json-table-input" rows={8} spellCheck={false} disabled={busy || opening} value={input}
            aria-describedby="json-table-limits" onChange={event => { resetChoices(); setInput(event.currentTarget.value); setFilename(''); setError(''); clearOpenError(); setFailed(false); }} />
        </label>
        <p className="text-sm" id="json-table-limits">{t('Up to 256 KiB, 500 rows per conversion and 50 columns. Your input stays in this tab.', '최대 256 KiB, 변환당 500행, 50열입니다. 입력은 이 탭 밖으로 전송하지 않습니다.')}</p>
        {choices.length > 0 && <div className="grid gap-1">
          <label htmlFor="json-record-array">{t('Choose the array to convert', '변환할 배열 선택')}</label>
          <select id="json-record-array" className={field} value={choice} disabled={busy || opening} aria-describedby="json-choice-help" onChange={event => {
            setChoice(event.currentTarget.value); resetRange(); setError(''); clearOpenError(); setFailed(false);
          }}>
            <option value="">{t('Select one array', '배열을 선택하세요')}</option>
            {choices.map((item, index) => {
              const needsRange = item.rows > JSON_TABLE_MAX_ROWS;
              return <option key={item.label} value={index}>
                {item.label} ({t(item.rows + ' rows', item.rows + '행')})
                {needsRange && t(' · choose a row range', ' · 행 범위 선택 필요')}
              </option>;
            })}
          </select>
          <p id="json-choice-help" className="text-sm">{t('Only the array you select will be converted.', '선택한 배열만 변환합니다.')}</p>
        </div>}
        {requiresRange && <fieldset className="guide-note grid min-w-0 gap-2" disabled={busy || opening}>
          <legend className="font-semibold">{t('Choose a JSON row range', 'JSON 변환 행 범위 선택')}</legend>
          <p className="text-sm" id="json-range-help" role="status">{t(
            `There are ${rowCount} records. Enter a start and end from 1 to ${rowCount}; include at most ${JSON_TABLE_MAX_ROWS} rows. No rows are silently dropped.`,
            `레코드가 ${rowCount}행 있습니다. 1~${rowCount} 사이의 시작·끝 행을 입력하세요. 한 번에 최대 ${JSON_TABLE_MAX_ROWS}행이고, 선택 없이 잘라내지 않습니다.`,
          )}</p>
          <div className="grid grid-cols-2 gap-2">
            <label className="grid min-w-0 gap-1">{t('First row', '시작 행')}
              <input id="json-range-first" className={field} type="number" min={1} max={rowCount} step={1} inputMode="numeric"
                aria-describedby="json-range-help" value={first} onChange={event => { setFirst(event.currentTarget.value); setError(''); clearOpenError(); }} />
            </label>
            <label className="grid min-w-0 gap-1">{t('Last row', '끝 행')}
              <input id="json-range-last" className={field} type="number" min={1} max={rowCount} step={1} inputMode="numeric"
                aria-describedby="json-range-help" value={last} onChange={event => { setLast(event.currentTarget.value); setError(''); clearOpenError(); }} />
            </label>
          </div>
          {!!first && !!last && !range && <p role="status" className="text-sm">{t('Enter an ordered range of no more than 500 rows.', '시작·끝 순서와 최대 500행 조건을 확인하세요.')}</p>}
        </fieldset>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="guide-button guide-button-primary" disabled={busy || opening || !input.trim() || !canConvertChoice || (requiresRange && !range)}>
            {findArrays
              ? t('Find arrays', '배열 찾기') : t('Convert to Markdown table', '마크다운 표로 변환')}
          </button>
          <button type="button" className="guide-button guide-button-secondary" disabled={busy || opening || !!input.trim()}
            onClick={() => { resetChoices(); setInput((format === 'jsonl' ? jsonLinesExamples : examples)[locale]); setFilename(''); setError(''); clearOpenError(); setFailed(false); }}>{t('Fill with an example', '예제 채우기')}</button>
        </div>
      </form>
      {busy && <p role="status">{t('Reading your file…', '파일을 읽는 중입니다…')}</p>}
      {error && <p role="alert" className="guide-note">{error}</p>}
      {result && <div className="grid min-w-0 gap-2">
        <p role="status" className="text-sm">{previous
          ? t('Showing the previous result. Convert again to update it.', '이전 변환 결과입니다. 새 입력을 변환하면 바뀝니다.')
          : t(result.rows + ' rows · ' + result.columns + ' columns', result.rows + '행 · ' + result.columns + '열')}</p>
        {result.range && <p className="text-sm">{t(
          `Source rows ${result.range.first}–${result.range.last} only`,
          `원본의 ${result.range.first}~${result.range.last}행만 포함`,
        )}</p>}
        <h3 id="json-preview-title" className="font-semibold">{t('Table preview', '표 미리보기')}</h3>
        <p id="json-preview-size" className="text-sm">
          {t(
            `Showing ${result.preview.rows.length} of ${result.rows} rows and ${result.preview.headers.length} of ${result.columns} columns. Copy or download the full table.`,
            `전체 ${result.rows}행·${result.columns}열 중 처음 ${result.preview.rows.length}행·${result.preview.headers.length}열을 표시합니다. 복사하거나 다운로드하면 전체 표를 받을 수 있습니다.`,
          )}{result.preview.clippedCells && t(' Long cells are shortened only here.', ' 긴 셀은 미리보기에서만 줄여 표시합니다.')}
        </p>
        <div role="region" aria-labelledby="json-preview-title" aria-describedby="json-preview-size" tabIndex={0}
          className="min-w-0 overflow-x-auto rounded-lg border focus-visible:outline-2 focus-visible:outline-offset-2">
          <table className="w-full border-collapse text-left text-sm" data-json-table-preview>
            <thead className="bg-[var(--color-sidebar)]"><tr>{result.preview.headers.map((cell, column) =>
              <th key={column} scope="col" aria-label={cell.trim() ? undefined : t(`Column ${column + 1}`, `열 ${column + 1}`)}
                className={previewCell}>{cell}</th>)}</tr></thead>
            <tbody>{result.preview.rows.map((row, index) =>
              <tr key={index}>{row.map((cell, column) =>
                <td key={column} className={previewCell}>{cell}</td>)}</tr>)}</tbody>
          </table>
        </div>
        <details key={result.url}>
          <summary className="cursor-pointer py-2 font-semibold">{t('Show Markdown source', '마크다운 원문 보기')}</summary>
          <label className="grid gap-1">{t('Markdown table result', '마크다운 표 결과')}
            <textarea className={field} id="json-table-output" rows={8} spellCheck={false} readOnly value={result.markdown} />
          </label>
        </details>
        <div className="flex flex-wrap items-start gap-2">
          <button type="button" className="guide-button guide-button-primary disabled:opacity-50"
            data-json-open-editor aria-describedby="json-editor-help" disabled={busy || opening || previous || tooLargeForEditor}
            onClick={() => { if (!reading.current && !locked.current && !previous && !tooLargeForEditor) void openInEditor(result); }}>
            {opening ? t('Saving Markdown…', '마크다운 저장 중…') : t('Open in Korean editor', '편집기에서 열기')}
          </button>
          <a className="guide-button guide-button-secondary" data-json-md-download href={result.url} download={result.name}>{t('Download .md', '.md 다운로드')}</a>
          <CopyMarkdownResult key={result.url} markdown={result.markdown} locale={locale} />
        </div>
        <p id="json-editor-help" className="text-sm">{tooLargeForEditor
          ? t('This table is too large to open directly. Copy or download the full result, or convert a smaller list to edit it.',
            '이 표는 바로 열기에는 너무 큽니다. 전체 결과를 복사하거나 다운로드하고, 바로 편집하려면 배열을 작게 나눠 변환하세요.')
          : t('Opening saves only the converted Markdown as a new document in this browser. The editor is in Korean.',
            '편집기에서 열 때만 변환된 마크다운을 이 브라우저에 새 문서로 저장합니다.')}</p>
        {openError && <p role="alert" className="guide-note">{openError}</p>}
      </div>}
    </section>
  );
}
