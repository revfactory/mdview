'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type ClipboardEvent, type DragEvent, type FormEvent } from 'react';
import { useOpenConvertedMarkdown } from '@/hooks/use-open-converted-markdown';
import { ImageWordExport } from './word-export';
import { analytics } from '@/lib/analytics';
import type { ToolLocale } from '@/lib/locale-paths';
import { IMAGE_OCR_ACCEPT, IMAGE_OCR_MAX_BYTES, ImageInputError, imageOcrName, readClipboardImage, suggestsHeifPhoto, transferImage, type ImageInputSource } from '@/lib/image-ocr-input';
import { loadImageOcrSample } from '@/lib/image-ocr-sample';
import { IMAGE_OCR_MAX_EDIT_LENGTH, prepareImageOcrCorrection } from '@/lib/image-ocr-edit';
import { describeImageOcrError, previewOcrImage, recognizeImage } from '@/lib/image-ocr';
import type { OcrLanguage } from '@/lib/local-ocr-worker';
import { isImageOcrConfident } from '@/lib/pdf-scan-document';
import { scanTextBlock, SCAN_DEADLINE_MS, type ScanRotation } from '@/lib/pdf-scan-output';

const field = 'min-w-0 w-full rounded-lg border border-[var(--color-border)] p-2 text-base';
const subscribeClipboardSupport = () => () => {};
const hasClipboardRead = () => typeof navigator.clipboard?.read === 'function';
const noServerClipboard = () => false;
type Run = { controller: AbortController; timer: number };
type Selected = { file: File; source: ImageInputSource | 'sample'; revision: number };
type ResultUrls = { markdown: string; plain: string };
type Result = { text: string; markdown: string; editorRevision: number; urls: ResultUrls; name: string; confidence: number; language: OcrLanguage; isSample: boolean };

function revokeResultUrls(urls: ResultUrls) {
  URL.revokeObjectURL(urls.markdown);
  URL.revokeObjectURL(urls.plain);
}

function OcrImagePreview({ file, rotation, locale }: { file: File; rotation: ScanRotation; locale: ToolLocale }) {
  const [preview, setPreview] = useState<{ url: string; width: number; height: number } | 'error'>();
  useEffect(() => {
    const controller = new AbortController();
    let url: string | undefined;
    void previewOcrImage(file, controller.signal).then(({ png, width, height }) => {
      if (controller.signal.aborted) return;
      url = URL.createObjectURL(png);
      setPreview({ url, width, height });
    }).catch(() => {
      if (!controller.signal.aborted) setPreview('error');
    });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [file]);

  if (preview === 'error') return <p role="status" className="text-sm">
    {locale === 'en' ? 'Could not preview this image. Try a different PNG, JPG, or still WebP, or start recognition to see the error.'
      : '이미지를 미리 볼 수 없습니다. 다른 PNG·JPG·정지 WebP를 선택하거나 글자 인식을 시작해 오류를 확인하세요.'}
  </p>;
  if (!preview) return <p role="status" className="text-sm">
    {locale === 'en' ? 'Preparing the preview…' : '미리보기를 준비하는 중…'}
  </p>;
  const { url, width, height } = preview;
  const swapped = rotation === 90 || rotation === 270;
  const transform = rotation === 90 ? `translate(${height} 0) rotate(90)`
    : rotation === 180 ? `translate(${width} ${height}) rotate(180)`
    : rotation === 270 ? `translate(0 ${width}) rotate(270)` : undefined;
  const w = swapped ? height : width, h = swapped ? width : height;
  return <figure className="grid min-w-0 gap-2">
    <svg data-ocr-local-preview role="img" viewBox={`0 0 ${w} ${h}`} width={w} height={h}
      className="h-auto max-h-72 max-w-full rounded border border-[var(--color-border)]"
      aria-label={locale === 'en' ? 'Selected image in the orientation used for recognition' : '글자 인식에 사용할 방향으로 표시한 선택 이미지'}>
      <image href={url} width={width} height={height} transform={transform} />
    </svg>
    <figcaption className="text-sm">{locale === 'en' ? 'Preview only. Your original image is unchanged.' : '미리보기입니다. 원본 이미지는 바뀌지 않습니다.'}</figcaption>
  </figure>;
}

export function ImageTextConverter({ locale = 'ko' }: { locale?: ToolLocale } = {}) {
  const t = (en: string, ko: string) => locale === 'en' ? en : ko;
  const { opening, locked, openInEditor, openError, clearOpenError, discardSavedResult } = useOpenConvertedMarkdown('image-ocr', locale);
  const editorGeneration = useRef(0);
  const [editorRevision, setEditorRevision] = useState(0);
  const [selection, setSelection] = useState<Selected>();
  const [language, setLanguage] = useState<OcrLanguage>('mixed');
  const languageLabel = (value: OcrLanguage) => value === 'eng' ? t('English only', '영어만')
    : value === 'kor' ? t('Korean only', '한국어만') : t('Korean and English', '한국어와 영어');
  const [showPreview, setShowPreview] = useState(false);
  const [rotation, setRotation] = useState<ScanRotation>(0);
  const [stage, setStage] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result>();
  const [draft, setDraft] = useState<string>();
  const [editStatus, setEditStatus] = useState('');
  const [editError, setEditError] = useState('');
  const editing = draft !== undefined;
  const [copyStatus, setCopyStatus] = useState('');
  const active = useRef<Run | null>(null);
  const outputUrls = useRef<ResultUrls | null>(null);
  const textBox = useRef<HTMLTextAreaElement>(null);
  const chooser = useRef<HTMLInputElement>(null);
  const selectionRevision = useRef(0);
  const sampleJob = useRef<AbortController | null>(null);
  const [loadingSample, setLoadingSample] = useState(false);
  const clipboardJob = useRef<AbortController | null>(null);
  const canReadClipboard = useSyncExternalStore(subscribeClipboardSupport, hasClipboardRead, noServerClipboard);
  const [readingClipboard, setReadingClipboard] = useState(false);

  function endClipboardRead() {
    if (!clipboardJob.current) return;
    clipboardJob.current.abort();
    clipboardJob.current = null;
    setReadingClipboard(false);
  }

  function endSampleLoad() {
    if (!sampleJob.current) return;
    sampleJob.current.abort();
    sampleJob.current = null;
    setLoadingSample(false);
  }

  function stop() {
    const run = active.current;
    if (!run) return;
    active.current = null;
    clearTimeout(run.timer);
    run.controller.abort();
  }
  useEffect(() => () => {
    stop();
    clipboardJob.current?.abort();
    clipboardJob.current = null;
    sampleJob.current?.abort();
    sampleJob.current = null;
    if (outputUrls.current) revokeResultUrls(outputUrls.current);
  }, []);

  function makeResultUrls(text: string, markdown: string): ResultUrls {
    const markdownUrl = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
    try {
      const plain = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
      const urls = { markdown: markdownUrl, plain };
      if (outputUrls.current) revokeResultUrls(outputUrls.current);
      outputUrls.current = urls;
      return urls;
    } catch (error) {
      URL.revokeObjectURL(markdownUrl);
      throw error;
    }
  }

  useEffect(() => { if (editing) textBox.current?.focus(); }, [editing]);

  function invalidateEditorResult() {
    setEditorRevision(++editorGeneration.current);
    clearOpenError();
    discardSavedResult();
  }

  function select(file: File | undefined, source: Selected['source']) {
    endClipboardRead();
    endSampleLoad();
    invalidateEditorResult();
    setSelection(file ? { file, source, revision: ++selectionRevision.current } : undefined);
    setError('');
    setNotice('');
    setCopyStatus('');
  }

  function offerTransfer(data: DataTransfer, source: 'paste' | 'drop') {
    if (active.current || locked.current) return;
    const picked = transferImage(data);
    if (!picked || !picked.size || picked.size > IMAGE_OCR_MAX_BYTES) {
      const onlyFile = data.files.length === 1 ? data.files[0] : undefined;
      if (!picked && onlyFile && suggestsHeifPhoto(onlyFile)) {
        setError(new ImageInputError('heif').localized(locale));
        return;
      }
      setError(source === 'paste'
        ? t('Paste one PNG, JPG, or still WebP image up to 12 MiB. If that does not work, choose a file.', 'PNG·JPG·정지 WebP 이미지 한 장(12 MB 이하)을 복사해 붙여넣으세요. 안 되면 파일을 선택하세요.')
        : t('Drop one PNG, JPG, or still WebP image up to 12 MiB.', 'PNG·JPG·정지 WebP 이미지 한 장(12 MB 이하)을 끌어다 놓으세요.'));
      return;
    }
    if (chooser.current) chooser.current.value = '';
    select(picked, source);
  }

  function paste(event: ClipboardEvent<HTMLTextAreaElement>) {
    event.preventDefault();
    offerTransfer(event.clipboardData, 'paste');
  }

  function drop(event: DragEvent<HTMLTextAreaElement>) {
    event.preventDefault();
    offerTransfer(event.dataTransfer, 'drop');
  }

  async function pasteFromClipboard() {
    if (!navigator.clipboard?.read || clipboardJob.current || active.current || locked.current) return;
    endSampleLoad();
    const controller = new AbortController();
    clipboardJob.current = controller;
    setReadingClipboard(true);
    setError('');
    try {
      const file = await readClipboardImage(navigator.clipboard, controller.signal);
      if (clipboardJob.current !== controller) return;
      if (!file) {
        setError(t('Copy one PNG, JPG, or still WebP image and try again, or choose a file.',
          'PNG·JPG·정지 WebP 이미지 한 장을 복사해 다시 시도하거나 파일을 선택하세요.'));
        return;
      }
      if (chooser.current) chooser.current.value = '';
      select(file, 'paste');
    } catch (problem) {
      if (clipboardJob.current !== controller) return;
      setError(problem instanceof ImageInputError ? problem.localized(locale)
        : t('Could not paste from the clipboard. Try the keyboard shortcut or choose a file.',
          '클립보드에서 붙여넣지 못했습니다. 단축키를 쓰거나 파일을 선택하세요.'));
    } finally {
      if (clipboardJob.current === controller) endClipboardRead();
    }
  }

  async function chooseSample() {
    if (active.current || sampleJob.current || locked.current) return;
    endClipboardRead();
    const controller = new AbortController();
    sampleJob.current = controller;
    setLoadingSample(true);
    setError('');
    try {
      const file = await loadImageOcrSample(controller.signal);
      if (sampleJob.current !== controller) return;
      if (chooser.current) chooser.current.value = '';
      select(file, 'sample');
      setLanguage('mixed');
      setRotation(0);
      setShowPreview(true);
    } catch {
      if (sampleJob.current === controller) setError(t('Could not load the sample. Try again or choose your own image.',
        '예제 이미지를 열지 못했습니다. 다시 시도하거나 내 이미지를 선택하세요.'));
    } finally {
      if (sampleJob.current === controller) endSampleLoad();
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selection || active.current || locked.current || editing) return;
    invalidateEditorResult();
    endClipboardRead();
    endSampleLoad();
    const { file, source } = selection;
    setShowPreview(false);
    const controller = new AbortController();
    const run = { controller, timer: window.setTimeout(() => {
      if (active.current !== run) return;
      stop();
      setStage('');
      setError(t('Text recognition timed out. Try a smaller image or a more stable connection.', '인식 시간이 길어 중단했습니다. 더 작은 이미지나 안정적인 연결에서 다시 시도해 주세요.'));
    }, SCAN_DEADLINE_MS) };
    active.current = run;
    setError('');
    setNotice('');
    setCopyStatus('');
    setStage(t('Opening the image…', '이미지를 여는 중…'));
    try {
      const recognized = await recognizeImage(file, rotation, language, controller.signal, {
        onPreparing: () => {
          if (active.current === run) setStage(t(
            'Preparing text recognition… The first run may need to download language data.',
            '글자 인식 도구를 준비하는 중… 처음에는 언어 데이터를 내려받느라 시간이 걸릴 수 있습니다.',
          ));
        },
        onRecognizing: () => {
          if (active.current === run) setStage(t('Recognizing text in the image…', '이미지 속 글자를 인식하는 중…'));
        },
      });
      if (active.current !== run) return;
      if (!recognized.text) {
        setError(t('No text found. Crop to the text or adjust the rotation, then try again.', '글자를 찾지 못했습니다. 글자가 있는 부분만 자르거나 회전을 조정해 다시 시도해 주세요.'));
        return;
      }
      const markdown = scanTextBlock(recognized.text) + '\n';
      const urls = makeResultUrls(recognized.text, markdown);
      setEditStatus('');
      setEditError('');
      setResult({ text: recognized.text, markdown, urls, editorRevision: editorGeneration.current, name: imageOcrName(file.name), confidence: recognized.confidence, language, isSample: source === 'sample' });
      const confident = isImageOcrConfident(recognized.confidence);
      setNotice(!confident ? t('Text extracted with low confidence. Compare it with the original.', '글자를 인식했습니다. 정확도가 낮으니 원본과 비교해 주세요.') : t('Text extracted.', '글자를 인식했습니다.'));
      if (confident && source !== 'sample') analytics.imageOcrReady(source);
    } catch (reason) {
      if (active.current === run) {
        const error = reason instanceof ImageInputError && reason.code === 'type' && suggestsHeifPhoto(file)
          ? new ImageInputError('heif') : reason;
        setError(describeImageOcrError(error, locale));
      }
    } finally {
      if (active.current === run) {
        clearTimeout(run.timer);
        active.current = null;
        setStage('');
      }
    }
  }

  function finishEdit(apply: boolean) {
    if (!result || draft === undefined || active.current || locked.current) return;
    if (apply) {
      const correction = prepareImageOcrCorrection(draft);
      if (correction.kind !== 'ready') {
        setEditError(correction.kind === 'empty'
          ? t('Enter at least one character before applying. Your previous result is unchanged.', '글자를 입력한 뒤 적용하세요. 이전 결과는 그대로입니다.')
          : t('Keep the correction within 150,000 characters. Your previous result is unchanged.', '수정한 글자를 15만 자 이내로 줄여 주세요. 이전 결과는 그대로입니다.'));
        return;
      }
      if (correction.text !== result.text) {
        const markdown = scanTextBlock(correction.text) + '\n';
        let urls: ResultUrls;
        try {
          urls = makeResultUrls(correction.text, markdown);
        } catch {
          setEditError(t('Could not prepare downloads for the correction. Your previous result is unchanged.',
            '수정한 글자의 다운로드를 준비하지 못했습니다. 이전 결과는 그대로입니다.'));
          return;
        }
        // Preserve OCR confidence: manual edits do not unlock Word export.
        clearOpenError();
        discardSavedResult();
        setResult({ ...result, text: correction.text, markdown, urls });
      }
    }
    setDraft(undefined);
    setEditError('');
    setEditStatus(apply ? t('Corrections applied to the result.', '수정한 글자를 반영했습니다.')
      : t('Changes discarded. Your previous result is unchanged.', '수정을 취소했습니다. 이전 결과는 그대로입니다.'));
  }

  async function copyText() {
    if (!result || editing) return;
    try {
      await navigator.clipboard.writeText(result.text);
      if (outputUrls.current === result.urls && !active.current) setCopyStatus(t('Text copied.', '글자를 복사했습니다.'));
    } catch {
      if (outputUrls.current !== result.urls || active.current) return;
      textBox.current?.focus();
      textBox.current?.select();
      setCopyStatus(t('Could not copy automatically. The text is selected so you can copy it manually.', '자동 복사할 수 없어 글자를 선택했습니다. 기기의 복사 기능을 사용하세요.'));
    }
  }

  const openResult = !!result && !result.isSample && result.editorRevision === editorRevision;
  return <>
    <section className="guide-section" aria-labelledby="image-ocr-input">
      <h2 id="image-ocr-input">{t('Choose an image', '이미지 선택')}</h2>
      <form className="grid gap-4" onSubmit={submit}>
        <fieldset className="grid min-w-0 gap-4" disabled={!!stage || opening}>
          <label className="grid gap-1">{t('PNG, JPG, or still WebP image', 'PNG·JPG·정지 WebP 이미지')}
            <input ref={chooser} className={field} type="file" accept={IMAGE_OCR_ACCEPT} aria-describedby="image-ocr-heif-help"
              onChange={event => select(event.currentTarget.files?.[0], 'file')} />
          </label>
          <p id="image-ocr-heif-help" className="text-sm">
            {t('If you cannot choose your HEIC or HEIF photo, export a JPEG copy on your device. ',
              'HEIC·HEIF 사진이 선택되지 않으면 기기에서 JPEG 복사본을 만들어 다시 선택하세요. ')}
            <a className="guide-editor-link" href={t('https://support.apple.com/en-gb/guide/iphone/iph61c20afe1/27/ios/27',
              'https://support.apple.com/ko-kr/guide/iphone/iph61c20afe1/27/ios/27')}>
              {t('Export with Preview on iPhone (Apple)', 'iPhone 미리보기에서 내보내기 (Apple)')}
            </a>
          </p>
          <label className="grid gap-1">{t('Paste a screenshot or drop a file', '스크린샷 붙여넣기 또는 파일 끌어놓기')}
            <textarea className={field + ' resize-none border-dashed'} rows={2} value="" inputMode="none"
              aria-describedby="image-ocr-transfer-help" placeholder={t('Paste or drop an image here', '이 칸에 이미지 붙여넣기 또는 끌어놓기')}
              onChange={() => {}} onPaste={paste} onDrop={drop} onDragOver={event => event.preventDefault()} />
          </label>
          {canReadClipboard && <button type="button" className="guide-button guide-button-secondary w-fit disabled:opacity-50"
            disabled={readingClipboard} aria-describedby="image-ocr-transfer-help"
            onClick={() => void pasteFromClipboard()}>
            {readingClipboard ? t('Reading the clipboard…', '클립보드를 확인하는 중…')
              : t('Paste image from clipboard', '클립보드 이미지 붙여넣기')}
          </button>}
          <p id="image-ocr-transfer-help" className="text-sm">
            {t('Paste a screenshot here with Ctrl+V (⌘V on Mac). If your browser cannot paste images, choose a file instead.', '캡처한 이미지를 이 칸에 Ctrl+V(맥은 ⌘V)로 붙여넣을 수 있습니다. 브라우저에서 붙여넣을 수 없다면 파일을 선택하세요.')}
          </p>
          <div className="grid justify-items-start gap-2">
            <button type="button" className="guide-button guide-button-secondary disabled:opacity-50"
              disabled={loadingSample} aria-describedby="image-ocr-sample-help" onClick={() => void chooseSample()}>
              {loadingSample ? t('Loading the sample…', '예제 이미지를 여는 중…') : t('Try a sample image', '예제 이미지로 체험하기')}
            </button>
            <p id="image-ocr-sample-help" className="text-sm">
              {t('No image handy? Open a sample with Korean and English text, then select Extract text.',
                '이미지가 없어도 체험할 수 있습니다. 한글·영문 예제를 열고 글자 인식 시작을 누르세요.')}
            </p>
          </div>
          <p role="status" className="break-all">{selection ? t('Selected image: ', '선택한 이미지: ') + (selection.file.name || t('Clipboard image', '클립보드 이미지')) : ''}</p>
          <label className="grid gap-1">{t('Text language in the image', '이미지 속 글자의 언어')}
            <select className={field} value={language} aria-describedby="image-ocr-language-help" onChange={event => {
              const value = event.currentTarget.value;
              if (!locked.current && value !== language && (value === 'eng' || value === 'kor' || value === 'mixed')) {
                invalidateEditorResult(); setLanguage(value);
              }
            }}>
              <option value="mixed">{languageLabel('mixed')}</option>
              <option value="eng">{languageLabel('eng')}</option>
              <option value="kor">{languageLabel('kor')}</option>
            </select>
          </label>
          <p id="image-ocr-language-help" className="text-sm">{t(
            'Choose one language to download only its recognition data. Keep both if the image mixes languages.',
            '한 언어만 고르면 해당 인식 데이터만 받습니다. 두 언어가 섞여 있으면 기본 선택을 유지하세요.',
          )}</p>
          <label className="grid gap-1">{t('Additional rotation (clockwise)', '추가 회전 (시계 방향)')}
            <select className={field} value={rotation} onChange={event => {
              const value = Number(event.currentTarget.value) as ScanRotation;
              if (!locked.current && value !== rotation) { invalidateEditorResult(); setRotation(value); }
            }}>
              <option value={0}>{t('None', '없음')}</option><option value={90}>90°</option><option value={180}>180°</option><option value={270}>270°</option>
            </select>
          </label>
          {selection && <div className="grid min-w-0 gap-2">
            <button className="guide-button guide-button-secondary w-fit" type="button" aria-expanded={showPreview} aria-controls="image-ocr-preview"
              onClick={() => setShowPreview(value => !value)}>
              {showPreview ? t('Hide image preview', '이미지 미리보기 닫기') : t('Preview image and rotation', '이미지와 회전 미리보기')}
            </button>
            <div id="image-ocr-preview" hidden={!showPreview}>
              {showPreview && <OcrImagePreview key={selection.revision} file={selection.file} rotation={rotation} locale={locale} />}
            </div>
          </div>}
          <button className="guide-button guide-button-primary w-fit disabled:opacity-50" type="submit" disabled={!selection || editing}>{t('Extract text', '글자 인식 시작')}</button>
        </fieldset>
        {editing && <p className="text-sm">{t('Apply or discard your edits below before starting a new recognition.', '아래에서 수정을 적용하거나 취소한 뒤 새 인식을 시작하세요.')}</p>}
        {!!stage && <button className="guide-button guide-button-secondary w-fit" type="button" onClick={() => {
          stop();
          setStage('');
          setNotice(t('Canceled. Your previous result is unchanged.', '취소했습니다. 이전 결과는 그대로입니다.'));
        }}>{t('Cancel', '취소')}</button>}
      </form>
      <p role="status">{stage || notice}</p>
      {error && <p role="alert">{error}</p>}
    </section>
    {result && <section className="guide-section" aria-labelledby="image-ocr-result">
      <h2 id="image-ocr-result">{t('Last recognized result', '마지막 인식 결과')}</h2>
      <p className="break-all">{result.name}</p>
      {result.isSample && <p className="text-sm">{t('Sample result. Choose your own image to extract its text.',
        '예제 인식 결과입니다. 내 이미지의 글자를 추출하려면 해당 파일을 선택하세요.')}</p>}
      {!openResult && !result.isSample && <p className="text-sm">
        {t('The previous result is still available below. Recognize the current image again before opening it in the editor.',
          '이전 결과는 아래에 그대로 있습니다. 편집기에서 열려면 현재 이미지의 글자를 다시 인식하세요.')}
      </p>}
      <p className="text-sm">{t('Recognition language: ', '인식에 사용한 언어: ')}{languageLabel(result.language)}</p>
      <div hidden={editing}>
        <div className="flex flex-wrap gap-3">
          <button className="guide-button guide-button-secondary" type="button" disabled={!!stage} onClick={() => void copyText()}>{t('Copy text', '글자 복사')}</button>
          <a className="guide-button guide-button-secondary" href={result.urls.plain} download={result.name.replace(/\.md$/, '.txt')}>
            {t('Download plain text (.txt)', '일반 텍스트 받기 (.txt)')}
          </a>
          <a className="guide-button guide-button-primary" href={result.urls.markdown} download={result.name}>{t('Download Markdown (.md)', '마크다운 받기 (.md)')}</a>
          {!result.isSample && <button type="button" className="guide-button guide-button-secondary disabled:opacity-50"
            disabled={!openResult || !!stage || opening || readingClipboard || loadingSample} aria-describedby="image-ocr-editor-help"
            onClick={() => {
              if (!active.current && !clipboardJob.current && !sampleJob.current && !locked.current
                && !editing && openResult && result.editorRevision === editorGeneration.current) void openInEditor(result);
            }}>
            {opening ? t('Saving Markdown…', '마크다운 저장 중…') : t('Open in Korean editor', '편집기에서 열기')}
          </button>}
        </div>
        {!result.isSample && <p id="image-ocr-editor-help" className="text-sm">
          {t('Only this recognized text is saved locally when you open it. The editor is in Korean.',
            '편집기에서 열기를 누를 때만 인식한 글자를 이 브라우저의 새 문서로 저장합니다.')}
        </p>}
        {openError && <p role="alert">{openError}</p>}
        <p role="status">{copyStatus}</p>
      </div>
      <label className="grid gap-1">
        {editing ? t('Correct the recognized text', '인식한 글자 수정') : t('Recognized text', '인식한 글자')}
        <textarea ref={textBox} className={field + ' min-h-48 font-mono'} value={draft ?? result.text} readOnly={!editing}
          maxLength={IMAGE_OCR_MAX_EDIT_LENGTH} onChange={event => {
            if (editing) { setDraft(event.currentTarget.value); setEditError(''); }
          }} />
      </label>
      <div className="mt-3 flex flex-wrap gap-2">
        {editing ? <>
          <button className="guide-button guide-button-primary" type="button" onClick={() => finishEdit(true)}>
            {t('Apply corrections', '수정 적용')}
          </button>
          <button className="guide-button guide-button-secondary" type="button" onClick={() => finishEdit(false)}>
            {t('Discard changes', '수정 취소')}
          </button>
        </> : <button className="guide-button guide-button-secondary disabled:opacity-50" type="button" disabled={!!stage || opening}
          onClick={() => { if (locked.current) return; setDraft(result.text); setCopyStatus(''); setEditStatus(''); }}>
          {t('Edit recognized text', '인식한 글자 수정')}
        </button>}
      </div>
      <p role="status" className="text-sm">{editStatus}</p>
      {editError && <p role="alert" className="text-sm">{editError}</p>}
      <div hidden={editing}>
        <ImageWordExport key={result.urls.markdown} text={result.text} confidence={result.confidence}
          markdownName={result.name} locale={locale} recognizing={!!stage || editing} />
      </div>
    </section>}
  </>;
}
