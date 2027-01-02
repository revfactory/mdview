import { createMarkdownTurndownService } from './markdown';
import { portableEditorTable } from './portable-editor-table';

let service: ReturnType<typeof createMarkdownTurndownService> | undefined;

function createDownloadService() {
  const converter = createMarkdownTurndownService();
  const matched = new WeakMap<HTMLElement, string>();
  converter.addRule('portableEditorTable', {
    filter: node => {
      const table = portableEditorTable(node);
      if (table === undefined) return false;
      matched.set(node, table);
      return true;
    },
    replacement: (_content, node) => '\n\n' + matched.get(node as HTMLElement) + '\n\n',
  });
  return converter;
}

/** Download simple tables as pipe tables without changing stored/source Markdown. */
export function htmlToDownloadMarkdown(html: string): string {
  if (!html || html === '<p></p>') return '';
  return (service ??= createDownloadService()).turndown(html);
}
