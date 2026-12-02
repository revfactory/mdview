import JSZip from 'jszip';
import type { WorkspaceExport } from '@/db/workspace-export';

export async function makeWorkspaceZip({ files, savedAt }: WorkspaceExport, signal: AbortSignal): Promise<Blob> {
  signal.throwIfAborted();
  const zip = new JSZip();
  const date = new Date(savedAt);
  for (const { name, data } of files) {
    const content = typeof data === 'string' ? data : new Uint8Array(await data.arrayBuffer());
    signal.throwIfAborted();
    zip.file(name, content, { date, createFolders: false });
  }
  zip.file('manifest.json', JSON.stringify({
    version: 1, savedAt, files: files.map(({ name, title, kind }) => ({ name, title, kind })),
  }, null, 2) + '\n', { date });
  // STORE avoids large compression work on a mobile main thread.
  const blob = await zip.generateAsync({ type: 'blob', compression: 'STORE' }, () => signal.throwIfAborted());
  signal.throwIfAborted();
  return blob;
}
