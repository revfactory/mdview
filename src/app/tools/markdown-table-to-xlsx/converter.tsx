'use client';

import { useEffect, useRef, useState, type FormEvent, type ChangeEvent } from 'react';
import { analytics } from '@/lib/analytics';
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
type Result = { url: string; sheets: MarkdownWorksheet[] };
const short = (text: string) => text.length > 120 ? text.slice(0, 120) + '…' : text;

export function MarkdownTableToXlsxConverter() {
  const [source, setSource] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result>();
  const [sheetIndex, setSheetIndex] = useState(0);
  const active = result?.sheets[sheetIndex];
  const generation = useRef(0);
  const url = useRef<string | null>(null);

  useEffect(() => () => {
    generation.current++;
    if (url.current) URL.revokeObjectURL(url.current);
  }, []);

  function clearResult() {
    if (url.current) URL.revokeObjectURL(url.current);
    url.current = null;
    setResult(undefined);
    setSheetIndex(0);
  }

  function update(text: string) {
    generation.current++;
    setBusy(false);
    setError('');
    if (source !== text) clearResult();
    setSource(text);
  }

  async function open(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!/\.(md|markdown|txt)$/i.test(file.name)) {
      setError('.md, .markdown, .txt 파일을 선택하세요. 기존 입력은 그대로 두었습니다.');
      return;
    }
    if (file.size > MARKDOWN_TABLE_MAX_BYTES) {
      setError(ERRORS.inputSize + ' 기존 입력은 그대로 두었습니다.');
      return;
    }
    const id = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const content = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      if (id === generation.current) update(content);
    } catch {
      if (id === generation.current) setError('UTF-8 파일을 읽지 못했습니다. 기존 입력은 그대로 두었습니다.');
    } finally {
      if (id === generation.current) setBusy(false);
    }
  }

  async function convert(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const id = ++generation.current;
    setError('');
    clearResult();
    setBusy(true);
    try {
      const { markdownTablesToXlsx } = await import('@/lib/markdown-table-to-xlsx');
      if (id !== generation.current) return;
      const data = await markdownTablesToXlsx(source);
      if (id !== generation.current) return;
      const download = URL.createObjectURL(new Blob([data.bytes], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      }));
      url.current = download;
      setResult({ url: download, sheets: data.sheets });
      if (source !== SAMPLE) analytics.markdownTableXlsxReady();
    } catch (problem) {
      if (id === generation.current) {
        const code = problem instanceof Error && problem.name === 'TableExportError' ? problem.message : '';
        const index = problem && typeof problem === 'object' && 'tableIndex' in problem ? problem.tableIndex : undefined;
        const message = Object.hasOwn(ERRORS, code) ? ERRORS[code as TableExportProblem] : '엑셀 파일을 만들지 못했습니다. 입력은 그대로 두었습니다.';
        setError(typeof index === 'number' ? '표 ' + index + ': ' + message : message);
      }
    } finally {
      if (id === generation.current) setBusy(false);
    }
  }

  return (
    <section className="guide-section grid min-w-0 gap-4" aria-labelledby="md-table-title">
      <h2 id="md-table-title">마크다운 표 붙여넣기 또는 파일 열기</h2>
      <form className="grid gap-4" onSubmit={convert}>
        <div>
          <label htmlFor="md-table-source" className="block font-semibold">마크다운 표 원문</label>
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
                setError(ERRORS.inputSize + ' 기존 입력은 그대로 두었습니다.');
              }
            }}
            onChange={event => {
              if (!markdownExceedsXlsxInputLimit(event.target.value)) update(event.target.value);
              else setError(ERRORS.inputSize);
            }} />
          {(!source || source === SAMPLE) && <button type="button" className="guide-editor-link mt-2" onClick={() => update(SAMPLE)}>예제 채우기</button>}
        </div>
        <div>
          <label htmlFor="md-table-file" className="block font-semibold">또는 UTF-8 파일 열기</label>
          <input id="md-table-file" type="file" accept=".md,.markdown,.txt" onChange={open}
            className="mt-2 block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
        </div>
        <p id="md-table-limits" className="text-sm">최대 12개 표·256 KB · 표마다 제목 포함 501행·50열 · 통합 최대 50,000셀 · 모든 셀은 텍스트</p>
        <button type="submit" disabled={busy} className="guide-button guide-button-primary justify-self-start disabled:opacity-50">엑셀 파일 만들기</button>
      </form>
      <p role="status">{busy ? '처리 중입니다.' : result && active ? (result.sheets.length > 1
        ? '표 ' + result.sheets.length + '개를 시트 ' + result.sheets.length + '개로 변환했습니다.'
        : active.rows.length + '행·' + active.columns + '열을 변환했습니다.') + ' 다운로드할 수 있습니다.' : ''}</p>
      {error && <p role="alert" className="guide-note">{error}</p>}
      {result && active && (
        <div className="grid min-w-0 gap-3">
          <h3 className="font-semibold">셀 내용 미리보기</h3>
          {result.sheets.length > 1 && <div className="grid justify-items-start gap-2">
            <label htmlFor="md-table-sheet" className="font-semibold">미리 볼 시트</label>
            <select id="md-table-sheet" value={sheetIndex} onChange={event => setSheetIndex(Number(event.target.value))}
              className="max-w-full rounded-lg border border-[var(--color-border)] p-3 text-base">
              {result.sheets.map((sheet, i) => <option key={sheet.name} value={i}>{sheet.name} · {sheet.rows.length}행·{sheet.columns}열</option>)}
            </select>
          </div>}
          <p className="text-sm">시트마다 최대 6행·8열을 표시합니다. 긴 셀은 일부만 보여도 다운로드에는 전체 표가 포함됩니다.</p>
          <div className="overflow-x-auto" role="region" aria-label="엑셀 표 미리보기" tabIndex={0}>
            <table className="w-max min-w-full border-collapse text-left text-sm">
              <thead><tr>{active.rows[0].slice(0, 8).map((cell, i) => <th scope="col" key={i} className="border p-2">{short(cell)}</th>)}</tr></thead>
              <tbody>{active.rows.slice(1, 6).map((row, i) => <tr key={i}>{row.slice(0, 8).map((cell, j) => <td key={j} className="border p-2">{short(cell)}</td>)}</tr>)}</tbody>
            </table>
          </div>
          <a href={result.url} download="markdown-table.xlsx" className="guide-button guide-button-primary justify-self-start">.xlsx 다운로드</a>
        </div>
      )}
    </section>
  );
}
