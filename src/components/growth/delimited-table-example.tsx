'use client';

import { useEffect, useRef, useState } from 'react';
import { CopyMarkdownResult } from './copy-markdown-result';
import { delimitedToMarkdown, detectPastedDelimiter } from '@/lib/delimited-to-markdown';
import type { ToolLocale } from '@/lib/locale-paths';

const examples = {
  en: {
    title: 'Try a CSV example',
    help: 'See how quoted commas and leading zeros look in Markdown. Your own input and result stay unchanged.',
    source: 'Code,Item,Quantity\n00123,"Paper, A4",2\n00456,Notebook,1',
    convert: 'Convert example',
    output: 'Example Markdown',
    copy: 'Copy example Markdown',
    download: 'Download example (.md)',
    error: 'Could not convert the example. Please try again.',
  },
  ko: {
    title: '파일 없이 CSV 예제 체험',
    help: '쉼표가 든 셀과 앞자리 0이 마크다운에서 어떻게 표시되는지 확인하세요. 내 입력과 변환 결과는 바뀌지 않습니다.',
    source: '코드,품목,수량\n00123,"용지, A4",2\n00456,노트,1',
    convert: '예제 변환',
    output: '예제 마크다운',
    copy: '예제 마크다운 복사',
    download: '예제 .md 다운로드',
    error: '예제를 변환하지 못했습니다. 다시 시도해 주세요.',
  },
};

export function DelimitedTableExample({ locale }: { locale: ToolLocale }) {
  const example = examples[locale];
  const activeUrl = useRef<string | null>(null);
  const [result, setResult] = useState<{ markdown: string; url: string }>();
  const [failed, setFailed] = useState(false);

  useEffect(() => () => {
    if (activeUrl.current) URL.revokeObjectURL(activeUrl.current);
    activeUrl.current = null;
  }, []);

  function convert() {
    if (activeUrl.current) return;
    setFailed(false);
    try {
      const delimiter = detectPastedDelimiter(example.source, true);
      if (delimiter !== 'csv') throw new Error('Unexpected example delimiter');
      const { markdown } = delimitedToMarkdown(example.source, delimiter, true, { headerLanguage: locale });
      const url = URL.createObjectURL(new Blob([markdown], { type: 'text/markdown;charset=utf-8' }));
      activeUrl.current = url;
      setResult({ markdown, url });
    } catch {
      setFailed(true);
    }
  }

  return (
    <details id="csv-example" className="min-w-0 rounded-lg border border-[var(--color-border)] p-3">
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">{example.title}</summary>
      <div className="grid min-w-0 gap-3">
        <p className="text-sm">{example.help}</p>
        <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg border border-[var(--color-border)] p-3 text-sm">{example.source}</pre>
        <button type="button" className="guide-button guide-button-secondary justify-self-start"
          aria-disabled={!!result} onClick={convert}>{example.convert}</button>
        <p role="status" className="sr-only">{result ? example.output : ''}</p>
        {failed && <p role="alert" className="guide-note">{example.error}</p>}
        {result && <>
          <label className="block font-semibold">{example.output}
            <textarea rows={5} readOnly value={result.markdown}
              className="mt-2 block w-full rounded-lg border border-[var(--color-border)] p-3 font-mono text-sm" />
          </label>
          <CopyMarkdownResult markdown={result.markdown} locale={locale} label={example.copy} />
          <a href={result.url} download="mdview-csv-example.md" className="guide-button guide-button-primary justify-self-start">{example.download}</a>
        </>}
      </div>
    </details>
  );
}
