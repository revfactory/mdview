'use client';

import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { analytics } from '@/lib/analytics';
import { CopyMarkdownResult } from '@/components/growth/copy-markdown-result';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { delimitedToMarkdown, DelimitedTableError, type DelimitedMarkdownResult } from '@/lib/delimited-to-markdown';
import Link from 'next/link';
import { markdownXlsxLimitReport, type MarkdownXlsxLimitReport } from '@/lib/markdown-xlsx-limits';
import type { XlsxWorkbook } from '@/lib/xlsx-to-markdown';
import { XLSX_ALL_SHEET_LIMIT, workbookToMarkdown, XlsxSheetConversionError } from '@/lib/xlsx-workbook-markdown';

type Output = DelimitedMarkdownResult & { url: string; missingFormulas: number; merged: boolean; name: string; title: string; range?: string; reverseLimits: MarkdownXlsxLimitReport; workbook?: { converted: number; empty: number; singleRow: number } };
function errorText(err: unknown): string {
  if (err instanceof XlsxSheetConversionError) return `표시된 시트 ${err.position}번째: ${errorText(err.cause)} 통합 문서 대신 시트 하나씩 변환할 수 있습니다.`;
  const message = err instanceof Error ? err.message : '';
  if (message === 'XLSX_WORKBOOK_LIMIT') return '통합 문서 결과가 1 MiB를 초과하거나 표시된 워크시트가 12개를 넘습니다. 시트 하나씩 변환하세요.';
  if (message === 'XLSX_TYPE') return '매크로가 없는 .xlsx 통합 문서를 선택하세요. .xls와 .xlsm은 지원하지 않습니다.';
  if (message === 'XLSX_LIMIT' || err instanceof DelimitedTableError && err.code === 'size') return '파일 또는 표가 너무 큽니다. 작은 시트로 나누거나 셀 범위를 복사해 주세요.';
  if (message === 'XLSX_HIDDEN_ALIAS') return '표시된 시트와 숨긴 시트가 같은 데이터를 가리킵니다. 엑셀에서 시트 구성을 확인해 다시 저장하세요.';
  if (message === 'XLSX_HIDDEN') return '숨긴 행이나 열이 있는 시트입니다. 내보낼 범위를 복사하거나 숨김을 확인한 뒤 다시 시도하세요.';
  if (message === 'XLSX_EMPTY') return '변환할 수 있는 시트나 데이터가 없습니다.';
  if (err instanceof DelimitedTableError && err.code === 'columns') return '표에 최소 1열이 필요합니다.';
  if (err instanceof DelimitedTableError && err.code === 'records') return '시트가 한 행뿐이면 첫 행을 제목으로 사용 옵션을 끄세요.';
  if (err instanceof DelimitedTableError && err.code === 'control') return '시트에 일반 텍스트로 옮길 수 없는 제어 문자가 있습니다.';
  if (message === 'DOCX_BROWSER') return '이 브라우저에서는 파일 압축을 풀 수 없습니다. 최신 브라우저를 사용해 주세요.';
  return '엑셀 파일을 읽지 못했습니다. 파일이 손상되었거나 암호화되었거나 지원하지 않는 형식일 수 있습니다.';
}

export function XlsxTableConverter() {
  const { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked } = useOpenConvertedMarkdown('xlsx');
  const job = useRef<AbortController | null>(null);
  const url = useRef<string | null>(null);
  const [workbook, setWorkbook] = useState<XlsxWorkbook>();
  const [sheet, setSheet] = useState(0);
  const [allSheets, setAllSheets] = useState(false);
  const [header, setHeader] = useState(true);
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

  function restart() {
    job.current?.abort();
    const controller = new AbortController();
    job.current = controller;
    clearOpenError();
    setError('');
    setStatus('');
    setStale(true);
    setBusy(true);
    return controller;
  }

  function finish(controller: AbortController) {
    if (job.current === controller) {
      job.current = null;
      setBusy(false);
    }
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || locked.current) return;
    const controller = restart();
    setWorkbook(undefined);
    setSheet(0);
    setAllSheets(false);
    try {
      const { openXlsxFile } = await import('@/lib/xlsx-to-markdown');
      const book = await openXlsxFile(file, controller.signal);
      if (job.current !== controller) return;
      setWorkbook(book);
      setStatus('엑셀 파일을 열었습니다. 변환할 시트를 선택하세요.');
    } catch (err) {
      if (job.current === controller) setError(errorText(err));
    } finally { finish(controller); }
  }

  async function convert() {
    if (!workbook || job.current || locked.current) return;
    const controller = restart();
    try {
      let result: Omit<Output, 'url'>;
      if (allSheets) {
        const converted = await workbookToMarkdown(workbook, header, controller.signal);
        const name = '엑셀 통합 문서';
        result = { ...converted, name, title: name, workbook: { converted: converted.converted, empty: converted.empty, singleRow: converted.singleRow } };
      } else {
        const data = await workbook.load(sheet, controller.signal);
        if (job.current !== controller) return;
        const name = workbook.sheets[sheet].name;
        const title = name.replace(/[\u0000-\u001f\u007f/\\]/g, '').trim().slice(0, 120) || '엑셀 표';
        const parsed = delimitedToMarkdown(data.csv, 'csv', header, { allowSingleColumn: true });
        const bytes = new TextEncoder().encode(parsed.markdown).byteLength;
        const reverseLimits = markdownXlsxLimitReport(bytes, [{ bytes, rows: data.rows + Number(parsed.syntheticHeaders), columns: data.columns }]);
        result = { ...data, ...parsed, reverseLimits, name, title };
      }
      if (job.current !== controller) return;
      const next = URL.createObjectURL(new Blob([result.markdown], { type: 'text/markdown;charset=utf-8' }));
      if (url.current) URL.revokeObjectURL(url.current);
      url.current = next;
      const name = workbook.sheets[sheet].name;
      const title = name.replace(/[\u0000-\u001f\u007f/\\]/g, '').trim().slice(0, 120) || '엑셀 표';
      discardSavedResult();
      setOutput({ ...result, url: next });
      setStale(false);
      setStatus(allSheets ? '통합 문서 마크다운을 내려받을 수 있습니다.' : '마크다운 표를 내려받을 수 있습니다.');
      analytics.xlsxMarkdownReady();
    } catch (err) {
      if (job.current === controller) setError(errorText(err));
    } finally { finish(controller); }
  }

  return (
    <section className="guide-section grid gap-4" aria-labelledby="xlsx-converter">
      <h2 id="xlsx-converter">엑셀 파일을 열고 시트 선택</h2>
      <div>
        <label htmlFor="xlsx-file" className="block font-semibold">엑셀 파일 (.xlsx)</label>
        <input id="xlsx-file" type="file" accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="mt-2 block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base"
          aria-describedby="xlsx-limits" onChange={choose} disabled={opening} />
        <p id="xlsx-limits" className="mt-2 text-sm">최대 8 MB · 시트당 제목 포함 501행·최대 50열 · .xls·.xlsm 미지원</p>
      </div>
      {workbook && <form className="grid justify-items-start gap-3" onSubmit={event => { event.preventDefault(); void convert(); }}>
        {workbook.sheets.length > 1 && <label className="flex items-center gap-2 py-2">
          <input type="checkbox" checked={allSheets} disabled={busy || opening || workbook.sheets.length > XLSX_ALL_SHEET_LIMIT}
            aria-describedby="xlsx-all-limits"
            onChange={event => { if (locked.current) return; clearOpenError(); setAllSheets(event.target.checked); setStale(true); setError(''); setStatus(''); }} />표시된 시트를 한 문서로 변환
        </label>}
        {workbook.sheets.length > 1 && <p id="xlsx-all-limits" className="text-sm">
          최대 12개 시트 · 결과 1 MiB · 빈 시트 제외 · 숨긴 행·열이 있는 시트는 전체 변환 불가
        </p>}
        {!allSheets && <>
        <label htmlFor="xlsx-sheet" className="font-semibold">변환할 시트</label>
        <select id="xlsx-sheet" value={sheet} disabled={busy || opening}
          className="max-w-full rounded-lg border border-[var(--color-border)] p-2 text-base"
          onChange={event => { if (locked.current) return; clearOpenError(); setSheet(Number(event.target.value)); setStale(true); setError(''); setStatus(''); }}>
          {workbook.sheets.map(({ name }, i) => <option key={i} value={i}>{name}</option>)}
        </select>
        </>}
        <label className="flex items-center gap-2 py-2">
          <input type="checkbox" checked={header} disabled={busy || opening}
            onChange={event => { if (locked.current) return; clearOpenError(); setHeader(event.target.checked); setStale(true); setError(''); setStatus(''); }} />첫 행을 제목으로 사용
        </label>
        <button type="submit" disabled={busy || opening} className="guide-button guide-button-primary disabled:opacity-50">{allSheets ? '통합 문서를 마크다운으로 변환' : '마크다운 표로 변환'}</button>
      </form>}
      {busy && <button type="button" className="guide-button guide-button-secondary justify-self-start"
        onClick={() => {
          job.current?.abort();
          job.current = null;
          setBusy(false);
          setStatus('취소했습니다.');
        }}>취소</button>}
      <p role="status">{busy ? '파일을 읽는 중입니다.' : status}</p>
      {error && <p role="alert" className="guide-note">{error}</p>}
      {output && <div className="grid min-w-0 gap-3">
        {stale && <p className="guide-note">아래는 이전 변환 결과입니다. 현재 선택을 반영하려면 다시 변환하세요.</p>}
        {output.workbook
          ? <p className="break-all font-semibold">시트 {output.workbook.converted}개를 한 문서로 변환했습니다.{output.workbook.empty > 0 && ` 빈 시트 ${output.workbook.empty}개는 제외했습니다.`}{output.workbook.singleRow > 0 && ` 한 행만 있는 시트 ${output.workbook.singleRow}개는 열 이름을 추가해 원래 행을 보존했습니다.`}</p>
          : <p className="break-all font-semibold">{output.name} 시트 · <span data-xlsx-range>{output.range}</span></p>}
        {!!(output.missingFormulas || output.merged || output.normalizedWhitespaceCells) && <p className="guide-note">
          {output.missingFormulas > 0 && `저장된 결과가 없는 수식 셀 ${output.missingFormulas}개는 빈 칸으로 남겼습니다. `}
          {output.merged && '병합 셀은 펼치지 않았습니다. '}
          {output.normalizedWhitespaceCells > 0 && '셀 안의 줄바꿈과 탭은 공백으로 바꿨습니다.'}
        </p>}
        <p className="text-sm">엑셀의 표시 형식은 적용하지 않습니다. 날짜·백분율·앞자리 0이 있는 코드가 엑셀 화면과 다르게 보일 수 있습니다. 화면에 보이는 값이 중요하면 <Link href="/tools/csv-to-markdown" className="guide-editor-link">셀을 복사해 붙여넣은 뒤</Link> 미리보기에서 확인하세요.</p>
        {!stale && <CopyMarkdownResult key={output.url} markdown={output.markdown} disabled={opening}
          onCopied={() => analytics.officeMarkdownCopied('xlsx')} />}
        <div>
          <label htmlFor="xlsx-result" className="block font-semibold">마크다운 미리보기</label>
          <textarea id="xlsx-result" rows={8} readOnly value={output.markdown.slice(0, 12000)}
            className="mt-2 block w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-sm" />
          {output.markdown.length > 12000 && <p className="text-sm">미리보기는 처음 12,000자이며, .md 파일에는 전체 결과가 들어 있습니다.</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={output.url} download={output.workbook ? "workbook.md" : "table.md"} className="guide-button guide-button-primary">.md 다운로드</a>
          <button type="button" disabled={busy || stale || opening}
            onClick={() => { if (!job.current && !stale) void openInEditor(output); }}
            className="guide-button guide-button-secondary disabled:opacity-50" aria-describedby="xlsx-edit-storage">
            {opening ? '문서를 저장하는 중…' : '편집기에서 열기'}
          </button>
        </div>
        {(output.reverseLimits.bytes || output.reverseLimits.cells || output.reverseLimits.rows) && <p className="guide-note" data-xlsx-reverse-limit>
          .md 파일은 전체를 받을 수 있습니다. 다만 <Link href="/tools/markdown-table-to-xlsx" className="guide-editor-link">다시 엑셀로 변환</Link>할 때는{' '}
          {[output.reverseLimits.bytes && '256 KB', output.reverseLimits.cells && '전체 50,000셀', output.reverseLimits.rows && '표당 501행'].filter(Boolean).join(', ')} 제한을 넘습니다.{' '}
          {output.workbook && output.reverseLimits.sheetsOverLimit === 0
            ? '필요한 시트를 하나씩 골라 .md로 받으세요.'
            : '제한을 넘는 표는 행 또는 열을 나눠 변환하세요.'}
        </p>}
        <p id="xlsx-edit-storage" className="text-sm">편집기에서 열 때만 현재 브라우저의 새 문서로 저장합니다.</p>
        {openError && <p role="alert" className="guide-note">{openError}</p>}
      </div>}
    </section>
  );
}
