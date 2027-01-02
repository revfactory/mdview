'use client';

import { useEffect, useRef, useState } from 'react';
import { DOCX_MIME } from '@/lib/docx-input';
import type { ToolLocale } from '@/lib/locale-paths';
import { imageDocumentSource, isImageOcrConfident } from '@/lib/pdf-scan-document';

export function ImageWordExport({ text, confidence, markdownName, locale, recognizing }: {
  text: string;
  confidence: number;
  markdownName: string;
  locale: ToolLocale;
  recognizing: boolean;
}) {
  const t = (en: string, ko: string) => locale === 'en' ? en : ko;
  const [url, setUrl] = useState('');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const active = useRef<AbortController | null>(null);
  const ownedUrl = useRef('');
  const needsReview = !isImageOcrConfident(confidence);

  useEffect(() => () => {
    const pending = active.current;
    active.current = null;
    pending?.abort();
    if (ownedUrl.current) URL.revokeObjectURL(ownedUrl.current);
  }, []);

  async function makeWord() {
    if (active.current || ownedUrl.current || recognizing || needsReview) return;
    setError('');
    const source = imageDocumentSource(text, confidence);
    if (source.kind !== 'ready') {
      setError(t('This text cannot be exported to Word. Copy it or download Markdown.', '이 글자는 Word로 저장할 수 없습니다. 복사하거나 마크다운으로 받아 주세요.'));
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setWorking(true);
    try {
      const { buildHwpWord } = await import('@/lib/hwp-word-browser');
      if (active.current !== controller) return;
      const result = await buildHwpWord(source.markdown, controller.signal, locale);
      if (active.current !== controller) return;
      if (result.kind !== 'ready' || !result.bytes.byteLength || result.hasFallback) throw new Error('export');
      const next = URL.createObjectURL(new Blob([result.bytes], { type: DOCX_MIME }));
      ownedUrl.current = next;
      setUrl(next);
    } catch {
      if (active.current === controller) setError(t('Could not create the Word file. Copy the text or download Markdown.', 'Word 파일을 만들지 못했습니다. 글자를 복사하거나 마크다운으로 받아 주세요.'));
    } finally {
      if (active.current === controller) {
        active.current = null;
        setWorking(false);
      }
    }
  }

  if (needsReview) return <p className="mt-2 text-sm">{t('Check this result against the image. You can copy it or download Markdown; Word export is not offered for low-confidence text.', '이 결과를 원본과 비교해 주세요. 인식 신뢰도가 낮으면 복사와 마크다운 다운로드만 가능합니다.')}</p>;

  return <div className="mt-3 grid justify-items-start gap-2">
    <p id="image-ocr-word-help" className="text-sm">{t('Word includes editable text only, not tables, pictures, or the original layout. Compare important text with the image.', 'Word에는 편집 가능한 글자만 담습니다. 표·그림·원래 배치는 재현하지 않습니다. 중요한 글자는 원본과 비교해 주세요.')}</p>
    {url ? <a className="guide-button guide-button-secondary" href={url} download={markdownName.replace(/\.md$/, '.docx')}
      aria-describedby="image-ocr-word-help">{t('Download Word (.docx)', 'Word 받기 (.docx)')}</a>
      : <button type="button" className="guide-button guide-button-secondary disabled:opacity-50" disabled={working || recognizing}
        aria-describedby="image-ocr-word-help" onClick={() => void makeWord()}>{t('Create Word file', 'Word 파일 만들기')}</button>}
    <p role="status" className="text-sm">{working ? t('Creating the Word file…', 'Word 파일을 만드는 중…')
      : url ? t('The Word file is ready to download.', 'Word 파일을 받을 수 있습니다.') : ''}</p>
    {error && <p role="alert" className="text-sm">{error}</p>}
  </div>;
}
