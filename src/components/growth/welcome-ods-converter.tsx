'use client';

import { OdsConverter } from './ods-converter';
import '../../app/(ko)/guides/guides.css';

export default function WelcomeOdsConverter({ file }: { file: File }) {
  return <>
    <p className="mb-3 text-sm text-[var(--color-text-secondary)]">파일은 이 브라우저에서만 읽습니다. 결과가 필요하면 창을 닫기 전에 내려받으세요.</p>
    <OdsConverter locale="ko" stagedFile={file} />
  </>;
}
