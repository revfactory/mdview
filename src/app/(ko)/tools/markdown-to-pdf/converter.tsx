'use client';

import { Fragment, useEffect, useRef, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import { analytics } from '@/lib/analytics';
import { PRINT_FILE_PATTERN, PRINT_INPUT_MAX, type PrintDocument, type PrintNode, type PrintReply } from '@/lib/markdown-print-input';

const control = 'block w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] p-3 text-base';
function elements(nodes: PrintNode[]): ReactNode {
  return nodes.map((node, i) => {
    if (typeof node === 'string') return <Fragment key={i}>{node}</Fragment>;
    const children = elements(node.children);
    // Keep the view's own explicit allowlist, independent of the Worker's parser.
    switch (node.tag) {
      case 'h1': return <h1 key={i}>{children}</h1>;
      case 'h2': return <h2 key={i}>{children}</h2>;
      case 'h3': return <h3 key={i}>{children}</h3>;
      case 'h4': return <h4 key={i}>{children}</h4>;
      case 'h5': return <h5 key={i}>{children}</h5>;
      case 'h6': return <h6 key={i}>{children}</h6>;
      case 'p': return <p key={i}>{children}</p>;
      case 'strong': return <strong key={i}>{children}</strong>;
      case 'em': return <em key={i}>{children}</em>;
      case 'del': return <del key={i}>{children}</del>;
      case 'code': return <code key={i}>{children}</code>;
      case 'pre': return <pre key={i}>{children}</pre>;
      case 'blockquote': return <blockquote key={i}>{children}</blockquote>;
      case 'ol': return <ol key={i} start={node.start}>{children}</ol>;
      case 'ul': return <ul key={i}>{children}</ul>;
      case 'li': return <li key={i}>{children}</li>;
      case 'table': return <table key={i}>{children}</table>;
      case 'thead': return <thead key={i}>{children}</thead>;
      case 'tbody': return <tbody key={i}>{children}</tbody>;
      case 'tr': return <tr key={i}>{children}</tr>;
      case 'th': return <th key={i}>{children}</th>;
      case 'td': return <td key={i}>{children}</td>;
      case 'hr': return <hr key={i} />;
      case 'br': return <br key={i} />;
      case 'span': return <span key={i}>{children}</span>;
    }
  });
}

const fileError = 'UTF-8로 저장한 256 KB 이하의 .md, .markdown, .txt 파일을 선택해 주세요.';
type Status = 'reading' | 'preparing';

export function MarkdownPrintConverter() {
  const [input, setInput] = useState('');
  const [ready, setReady] = useState<PrintDocument>();
  const [status, setStatus] = useState<Status>();
  const [error, setError] = useState('');
  const worker = useRef<Worker | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const generation = useRef(0);

  function stop() {
    worker.current?.terminate();
    worker.current = null;
    clearTimeout(timer.current);
    timer.current = undefined;
  }
  useEffect(() => () => { generation.current++; stop(); }, []);

  function reset() {
    stop();
    setStatus(undefined);
    setReady(undefined);
    setError('');
    return ++generation.current;
  }
  async function read(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (!file) return;
    const id = reset();
    if (!PRINT_FILE_PATTERN.test(file.name) || file.size > PRINT_INPUT_MAX) {
      setError(fileError + ' 기존 입력은 그대로 두었습니다.');
      return;
    }
    setStatus('reading');
    try {
      const text = new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer());
      if (id !== generation.current) return;
      if (!text.trim()) { setError('빈 파일입니다. 기존 입력은 그대로 두었습니다.'); return; }
      setInput(text);
    } catch {
      if (id === generation.current) setError(fileError + ' 기존 입력은 그대로 두었습니다.');
    } finally {
      if (id === generation.current) setStatus(undefined);
    }
  }
  function prepare(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const id = reset();
    if (!input.trim()) { setError('변환할 마크다운을 입력해 주세요.'); return; }
    if (input.length > PRINT_INPUT_MAX || new TextEncoder().encode(input).length > PRINT_INPUT_MAX) {
      setError('UTF-8 기준 256 KB 이하로 나누어 다시 시도해 주세요.');
      return;
    }
    function fail(message: string) {
      if (id !== generation.current) return;
      reset();
      setError(message);
    }
    try {
      const job = new Worker(new URL('../../../../workers/markdown-print.worker.ts', import.meta.url));
      worker.current = job;
      job.onmessage = (event: MessageEvent<PrintReply>) => {
        if (id !== generation.current || !event.isTrusted || event.origin !== '' || event.source !== null) return;
        const { data } = event;
        if ('error' in data) {
          fail(data.error === 'empty' ? '인쇄할 내용을 찾지 못했습니다.' : data.error === 'limit'
            ? '표나 목록이 너무 크거나 복잡합니다. 문서를 나누어 다시 시도해 주세요.'
            : '인쇄용 문서를 만들지 못했습니다. 기존 입력은 그대로 두었습니다.');
          return;
        }
        stop();
        setStatus(undefined);
        setReady(data);
        analytics.markdownPrintReady();
      };
      job.onerror = () => fail('이 브라우저에서 인쇄용 문서를 준비하지 못했습니다.');
      job.onmessageerror = () => fail('문서 결과를 읽지 못했습니다.');
      timer.current = setTimeout(() => fail('문서를 읽는 데 너무 오래 걸립니다. 문서를 나누어 다시 시도해 주세요.'), 12_000);
      setStatus('preparing');
      job.postMessage(input);
    } catch {
      fail('이 브라우저에서 변환을 시작하지 못했습니다.');
    }
  }
  return (
    <>
      <section className="guide-section md-print-screen" aria-labelledby="md-print-input-heading">
        <h2 id="md-print-input-heading">마크다운 입력</h2>
        <form onSubmit={prepare} className="grid gap-3">
          <label className="grid gap-1">마크다운 파일 선택
            <input className={control} type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" onChange={read} />
          </label>
          <label className="grid gap-1">파일 내용 또는 붙여넣기
            <textarea className={control + ' min-h-40 resize-y font-mono'} value={input}
              onChange={event => { reset(); setInput(event.currentTarget.value); }}
              aria-describedby="md-print-input-limit" placeholder="# 회의 요약" />
          </label>
          <p id="md-print-input-limit" className="text-sm">UTF-8 기준 최대 256 KB. 입력은 브라우저에 저장하거나 서버로 보내지 않습니다.</p>
          <div className="flex flex-wrap gap-3">
            <button className="guide-button guide-button-primary" type="submit" disabled={!!status}>인쇄 미리보기 만들기</button>
            {status && <button className="guide-button guide-button-secondary" type="button" onClick={() => { reset(); }}>취소</button>}
          </div>
          <p role="status" className="text-sm">{status === 'reading' ? '파일을 읽는 중…' : status === 'preparing'
            ? '미리보기를 준비하는 중…' : ready ? '인쇄 미리보기가 준비되었습니다.' : ''}</p>
          {error && <p role="alert">{error}</p>}
        </form>
      </section>
      {ready && (
        <section className="guide-section md-print-result" aria-label="인쇄 미리보기">
          <div className="md-print-screen">
            <h2>인쇄 미리보기</h2>
            <p>인쇄 창의 대상을 ‘PDF로 저장’으로 바꿔 주세요. 버튼을 눌러도 파일이 자동으로 내려받아지지 않습니다.</p>
            {ready.hasFallback && <p className="guide-note">이미지는 대체 글자로, 링크와 HTML은 활성화하지 않고 글자로 표시했습니다.</p>}
            <button className="guide-button guide-button-primary" type="button" onClick={() => {
              try { window.print(); analytics.markdownPrintClick(); }
              catch { setError('인쇄 창을 열지 못했습니다. 브라우저의 인쇄 메뉴를 이용해 주세요.'); }
            }}>인쇄 창 열기</button>
          </div>
          <article className="md-print-paper">{elements(ready.nodes)}</article>
        </section>
      )}
    </>
  );
}
