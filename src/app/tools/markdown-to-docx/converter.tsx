'use client';

import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { analytics } from '@/lib/analytics';
import { checkDocxInput, DOCX_FILE_PATTERN, DOCX_MAX_INPUT, DOCX_MIME, docxFilename } from '@/lib/docx-input';

const field = 'block w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-base';
const limitMessage = '파일은 UTF-8 기준 256 KB 이하로 준비해 주세요.';
const exampleFilename = 'MDView-회의록-예제.md';
const example = `# 주간 회의록

**결정:** 다음 주에 시범 운영을 시작합니다.

| 항목 | 담당 | 코드 |
| --- | --- | --- |
| 사용자 안내 | 지수 | 00123 |
| 사용 현황 확인 | 유진 | 00456 |

## 다음 할 일

1. 안내 문구 검토
2. 첫 사용 테스트
`;

type Ready = { url: string; name: string; hasFallback: boolean; isExample: boolean };
type WorkerResult = { bytes: ArrayBuffer; hasFallback: boolean } | { error: string };

export function DocxConverter() {
  const [input, setInput] = useState('');
  const [fileName, setFileName] = useState<string>();
  const [busy, setBusy] = useState<'reading' | 'converting'>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [ready, setReady] = useState<Ready>();
  const generation = useRef(0);
  const worker = useRef<Worker | null>(null);
  const objectUrl = useRef<string | null>(null);

  useEffect(() => () => {
    ++generation.current;
    worker.current?.terminate();
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
  }, []);

  function restartOperation() {
    const id = ++generation.current;
    worker.current?.terminate();
    worker.current = null;
    setBusy(undefined);
    setError('');
    setNotice('');
    return id;
  }

  function clearResult() {
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    setReady(undefined);
  }

  async function selectFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const id = restartOperation();
    if (!DOCX_FILE_PATTERN.test(file.name)) {
      setError('.md, .markdown, .txt 파일을 선택해 주세요. 기존 입력은 그대로 두었습니다.');
      return;
    }
    if (file.size > DOCX_MAX_INPUT) {
      setError(limitMessage + ' 기존 입력은 그대로 두었습니다.');
      return;
    }
    setBusy('reading');
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      if (id !== generation.current) return;
      if (!text.trim()) {
        setError('비어 있는 파일입니다. 기존 입력은 그대로 두었습니다.');
        return;
      }
      clearResult();
      setInput(text);
      setFileName(file.name);
      setNotice('파일을 불러왔습니다.');
    } catch {
      if (id === generation.current) setError('파일을 읽을 수 없습니다. UTF-8로 저장한 파일을 다시 선택해 주세요. 기존 입력은 그대로 두었습니다.');
    } finally {
      if (id === generation.current) setBusy(undefined);
    }
  }

  function convert(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!busy) startConversion(input, fileName, false);
  }

  function startConversion(source: string, sourceName: string | undefined, isExample: boolean) {
    const id = restartOperation();
    if (!source.trim()) {
      setError('변환할 마크다운을 입력해 주세요.');
      return;
    }
    try {
      checkDocxInput(source);
    } catch {
      setError(limitMessage);
      return;
    }
    const fail = (message: string) => {
      if (id !== generation.current) return;
      restartOperation();
      setError(message);
    };
    try {
      const job = new Worker(new URL('../../../workers/markdown-to-docx.worker.ts', import.meta.url));
      worker.current = job;
      job.onmessage = ({ data }: MessageEvent<WorkerResult>) => {
        if (id !== generation.current) return;
        if ('error' in data) {
          fail(data.error === 'limit' ? '문서 구조가 너무 복잡합니다. 표나 목록을 나누고 다시 변환해 주세요.'
            : data.error === 'empty' ? '변환할 본문을 찾지 못했습니다.' : 'Word 파일을 만들지 못했습니다. 입력은 그대로 두었습니다.');
          return;
        }
        try {
          const url = URL.createObjectURL(new Blob([data.bytes], { type: DOCX_MIME }));
          if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
          objectUrl.current = url;
          setReady({ url, name: docxFilename(sourceName), hasFallback: data.hasFallback, isExample });
          setNotice(isExample ? '예제 변환을 완료했습니다. Word에서 제목과 표를 편집해 보세요.'
            : '변환이 완료되었습니다. Word 파일을 받을 수 있습니다.');
          setBusy(undefined);
          job.terminate();
          worker.current = null;
          if (!isExample) analytics.docxReady();
        } catch {
          fail('Word 파일을 준비하지 못했습니다. 입력은 그대로 두었습니다.');
        }
      };
      job.onerror = () => fail('브라우저에서 변환을 시작하지 못했습니다. 입력은 그대로 두었습니다.');
      job.onmessageerror = () => fail('변환 결과를 읽을 수 없습니다. 입력은 그대로 두었습니다.');
      job.postMessage(source);
      setBusy('converting');
    } catch {
      fail('이 브라우저에서는 변환을 시작할 수 없습니다. 입력은 그대로 두었습니다.');
    }
  }

  return (
    <form className="guide-section grid gap-4" onSubmit={convert} aria-label="마크다운 Word 변환">
      {!input && <div className="guide-note grid gap-2" aria-labelledby="docx-example-heading">
        <h2 id="docx-example-heading">파일 없이 먼저 써보기</h2>
        <p>가상 회의록의 제목, 번호 목록, 표가 실제 Word 파일로 바뀌는지 확인해 보세요. 예제는 입력란을 채우지 않습니다.</p>
        <button type="button" className="guide-button guide-button-secondary w-fit disabled:opacity-50" disabled={!!busy}
          onClick={() => startConversion(example, exampleFilename, true)}>회의록 예제를 Word로 변환</button>
        {ready?.isExample && <a className="guide-button guide-button-secondary w-fit" href={ready.url} download={ready.name}>
          예제 Word 파일 받기 (.docx)
        </a>}
      </div>}
      <div>
        <label htmlFor="docx-source" className="mb-2 block text-sm font-semibold">마크다운 붙여넣기</label>
        <textarea id="docx-source" className={field + ' min-h-56 resize-y font-mono'} value={input}
          spellCheck={false} aria-describedby="docx-help"
          placeholder={'# 회의록\n\n- 결정 사항\n- 다음 할 일'}
          onChange={(event) => { restartOperation(); clearResult(); setInput(event.target.value); }} />
      </div>
      <div>
        <label htmlFor="docx-file" className="mb-2 block text-sm font-semibold">또는 파일 열기</label>
        <input className={field + ' min-w-0'} id="docx-file" type="file" accept=".md,.markdown,.txt" aria-describedby="docx-help" onChange={selectFile} />
        <p id="docx-help" className="mt-2 text-sm">.md, .markdown, .txt 한 개 · UTF-8 · 최대 256 KB</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button className="guide-button guide-button-primary disabled:opacity-50" type="submit" disabled={!!busy || !input.trim()}>
          Word로 변환
        </button>
        {busy && <button className="guide-button guide-button-secondary" type="button" onClick={() => {
          restartOperation();
          setNotice('취소했습니다. 입력은 그대로 두었습니다.');
        }}>취소</button>}
        {ready && !ready.isExample && <a className="guide-button guide-button-secondary" href={ready.url} download={ready.name}>Word 파일 받기 (.docx)</a>}
      </div>
      <p className="text-sm" role="status">{busy === 'reading' ? '파일을 읽는 중…' : busy === 'converting' ? 'Word 파일을 만드는 중…' : notice}</p>
      {error && <p className="rounded-lg border border-red-500/50 px-3 py-2 text-sm" role="alert">{error}</p>}
      {ready?.hasFallback && <p className="guide-note text-sm">원문에 이미지, 링크 또는 HTML 등 그대로 옮길 수 없는 요소가 있어 글자로 표시했습니다. 그림이나 링크가 필요한 경우 결과에서 다시 추가해 주세요.</p>}
    </form>
  );
}
