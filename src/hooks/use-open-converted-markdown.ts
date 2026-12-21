'use client';

import { useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { analytics } from '@/lib/analytics';
import { stagePptxVisualNotice } from '@/lib/pptx-notice-handoff';

interface ConverterResult {
  markdown: string;
  name: string;
  title?: string;
  coverage?: string;
  omittedVisualSlides?: readonly number[];
}

export function useOpenConvertedMarkdown(source: 'docx' | 'pdf' | 'scan-pdf' | 'xlsx' | 'pptx' | 'table' | 'html' | 'ods' | 'odt' | 'image-ocr' | 'hancom' | 'json', locale: 'ko' | 'en' = 'ko') {
  const router = useRouter();
  const mounted = useRef(false);
  const locked = useRef(false);
  const saved = useRef<{ result: ConverterResult; id: string } | undefined>(undefined);
  const [opening, setOpening] = useState(false);
  const [openError, setOpenError] = useState('');

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  function clearOpenError() {
    setOpenError('');
  }

  function discardSavedResult() {
    saved.current = undefined;
  }

  async function openInEditor(result: ConverterResult) {
    if (locked.current) return;
    locked.current = true;
    setOpening(true);
    clearOpenError();
    try {
      const [{ createImportedDocument }, { useEditorStore }, { useUIStore }] = await Promise.all([
        import('@/lib/import-document'), import('@/stores/editor-store'), import('@/stores/ui-store'),
      ]);
      if (!mounted.current) return;
      let id = saved.current?.result === result ? saved.current.id : undefined;
      if (!id) {
        ({ id } = await createImportedDocument(result.markdown, result.title ?? result.name.slice(0, -3)));
        saved.current = { result, id };
        if (source === 'docx') analytics.docxResultSaved();
        else if (source === 'pdf') analytics.pdfResultSaved();
        else if (source === 'xlsx') analytics.xlsxResultSaved();
        else if (source === 'pptx' && locale === 'ko') analytics.pptxResultSaved();
        else if (source === 'table' && locale === 'ko') analytics.tableResultSaved();
      }
      if (!mounted.current) return;
      const ui = useUIStore.getState();
      if (ui.isMobile) ui.actions.closeSidebar();
      const { actions } = useEditorStore.getState();
      if (source === 'pdf' || source === 'scan-pdf') actions.setPdfConversionNotice(result.coverage ? { id, message: result.coverage } : null);
      if (source === 'pptx') {
        const notice = result.omittedVisualSlides?.length ? { id, slides: result.omittedVisualSlides } : null;
        actions.setPptxVisualNotice(notice);
        if (locale === 'en') {
          try { stagePptxVisualNotice(notice, window.sessionStorage); } catch { /* Result is already saved. */ }
        }
      }
      actions.setActiveDocument(id);
      router.push('/');
    } catch {
      if (mounted.current) {
        const alreadySaved = saved.current?.result === result;
        setOpenError(locale === 'en'
          ? (alreadySaved ? 'Markdown was saved. Try opening it again or find it in the Korean editor’s document list.'
            : 'Could not save Markdown in this browser. Try again or download the .md file.')
          : (alreadySaved ? '문서는 저장했습니다. 다시 열거나 홈의 문서 목록에서 찾을 수 있습니다.'
            : '변환 결과를 이 브라우저에 저장하지 못했습니다. 다시 시도하거나 .md로 다운로드하세요.'));
      }
    } finally {
      locked.current = false;
      if (mounted.current) setOpening(false);
    }
  }

  return { opening, openError, openInEditor, clearOpenError, discardSavedResult, locked };
}
