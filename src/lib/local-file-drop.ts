export function hasLocalFiles(data: DataTransfer) {
  return Array.from(data.types).includes('Files') ||
    Array.from(data.items).some(item => item.kind === 'file') || data.files.length > 0;
}

// Read the file list synchronously during drop. Never walk or open directories.
export function readLocalFileDrop(data: DataTransfer) {
  if (Array.from(data.items).some(item => item.kind === 'file' && item.webkitGetAsEntry?.()?.isDirectory)) {
    return { kind: 'directory' } as const;
  }
  const files = Array.from(data.files);
  return files.length ? { kind: 'files', files } as const : { kind: 'empty' } as const;
}
