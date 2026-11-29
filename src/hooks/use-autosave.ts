'use client';

import { useCallback, useRef } from 'react';
import { useEditorStore } from '@/stores/editor-store';
import { enqueueDocumentSave } from '@/lib/document-save-queue';
import { PlainContentConflict, updatePlainContentIfUnchanged, type PlainContentBaseline } from '@/db/documents';

export interface PlainSaveSession {
  id: string;
  baseline: PlainContentBaseline;
  draft: string;
  conflict?: PlainContentConflict;
}

/** Save only user edits, never a render containing the previous document's state. */
export function useAutosave(
  documentId: string | null,
  onConflict: (id: string, draft: string) => void,
) {
  const revision = useRef(0);
  return useCallback(async (content: string, htmlContent: string, session: PlainSaveSession | null) => {
    if (!documentId || !session || session.id !== documentId || session.conflict) return;
    session.draft = content;
    const request = ++revision.current;
    const { actions } = useEditorStore.getState();
    const report = (status: 'saving' | 'saved' | 'error') => {
      if (revision.current === request && useEditorStore.getState().activeDocumentId === documentId) actions.setSaveStatus(status);
    };
    report('saving');
    try {
      await enqueueDocumentSave(documentId, content, htmlContent, async (id, markdown, html) => {
        if (session.conflict) throw session.conflict;
        try {
          await updatePlainContentIfUnchanged(id, session.baseline, markdown, html);
          session.baseline = { content: markdown, htmlContent: html };
        } catch (error) {
          if (error instanceof PlainContentConflict) {
            session.conflict = error;
            onConflict(id, session.draft);
          }
          throw error;
        }
      });
      report('saved');
    } catch (error) {
      if (!(error instanceof PlainContentConflict)) console.error('Autosave failed:', error);
      report('error');
    }
  }, [documentId, onConflict]);
}
