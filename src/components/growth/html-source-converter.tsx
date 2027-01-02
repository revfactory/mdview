'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { CopyMarkdownResult } from './copy-markdown-result';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { readHtmlSourceFile } from '@/lib/html-source-file';
import { markdownExportFilename } from '@/lib/docx-input';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import type { ToolLocale } from '@/lib/locale-paths';

const examples = {
  en: '<h1>Project notes</h1>\n<p>Keep <strong>00123</strong> exactly as written.</p>\n<ul><li>Review the draft</li><li>Share the result</li></ul>',
  ko: '<h1>프로젝트 노트</h1>\n<p>문서 번호 <strong>00123</strong>을 그대로 유지합니다.</p>\n<ul><li>초안 검토</li><li>결과 공유</li></ul>',
};
type Result = { markdown: string; simplifiedTable: boolean; addedTableHeaders: boolean; keptListNumbers: boolean; url: string; name: string; title: string; source: string; fileName?: string };

export function HtmlSourceConverter({ locale }: { locale: ToolLocale }) {
  const t = (en: string, ko: string) => locale === 'en' ? en : ko;
  const { opening, locked, openInEditor, openError, clearOpenError, discardSavedResult } = useOpenConvertedMarkdown('html', locale);
  const [source, setSource] = useState('');
  const [result, setResult] = useState<Result>();
  const [error, setError] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dropActive, setDropActive] = useState(false);
  const urlRef = useRef('');
  const fileRef = useRef<HTMLInputElement>(null);
  const pending = useRef(false);
  const active = useRef(false);
  useEffect(() => {
    active.current = true;
    return () => {
      active.current = false;
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  function onFileChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void convert(file);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    setDropActive(false);
    if (pending.current || locked.current) return;
    const selection = readLocalFileDrop(event.dataTransfer);
    if (selection.kind !== 'files' || selection.files.length !== 1) {
      setError(t('Drop one .html or .htm file. Your previous result is unchanged.', '.html 또는 .htm 파일 한 개를 놓으세요. 이전 결과는 그대로입니다.'));
      return;
    }
    void convert(selection.files[0]);
  }

  async function convert(file?: File) {
    if (pending.current || locked.current || (!file && !source.trim())) return;
    pending.current = true;
    setBusy(true);
    setError('');
    clearOpenError();
    try {
      const input = file ? await readHtmlSourceFile(file) : source;
      const { htmlSourceToMarkdown } = await import('@/lib/html-source-to-markdown');
      if (!active.current) return;
      const data = htmlSourceToMarkdown(input);
      const url = URL.createObjectURL(new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' }));
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
      urlRef.current = url;
      const title = file?.name.replace(/\.html?$/i, '').trim() || t('HTML conversion', 'HTML 변환');
      discardSavedResult();
      setFailed(false);
      const name = file ? markdownExportFilename(title, 'md') : 'converted.md';
      setResult({ ...data, source, url, name, title, fileName: file?.name });
    } catch (issue) {
      if (!active.current) return;
      setFailed(true);
      const code = issue instanceof Error ? issue.message : '';
      if (code === 'HTML_SOURCE_LIMIT') {
        setError(t('Use simpler HTML up to 256 KiB after decoding. Your input and previous result are unchanged.', '변환할 텍스트가 256 KiB 이하인 단순한 HTML을 사용하세요. 입력과 이전 결과는 그대로입니다.'));
      } else if (file && code === 'HTML_FILE_TYPE') {
        setError(t('Choose a .html or .htm file. Your previous result is unchanged.', '.html 또는 .htm 파일을 선택하세요. 이전 결과는 그대로입니다.'));
      } else if (file && code === 'HTML_FILE_ENCODING') {
        setError(t('Save the HTML file as UTF-8, or paste its source text. Your previous result is unchanged.', 'HTML 파일을 UTF-8로 저장하거나 소스 텍스트를 붙여넣으세요. 이전 결과는 그대로입니다.'));
      } else if (file) {
        setError(t('Could not convert this file. Choose a file with readable HTML text. Your previous result is unchanged.', '이 파일을 변환할 수 없습니다. 읽을 수 있는 글자가 포함된 HTML 파일을 선택하세요. 이전 결과는 그대로입니다.'));
      } else {
        setError(t('No Markdown could be made. Paste HTML with readable text and try again.', '마크다운을 만들지 못했습니다. 글자가 포함된 HTML 소스를 붙여넣고 다시 시도하세요.'));
      }
    } finally {
      pending.current = false;
      if (active.current) setBusy(false);
    }
  }

  const previous = !!result && (failed || (!result.fileName && source !== result.source));
  const textarea = 'block min-w-0 w-full rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] p-3 font-mono text-sm';
  return (
    <section className="guide-section grid min-w-0 gap-4" aria-labelledby="html-converter-heading">
      <h2 id="html-converter-heading">{t('Convert your HTML', 'HTML 변환하기')}</h2>
      <div data-html-drop aria-busy={busy || opening}
        className={`grid justify-items-start gap-2 rounded-lg border p-3 ${dropActive ? 'border-[var(--color-accent)] bg-[var(--color-accent-light)]' : 'border-[var(--color-border)]'}`}
        onDragOver={event => {
          if (!hasLocalFiles(event.dataTransfer)) return;
          event.preventDefault();
          const blocked = pending.current || locked.current;
          event.dataTransfer.dropEffect = blocked ? 'none' : 'copy';
          setDropActive(!blocked);
        }}
        onDragLeave={event => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropActive(false);
        }} onDrop={drop}>
        <input ref={fileRef} type="file" accept=".html,.htm,text/html" hidden onChange={onFileChange} />
        <button type="button" disabled={busy || opening} aria-describedby="html-file-help"
          className="guide-button guide-button-secondary disabled:opacity-50" onClick={() => fileRef.current?.click()}>
          {t('Choose HTML file', 'HTML 파일 선택')}
        </button>
        <p id="html-file-help" className="text-sm">{t('Drop or choose one UTF-8 or BOM-marked UTF-16 .html or .htm file up to 256 KiB. Conversion stays in this browser.', '256 KiB 이하의 UTF-8 또는 BOM이 있는 UTF-16 .html·.htm 파일 한 개를 놓거나 선택하세요. 이 브라우저에서만 변환합니다.')}</p>
      </div>
      <form onSubmit={event => { event.preventDefault(); void convert(); }} className="grid gap-3">
        <label className="font-semibold" htmlFor="html-source">{t('HTML source', 'HTML 소스')}</label>
        <textarea id="html-source" className={textarea} rows={8} value={source} spellCheck={false}
          aria-describedby="html-source-help" disabled={busy || opening}
          onChange={e => { setSource(e.currentTarget.value); setError(''); clearOpenError(); }} />
        <p className="text-sm" id="html-source-help">{t('Paste HTML code, not a page URL. Nothing is uploaded or opened as a web page.', '웹 주소 대신 HTML 코드를 붙여넣으세요. 입력을 업로드하거나 웹페이지로 열지 않습니다.')}</p>
        <div className="flex flex-wrap gap-2">
          <button type="submit" disabled={!source.trim() || busy || opening} className="guide-button guide-button-primary disabled:opacity-50">
            {busy ? t('Converting…', '변환 중…') : t('Convert to Markdown', '마크다운으로 변환')}
          </button>
          <button type="button" disabled={!!source.trim() || busy || opening} className="guide-button guide-button-secondary disabled:opacity-50"
            onClick={() => { if (!source.trim()) { setSource(examples[locale]); setError(''); clearOpenError(); } }}>
            {t('Fill with sample HTML', 'HTML 예제 채우기')}
          </button>
        </div>
      </form>
      {error && <p role="alert" className="guide-note">{error}</p>}
      {result && <div className="grid min-w-0 gap-2">
        <p role="status" className="text-sm break-all">{previous
          ? t('This is the previous result. Convert again to open an updated result in the editor.', '이전 변환 결과입니다. 편집기에서 열려면 다시 변환하세요.')
          : result.fileName ? t('Result from file: ', '파일 변환 결과: ') + result.fileName
          : t('Markdown is ready.', '마크다운이 준비됐습니다.')}</p>
        {result.simplifiedTable && <p className="guide-note">{t('Complex tables were shown as text.', '복잡한 표는 글자로 옮겼습니다.')}</p>}
        {result.keptListNumbers && <p className="guide-note">{t('Descending or custom list numbers were kept as labels on bullets.', '역순이거나 중간 번호가 바뀌는 목록은 글머리표에 원래 번호를 적어 옮겼습니다.')}</p>}
        {result.addedTableHeaders && <p className="text-sm">{t('Tables without headers use numbered columns; the first row remains data.', '머리글 없는 표에 열 번호를 붙였습니다. 첫 행은 데이터로 유지됩니다.')}</p>}
        <label className="font-semibold" htmlFor="html-markdown-output">{t('Markdown result', '마크다운 결과')}</label>
        <textarea id="html-markdown-output" value={result.markdown} readOnly className={textarea} rows={8} spellCheck={false} />
        <div className="flex flex-wrap items-start gap-2">
          <a href={result.url} download={result.name} className="guide-button guide-button-secondary">{t('Download .md', '.md 다운로드')}</a>
          <button type="button" className="guide-button guide-button-primary disabled:opacity-50"
            aria-describedby="html-editor-storage" disabled={busy || opening || previous}
            onClick={() => { if (!pending.current && !locked.current && !previous) void openInEditor(result); }}>
            {opening ? t('Saving Markdown…', '마크다운 저장 중…') : t('Open in Korean editor', '편집기에서 열기')}
          </button>
          <CopyMarkdownResult key={result.url} markdown={result.markdown} locale={locale} />
        </div>
        <p id="html-editor-storage" className="text-sm">{t('Opening saves only the Markdown result as a new document in this browser. The editor is in Korean.', '편집기에서 열 때만 마크다운 결과를 이 브라우저에 새 문서로 저장합니다.')}</p>
        {openError && <p role="alert" className="guide-note">{openError}</p>}
      </div>}
    </section>
  );
}
