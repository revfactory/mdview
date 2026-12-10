'use client';

import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent, type FormEvent } from 'react';
import { ImageWordExport } from './word-export';
import { analytics } from '@/lib/analytics';
import type { ToolLocale } from '@/lib/locale-paths';
import { IMAGE_OCR_ACCEPT, IMAGE_OCR_MAX_BYTES, ImageInputError, imageOcrName, suggestsHeifPhoto, transferImage, type ImageInputSource } from '@/lib/image-ocr-input';
import { describeImageOcrError, recognizeImage } from '@/lib/image-ocr';
import type { OcrLanguage } from '@/lib/local-ocr-worker';
import { isImageOcrConfident } from '@/lib/pdf-scan-document';
import { scanTextBlock, SCAN_DEADLINE_MS, type ScanRotation } from '@/lib/pdf-scan-output';

const field = 'min-w-0 w-full rounded-lg border border-[var(--color-border)] p-2 text-base';
type Run = { controller: AbortController; timer: number };
type Selected = { file: File; source: ImageInputSource };
type Result = { text: string; url: string; name: string; confidence: number; language: OcrLanguage };

export function ImageTextConverter({ locale = 'ko' }: { locale?: ToolLocale } = {}) {
  const t = (en: string, ko: string) => locale === 'en' ? en : ko;
  const [selection, setSelection] = useState<Selected>();
  const [language, setLanguage] = useState<OcrLanguage>('mixed');
  const languageLabel = (value: OcrLanguage) => value === 'eng' ? t('English only', '영어만')
    : value === 'kor' ? t('Korean only', '한국어만') : t('Korean and English', '한국어와 영어');
  const [rotation, setRotation] = useState<ScanRotation>(0);
  const [stage, setStage] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result>();
  const [copyStatus, setCopyStatus] = useState('');
  const active = useRef<Run | null>(null);
  const outputUrl = useRef<string | null>(null);
  const textBox = useRef<HTMLTextAreaElement>(null);
  const chooser = useRef<HTMLInputElement>(null);

  function stop() {
    const run = active.current;
    if (!run) return;
    active.current = null;
    clearTimeout(run.timer);
    run.controller.abort();
  }
  useEffect(() => () => {
    stop();
    if (outputUrl.current) URL.revokeObjectURL(outputUrl.current);
  }, []);

  function select(file: File | undefined, source: ImageInputSource) {
    setSelection(file ? { file, source } : undefined);
    setError('');
    setNotice('');
    setCopyStatus('');
  }

  function offerTransfer(data: DataTransfer, source: 'paste' | 'drop') {
    if (active.current) return;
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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selection || active.current) return;
    const { file, source } = selection;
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
      const recognized = await recognizeImage(file, rotation, language, controller.signal, () => {
        if (active.current === run) setStage(t('Recognizing text in the image…', '이미지 속 글자를 인식하는 중…'));
      });
      if (active.current !== run) return;
      if (!recognized.text) {
        setError(t('No text found. Crop to the text or adjust the rotation, then try again.', '글자를 찾지 못했습니다. 글자가 있는 부분만 자르거나 회전을 조정해 다시 시도해 주세요.'));
        return;
      }
      const url = URL.createObjectURL(new Blob([scanTextBlock(recognized.text) + '\n'], { type: 'text/markdown;charset=utf-8' }));
      if (outputUrl.current) URL.revokeObjectURL(outputUrl.current);
      outputUrl.current = url;
      setResult({ text: recognized.text, url, name: imageOcrName(file.name), confidence: recognized.confidence, language });
      const confident = isImageOcrConfident(recognized.confidence);
      setNotice(!confident ? t('Text extracted with low confidence. Compare it with the original.', '글자를 인식했습니다. 정확도가 낮으니 원본과 비교해 주세요.') : t('Text extracted.', '글자를 인식했습니다.'));
      if (confident) analytics.imageOcrReady(source);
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

  async function copyText() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.text);
      if (outputUrl.current === result.url && !active.current) setCopyStatus(t('Text copied.', '글자를 복사했습니다.'));
    } catch {
      if (outputUrl.current !== result.url || active.current) return;
      textBox.current?.focus();
      textBox.current?.select();
      setCopyStatus(t('Could not copy automatically. The text is selected so you can copy it manually.', '자동 복사할 수 없어 글자를 선택했습니다. 기기의 복사 기능을 사용하세요.'));
    }
  }

  return <>
    <section className="guide-section" aria-labelledby="image-ocr-input">
      <h2 id="image-ocr-input">{t('Choose an image', '이미지 선택')}</h2>
      <form className="grid gap-4" onSubmit={submit}>
        <fieldset className="grid min-w-0 gap-4" disabled={!!stage}>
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
          <p id="image-ocr-transfer-help" className="text-sm">
            {t('Paste a screenshot here with Ctrl+V (⌘V on Mac). If your browser cannot paste images, choose a file instead.', '캡처한 이미지를 이 칸에 Ctrl+V(맥은 ⌘V)로 붙여넣을 수 있습니다. 브라우저에서 붙여넣을 수 없다면 파일을 선택하세요.')}
          </p>
          <p role="status" className="break-all">{selection ? t('Selected image: ', '선택한 이미지: ') + (selection.file.name || t('Clipboard image', '클립보드 이미지')) : ''}</p>
          <label className="grid gap-1">{t('Text language in the image', '이미지 속 글자의 언어')}
            <select className={field} value={language} aria-describedby="image-ocr-language-help" onChange={event => {
              const value = event.currentTarget.value;
              if (value === 'eng' || value === 'kor' || value === 'mixed') setLanguage(value);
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
            <select className={field} value={rotation} onChange={event => setRotation(Number(event.currentTarget.value) as ScanRotation)}>
              <option value={0}>{t('None', '없음')}</option><option value={90}>90°</option><option value={180}>180°</option><option value={270}>270°</option>
            </select>
          </label>
          <button className="guide-button guide-button-primary w-fit disabled:opacity-50" type="submit" disabled={!selection}>{t('Extract text', '글자 인식 시작')}</button>
        </fieldset>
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
      <p className="text-sm">{t('Recognition language: ', '인식에 사용한 언어: ')}{languageLabel(result.language)}</p>
      <div className="flex flex-wrap gap-3">
        <button className="guide-button guide-button-secondary" type="button" disabled={!!stage} onClick={() => void copyText()}>{t('Copy text', '글자 복사')}</button>
        <a className="guide-button guide-button-primary" href={result.url} download={result.name}>{t('Download Markdown (.md)', '마크다운 받기 (.md)')}</a>
      </div>
      <p role="status">{copyStatus}</p>
      <label className="grid gap-1">{t('Recognized text', '인식한 글자')}
        <textarea ref={textBox} className={field + ' min-h-48 font-mono'} value={result.text} readOnly />
      </label>
      <ImageWordExport key={result.url} text={result.text} confidence={result.confidence}
        markdownName={result.name} locale={locale} recognizing={!!stage} />
    </section>}
  </>;
}
