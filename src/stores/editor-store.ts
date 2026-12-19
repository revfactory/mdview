'use client';

import { create } from 'zustand';
import type { PptxVisualNotice } from '@/lib/pptx-notice-handoff';

type PdfConversionNotice = { id: string; message: string } | null;

interface EditorState {
  activeDocumentId: string | null;
  pdfConversionNotice: PdfConversionNotice;
  pptxVisualNotice: PptxVisualNotice | null;
  saveStatus: 'idle' | 'saving' | 'saved' | 'error';
  wordCount: number;
  charCount: number;
  cursorPosition: { line: number; col: number };
}

interface EditorActions {
  setActiveDocument: (id: string | null) => void;
  setPdfConversionNotice: (notice: PdfConversionNotice) => void;
  dismissPdfConversionNotice: (id: string) => void;
  setPptxVisualNotice: (notice: PptxVisualNotice | null) => void;
  dismissPptxVisualNotice: (id: string) => void;
  setSaveStatus: (status: 'idle' | 'saving' | 'saved' | 'error') => void;
  updateCounts: (wordCount: number, charCount: number) => void;
  setCursorPosition: (line: number, col: number) => void;
}

export type EditorStore = EditorState & { actions: EditorActions };

export const useEditorStore = create<EditorStore>()((set) => ({
  activeDocumentId: null,
  pdfConversionNotice: null,
  pptxVisualNotice: null,
  saveStatus: 'idle',
  wordCount: 0,
  charCount: 0,
  cursorPosition: { line: 1, col: 1 },
  actions: {
    setActiveDocument: (id) => set((state) => state.activeDocumentId === id
      ? state
      : { activeDocumentId: id, wordCount: 0, charCount: 0 }),
    setPdfConversionNotice: (pdfConversionNotice) => set({ pdfConversionNotice }),
    dismissPdfConversionNotice: (id) => set((state) => state.pdfConversionNotice?.id === id
      ? { pdfConversionNotice: null }
      : state),
    setPptxVisualNotice: (pptxVisualNotice) => set({ pptxVisualNotice }),
    dismissPptxVisualNotice: (id) => set((state) => state.pptxVisualNotice?.id === id
      ? { pptxVisualNotice: null }
      : state),
    setSaveStatus: (status) => set({ saveStatus: status }),
    updateCounts: (wordCount, charCount) => set({ wordCount, charCount }),
    setCursorPosition: (line, col) => set({ cursorPosition: { line, col } }),
  },
}));
