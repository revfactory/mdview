'use client';

import React, { useState, useCallback, useMemo } from 'react';
import {
  FileText,
  Clock,
  FolderPlus,
  Plus,
  Import,
  Info,
  Sun,
  Moon,
  ChevronRight,
  ChevronDown,
  FolderOpen,
  Folder as FolderIcon,
  MoreHorizontal,
  Pencil,
  Trash2,
  FileCode,
  ClipboardPaste,
  ArrowRightLeft,
} from 'lucide-react';
import { SearchInput } from '../ui/search-input';
import { Tooltip } from '../ui/tooltip';
import { DocumentList } from '@/components/features/document/document-list';
import {
  useDocuments,
  useRecentDocuments,
} from '@/hooks/use-documents';
import { useFolderTree, type FolderTreeNode } from '@/hooks/use-folders';
import { useUIStore } from '@/stores/ui-store';
import { useSystemTheme } from '@/hooks/use-system-theme';
import { isDarkTheme } from '@/lib/theme';
import packageInfo from '../../../package.json';
import { createFolder, updateFolder, deleteFolder } from '@/db/folders';
import { updateDocument } from '@/db/documents';
import { DropdownMenu, type DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { PromptDialog, ConfirmDialog, AlertDialog } from '@/components/ui/dialog';
import type { WorkspaceExportOption } from '@/lib/workspace-export-selection';
import { analytics } from '@/lib/analytics';
import { SiteInfoLinks } from '@/components/growth/site-footer';

type ViewId = 'all' | 'recent';

export interface SidebarProps {
  activeDocumentId: string | null;
  onNewDocument?: () => void;
  onSelectDocument?: (id: string) => void;
  onToggleFavorite?: (id: string) => void;
  onDeleteDocument?: (id: string) => void;
  onDuplicateDocument?: (id: string) => void;
  onImport?: () => void;
  onImportMarkdown?: () => void;
  onImportPdf?: () => void;
  onPasteMarkdown?: () => void;
  onSettings?: () => void;
  onWorkspaceExport?: (options: WorkspaceExportOption[]) => void;
}

function FolderTreeItem({
  node,
  activeDocumentId,
  onSelectDocument,
  onToggleFavorite,
  onDeleteDocument,
  onDuplicateDocument,
  onDropDocument,
  onRenameFolder,
  onDeleteFolder,
  depth = 0,
}: {
  node: FolderTreeNode;
  activeDocumentId: string | null;
  onSelectDocument?: (id: string) => void;
  onToggleFavorite?: (id: string) => void;
  onDeleteDocument?: (id: string) => void;
  onDuplicateDocument?: (id: string) => void;
  onDropDocument?: (docId: string, folderId: string) => void;
  onRenameFolder?: (id: string, currentName: string) => void;
  onDeleteFolder?: (id: string, name: string) => void;
  depth?: number;
}) {
  const [expanded, setExpanded] = useState(node.isExpanded);
  const [dragOver, setDragOver] = useState(false);

  const folderMenuItems = useMemo<DropdownMenuItem[]>(() => [
    {
      label: '이름 변경',
      icon: Pencil,
      onClick: () => onRenameFolder?.(node.id, node.name),
    },
    {
      label: '',
      onClick: () => {},
      divider: true,
    },
    {
      label: '삭제',
      icon: Trash2,
      onClick: () => onDeleteFolder?.(node.id, node.name),
      danger: true,
    },
  ], [node.id, node.name, onRenameFolder, onDeleteFolder]);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('application/x-doc-id')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      setDragOver(true);
    }
  }, []);

  const handleDragLeave = useCallback(() => {
    setDragOver(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent) => {
      e.preventDefault();
      setDragOver(false);
      const docId = e.dataTransfer.getData('application/x-doc-id');
      if (docId && onDropDocument) {
        onDropDocument(docId, node.id);
      }
    },
    [node.id, onDropDocument]
  );

  return (
    <div className="group/folder">
      <div
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        className={`
          flex items-center gap-1.5 w-full px-2 py-1 rounded-md text-sm
          transition-colors
          ${
            dragOver
              ? 'bg-[var(--color-accent-light)] text-[var(--color-accent)] ring-2 ring-[var(--color-accent)]/30'
              : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]'
          }
        `}
        style={{ paddingLeft: `${8 + depth * 16}px` }}
      >
        <button
          onClick={() => setExpanded(!expanded)}
          className="flex items-center gap-1.5 flex-1 min-w-0 cursor-pointer"
        >
          {expanded ? (
            <ChevronDown className="w-3 h-3 shrink-0" />
          ) : (
            <ChevronRight className="w-3 h-3 shrink-0" />
          )}
          {expanded ? (
            <FolderOpen className="w-4 h-4 shrink-0" style={{ color: dragOver ? undefined : node.color }} />
          ) : (
            <FolderIcon className="w-4 h-4 shrink-0" style={{ color: dragOver ? undefined : node.color }} />
          )}
          <span className="truncate flex-1 text-left">{node.name}</span>
          {node.documents.length > 0 && (
            <span className="text-xs text-[var(--color-text-muted)]">
              {node.documents.length}
            </span>
          )}
        </button>
        <div className="shrink-0 opacity-0 group-hover/folder:opacity-100 transition-opacity" onClick={(e) => e.stopPropagation()}>
          <DropdownMenu
            trigger={
              <button
                aria-label="폴더 메뉴"
                className="flex items-center justify-center w-5 h-5 rounded text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-secondary)] transition-colors cursor-pointer"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
            }
            items={folderMenuItems}
            align="end"
          />
        </div>
      </div>
      {expanded && (
        <div>
          {node.children.map((child) => (
            <FolderTreeItem
              key={child.id}
              node={child}
              activeDocumentId={activeDocumentId}
              onSelectDocument={onSelectDocument}
              onToggleFavorite={onToggleFavorite}
              onDeleteDocument={onDeleteDocument}
              onDuplicateDocument={onDuplicateDocument}
              onDropDocument={onDropDocument}
              onRenameFolder={onRenameFolder}
              onDeleteFolder={onDeleteFolder}
              depth={depth + 1}
            />
          ))}
          {node.documents.length > 0 && (
            <div style={{ paddingLeft: `${depth * 16}px` }}>
              <DocumentList
                documents={node.documents}
                activeDocumentId={activeDocumentId}
                onSelect={onSelectDocument ?? (() => {})}
                onToggleFavorite={onToggleFavorite}
                onDelete={onDeleteDocument}
                onDuplicate={onDuplicateDocument}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function Sidebar({
  activeDocumentId,
  onNewDocument,
  onSelectDocument,
  onToggleFavorite,
  onDeleteDocument,
  onDuplicateDocument,
  onImport,
  onImportMarkdown,
  onImportPdf,
  onPasteMarkdown,
  onSettings,
  onWorkspaceExport,
}: SidebarProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [activeView, setActiveView] = useState<ViewId>('all');
  const [folderPromptOpen, setFolderPromptOpen] = useState(false);
  const [renameTarget, setRenameTarget] = useState<{ id: string; name: string } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string } | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);

  const theme = useUIStore((s) => s.theme);
  const { setTheme } = useUIStore((s) => s.actions);

  const allDocuments = useDocuments();
  const recentDocs = useRecentDocuments(20);
  const folderTree = useFolderTree();

  const systemDark = useSystemTheme();
  const isDark = isDarkTheme(theme, systemDark);

  const hasFolders = folderTree && folderTree.length > 0;

  const toggleTheme = useCallback(() => {
    const newTheme = isDark ? 'light' : 'dark';
    setTheme(newTheme);
    analytics.themeToggle(newTheme);
  }, [isDark, setTheme]);

  const handleImportMarkdown = useCallback(() => {
    onImportMarkdown?.();
  }, [onImportMarkdown]);

  const handleAddFolder = useCallback(() => {
    setFolderPromptOpen(true);
  }, []);

  const handleFolderCreate = useCallback(async (name: string) => {
    await createFolder({ name });
    analytics.folderCreate();
  }, []);

  const handleRenameFolder = useCallback((id: string, currentName: string) => {
    setRenameTarget({ id, name: currentName });
  }, []);

  const handleRenameFolderConfirm = useCallback(async (newName: string) => {
    if (renameTarget) {
      await updateFolder(renameTarget.id, { name: newName });
    }
  }, [renameTarget]);

  const handleDeleteFolder = useCallback((id: string, name: string) => {
    setDeleteTarget({ id, name });
  }, []);

  const handleDeleteFolderConfirm = useCallback(async () => {
    if (deleteTarget) {
      await deleteFolder(deleteTarget.id);
      analytics.folderDelete();
    }
  }, [deleteTarget]);

  const handleDropToFolder = useCallback(async (docId: string, folderId: string) => {
    await updateDocument(docId, { folderId });
  }, []);

  const handleDropToRoot = useCallback(
    async (e: React.DragEvent) => {
      if (!e.dataTransfer.types.includes('application/x-doc-id')) return;
      e.preventDefault();
      const docId = e.dataTransfer.getData('application/x-doc-id');
      if (docId) {
        await updateDocument(docId, { folderId: null });
      }
    },
    []
  );

  const handleRootDragOver = useCallback((e: React.DragEvent) => {
    if (e.dataTransfer.types.includes('application/x-doc-id')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
    }
  }, []);

  // Match equivalent text without rewriting imported titles or excerpts.
  const searchKey = searchQuery.trim().normalize('NFC').toLowerCase();

  // Determine which documents to display based on active view
  const displayDocuments = useMemo(() => {
    let docs: typeof allDocuments;
    switch (activeView) {
      case 'recent':
        docs = recentDocs;
        break;
      default:
        docs = allDocuments;
    }

    if (!docs) return [];

    // Filter out documents that belong to a folder (show only root docs)
    let filtered = hasFolders
      ? docs.filter((d) => !d.folderId)
      : docs;

    // Apply search filter - search across ALL docs including folder docs
    if (searchKey) {
      // When searching, show all matching docs regardless of folder
      filtered = (docs).filter(
        (d) =>
          d.title.normalize('NFC').toLowerCase().includes(searchKey) ||
          d.excerpt.normalize('NFC').toLowerCase().includes(searchKey)
      );
    }

    return filtered;
  }, [activeView, allDocuments, recentDocs, searchKey, hasFolders]);

  const smartViews = [
    { icon: FileText, label: '모든 문서', count: allDocuments?.length ?? 0, id: 'all' as ViewId },
    { icon: Clock, label: '최근', count: recentDocs?.length ?? 0, id: 'recent' as ViewId },
  ];

  return (
    <div className="flex flex-col h-full bg-[var(--color-sidebar)] select-none">
      {/* Header */}
      <div className="flex items-center justify-between px-4 h-14 shrink-0">
        <div className="flex items-center gap-2">
          <img src="/logo.png" alt="MDView" className="w-6 h-6 rounded-md" />
          <span className="font-semibold text-sm text-[var(--color-text)]">MDView</span>
        </div>
        <Tooltip content="새 문서" side="bottom">
          <button
            onClick={onNewDocument}
            aria-label="새 문서"
            className="flex items-center justify-center w-7 h-7 rounded-md hover:bg-[var(--color-surface-hover)] text-[var(--color-text-secondary)] transition-all duration-150 cursor-pointer active:scale-90"
          >
            <Plus className="w-4 h-4" />
          </button>
        </Tooltip>
      </div>

      {/* Import Buttons */}
      <div className="px-3 mb-2 flex gap-1.5">
        <button
          onClick={handleImportMarkdown}
          className="flex items-center justify-center gap-1.5 flex-[1.4] min-w-0 h-8 px-2 rounded-lg bg-[var(--color-accent)] text-white hover:opacity-90 transition-opacity cursor-pointer text-xs font-medium"
        >
          <FileCode className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">Markdown</span>
        </button>
        <button
          onClick={onImport}
          className="flex items-center justify-center gap-1.5 flex-1 min-w-0 h-8 px-2 rounded-lg bg-[var(--color-accent-light)] text-[var(--color-accent)] hover:opacity-80 transition-opacity cursor-pointer text-xs font-medium"
        >
          <Import className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">HWP</span>
        </button>
        <button
          onClick={onImportPdf}
          className="flex items-center justify-center gap-1.5 flex-1 min-w-0 h-8 px-2 rounded-lg bg-[var(--color-accent-light)] text-[var(--color-accent)] hover:opacity-80 transition-opacity cursor-pointer text-xs font-medium"
        >
          <FileText className="w-3.5 h-3.5 shrink-0" />
          <span className="truncate">PDF</span>
        </button>
      </div>

      {activeDocumentId && (
        <div className="px-3 mb-2 shrink-0 space-y-1.5">
          {onPasteMarkdown && <button
            type="button"
            onClick={onPasteMarkdown}
            className="flex w-full min-h-11! min-w-0 items-center gap-2 rounded-lg border border-[var(--color-border)] px-2 py-1.5 text-left text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)] cursor-pointer"
          >
            <ClipboardPaste className="w-4 h-4 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
            <span className="min-w-0">붙여넣어 새 마크다운 문서 만들기</span>
          </button>}
          <a href="/tools" target="_blank" rel="noopener noreferrer" aria-label="문서 변환 도구 (새 탭)"
            className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-[var(--color-border)] px-2 py-1.5 text-xs font-medium text-[var(--color-text)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]">
            <ArrowRightLeft className="w-4 h-4 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />
            <span className="min-w-0">문서 변환 도구</span>
            <span className="ml-auto shrink-0 text-[var(--color-text-muted)]" aria-hidden="true">↗</span>
          </a>
        </div>
      )}

      {/* Search */}
      <div className="px-3 mb-2">
        <SearchInput
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="검색..."
        />
      </div>

      {/* Smart Views */}
      <nav className="px-3 mb-1 flex flex-col gap-0.5">
        {smartViews.map((item) => {
          const Icon = item.icon;
          const isActive = activeView === item.id;

          return (
            <button
              key={item.id}
              onClick={() => setActiveView(item.id)}
              className={`
                flex items-center gap-2.5 w-full px-3 py-2
                rounded-lg text-[13px] transition-all duration-150 cursor-pointer
                active:scale-[0.98]
                ${
                  isActive
                    ? 'bg-[var(--color-accent-light)] text-[var(--color-accent)] font-medium'
                    : 'text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]'
                }
              `}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="flex-1 text-left">{item.label}</span>
              {typeof item.count === 'number' && (
                <span className="text-xs text-[var(--color-text-muted)]">{item.count}</span>
              )}
            </button>
          );
        })}
      </nav>

      {/* Divider */}
      <div className="mx-3 my-2 h-px bg-[var(--color-border)]" />

      {/* Document List / Folder Tree */}
      <div className="flex-1 overflow-y-auto px-3">
        {/* Keep folder state mounted, but show only filtered results during search. */}
        {hasFolders && (
          <div hidden={Boolean(searchKey)}>
            <div className="flex items-center justify-between px-2.5 py-1">
              <span className="text-[11px] font-medium text-[var(--color-text-muted)] uppercase tracking-wider">
                폴더
              </span>
              <Tooltip content="새 폴더" side="bottom">
                <button
                  onClick={handleAddFolder}
                  aria-label="새 폴더"
                  className="flex items-center justify-center w-5 h-5 rounded hover:bg-[var(--color-surface-hover)] text-[var(--color-text-muted)] transition-colors cursor-pointer"
                >
                  <FolderPlus className="w-3.5 h-3.5" />
                </button>
              </Tooltip>
            </div>
            {folderTree!.map((node) => (
              <FolderTreeItem
                key={node.id}
                node={node}
                activeDocumentId={activeDocumentId}
                onSelectDocument={onSelectDocument}
                onToggleFavorite={onToggleFavorite}
                onDeleteDocument={onDeleteDocument}
                onDuplicateDocument={onDuplicateDocument}
                onDropDocument={handleDropToFolder}
                onRenameFolder={handleRenameFolder}
                onDeleteFolder={handleDeleteFolder}
              />
            ))}
            <div className="mx-1 my-1.5 h-px bg-[var(--color-border)]" />
          </div>
        )}

        {/* Add folder button - always visible above document list */}
        {!hasFolders && (
          <button
            onClick={handleAddFolder}
            className="flex items-center gap-1.5 w-full px-2.5 py-1.5 mb-1 rounded-lg text-xs text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-secondary)] transition-colors cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            <span>폴더 추가</span>
          </button>
        )}

        {/* Document List (root - no folder) */}
        <div
          onDragOver={handleRootDragOver}
          onDrop={handleDropToRoot}
          className="flex-1 min-h-[200px]"
        >
          <DocumentList
            key={JSON.stringify([activeView, searchKey])}
            documents={displayDocuments}
            activeDocumentId={activeDocumentId}
            onSelect={onSelectDocument ?? (() => {})}
            onToggleFavorite={onToggleFavorite}
            onDelete={onDeleteDocument}
            onDuplicate={onDuplicateDocument}
          />
        </div>
      </div>

      {/* Footer */}
      <div className="shrink-0 border-t border-[var(--color-border)] px-2 py-2 flex items-center gap-1">
        <Tooltip content="정보" side="top">
          <button
            onClick={() => setInfoOpen(true)}
            aria-label="정보"
            className="flex items-center justify-center w-8 h-8 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-secondary)] transition-all duration-150 cursor-pointer active:scale-90"
          >
            <Info className="w-4 h-4" />
          </button>
        </Tooltip>
        <a href="/guides" target="_blank" rel="noopener noreferrer" className="rounded-lg px-2 py-2 text-xs text-[var(--color-text-secondary)] hover:bg-[var(--color-surface-hover)]" aria-label="사용 가이드 (새 탭)">사용 가이드 ↗</a>
        {onWorkspaceExport && <button type="button" disabled={!allDocuments}
          onClick={() => {
            if (allDocuments) onWorkspaceExport(allDocuments.map(({ id, title, kind, updatedAt }) => ({
              id, title, kind, updatedAt: updatedAt instanceof Date && Number.isFinite(updatedAt.getTime())
                ? updatedAt.toLocaleDateString('ko-KR') : undefined,
            })));
          }}
          aria-label="저장 문서 ZIP 내보내기"
          className="min-h-11 rounded-lg px-2 text-xs font-medium text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] disabled:opacity-50">
          문서 백업
        </button>}
        <div className="flex-1" />
        <Tooltip content={isDark ? '라이트 모드' : '다크 모드'} side="top">
          <button
            onClick={toggleTheme}
            aria-label={isDark ? '라이트 모드' : '다크 모드'}
            className="flex items-center justify-center w-8 h-8 rounded-lg text-[var(--color-text-muted)] hover:bg-[var(--color-surface-hover)] hover:text-[var(--color-text-secondary)] transition-all duration-150 cursor-pointer active:scale-90"
          >
            {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </Tooltip>
      </div>

      <SiteInfoLinks locale="ko" newTab className="flex shrink-0 flex-wrap gap-x-3 px-4 pb-2 text-[11px] text-[var(--color-text-muted)]"
        linkClassName="py-1 hover:text-[var(--color-accent)] hover:underline" />

      <PromptDialog
        open={folderPromptOpen}
        onClose={() => setFolderPromptOpen(false)}
        onConfirm={handleFolderCreate}
        title="새 폴더"
        placeholder="폴더 이름을 입력하세요"
        confirmLabel="만들기"
      />

      <PromptDialog
        open={!!renameTarget}
        onClose={() => setRenameTarget(null)}
        onConfirm={handleRenameFolderConfirm}
        title="폴더 이름 변경"
        placeholder="새 이름을 입력하세요"
        defaultValue={renameTarget?.name ?? ''}
        confirmLabel="변경"
      />

      <ConfirmDialog
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDeleteFolderConfirm}
        title="폴더 삭제"
        message={`"${deleteTarget?.name ?? ''}" 폴더를 삭제하시겠습니까? 폴더 안의 문서는 루트로 이동됩니다.`}
        confirmLabel="삭제"
        danger
      />

      <AlertDialog open={infoOpen} onClose={() => setInfoOpen(false)} title="MDView">
        <div className="flex flex-col gap-4">
          {/* App info */}
          <div className="flex items-center gap-3">
            <img src="/logo.png" alt="MDView" className="w-10 h-10 rounded-xl shrink-0" />
            <div>
              <p className="text-sm font-medium text-[var(--color-text)]">마크다운 에디터</p>
              <p className="text-xs text-[var(--color-text-muted)]">v{packageInfo.version} (Beta)</p>
            </div>
          </div>

          {/* Privacy notice */}
          <div className="rounded-lg bg-[var(--color-surface)] px-3 py-2.5">
            <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">
              🔒 모든 문서는 서버에 전송되지 않으며, 개인 브라우저(IndexedDB)에만 저장됩니다.
            </p>
            <a href="/guides/markdown-editor#document-storage" target="_blank" rel="noopener noreferrer" className="mt-2 inline-block text-xs text-[var(--color-accent)] hover:underline">
              저장한 문서가 보이지 않나요? (새 탭)
            </a>
          </div>

          {/* Author */}
          <div className="rounded-lg border border-[var(--color-border)] px-3 py-3">
            <p className="text-[11px] font-medium text-[var(--color-text-muted)] uppercase tracking-wider mb-2">제작자</p>
            <p className="text-sm font-medium text-[var(--color-text)] mb-2">황민호</p>
            <div className="flex flex-col gap-1.5 text-xs">
              <a href="mailto:revfactory@gmail.com" className="text-[var(--color-accent)] hover:underline">revfactory@gmail.com</a>
              <div className="flex gap-3">
                <a href="https://www.facebook.com/rev.minho/" target="_blank" rel="noopener noreferrer" className="text-[var(--color-text-muted)] hover:text-[var(--color-accent)] transition-colors">Facebook</a>
                <a href="https://www.linkedin.com/in/hwang-minho/" target="_blank" rel="noopener noreferrer" className="text-[var(--color-text-muted)] hover:text-[var(--color-accent)] transition-colors">LinkedIn</a>
              </div>
            </div>
          </div>
        </div>
      </AlertDialog>
    </div>
  );
}
