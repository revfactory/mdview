'use client';

import { useRef, useState } from 'react';
import { localePaths } from '@/lib/locale-paths';

type Viewer = typeof import('./markdown-print-converter').MarkdownPrintConverter;

export function EnglishHomeMarkdownPreview() {
  const [Viewer, setViewer] = useState<Viewer>();
  const [loadError, setLoadError] = useState(false);
  const loading = useRef(false);
  return (
    <details className="guide-note my-5 min-w-0" onToggle={event => {
      if (!event.currentTarget.open || Viewer || loading.current) return;
      loading.current = true;
      setLoadError(false);
      void import('./markdown-print-converter')
        .then(module => setViewer(() => module.MarkdownPrintConverter))
        .catch(() => setLoadError(true))
        .finally(() => { loading.current = false; });
    }}>
      <summary className="min-h-11 cursor-pointer py-2 font-semibold">Preview your Markdown here</summary>
      <p>Paste Markdown or open a .md file to see its headings and tables. Your text stays in this tab unless you choose to save or download a copy.</p>
      {Viewer ? <div className="md-view-shell"><Viewer mode="view" locale="en" allowPrint={false} /></div> : (
        <p role="status">{loadError ? 'The quick preview could not load. Open the viewer below to try again.' : 'Loading the quick preview…'}</p>
      )}
      <a href={localePaths.markdownViewer.en} className="guide-editor-link">Open the full Markdown viewer to print or save PDF</a>
    </details>
  );
}
