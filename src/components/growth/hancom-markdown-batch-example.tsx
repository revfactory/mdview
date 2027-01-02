'use client';

import { useEffect, useRef, useState } from 'react';
import type { ToolLocale } from '@/lib/locale-paths';

type ExampleResult = { url: string; names: string[] };

export function HancomMarkdownBatchExample({ locale = 'ko' }: { locale?: ToolLocale }) {
  const t = (ko: string, en: string) => locale === 'en' ? en : ko;
  const current = useRef<AbortController | null>(null);
  const outputUrl = useRef<string | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState(false);
  const [result, setResult] = useState<ExampleResult>();

  useEffect(() => () => {
    current.current?.abort();
    current.current = null;
    if (outputUrl.current) URL.revokeObjectURL(outputUrl.current);
    outputUrl.current = null;
  }, []);

  async function run() {
    if (current.current) return;
    const controller = new AbortController();
    const { signal } = controller;
    current.current = controller;
    setRunning(true);
    setError(false);
    try {
      const [{ loadHancomMarkdownBatchSample }, { convertHwpBatch }, { parseDedicatedBatchHwpFile, createHwpBatchZip }] =
        await Promise.all([import('@/lib/mixed-markdown-samples'), import('@/lib/hwp-batch'), import('@/lib/hwp-batch-browser')]);
      const examples = await loadHancomMarkdownBatchSample(signal, locale);
      const items = await convertHwpBatch(examples, { signal, parse: parseDedicatedBatchHwpFile });
      const names = items.flatMap(item => item.outputName ? [item.outputName] : []);
      if (names.length !== examples.length) throw new Error('Example conversion incomplete');
      const zip = await createHwpBatchZip(items);
      signal.throwIfAborted();
      const url = URL.createObjectURL(zip);
      if (outputUrl.current) URL.revokeObjectURL(outputUrl.current);
      outputUrl.current = url;
      setResult({ url, names });
    } catch {
      if (!signal.aborted) setError(true);
    } finally {
      if (current.current === controller) {
        current.current = null;
        setRunning(false);
      }
    }
  }

  return <section id="hancom-batch-example" className="guide-section grid gap-2" aria-labelledby="hwp-markdown-example-title">
    <h2 id="hwp-markdown-example-title">{t('파일 없이 한글 일괄 변환 체험', 'Try a Hancom batch without your own files')}</h2>
    <p>{t('공개 예제 두 개(한국어·영어 HWPX)를 변환해 마크다운 ZIP을 받아 보세요. 위에서 선택한 파일과 변환 결과는 바뀌지 않습니다.',
      'Convert two public HWPX samples, one Korean and one English, and download a Markdown ZIP. This does not change the files or results above.')}</p>
    <button type="button" className="guide-button guide-button-secondary w-fit" disabled={running} onClick={() => void run()}>
      {t('예제 두 개 변환', 'Convert two sample files')}
    </button>
    <p role="status">{running ? t('예제를 변환하는 중…', 'Converting the samples…') :
      result && !error ? t('예제 마크다운 두 개를 ZIP으로 받을 수 있습니다.', 'Both sample Markdown files are ready in the ZIP.') : ''}</p>
    {error && <p role="alert">{t('예제를 변환하지 못했습니다. 다시 시도하거나 위에서 내 파일을 선택하세요.',
      'Could not convert the samples. Try again, or choose your own files above.')}</p>}
    {result && <ul aria-label={t('예제 ZIP에 담긴 마크다운', 'Markdown files in the sample ZIP')}>
      {result.names.map(name => <li key={name}><bdi>{name}</bdi></li>)}
    </ul>}
    {result && <a href={result.url} download="MDView-Hancom-Examples.zip" className="guide-button guide-button-secondary w-fit">
      {t('예제 ZIP 다운로드', 'Download sample ZIP')}
    </a>}
  </section>;
}
