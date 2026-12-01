'use client';

import { useState } from 'react';
import Link from 'next/link';
import { analytics } from '@/lib/analytics';
import { conversionTools, sourceFormats, toolsForSource } from '@/lib/conversion-catalog';

export function ToolFinder() {
  const [source, setSource] = useState('');
  const tools = source === '' ? conversionTools : toolsForSource(source);
  return (
    <section aria-labelledby="tool-list-title">
      <h2 id="tool-list-title" className="guide-index-heading">변환 도구 찾기</h2>
      <div className="guide-section grid gap-2">
        <label className="font-semibold" htmlFor="tool-source-format">가지고 있는 파일</label>
        <select id="tool-source-format" className="block min-h-11 w-full max-w-md rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 text-base text-[var(--color-text)]"
          value={source} onChange={event => setSource(event.currentTarget.value)} aria-controls="tool-results">
          <option value="">모든 형식 보기</option>
          {sourceFormats.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
        <p role="status" className="text-sm text-[var(--color-text-secondary)]">
          {tools.length ? `가능한 작업 ${tools.length}개` : '이 형식으로 시작하는 도구는 없습니다.'}
        </p>
      </div>
      <ul id="tool-results" className="guide-grid mt-4 list-none p-0">
        {tools.map(tool => (
          <li key={tool.route} className="min-w-0">
            <Link href={tool.route} prefetch={false} className="guide-card h-full"
              onNavigate={() => analytics.toolCatalogChoose(tool.route)}>
              <span className="guide-card-number">결과 / {tool.target}</span>
              <h3>{tool.title}</h3>
              <p>{tool.description}</p>
              <span className="guide-card-action">{tool.route.startsWith('/guides/') ? '사용법 보기' : '변환 도구 열기'} <span aria-hidden="true">↗</span></span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
