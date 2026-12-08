import type { DocumentKind } from '@/types';

export const WORKSPACE_EXPORT_MAX_DOCUMENTS = 50;
export type WorkspaceExportOption = { id: string; title: string; kind?: DocumentKind; updatedAt?: string };
const BACKUP_PAGE_SIZE = 25;

export function workspaceExportPage(options: readonly WorkspaceExportOption[], rawQuery: string, page: number) {
  const query = rawQuery.trim().normalize('NFC').toLowerCase();
  const matched = query ? options.filter(option => option.title.normalize('NFC').toLowerCase().includes(query)) : options;
  return { items: matched.slice(page * BACKUP_PAGE_SIZE, (page + 1) * BACKUP_PAGE_SIZE), pages: Math.ceil(matched.length / BACKUP_PAGE_SIZE) };
}
