'use client';

import { useRef, useState } from 'react';
import { localePaths } from '@/lib/locale-paths';

type Viewer = typeof import('./markdown-print-converter').MarkdownPrintConverter;

export function EnglishHomeMarkdownPreview() {
  const [Viewer, setViewer] = useState<Viewer>();
  const [loadError, setLoadError] = useState(false);
  const loading = useRef(false);
  const details = useRef<HTMLDetailsElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [quickFile, setQuickFile] = useState<File>();

  function loadPreview() {
    if (Viewer || loading.current) return;
    loading.current = true;
    setLoadError(false);
    void import('./markdown-print-converter')
      .then(module => setViewer(() => module.MarkdownPrintConverter))
      .catch(() => setLoadError(true))
      .finally(() => { loading.current = false; });
  }
  return (
    <section className="guide-note my-5 min-w-0" aria-label="Quick Markdown preview">
      <button type="button" data-en-home-open-md className="guide-button guide-button-primary"
        onClick={() => picker.current?.click()}>Open a Markdown file</button>
      <input ref={picker} hidden type="file" accept=".md,.markdown,.txt,text/markdown,text/plain" onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (!file || !details.current) return;
        setQuickFile(file);
        details.current.open = true;
        loadPreview();
      }} />
      <details ref={details} className="mt-2 min-w-0" onToggle={event => {
        if (event.currentTarget.open) loadPreview();
      }}>
        <summary className="min-h-11 cursor-pointer py-2 font-semibold">Preview your Markdown here</summary>
        <p>Paste Markdown or open a .md file to see its headings and tables. Your text stays in this tab unless you choose to save or download a copy.</p>
        {Viewer ? <div className="md-view-shell"><Viewer mode="view" locale="en" allowPrint={false} initialPreviewFile={quickFile} /></div> : (
          <p role="status">{loadError ? 'The quick preview could not load. Open the viewer below to try again.' : 'Loading the quick preview…'}</p>
        )}
        <a href={localePaths.markdownViewer.en} className="guide-editor-link">Open the full Markdown viewer to print or save PDF</a>
      </details>
    </section>
  );
}
