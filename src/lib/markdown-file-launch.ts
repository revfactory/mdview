import { MARKDOWN_BATCH_LIMITS, validateMarkdownBatchFiles } from './markdown-batch-import';

export interface MarkdownLaunchHandle {
  kind: 'file';
  getFile(): Promise<File>;
}
interface MarkdownLaunchQueue {
  setConsumer(consumer: (params: { files?: readonly MarkdownLaunchHandle[] }) => void): void;
}
export const MARKDOWN_LAUNCH_SINGLE_LIMIT = 8 * 1024 * 1024;

export async function readLaunchedMarkdown(handles: readonly MarkdownLaunchHandle[]): Promise<readonly File[]> {
  if (!handles.length || handles.length > MARKDOWN_BATCH_LIMITS.count) {
    throw new Error('한 번에 마크다운 파일을 1~50개 열 수 있습니다.');
  }
  if (handles.some(handle => handle.kind !== 'file' || typeof handle.getFile !== 'function')) {
    throw new Error('폴더가 아닌 마크다운 파일을 선택해 주세요.');
  }
  let files: File[];
  try {
    files = await Promise.all(handles.map(handle => handle.getFile()));
  } catch {
    throw new Error('파일을 열지 못했습니다. Finder에서 다시 열거나 앱에 끌어다 놓아 주세요.');
  }
  if (files.length > 1) validateMarkdownBatchFiles(files);
  else {
    const file = files[0];
    if (!/\.(?:md|markdown)$/i.test(file.name)) throw new Error('.md 또는 .markdown 파일만 연결해 열 수 있습니다.');
    if (!file.size) throw new Error('내용이 없는 마크다운 파일입니다.');
    if (file.size > MARKDOWN_LAUNCH_SINGLE_LIMIT) throw new Error('한 파일은 8 MB까지 연결해 열 수 있습니다.');
  }
  return files;
}

/** Read File snapshots only. The existing preview owns reading bytes; it cannot save without confirmation. */
export function subscribeMarkdownFileLaunch(host: unknown, receiver: {
  busy(): boolean;
  open(files: readonly File[]): void;
  error(message: string): void;
}): () => void {
  const queue = (host as { launchQueue?: MarkdownLaunchQueue } | null)?.launchQueue;
  if (!queue || typeof queue.setConsumer !== 'function') return () => {};
  let active = true;
  let opening = false;
  const busyMessage = '열려 있는 창의 작업을 마친 뒤 파일을 다시 열어 주세요.';
  queue.setConsumer(({ files }) => {
    if (!active || !files?.length) return;
    if (opening || receiver.busy()) { receiver.error(busyMessage); return; }
    opening = true;
    void readLaunchedMarkdown(files).then(selection => {
      if (!active) return;
      if (receiver.busy()) receiver.error(busyMessage);
      else receiver.open(selection);
    }, cause => {
      if (active) receiver.error(cause instanceof Error ? cause.message : '파일을 열지 못했습니다.');
    }).finally(() => { opening = false; });
  });
  // A handler may already be resolving a file when the page is replaced.
  return () => { active = false; };
}
