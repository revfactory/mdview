'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { analytics } from '@/lib/analytics';
import { IMAGE_OCR_ACCEPT, imageOcrName } from '@/lib/image-ocr-input';
import { describeImageOcrError, recognizeImage } from '@/lib/image-ocr';
import { scanTextBlock, SCAN_DEADLINE_MS, type ScanRotation } from '@/lib/pdf-scan-output';

const field = 'min-w-0 w-full rounded-lg border border-[var(--color-border)] p-2 text-base';
type Run = { controller: AbortController; timer: number };
type Result = { text: string; url: string; name: string };

export function ImageTextConverter() {
  const [file, setFile] = useState<File>();
  const [rotation, setRotation] = useState<ScanRotation>(0);
  const [stage, setStage] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [result, setResult] = useState<Result>();
  const [copyStatus, setCopyStatus] = useState('');
  const active = useRef<Run | null>(null);
  const outputUrl = useRef<string | null>(null);
  const textBox = useRef<HTMLTextAreaElement>(null);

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

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!file || active.current) return;
    const controller = new AbortController();
    const run = { controller, timer: window.setTimeout(() => {
      if (active.current !== run) return;
      stop();
      setStage('');
      setError('인식 시간이 길어 중단했습니다. 더 작은 이미지나 안정적인 연결에서 다시 시도해 주세요.');
    }, SCAN_DEADLINE_MS) };
    active.current = run;
    setError('');
    setNotice('');
    setCopyStatus('');
    setStage('이미지를 여는 중…');
    try {
      const recognized = await recognizeImage(file, rotation, controller.signal, () => {
        if (active.current === run) setStage('이미지 속 글자를 인식하는 중…');
      });
      if (active.current !== run) return;
      if (!recognized.text) {
        setError('글자를 찾지 못했습니다. 글자가 있는 부분만 자르거나 회전을 조정해 다시 시도해 주세요.');
        return;
      }
      const url = URL.createObjectURL(new Blob([scanTextBlock(recognized.text) + '\n'], { type: 'text/markdown;charset=utf-8' }));
      if (outputUrl.current) URL.revokeObjectURL(outputUrl.current);
      outputUrl.current = url;
      setResult({ text: recognized.text, url, name: imageOcrName(file.name) });
      setNotice(recognized.confidence < 70 ? '글자를 인식했습니다. 정확도가 낮으니 원본과 비교해 주세요.' : '글자를 인식했습니다.');
      if (recognized.confidence >= 70) analytics.imageOcrReady();
    } catch (reason) {
      if (active.current === run) setError(describeImageOcrError(reason));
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
      if (outputUrl.current === result.url && !active.current) setCopyStatus('글자를 복사했습니다.');
    } catch {
      if (outputUrl.current !== result.url || active.current) return;
      textBox.current?.focus();
      textBox.current?.select();
      setCopyStatus('자동 복사할 수 없어 글자를 선택했습니다. 기기의 복사 기능을 사용하세요.');
    }
  }

  return <>
    <section className="guide-section" aria-labelledby="image-ocr-input">
      <h2 id="image-ocr-input">이미지 선택</h2>
      <form className="grid gap-4" onSubmit={submit}>
        <fieldset className="grid min-w-0 gap-4" disabled={!!stage}>
          <label className="grid gap-1">PNG 또는 JPG 이미지
            <input className={field} type="file" accept={IMAGE_OCR_ACCEPT} onChange={event => {
              setFile(event.currentTarget.files?.[0]);
              setError('');
              setNotice('');
              setCopyStatus('');
            }} />
          </label>
          <label className="grid gap-1">추가 회전 (시계 방향)
            <select className={field} value={rotation} onChange={event => setRotation(Number(event.currentTarget.value) as ScanRotation)}>
              <option value={0}>없음</option><option value={90}>90°</option><option value={180}>180°</option><option value={270}>270°</option>
            </select>
          </label>
          <button className="guide-button guide-button-primary w-fit disabled:opacity-50" type="submit" disabled={!file}>글자 인식 시작</button>
        </fieldset>
        {!!stage && <button className="guide-button guide-button-secondary w-fit" type="button" onClick={() => {
          stop();
          setStage('');
          setNotice('취소했습니다. 이전 결과는 그대로입니다.');
        }}>취소</button>}
      </form>
      <p role="status">{stage || notice}</p>
      {error && <p role="alert">{error}</p>}
    </section>
    {result && <section className="guide-section" aria-labelledby="image-ocr-result">
      <h2 id="image-ocr-result">마지막 인식 결과</h2>
      <p className="break-all">{result.name}</p>
      <div className="flex flex-wrap gap-3">
        <button className="guide-button guide-button-secondary" type="button" disabled={!!stage} onClick={() => void copyText()}>글자 복사</button>
        <a className="guide-button guide-button-primary" href={result.url} download={result.name}>마크다운 받기 (.md)</a>
      </div>
      <p role="status">{copyStatus}</p>
      <label className="grid gap-1">인식한 글자
        <textarea ref={textBox} className={field + ' min-h-48 font-mono'} value={result.text} readOnly />
      </label>
    </section>}
  </>;
}
