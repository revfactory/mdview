'use client';

import { LocalDocumentBatchConverter } from './local-document-batch';
import '../../app/(ko)/guides/guides.css';

export default function WelcomeMixedConverter({ files }: { files: readonly File[] }) {
  return <>
    <p className="mb-3 text-sm text-[var(--color-text-secondary)]">파일은 이 브라우저에서만 변환합니다. 결과가 필요하면 창을 닫기 전에 내려받으세요.</p>
    <LocalDocumentBatchConverter direction="mixed-markdown" droppedFiles={files} />
  </>;
}
