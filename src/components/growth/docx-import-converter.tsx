'use client';

import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { analytics } from '@/lib/analytics';
import { CopyMarkdownResult } from '@/components/growth/copy-markdown-result';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import type { ToolLocale } from '@/lib/locale-paths';
import type { DocxMarkdownResult } from '@/lib/docx-to-markdown';

type Result = DocxMarkdownResult & {
  name: string;
  url: string;
  keptTableCellLineBreaks: boolean;
  preserveTableCellLineBreaks: boolean;
  keepBodyWebLinks: boolean;
};

type Translate = (en: string, ko: string) => string;

function revisionRecovery(t: Translate) {
  return t(
    'To include the final text, make a copy in Word. On the Review tab, accept or reject the changes as intended, then convert the copy. No Markup only hides the changes.',
    '최종 문장이 필요하다면 Word에서 원본을 복사하세요. 복사본의 ‘검토’ 탭에서 변경 내용을 확인해 수락하거나 거부한 뒤 다시 변환하세요. ‘태그 없음’은 변경 표시만 숨깁니다.',
  );
}

function errorText(problem: unknown, t: Translate) {
  const code = problem instanceof Error ? problem.message : '';
  if (code === 'DOCX_TYPE') return t('Choose a Word .docx file. Legacy .doc files are not supported.', 'Word의 .docx 파일을 선택하세요. 이전 .doc 파일은 지원하지 않습니다.');
  if (code === 'DOCX_SIZE') return t('The file exceeds 16 MiB or its extracted text is too large.', '파일이 16 MB를 넘거나 문서의 텍스트가 너무 큽니다.');
  if (code === 'DOCX_EMPTY') {
    if (problem instanceof Error && 'hasOmittedRevisions' in problem && problem.hasOmittedRevisions === true) {
      return t('No convertible body text was found, and the file contains tracked changes.', '옮길 수 있는 본문 텍스트를 찾지 못했고, 파일에 추적 중인 변경 내용이 있습니다.') + ' ' + revisionRecovery(t);
    }
    return t('No convertible body text was found.', '옮길 수 있는 본문 텍스트를 찾지 못했습니다.');
  }
  if (code === 'DOCX_BROWSER') return t('This browser cannot unpack .docx files. Try an updated browser.', '이 브라우저는 .docx 압축 풀기를 지원하지 않습니다. 최신 브라우저에서 다시 시도해 주세요.');
  return t('Could not read this Word file. It may be damaged, password-protected, or unsupported.', '이 Word 파일을 읽지 못했습니다. 손상되었거나 암호가 걸렸거나 지원하지 않는 형식일 수 있습니다.');
}

export function DocxImportConverter({ locale = 'ko', initialFile, onOpeningChange }: {
  locale?: ToolLocale;
  initialFile?: File;
  onOpeningChange?: (opening: boolean) => void;
} = {}) {
  const english = locale === 'en';
  const t = (en: string, ko: string) => english ? en : ko;
  const { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked } = useOpenConvertedMarkdown('docx', locale);
  const current = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const [pendingFile, setPendingFile] = useState(initialFile);
  const [dropActive, setDropActive] = useState(false);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [preserveTableCellLineBreaks, setPreserveTableCellLineBreaks] = useState(false);
  const [keepBodyWebLinks, setKeepBodyWebLinks] = useState(false);
  const [result, setResult] = useState<Result>();
  const [reusableFile, setReusableFile] = useState<File>();
  const canReconvert = !!reusableFile && !!result && (
    result.preserveTableCellLineBreaks !== preserveTableCellLineBreaks || result.keepBodyWebLinks !== keepBodyWebLinks
  );
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { onOpeningChange?.(opening); }, [onOpeningChange, opening]);
  useEffect(() => () => {
    current.current?.abort();
    current.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);

  function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) void convert(file);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    setDropActive(false);
    if (current.current || locked.current) return;
    const selection = readLocalFileDrop(event.dataTransfer);
    if (selection.kind !== 'files' || selection.files.length !== 1) {
      setError(t('Drop one Word .docx file, not a folder or several files.', '폴더나 여러 파일 대신 Word .docx 파일 하나만 놓아 주세요.'));
      return;
    }
    void convert(selection.files[0]);
  }

  async function convert(file: File) {
    if (locked.current) return;
    // A wrong file type has not started a new conversion: keep the previous
    // result available to copy, download or open, just as before the drop.
    if (!/\.docx$/i.test(file.name)) {
      if (!current.current) setError(errorText(new Error('DOCX_TYPE'), t));
      return;
    }
    setPendingFile(undefined);
    setReusableFile(previous => previous === file ? previous : undefined);
    clearOpenError();
    current.current?.abort();
    const job = new AbortController();
    current.current = job;
    const live = () => current.current === job && !job.signal.aborted;
    setBusy(true);
    setStale(true);
    setError('');
    setNotice(t('Converting your Word document…', 'Word 문서를 변환하는 중입니다.'));
    try {
      const { convertDocxFile } = await import('@/lib/docx-to-markdown');
      const data = await convertDocxFile(file, job.signal, { headerLocale: locale, preserveTableCellLineBreaks, keepBodyWebLinks });
      if (!live()) return;
      const name = (file.name.replace(/\.docx$/i, '').replace(/[\u0000-\u001F\u007F/\\]/g, '').trim().slice(0, 120) || 'word') + '.md';
      const url = URL.createObjectURL(new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' }));
      const old = objectUrl.current;
      objectUrl.current = url;
      if (old) URL.revokeObjectURL(old);
      discardSavedResult();
      setResult({ ...data, name, url, preserveTableCellLineBreaks, keepBodyWebLinks,
        keptTableCellLineBreaks: preserveTableCellLineBreaks && data.markdown.includes('<br>') });
      setReusableFile(file);
      setStale(false);
      setNotice(t('Your Markdown download is ready.', '마크다운 파일을 받을 수 있습니다.'));
      analytics.docxMarkdownReady();
    } catch (problem) {
      if (live()) {
        setError(errorText(problem, t));
        setNotice('');
      }
    } finally {
      if (current.current === job) {
        current.current = null;
        setBusy(false);
      }
    }
  }

  return (
    <section className="guide-section grid gap-4" aria-labelledby="docx-import-title">
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={preserveTableCellLineBreaks} disabled={busy || opening}
          onChange={event => setPreserveTableCellLineBreaks(event.currentTarget.checked)} />
        <span>{t('Keep line breaks inside simple tables on the next conversion',
          '다음 변환에서 단순 표 셀 안의 줄바꿈 유지')}</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" checked={keepBodyWebLinks} disabled={busy || opening}
          onChange={event => setKeepBodyWebLinks(event.currentTarget.checked)} />
        <span>{t('Keep simple HTTPS links in body paragraphs on the next conversion. Review link destinations before sharing.',
          '다음 변환에서 본문 문단의 단순 HTTPS 링크 유지. 공유 전에 링크 주소를 확인하세요.')}</span>
      </label>
      {canReconvert && reusableFile && <div className="grid gap-2">
        <p id="docx-reconvert-file" className="break-all text-sm">{t('Use the new options for:', '새 옵션을 적용할 파일:')} <bdi>{reusableFile.name}</bdi></p>
        <button type="button" id="docx-reconvert" aria-describedby="docx-reconvert-file"
          className="guide-button guide-button-secondary justify-self-start disabled:opacity-50" disabled={busy || opening}
          onClick={() => { if (!current.current && !locked.current) void convert(reusableFile); }}>
          {t('Convert the same file again', '같은 파일 다시 변환')}
        </button>
      </div>}
      {pendingFile && <div className="grid gap-2 rounded-lg border border-[var(--color-border)] p-3">
        <p className="break-all">{t('Selected file:', '선택한 파일:')} <bdi>{pendingFile.name}</bdi></p>
        <button type="button" data-modal-initial-focus className="guide-button guide-button-secondary justify-self-start"
          onClick={() => void convert(pendingFile)}>{t('Read Word file', 'Word 파일 읽기')}</button>
      </div>}
      <div data-docx-import-drop aria-busy={busy || opening}
        className={`rounded-lg border p-3 ${dropActive ? 'border-[var(--color-accent)] bg-[var(--color-accent-light)]' : 'border-[var(--color-border)]'}`}
        onDragOver={event => {
          if (!hasLocalFiles(event.dataTransfer)) return;
          event.preventDefault();
          const blocked = !!current.current || locked.current;
          event.dataTransfer.dropEffect = blocked ? 'none' : 'copy';
          setDropActive(!blocked);
        }}
        onDragLeave={event => {
          if (!(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) setDropActive(false);
        }}
        onDrop={drop}>
        <h2 id="docx-import-title">{t('Choose a Word file', 'Word 파일 선택')}</h2>
        <label className="sr-only" htmlFor="docx-import-file">{t('Word file to convert', '변환할 Word 파일')}</label>
        <input id="docx-import-file" type="file"
          accept=".docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
          onChange={select} disabled={opening} data-modal-initial-focus={!pendingFile || undefined} aria-describedby="docx-import-limits docx-import-drop-help"
          className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
        <p id="docx-import-drop-help" className="mt-2 text-sm">{t('You can also drop one .docx file here.', '또는 .docx 파일 하나를 여기에 끌어놓으세요.')}</p>
        <p id="docx-import-limits" className="mt-2 text-sm">{t('One .docx file · Up to 16 MiB · No legacy .doc support', '.docx 파일 한 개 · 최대 16 MB · .doc 미지원')}</p>
      </div>
      <p role="status">{notice}</p>
      {busy && <button type="button" className="guide-button guide-button-secondary justify-self-start"
        onClick={() => {
          current.current?.abort();
          current.current = null;
          setBusy(false);
          setNotice(t('Conversion canceled.', '변환을 취소했습니다.'));
        }}>{t('Cancel conversion', '변환 취소')}</button>}
      {error && <p role="alert" className="guide-note">{error}</p>}
      {result && <div className="grid min-w-0 gap-3">
        <p className="break-all font-semibold">{result.name}</p>
        {stale && <p className="guide-note">{t('This is the previous conversion result.', '아래는 이전 변환 결과입니다.')}</p>}
        {result.keptTableCellLineBreaks && <p className="guide-note">{t(
          'Line breaks in simple tables are kept in this Markdown download.',
          '이 마크다운 다운로드에는 단순 표 셀 안의 줄바꿈이 유지됩니다.')}</p>}
        {result.addedTableHeaders && <p className="guide-note">{t('Tables without a header row use labels such as Column 1 and Column 2. The first row remains data.', '제목 행이 없던 표에는 ‘열 1’, ‘열 2’처럼 열 이름을 추가했습니다. 원본의 첫 행은 데이터로 남겼습니다.')}</p>}
        {result.omitted.includes('revision') && <p className="guide-note" data-docx-revision-guidance>
          {t('Tracked changes were not included.', 'Word에서 추적 중인 변경 내용은 결과에 포함되지 않았습니다.')} {revisionRecovery(t)}
        </p>}
        {result.omitted.some(kind => kind !== 'revision') && <p className="guide-note">
          {t('Some content or formatting did not carry over. ', '이 문서의 일부 서식이나 내용은 옮기지 못했습니다. ')}
          {result.omitted.includes('table') && t('When possible, table cells were copied as plain text. ', '표의 셀 내용은 가능한 범위에서 일반 텍스트로 옮겼습니다. ')}
          {t('Compare the result with the original.', '변환 결과를 원본과 비교해 주세요.')}
        </p>}
        {!stale && <CopyMarkdownResult key={result.url} markdown={result.markdown} locale={locale} disabled={opening}
          onCopied={() => analytics.officeMarkdownCopied('docx')} />}
        <div>
          <label htmlFor="docx-import-preview" className="block font-semibold">{t('Markdown preview', '마크다운 미리보기')}</label>
          <textarea id="docx-import-preview" className="mt-2 w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-sm"
            readOnly value={result.markdown.slice(0, 12000)} rows={8} />
          {result.markdown.length > 12000 && <p className="text-sm">{t('The preview shows the first 12,000 characters. The .md file contains the full result.', '미리보기는 처음 12,000자이며, .md 파일에는 전체 결과가 들어 있습니다.')}</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={result.url} download={result.name} className="guide-button guide-button-primary">{t('Download .md', '.md 다운로드')}</a>
          <button type="button" onClick={() => { if (!current.current && !stale && !result.keptTableCellLineBreaks) void openInEditor(result); }} disabled={busy || stale || opening || result.keptTableCellLineBreaks}
            className="guide-button guide-button-secondary disabled:opacity-50" aria-describedby="docx-edit-storage">
            {opening ? t('Saving Markdown…', '문서를 저장하는 중…') : t('Open in Korean editor', '편집기에서 열기')}
          </button>
        </div>
        <p id="docx-edit-storage" className="text-sm">{
          result.keptTableCellLineBreaks
            ? t('Download the .md file to keep table cell line breaks. The editor does not preserve those line breaks.', '표 셀 안의 줄바꿈을 유지하려면 .md 파일을 받으세요. 편집기에서는 이 줄바꿈을 보존하지 못합니다.')
            : t('Opening the result saves a new Markdown document in this browser. The editor interface is in Korean.', '편집기에서 열 때만 변환 결과를 현재 브라우저의 새 문서로 저장합니다.')
        }</p>
        {openError && <p role="alert" className="guide-note">{openError}</p>}
      </div>}
    </section>
  );
}
