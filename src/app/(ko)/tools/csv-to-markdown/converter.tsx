'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { analytics } from '@/lib/analytics';
import { decodeImportedText } from '@/lib/text-import-encoding';
import { DelimitedTableError, delimitedToMarkdown, detectCsvDelimiter, detectPastedDelimiter, TABLE_MAX_BYTES, type DelimitedMarkdownResult, type TableDelimiter } from '@/lib/delimited-to-markdown';

const delimiterLabels: Record<TableDelimiter, string> = { tsv: '탭', csv: '쉼표(,)', semicolon: '세미콜론(;)' };
type Result = DelimitedMarkdownResult & { url: string; name: string; title: string };

function errorMessage(error: unknown) {
  if (!(error instanceof DelimitedTableError)) return '표를 읽지 못했습니다. 입력은 그대로 두었습니다.';
  switch (error.code) {
    case 'empty': return '표를 붙여넣거나 CSV·TSV·TXT 파일을 선택하세요.';
    case 'size': return '표가 너무 큽니다. 256 KB보다 작게 나누어 변환해 주세요.';
    case 'columns': return '각 행에 열이 2개 이상 50개 이하여야 합니다. 쉼표·세미콜론·탭 중 실제 열 구분 기호를 선택했는지 확인하세요.';
    case 'records': return '표는 데이터 행이 최소 하나 있어야 하며, 제목을 포함해 최대 501행까지 변환할 수 있습니다.';
    case 'shape': return `${error.record}번째 레코드의 열 수가 첫 행(${error.expectedColumns}개)과 다릅니다. 빈 칸까지 같은 열 수를 유지해 주세요.`;
    case 'quote': return `${error.record}번째 레코드의 큰따옴표 짝이나 구분 기호를 확인하세요.`;
    case 'control': return '일반 텍스트가 아닌 제어 문자가 들어 있습니다. 표 파일을 다시 저장해 주세요.';
  }
}

export function TableConverter() {
  const { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked } = useOpenConvertedMarkdown('table');
  const [input, setInput] = useState('');
  const [format, setFormat] = useState<TableDelimiter | 'auto'>('auto');
  const [header, setHeader] = useState(true);
  const [reading, setReading] = useState(false);
  const [pendingKorean, setPendingKorean] = useState<{ bytes: ArrayBuffer; format: TableDelimiter }>();
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<Result>();
  const [stale, setStale] = useState(false);
  const activeUrl = useRef<string | null>(null);
  const preview = useRef<HTMLTextAreaElement>(null);
  const generation = useRef(0);

  useEffect(() => () => {
    generation.current++;
    if (activeUrl.current) URL.revokeObjectURL(activeUrl.current);
  }, []);

  function restart() {
    generation.current++;
    clearOpenError();
    setReading(false);
    setPendingKorean(undefined);
    setError('');
    setStatus('');
    setStale(true);
  }

  async function choose(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file || locked.current) return;
    restart();
    const id = generation.current;
    if (!/\.(csv|tsv|txt)$/i.test(file.name)) {
      setError('CSV·TSV 또는 탭으로 구분된 TXT 파일을 선택하세요. .xlsx 파일은 엑셀 파일 변환 도구에서 여세요.');
      return;
    }
    if (file.size > TABLE_MAX_BYTES) {
      setError('256 KB 이하의 CSV·TSV·TXT 파일을 선택하세요.');
      return;
    }
    setReading(true);
    try {
      const bytes = await file.arrayBuffer();
      if (generation.current !== id) return;
      const fileFormat = /\.csv$/i.test(file.name) ? 'csv' : 'tsv';
      const decoded = decodeImportedText(bytes);
      if (decoded.kind === 'needs-encoding') {
        setPendingKorean({ bytes, format: fileFormat });
        setError('UTF-8로 읽을 수 없습니다. 한글 Windows에서 저장한 파일이라면 CP949로 다시 읽어 보세요.');
      } else if (decoded.kind === 'decoded') {
        applyFileText(decoded.text, fileFormat);
      } else {
        setError('파일의 인코딩이 손상되었거나 지원되지 않습니다. 기존 입력은 그대로 두었습니다.');
      }
    } catch {
      if (generation.current === id) setError('파일을 읽지 못했습니다. 기존 입력은 그대로 두었습니다.');
    } finally {
      if (generation.current === id) setReading(false);
    }
  }

  function applyFileText(value: string, fileFormat: TableDelimiter) {
    if (new TextEncoder().encode(value).byteLength > TABLE_MAX_BYTES) {
      setError('파일을 텍스트로 읽은 결과가 256 KB를 초과합니다. 기존 입력은 그대로 두었습니다.');
      return;
    }
    setInput(value);
    const detected = fileFormat === 'csv' ? detectCsvDelimiter(value) : fileFormat;
    setFormat(detected);
    setStatus(detected === 'semicolon'
      ? '세미콜론(;)으로 구분된 CSV로 읽었습니다. 구분 기호와 첫 행 설정을 확인하고 표를 변환하세요.'
      : '파일을 불러왔습니다. 구분 기호와 첫 행 설정을 확인하고 표를 변환하세요.');
  }

  function retryKorean() {
    if (!pendingKorean || locked.current) return;
    const { bytes, format: fileFormat } = pendingKorean;
    restart();
    const decoded = decodeImportedText(bytes, true);
    if (decoded.kind === 'decoded') applyFileText(decoded.text, fileFormat);
    else setError('CP949로도 읽을 수 없습니다. UTF-8로 다시 저장해 주세요. 기존 입력은 그대로 두었습니다.');
  }

  function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (reading || pendingKorean || locked.current) return;
    generation.current++;
    clearOpenError();
    setError('');
    setStatus('');
    try {
      const delimiter = format === 'auto' ? detectPastedDelimiter(input, header) : format;
      if (delimiter === 'ambiguous' || delimiter === 'unknown') {
        setStale(true);
        setError(!input.trim() ? errorMessage(new DelimitedTableError('empty')) : delimiter === 'ambiguous'
          ? '여러 구분 기호로 해석할 수 있습니다. 원본의 실제 구분 기호를 선택하고 다시 변환하세요.'
          : '구분 기호를 확인하지 못했습니다. 탭·쉼표·세미콜론 중 원본에 맞는 기호를 선택하고 다시 변환하세요.');
        return;
      }
      const data = delimitedToMarkdown(input, delimiter, header);
      const url = URL.createObjectURL(new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' }));
      if (activeUrl.current) URL.revokeObjectURL(activeUrl.current);
      activeUrl.current = url;
      discardSavedResult();
      setResult({ ...data, url, name: 'table.md', title: '마크다운 표' });
      setStale(false);
      setStatus(format === 'auto' ? delimiterLabels[delimiter] + ' 구분 기호로 변환했습니다.' : '마크다운 표가 준비되었습니다.');
      analytics.tableMarkdownReady();
    } catch (err) {
      setStale(true);
      setError(errorMessage(err));
    }
  }

  async function copy() {
    if (!result) return;
    const version = generation.current;
    try {
      await navigator.clipboard.writeText(result.markdown);
      if (generation.current === version) setStatus('마크다운 표를 복사했습니다.');
    } catch {
      if (generation.current !== version) return;
      preview.current?.focus();
      preview.current?.select();
      setStatus(result.markdown.length <= 12000
        ? '자동으로 복사하지 못했습니다. 선택된 텍스트를 복사하거나 파일을 다운로드하세요.'
        : '자동으로 복사하지 못했습니다. 전체 표는 파일로 다운로드하세요.');
    }
  }

  return (
    <section className="guide-section grid gap-4" aria-labelledby="table-converter-title">
      <h2 id="table-converter-title">셀을 붙여넣거나 파일 선택</h2>
      <form className="grid gap-4" onSubmit={convert} aria-describedby="table-converter-limits">
        <fieldset disabled={opening} className="grid min-w-0 gap-4">
          <div>
            <label htmlFor="table-source" className="block font-semibold">스프레드시트 셀 또는 CSV 텍스트</label>
            <textarea id="table-source" rows={7} value={input} spellCheck={false}
              onPaste={(event) => {
                if (locked.current) { event.preventDefault(); return; }
                const text = event.clipboardData.getData('text/plain');
                const field = event.currentTarget;
                const total = input.length - (field.selectionEnd - field.selectionStart) + text.length;
                if (total > TABLE_MAX_BYTES) {
                  event.preventDefault();
                  setError('붙여넣을 표가 너무 큽니다. 기존 입력은 그대로 두었습니다.');
                }
              }}
              onChange={(event) => {
                if (locked.current) return;
                const text = event.target.value;
                if (text.length > TABLE_MAX_BYTES) {
                  setError('표가 너무 큽니다. 기존 입력은 그대로 두었습니다.');
                  return;
                }
                restart();
                setInput(text);
              }}
              className="mt-2 block w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-base" />
          </div>
          <div>
            <label htmlFor="table-file" className="block font-semibold">또는 CSV·TSV·TXT 파일 열기</label>
            <input id="table-file" type="file" accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain" onChange={choose}
              className="mt-2 block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
          </div>
          {pendingKorean && <div className="flex flex-wrap gap-3">
            <button type="button" className="guide-button guide-button-secondary" onClick={retryKorean}>한글 Windows 인코딩(CP949)으로 다시 읽기</button>
            <button type="button" className="guide-button guide-button-secondary" onClick={() => { if (!locked.current) restart(); }}>파일 읽기 취소</button>
          </div>}
          <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
            <label className="flex items-center gap-2 font-semibold">구분 기호
              <select value={format} onChange={event => { if (locked.current) return; restart(); const value = event.target.value; setFormat(value === 'csv' || value === 'semicolon' || value === 'tsv' ? value : 'auto'); }}
                className="min-h-11 max-w-full rounded-lg border border-[var(--color-border)] px-3 py-2 text-base">
                <option value="auto">자동 감지</option><option value="tsv">탭 (TSV)</option><option value="csv">쉼표 (CSV)</option><option value="semicolon">세미콜론 (;)</option>
              </select>
            </label>
            <label className="flex items-center gap-2 py-2"><input type="checkbox" checked={header}
              onChange={event => { if (locked.current) return; restart(); setHeader(event.target.checked); }} />첫 행을 제목으로 사용</label>
          </div>
          <p id="table-converter-limits" className="text-sm">UTF-8 · BOM이 있는 UTF-16 · CP949(다시 읽기) · 최대 256 KB · 제목 포함 501행 · 2~50열</p>
          <button type="submit" disabled={reading || !!pendingKorean} className="guide-button guide-button-primary justify-self-start disabled:opacity-50">마크다운 표로 변환</button>
        </fieldset>
      </form>
      <p role="status">{reading ? '파일을 읽는 중입니다.' : status}</p>
      {error && <p role="alert" className="guide-note">{error}</p>}
      {result && <div className="grid min-w-0 gap-3">
        {stale && <p className="guide-note">아래는 이전에 변환한 표입니다. 새 입력을 반영하려면 다시 변환하세요.</p>}
        {result.normalizedWhitespaceCells > 0 && <p className="guide-note">표 형식에 맞춰 셀 안의 줄바꿈이나 탭을 공백으로 바꿨습니다.</p>}
        <div>
          <label htmlFor="table-result" className="block font-semibold">마크다운 결과</label>
          <textarea id="table-result" ref={preview} rows={8} readOnly value={result.markdown.slice(0, 12000)}
            className="mt-2 block w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-sm" />
          {result.markdown.length > 12000 && <p className="text-sm">미리보기는 처음 12,000자입니다. 복사와 다운로드에는 변환된 전체 표가 들어 있습니다.</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          <button type="button" className="guide-button guide-button-secondary" onClick={copy}>마크다운 전체 복사</button>
          <a href={result.url} download="table.md" className="guide-button guide-button-primary">.md 다운로드</a>
          <button type="button" disabled={stale || reading || opening}
            onClick={() => { if (!stale && !reading) void openInEditor(result); }}
            className="guide-button guide-button-secondary disabled:opacity-50" aria-describedby="table-edit-storage">
            {opening ? '문서를 저장하는 중…' : '편집기에서 열기'}
          </button>
        </div>
        <p id="table-edit-storage" className="text-sm">편집기에서 열 때만 현재 브라우저의 새 문서로 저장합니다.</p>
        {openError && <p role="alert" className="guide-note">{openError}</p>}
      </div>}
    </section>
  );
}
