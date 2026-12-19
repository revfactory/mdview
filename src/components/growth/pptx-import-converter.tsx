'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type ChangeEvent, type DragEvent, type FormEvent } from 'react';
import { analytics } from '@/lib/analytics';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import { localePaths } from '@/lib/locale-paths';
import { CopyMarkdownResult } from '@/components/growth/copy-markdown-result';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import type { pptxToMarkdown } from '@/lib/pptx-to-markdown';
import { parsePptxRange, parsePptxSlideList, pptxMarkdownOutputName, PPTX_MAX_SLIDE_LIST_LENGTH, type PptxSlideSelection } from '@/lib/pptx-slide-range';

type Result = Awaited<ReturnType<typeof pptxToMarkdown>> & { name: string; url: string; example: boolean };

const sampleUrl = '/examples/mdview-powerpoint-sample.pptx';
const pptxMime = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';

function errorText(code: string, english: boolean) {
  if (code === 'PPTX_EXAMPLE') return english
    ? 'Could not load the sample. Try again or choose your own .pptx file.'
    : '예제 파일을 불러오지 못했습니다. 다시 시도하거나 내 .pptx 파일을 선택하세요.';
  if (english) {
    if (code === 'PPTX_DROP_COUNT') return 'Drop one PowerPoint .pptx file, not a folder or several files.';
    if (code === 'PPTX_NOTES_UNREADABLE') return 'The speaker notes could not be read, and these slides have no other convertible content.';
    if (code === 'PPTX_TYPE') return 'Choose a PowerPoint .pptx file. .ppt and .pptm are not supported.';
    if (code === 'PPTX_RANGE_REQUIRED') return 'This deck has over 100 slides. Enter a range of up to 100 below without choosing the file again.';
    if (code === 'PPTX_RANGE_INVALID') return 'Use original slide numbers from 1 to 500 and select up to 100 slides. For separate slides, try 2, 5–7.';
    if (code === 'PPTX_RANGE_OUTSIDE') return 'One or more slide numbers are beyond the end of this presentation. Check the numbers.';
    if (code === 'PPTX_LIMIT') return 'Check the 16 MB and 500-slide source limits. If a slide is too complex, simplify the presentation and try again.';
    if (code === 'PPTX_EMPTY') return 'No visible slide text or supported tables found. The converter does not read text inside images or hidden slides.';
    if (code === 'PPTX_TABLES_UNSUPPORTED') return 'No slide text was found, and the tables could not be converted. Empty, oversized, and unsupported tables are skipped.';
    if (code === 'DOCX_BROWSER') return 'This browser cannot unpack .pptx files. Try a current browser.';
    return 'Could not read this PowerPoint file. It may be damaged, password-protected, or unsupported.';
  }
  if (code === 'PPTX_NOTES_UNREADABLE') return '발표자 노트를 읽지 못했고 슬라이드에도 옮길 수 있는 내용이 없습니다.';
  if (code === 'PPTX_DROP_COUNT') return '폴더나 여러 파일 대신 PowerPoint .pptx 파일 하나만 놓아 주세요.';
  if (code === 'PPTX_TYPE') return 'PowerPoint의 .pptx 파일을 선택하세요. .ppt·.pptm은 지원하지 않습니다.';
  if (code === 'PPTX_RANGE_REQUIRED') return '100장이 넘는 자료입니다. 파일을 다시 선택할 필요 없이 아래에서 최대 100장 범위를 지정해 주세요.';
  if (code === 'PPTX_RANGE_INVALID') return '1~500 사이의 원본 번호를 입력하고 최대 100장을 선택하세요. 떨어진 슬라이드는 2, 5–7처럼 입력하세요.';
  if (code === 'PPTX_RANGE_OUTSIDE') return '자료의 마지막 슬라이드를 넘는 번호가 있습니다. 슬라이드 번호를 확인해 주세요.';
  if (code === 'PPTX_LIMIT') return '16 MB·원본 500장 한도를 확인하세요. 슬라이드 하나의 내용이 너무 많으면 자료를 간소화해 주세요.';
  if (code === 'PPTX_EMPTY') return '옮길 수 있는 슬라이드 글자나 표가 없습니다. 이미지에 들어 있는 글자와 숨긴 슬라이드는 읽지 않습니다.';
  if (code === 'PPTX_TABLES_UNSUPPORTED') return '옮길 수 있는 글자가 없고, 표도 변환할 수 없었습니다. 형식을 확인할 수 없는 표나 큰 표, 비어 있는 표는 옮기지 않습니다.';
  if (code === 'DOCX_BROWSER') return '이 브라우저는 .pptx 압축 풀기를 지원하지 않습니다. 최신 브라우저에서 다시 시도해 주세요.';
  return '이 PowerPoint 파일을 읽지 못했습니다. 손상되었거나 암호가 걸렸거나 지원하지 않는 형식일 수 있습니다.';
}

export function PptxImportConverter({ locale = 'ko' }: { locale?: 'ko' | 'en' }) {
  const english = locale === 'en';
  const t = (ko: string, en: string) => english ? en : ko;
  const { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked } = useOpenConvertedMarkdown('pptx', locale);
  const current = useRef<AbortController | null>(null);
  const objectUrl = useRef<string | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>();
  const [source, setSource] = useState<{ file: File; example: boolean }>();
  const [includeNotes, setIncludeNotes] = useState(false);
  const [chooseRange, setChooseRange] = useState(false);
  const [selectionMode, setSelectionMode] = useState<'range' | 'list'>('range');
  const [slideNumbers, setSlideNumbers] = useState('');
  const [first, setFirst] = useState('');
  const [last, setLast] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  useEffect(() => () => {
    current.current?.abort();
    current.current = null;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
  }, []);

  function select(event: ChangeEvent<HTMLInputElement>) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = '';
    if (file) selectFile(file);
  }

  function drop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    setDropActive(false);
    if (current.current || locked.current) return;
    const selection = readLocalFileDrop(event.dataTransfer);
    if (selection.kind !== 'files' || selection.files.length !== 1) {
      setError('PPTX_DROP_COUNT');
      return;
    }
    selectFile(selection.files[0]);
  }

  function selectFile(file: File) {
    if (locked.current) return;
    // Reject a wrong file type before marking a previous result stale.
    if (!/\.pptx$/i.test(file.name)) {
      if (!current.current) setError('PPTX_TYPE');
      return;
    }
    clearNotesResult();
    setIncludeNotes(false);
    setSource({ file, example: false });
    if (!chooseRange) { void convert(file); return; }
    current.current?.abort();
    current.current = null;
    setBusy(false);
    changeSelection();
    setNotice(t('파일을 선택했습니다. 슬라이드 범위를 입력하세요.', 'File selected. Enter the slide range.'));
  }

  function clearNotesResult() {
    if (!result?.notesIncluded) return;
    if (objectUrl.current) URL.revokeObjectURL(objectUrl.current);
    objectUrl.current = null;
    discardSavedResult();
    setResult(undefined);
  }

  function changeSelection() {
    clearOpenError();
    setStale(true);
    setError('');
    setNotice('');
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (!source || current.current || locked.current) return;
    let selection: PptxSlideSelection | undefined;
    if (chooseRange) {
      try { selection = selectionMode === 'list' ? parsePptxSlideList(slideNumbers) : parsePptxRange(first, last); }
      catch { setError('PPTX_RANGE_INVALID'); return; }
    }
    void convert(source.file, selection, includeNotes, source.example);
  }

  async function convert(file?: File, selection?: PptxSlideSelection, withNotes = false, example = false) {
    clearOpenError();
    current.current?.abort();
    const job = new AbortController();
    current.current = job;
    const live = () => current.current === job && !job.signal.aborted;
    setBusy(true);
    setStale(true);
    setError('');
    setNotice(!file
      ? t('PowerPoint 예제를 불러오는 중입니다.', 'Loading the PowerPoint sample…')
      : t('PowerPoint 슬라이드를 읽는 중입니다.', 'Reading PowerPoint slides…'));
    try {
      if (!file) {
        let blob: Blob;
        try {
          const response = await fetch(sampleUrl, { signal: job.signal });
          if (!response.ok) throw new Error('PPTX_EXAMPLE');
          blob = await response.blob();
        } catch {
          throw new Error('PPTX_EXAMPLE');
        }
        if (!live()) return;
        file = new File([blob], 'mdview-powerpoint-sample.pptx', { type: pptxMime });
        setSource({ file, example: true });
        setChooseRange(false);
      }
      const { pptxToMarkdown } = await import('@/lib/pptx-to-markdown');
      const data = await pptxToMarkdown(file, job.signal, locale, selection, withNotes);
      if (!live()) return;
      const name = pptxMarkdownOutputName(file.name, data);
      const url = URL.createObjectURL(new Blob([data.markdown], { type: 'text/markdown;charset=utf-8' }));
      const old = objectUrl.current;
      objectUrl.current = url;
      if (old) URL.revokeObjectURL(old);
      discardSavedResult();
      setResult({ ...data, name, url, example });
      setStale(false);
      setNotice(t('마크다운 파일을 받을 수 있습니다.', 'Your Markdown file is ready.'));
      if (!example) analytics.pptxMarkdownReady();
    } catch (problem) {
      if (live()) {
        const code = problem instanceof Error ? problem.message : 'PPTX_INVALID';
        setError(code);
        if (code === 'PPTX_RANGE_REQUIRED') setChooseRange(true);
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
    <section className="guide-section grid gap-4" aria-labelledby="pptx-import-title">
      <div data-pptx-import-drop aria-busy={busy || opening}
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
        <h2 id="pptx-import-title">{t('PowerPoint 파일 선택', 'Choose a PowerPoint file')}</h2>
        <label className="sr-only" htmlFor="pptx-import-file">{t('변환할 PowerPoint 파일', 'PowerPoint file to convert')}</label>
        <input id="pptx-import-file" type="file"
          accept={`.pptx,${pptxMime}`}
          onChange={select} disabled={opening} aria-describedby="pptx-import-limits pptx-import-drop-help"
          className="block w-full min-w-0 rounded-lg border border-[var(--color-border)] p-3 text-base" />
        <p id="pptx-import-drop-help" className="mt-2 text-sm">{t('PowerPoint 파일을 이곳에 끌어놓거나 파일 선택 버튼을 이용하세요.', 'Drop a PowerPoint file here or use the file picker.')}</p>
        <p id="pptx-import-limits" className="mt-2 text-sm">{t('.pptx 파일 한 개 · 최대 16 MB·원본 500장 · 한 번에 최대 100장', 'One .pptx · up to 16 MB and 500 original slides · up to 100 slides per conversion')}</p>
        {!source && <div className="mt-3 space-y-1">
          <button type="button" disabled={busy || opening} className="guide-button guide-button-secondary disabled:opacity-50"
            onClick={() => { if (!current.current && !locked.current) void convert(undefined, undefined, false, true); }}>
            {t('예제 PowerPoint 변환', 'Convert sample PowerPoint')}
          </button>
          <p className="text-sm">{t('내 파일 없이 제목·표가 있는 예제를 마크다운으로 받아 보세요.',
            'Download Markdown from a sample with slide titles and a table, no file needed.')}</p>
        </div>}
      </div>
      <form onSubmit={submit} className="grid gap-2" aria-label={t('슬라이드 범위', 'Slide range')}>
        {source && <p className="break-all text-sm" data-pptx-active-file>{t('선택한 파일: ', 'Selected file: ')}<bdi>{source.file.name}</bdi></p>}
        <label className="flex min-h-11 w-fit items-center gap-2">
          <input type="checkbox" checked={chooseRange} disabled={busy || opening}
            onChange={event => { changeSelection(); setChooseRange(event.currentTarget.checked); }} />
          {t('슬라이드 지정', 'Choose specific slides')}
        </label>
        {chooseRange && <fieldset aria-describedby="pptx-range-help" className="grid gap-2" disabled={busy || opening}>
          <legend className="font-semibold">{t('원본 번호 (첫 슬라이드부터 1)', 'Original slide numbers (starting at 1)')}</legend>
          <label className="grid gap-1 text-sm">{t('슬라이드 지정 방식', 'Selection method')}
            <select id="pptx-slide-selection-mode" className="min-h-11 w-fit rounded-lg border p-2 text-base"
              value={selectionMode} onChange={event => {
                changeSelection();
                setSelectionMode(event.currentTarget.value === 'list' ? 'list' : 'range');
              }}>
              <option value="range">{t('연속 범위', 'Consecutive range')}</option>
              <option value="list">{t('떨어진 번호', 'Separate slide numbers')}</option>
            </select>
          </label>
          {selectionMode === 'list' ? <>
            <label className="grid gap-1 text-sm">{t('원본 슬라이드 번호', 'Original slide numbers')}
              <input id="pptx-slide-numbers" className="min-h-11 w-full rounded-lg border border-[var(--color-border)] px-3 text-base"
                maxLength={PPTX_MAX_SLIDE_LIST_LENGTH} placeholder="2, 5–7" value={slideNumbers}
                onChange={event => { changeSelection(); setSlideNumbers(event.currentTarget.value); }} />
            </label>
            <p id="pptx-range-help" className="text-sm">{t('예: 2, 5–7. 최대 100장을 원본 순서로 옮기며 중복 번호는 한 번만 처리합니다.', 'For example: 2, 5–7. Up to 100 slides, in the original order, with duplicates removed.')}</p>
          </> : <>
            <div className="flex flex-wrap gap-3">
              <label className="grid gap-1 text-sm">{t('시작 번호', 'First slide')}
                <input id="pptx-first-slide" className="min-h-11 w-28 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-base"
                  inputMode="numeric" maxLength={5} value={first} onChange={event => { changeSelection(); setFirst(event.currentTarget.value); }} />
              </label>
              <label className="grid gap-1 text-sm">{t('끝 번호', 'Last slide')}
                <input id="pptx-last-slide" className="min-h-11 w-28 rounded-lg border border-[var(--color-border)] bg-[var(--color-bg)] px-3 text-base"
                  inputMode="numeric" maxLength={5} value={last} onChange={event => { changeSelection(); setLast(event.currentTarget.value); }} />
              </label>
            </div>
            <p id="pptx-range-help" className="text-sm">{t('한 번에 최대 100장을 지정합니다. 끝을 비우면 시작 번호의 한 장만 옮깁니다.', 'Select up to 100 slides. Leave the last slide blank to convert just the first one you entered.')}</p>
          </>}
        </fieldset>}
        {source && <>
          <label className="flex min-h-11 w-fit items-center gap-2">
            <input id="pptx-speaker-notes" type="checkbox" checked={includeNotes} disabled={busy || opening}
              aria-describedby="pptx-notes-help"
              onChange={event => {
                const checked = event.currentTarget.checked;
                if (!checked) clearNotesResult();
                changeSelection();
                setIncludeNotes(checked);
              }} />
            {t('발표자 노트 포함', 'Include speaker notes')}
          </label>
          <p id="pptx-notes-help" className="text-sm">{t(
            '선택한 파일의 발표자 노트가 다운로드에 들어갑니다. 공유 전에 확인하세요. 새 파일에서는 다시 꺼집니다.',
            'Adds speaker notes from the selected file to the download. Review before sharing. Resets when you choose another file.')}</p>
        </>}
        {(chooseRange || (source && stale && !busy)) && <button className="guide-button guide-button-primary w-fit disabled:opacity-50" type="submit"
          disabled={!source || busy || opening}>{chooseRange ? t('지정한 슬라이드 변환', 'Convert selected slides') : t('전체 슬라이드 변환', 'Convert all slides')}</button>}
      </form>
      <p role="status">{notice}</p>
      {busy && <button type="button" className="guide-button guide-button-secondary justify-self-start"
        onClick={() => {
          current.current?.abort();
          current.current = null;
          setBusy(false);
          setNotice(t('변환을 취소했습니다.', 'Conversion canceled.'));
        }}>{t('변환 취소', 'Cancel conversion')}</button>}
      {error && <div className="guide-note">
        <p role="alert">{errorText(error, english)}</p>
        {error === 'PPTX_EMPTY' && <p>
          {t('이미지로 된 글자라면 슬라이드를 PNG·JPG로 저장하거나 캡처한 뒤 ', 'If your slides contain text in images, save a slide as PNG or JPG or take a screenshot, then use ')}
          <Link href={localePaths.imageToText[locale]} className="guide-editor-link">{t('이미지 글자 추출', 'image OCR')}</Link>
          {t('을 이용하세요.', '.')}
        </p>}
      </div>}
      {result && <div className="grid min-w-0 gap-3">
        <p className="break-all font-semibold">{result.name}</p>
        {result.example && <p className="text-sm">{t('예제 변환 결과', 'Sample conversion result')}</p>}
        {stale && <p className="guide-note">{t('아래는 이전 파일 또는 이전 범위의 결과입니다.', 'The result below is from the previous file or slide range.')}</p>}
        {result.selectedSlides && <p className="break-words text-sm">{t('지정한 원본 슬라이드:', 'Requested original slides:')} {result.selectedSlides.join(', ')}</p>}
        {result.range && <p className="text-sm">{t('선택한 원본 슬라이드:', 'Selected original slides:')} {result.range.start}–{result.range.end}</p>}
        <p className="text-sm">{t(`슬라이드 ${result.count}장의 내용을 옮겼습니다.`, `Converted ${result.count} slide${result.count === 1 ? '' : 's'}.`)}
          {result.hidden > 0 && t(` 숨긴 슬라이드 ${result.hidden}장은 제외했습니다.`, ` Hidden slides excluded: ${result.hidden}.`)}
          {result.withoutText > 0 && t(` 옮길 내용이 없는 ${result.withoutText}장은 건너뛰었습니다.`, ` Slides without convertible content skipped: ${result.withoutText}.`)}
          {result.tables > 0 && t(` 표 ${result.tables}개를 포함했습니다.`, ` Tables included: ${result.tables}.`)}
          {(result.flattenedTables ?? 0) > 0 ? t(` 병합 표 ${result.flattenedTables}개는 일반 마크다운 표로 펼쳤습니다.`, ` Merged tables flattened: ${result.flattenedTables}.`) : null}
          {result.skippedTables > 0 && t(` 크기, 빈 표 또는 형식 제한으로 표 ${result.skippedTables}개는 건너뛰었습니다.`, ` Unsupported tables skipped: ${result.skippedTables}.`)}
        </p>
        {!!result.omittedVisualSlides?.length && <div className="guide-note space-y-1" data-pptx-visual-warning>
          <p>{t('그림·차트 등 일부 시각 요소는 마크다운에 포함되지 않았습니다.', 'Some visual elements, such as pictures or charts, were not included in the Markdown.')}</p>
          <p className="break-words">{t('누락을 감지한 원본 슬라이드: ', 'Original slides with detected omissions: ')}{result.omittedVisualSlides.join(', ')}</p>
          <p>{t('이미지 속 글자가 필요하다면 해당 슬라이드를 PNG·JPG로 저장하거나 캡처한 뒤 ', 'For text inside an image, save or capture the slide as PNG or JPG and use ')}
            <Link href={localePaths.imageToText[locale]} className="guide-editor-link">{t('이미지 글자 추출', 'image OCR')}</Link>
            {t('을 이용하세요.', '.')}
          </p>
        </div>}
        {result.notesIncluded !== undefined && <p className="text-sm">{result.notesIncluded > 0
          ? t(`발표자 노트가 있는 슬라이드 ${result.notesIncluded}장을 포함했습니다.`, `Speaker notes included from ${result.notesIncluded} slides.`)
          : t('포함할 발표자 노트를 찾지 못했습니다.', 'No speaker notes were included.')}
          {!!result.notesSkipped && t(` ${result.notesSkipped}장의 노트는 형식이나 크기 제한으로 읽지 못했습니다.`, ` Notes could not be read for ${result.notesSkipped} slides.`)}
        </p>}
        {!stale && <CopyMarkdownResult locale={locale} key={result.url} markdown={result.markdown} disabled={opening}
          onCopied={() => { if (!result.example) analytics.officeMarkdownCopied('pptx'); }} />}
        <div>
          <label htmlFor="pptx-import-preview" className="block font-semibold">{t('마크다운 미리보기', 'Markdown preview')}</label>
          <textarea id="pptx-import-preview" className="mt-2 w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-sm"
            readOnly value={result.markdown.slice(0, 12000)} rows={8} />
          {result.markdown.length > 12000 && <p className="text-sm">{t('미리보기는 처음 12,000자이며, .md 파일에는 전체 결과가 들어 있습니다.', 'The preview shows the first 12,000 characters. The .md file includes the full result.')}</p>}
        </div>
        <div className="flex flex-wrap gap-3">
          <a href={result.url} download={result.name} className="guide-button guide-button-primary">{english ? (stale ? 'Download previous .md' : 'Download Markdown (.md)') : (stale ? '이전 .md 다운로드' : '.md 다운로드')}</a>
          {!result.example && <button type="button" onClick={() => { if (!current.current && !locked.current && !stale) void openInEditor(result); }} disabled={busy || stale || opening}
            className="guide-button guide-button-secondary disabled:opacity-50" aria-describedby="pptx-edit-storage">
            {opening ? t('문서를 저장하는 중…', 'Saving Markdown…') : t('편집기에서 열기', 'Open in Korean editor')}
          </button>}
        </div>
        {!result.example && <p id="pptx-edit-storage" className="text-sm">{t('편집기에서 열 때만 추가로 선택한 발표자 노트를 포함한 마크다운 결과를 현재 브라우저에 새 문서로 저장합니다.',
          'Opening saves the Markdown, including any speaker notes you chose to include, as a new document in this browser. The editor is in Korean.')}</p>}
        {openError && <p role="alert" className="guide-note">{openError}</p>}
      </div>}
    </section>
  );
}
