'use client';

import { useEffect, useRef, useState } from 'react';
import { CopyMarkdownResult } from './copy-markdown-result';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { IMPORT_CHUNK_THRESHOLD } from '@/lib/import-document';
import { JSON_TABLE_MAX_BYTES, JSON_TABLE_MAX_ROWS, JsonTableError, jsonToMarkdown, findJsonRecordArrays, type JsonArrayChoice, type JsonTableErrorCode } from '@/lib/json-to-markdown';
import type { ToolLocale } from '@/lib/locale-paths';

const examples = {
  en: '[\n  {"status": "Ready", "code": "00123", "count": 0},\n  {"status": "Review", "code": "00456", "note": "No upload"}\n]',
  ko: '[\n  {"상태": "완료", "코드": "00123", "개수": 0},\n  {"상태": "검토", "코드": "00456", "메모": "파일 업로드 없음"}\n]',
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
type Result = ReturnType<typeof jsonToMarkdown> & { url: string; name: string; source: string; label?: string };
// Bound direct editor handoff separately from conversion and download.
const editorCellLimit = 2_000;
const field = 'block min-w-0 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 font-mono text-sm';

const previewCell = 'min-w-28 whitespace-pre-wrap border p-2 align-top [overflow-wrap:anywhere]';

export function JsonTableConverter({ locale }: { locale: ToolLocale }) {
  const t = (en: string, ko: string) => locale === 'en' ? en : ko;
  const { opening, locked, openInEditor, openError, clearOpenError, discardSavedResult } = useOpenConvertedMarkdown('json', locale);
  const [input, setInput] = useState('');
  const [filename, setFilename] = useState('');
  const [result, setResult] = useState<Result>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const [choices, setChoices] = useState<JsonArrayChoice[]>([]);
  const [choice, setChoice] = useState('');
  const selected = choice === '' ? undefined : choices[Number(choice)];
  const previous = !!result && (failed || input !== result.source || selected?.label !== result.label);
  const tooLargeForEditor = !!result && (result.markdown.length > IMPORT_CHUNK_THRESHOLD || (result.rows + 1) * result.columns > editorCellLimit);
  const canConvertChoice = !!selected && selected.rows <= JSON_TABLE_MAX_ROWS;
  const hasUsableChoice = choices.some(item => item.rows <= JSON_TABLE_MAX_ROWS);
  function resetChoices() {
    setChoices([]);
    setChoice('');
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
      if (!/\.json$/i.test(file.name) || file.size > JSON_TABLE_MAX_BYTES) {
        setError(t('Choose a .json file up to 256 KiB. The previous input was kept.', '256 KiB 이하의 .json 파일을 선택하세요. 이전 입력은 그대로입니다.'));
        setFailed(true);
        return;
      }
      const bytes = await file.arrayBuffer();
      if (!active.current) return;
      const source = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      resetChoices();
      setFilename(file.name);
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
      if (!selected && !choices.length && input.replace(/^\uFEFF/, '').trimStart().startsWith('{')) {
        const found = findJsonRecordArrays(input);
        if (!found.length) throw new JsonTableError('shape');
        setChoices(found);
        return;
      }
      if (choices.length && !canConvertChoice) return;
      const data = jsonToMarkdown(input, selected?.path);
      const url = URL.createObjectURL(new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' }));
      if (download.current) URL.revokeObjectURL(download.current);
      download.current = url;
      discardSavedResult();
      setResult({ ...data, source: input, name: 'json-table.md', label: selected?.label, url });
      setFailed(false);
    } catch (cause) {
      setFailed(true);
      setError(cause instanceof JsonTableError ? t(...errors[cause.code]) :
        t('Could not convert this JSON. Your previous result is unchanged.', '이 JSON을 변환하지 못했습니다. 이전 결과는 그대로입니다.'));
    }
  }

  return (
    <section className="guide-section grid min-w-0 gap-4" aria-labelledby="json-converter-title">
      <h2 id="json-converter-title">{t('Convert your JSON', 'JSON 변환하기')}</h2>
      <form onSubmit={event => { event.preventDefault(); convert(); }} className="grid min-w-0 gap-3">
        <label className="grid gap-1">{t('Open a UTF-8 .json file', 'UTF-8 .json 파일 열기')}
          <input className={field} type="file" accept=".json,application/json" disabled={busy || opening} onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file) void readFile(file);
          }} />
        </label>
        {filename && <p className="break-all text-sm">{t('Input from: ', '입력 파일: ')}<bdi>{filename}</bdi></p>}
        <label className="grid gap-1">{t('Or paste JSON', '또는 JSON 붙여넣기')}
          <textarea className={field} id="json-table-input" rows={8} spellCheck={false} disabled={busy || opening} value={input}
            aria-describedby="json-table-limits" onChange={event => { resetChoices(); setInput(event.currentTarget.value); setFilename(''); setError(''); clearOpenError(); setFailed(false); }} />
        </label>
        <p className="text-sm" id="json-table-limits">{t('Up to 256 KiB, 500 rows and 50 columns. Your input stays in this tab.', '최대 256 KiB, 500행, 50열입니다. 입력은 이 탭 밖으로 전송하지 않습니다.')}</p>
        {choices.length > 0 && <div className="grid gap-1">
          <label htmlFor="json-record-array">{t('Choose the array to convert', '변환할 배열 선택')}</label>
          <select id="json-record-array" className={field} value={choice} disabled={busy || opening || !hasUsableChoice} aria-describedby="json-choice-help" onChange={event => {
            setChoice(event.currentTarget.value); setError(''); clearOpenError(); setFailed(false);
          }}>
            <option value="">{t('Select one array', '배열을 선택하세요')}</option>
            {choices.map((item, index) => {
              const overLimit = item.rows > JSON_TABLE_MAX_ROWS;
              return <option key={item.label} value={index} disabled={overLimit}>
                {item.label} ({t(item.rows + ' rows', item.rows + '행')})
                {overLimit && t(' · over ' + JSON_TABLE_MAX_ROWS + ' rows', ' · ' + JSON_TABLE_MAX_ROWS + '행 초과')}
              </option>;
            })}
          </select>
          <p id="json-choice-help" className="text-sm" role="status">{hasUsableChoice
            ? t('Only the array you select will be converted.', '선택한 배열만 변환합니다.')
            : t(
              'Every array is over ' + JSON_TABLE_MAX_ROWS + ' rows. Paste a smaller list or use a file containing fewer records.',
              '모든 배열이 ' + JSON_TABLE_MAX_ROWS + '행을 넘습니다. 더 짧은 배열을 붙여넣거나 레코드 수를 줄인 파일을 여세요.',
            )}</p>
        </div>}
        <div className="flex flex-wrap gap-2">
          <button type="submit" className="guide-button guide-button-primary" disabled={busy || opening || !input.trim() || (choices.length > 0 && !canConvertChoice)}>
            {!choices.length && input.replace(/^\uFEFF/, '').trimStart().startsWith('{')
              ? t('Find arrays', '배열 찾기') : t('Convert to Markdown table', '마크다운 표로 변환')}
          </button>
          <button type="button" className="guide-button guide-button-secondary" disabled={busy || opening || !!input.trim()}
            onClick={() => { resetChoices(); setInput(examples[locale]); setFilename(''); setError(''); clearOpenError(); setFailed(false); }}>{t('Fill with an example', '예제 채우기')}</button>
        </div>
      </form>
      {busy && <p role="status">{t('Reading your file…', '파일을 읽는 중입니다…')}</p>}
      {error && <p role="alert" className="guide-note">{error}</p>}
      {result && <div className="grid min-w-0 gap-2">
        <p role="status" className="text-sm">{previous
          ? t('Showing the previous result. Convert again to update it.', '이전 변환 결과입니다. 새 입력을 변환하면 바뀝니다.')
          : t(result.rows + ' rows · ' + result.columns + ' columns', result.rows + '행 · ' + result.columns + '열')}</p>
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
