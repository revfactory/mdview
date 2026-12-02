import { db } from '@/db';
import { createDocument } from '@/db/documents';
import { saveChunks } from '@/db/chunks';
import { chunkDocument } from '@/lib/chunk-document';
import { IMPORT_CHUNK_THRESHOLD } from '@/lib/import-document';
import type { MarkdownBatchEntry } from '@/lib/markdown-batch-import';

/** No rendering or active-editor changes. Failure rolls back every new document and page. */
export async function saveMarkdownBatch(entries: readonly MarkdownBatchEntry[]): Promise<void> {
  const prepared = entries.map(({ title, content }) => ({
    title, content,
    pages: content.length > IMPORT_CHUNK_THRESHOLD ? chunkDocument(content) : null,
  }));
  await db.transaction('rw', db.documents, db.chunks, async () => {
    for (const { title, content, pages } of prepared) {
      const id = await createDocument({
        title, content,
        ...(pages && { isChunked: true, chunkCount: pages.length }),
      });
      if (pages) await saveChunks(id, pages);
    }
  });
}
