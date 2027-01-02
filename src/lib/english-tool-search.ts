import { localePaths, toolSectionPaths } from './locale-paths';

export const ENGLISH_TOOL_SEARCH_LIMIT = 120;
const markdownTextBatchRoute = toolSectionPaths.markdownTextBatch.en;
type EnglishToolRoute = Exclude<(typeof localePaths)[keyof typeof localePaths]['en'], '/en'> | typeof markdownTextBatchRoute;
export type EnglishToolSearchEntry = { route: EnglishToolRoute; title: string; description: string };
type Terms = { from: string; to: string; task?: string };
type Direction = { from: string[]; to: string[] };

const markdown = 'markdown md';
const markdownFiles = markdown + ' txt';
const word = 'word docx';
const hancom = 'hancom hangul hwp hwpx';
const batchModifiers = ['batch', 'multiple', 'bulk', 'several'];
const separatePdfWordOutputs = ['individual', 'separate', 'separately'];
const markdownWordBatchMarkers = [...batchModifiers, ...separatePdfWordOutputs, 'zip'];
const hancomBatchTargets = [...word.split(' '), 'zip'];
const batchOrZipMarkers = new Set([...batchModifiers, 'zip']);
const excel = 'excel xlsx workbook spreadsheet';
const ocrImages = 'image images screenshot screenshots photo photos png jpg jpeg webp';
const text = 'text copy plain';
const terms: Record<EnglishToolRoute, Terms> = {
  [localePaths.pdfBatchToHancom.en]: {
    from: ['pdf pdfs selectable text', ...batchModifiers].join(' '),
    to: ['hancom hangul hwpx editable korean office zip', ...batchModifiers, ...separatePdfWordOutputs].join(' '),
  },
  [localePaths.pdfToHancom.en]: { from: 'pdf selectable text one single', to: 'hancom hangul hwpx editable korean office', task: 'selected pages range' },
  [localePaths.pdfToWord.en]: { from: 'pdf selectable text', to: word + ' editable', task: 'extract selected pages range' },
  [localePaths.pdfBatchToWord.en]: {
    from: ['pdf pdfs selectable text', ...batchModifiers].join(' '),
    to: [word, 'editable zip', ...batchModifiers, ...separatePdfWordOutputs].join(' '),
  },
  [localePaths.pdfBatchToMarkdown.en]: { from: 'pdf pdfs text selectable batch multiple bulk', to: markdown + ' zip', task: 'extract separate files' },
  [localePaths.pdfToMarkdown.en]: { from: 'pdf selectable text', to: markdown + ' ' + text, task: 'extract selected pages range' },
  [localePaths.scannedPdfToMarkdown.en]: { from: 'pdf scan scanned', to: markdown + ' ' + text, task: 'ocr extract pages recognize scanned' },
  [localePaths.imageToText.en]: { from: ocrImages, to: [markdown, text, word, 'txt editable'].join(' '), task: 'ocr extract recognize picture' },
  [localePaths.wordBatchToMarkdown.en]: { from: word + ' batch multiple bulk', to: markdown + ' zip', task: 'extract separate files' },
  [localePaths.wordBatchToHancom.en]: {
    from: [word, 'microsoft', ...batchModifiers].join(' '),
    to: ['hancom hangul hwpx editable office zip', ...batchModifiers].join(' '),
  },
  [localePaths.wordToHancom.en]: { from: word + ' microsoft', to: 'hancom hangul hwpx editable office', task: 'korean format export' },
  [localePaths.odtToMarkdown.en]: { from: 'open document opendocument odt libreoffice openoffice writer', to: markdown, task: 'extract text headings tables' },
  [localePaths.odsToMarkdown.en]: { from: 'ods libreoffice openoffice calc spreadsheet sheet', to: markdown + ' table', task: 'worksheet cells convert' },
  [localePaths.wordToMarkdown.en]: { from: word, to: markdown, task: 'extract paragraph headings tables' },
  [localePaths.xlsxToMarkdown.en]: { from: excel + ' sheet worksheet', to: markdown, task: 'extract table sheets worksheets' },
  [localePaths.csvToMarkdown.en]: { from: 'csv tsv cells spreadsheet table pasted copied', to: markdown, task: 'paste delimiters columns' },
  [localePaths.csvToXlsx.en]: { from: 'csv tsv txt', to: excel, task: 'delimiter leading zeros text semicolon' },
  [localePaths.jsonToMarkdown.en]: { from: 'json jsonl ndjson lines newline delimited array objects records', to: markdown + ' table tables', task: 'api response paste' },
  [localePaths.htmlToMarkdown.en]: { from: 'html markup', to: markdown, task: 'paste snippet headings tables' },
  [localePaths.markdownToText.en]: { from: markdown, to: 'plain text txt', task: 'strip remove formatting copy' },
  [markdownTextBatchRoute]: { from: [markdown, ...batchModifiers].join(' '), to: ['plain text txt one zip', ...batchModifiers].join(' ') },
  [localePaths.markdownToPptx.en]: { from: markdown + ' outline draft', to: 'powerpoint ppt pptx slide slides presentation deck editable', task: 'export create' },
  [localePaths.pptxToMarkdown.en]: { from: 'powerpoint pptx slides presentation speaker notes', to: markdown + ' speaker notes', task: 'extract slide tables presentation' },
  [localePaths.hancomBatchToMarkdown.en]: { from: hancom, to: markdown, task: 'batch bundle zip korean' },
  [localePaths.mixedToMarkdown.en]: { from: 'mixed office meeting', to: markdown, task: 'combine batch notes zip bundle multiple pdf word docx hwp hwpx pptx xlsx csv tsv txt' },
  [localePaths.markdownTableToXlsx.en]: { from: markdown + ' table tables', to: excel, task: 'paste worksheets sheets spreadsheet' },
  [localePaths.markdownToWord.en]: { from: markdown, to: word + ' editable', task: 'export' },
  [localePaths.markdownBatchToHancom.en]: {
    from: [markdown, 'paste pasted copy copied text', ...batchModifiers].join(' '),
    to: ['hancom hangul hwpx editable office', ...markdownWordBatchMarkers].join(' '),
  },
  [localePaths.markdownBatchToWord.en]: {
    from: [markdownFiles, ...batchModifiers].join(' '),
    to: [word, 'editable', ...markdownWordBatchMarkers].join(' '),
  },
  [localePaths.markdownViewer.en]: { from: markdown, to: 'preview view read viewer', task: 'open file online local read only' },
  [localePaths.markdownToPdf.en]: { from: markdown, to: 'pdf', task: 'print preview export' },
  [localePaths.hancomToPdf.en]: { from: hancom + ' korean and or one single print save export', to: 'pdf', task: 'print preview save' },
  [localePaths.hancomToWord.en]: { from: hancom + ' korean one single', to: word + ' editable', task: 'one single' },
  [localePaths.hancomBatchToWord.en]: {
    from: [hancom, 'korean', ...batchModifiers].join(' '),
    to: [...hancomBatchTargets, 'editable', ...batchModifiers].join(' '),
  },
};
const stop = new Set(['a', 'an', 'the', 'to', 'into', 'as', 'from', 'in', 'for', 'of', 'with', 'my', 'how', 'do', 'i', 'can', 'please', 'convert', 'converter', 'conversion', 'change', 'make', 'file', 'files', 'document', 'documents', 'download', 'get']);
function words(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/(?:->|=>|→|⇒)/g, ' to ').match(/[a-z0-9]+/g) ?? [];
}
// All listed tools run in the browser without uploading input. Strip only
// those trailing qualifiers, not arbitrary "without …" requirements or formats.
const trailingContext = /(?:^| )(?:online|in (?:a |the |my |your )?browser|without upload(?:ing)?(?: (?:it|them|(?:(?:a|any|my|your|the) )?(?:files?|documents?)))?)$/;
function taskWords(value: string) {
  let task = words(value).join(' ');
  while (trailingContext.test(task)) task = task.replace(trailingContext, '');
  return task ? task.split(' ') : [];
}
const meaningful = (tokens: string[]) => tokens.filter(token => !stop.has(token));
const hasAll = (values: string[], keyword: string) => {
  const allowed = new Set(words(keyword));
  return values.every(token => allowed.has(token));
};

function directed(tokens: string[]): Direction | undefined {
  for (let i = tokens.length - 1; i >= 0; i--) {
    const delimiter = tokens[i];
    if (delimiter !== 'to' && delimiter !== 'as' && delimiter !== 'into') continue;
    const from = meaningful(tokens.slice(0, i));
    const to = meaningful(tokens.slice(i + 1));
    if (from.length && to.length) return { from, to };
  }
  // “Extract text from a scanned PDF” reverses the written order.
  const fromIndex = tokens.lastIndexOf('from');
  if (fromIndex >= 0) {
    const from = meaningful(tokens.slice(fromIndex + 1));
    const to = meaningful(tokens.slice(0, fromIndex)).filter(t => t !== 'extract');
    if (from.length && to.length) return { from, to };
  }
}

// All CSV/TSV-to-XLSX cells are written as literal text. This qualifier is
// safe for an explicit supported direction, not for restoring missing zeros
// or promising to preserve formulas, macros or arbitrary spreadsheet features.
function isLeadingZerosToExcel(tokens: string[]) {
  const task = tokens.join(' ');
  const qualifier = / (?:with|(?:and )?(?:keep|keeping|preserve|preserving|retain|retaining)|while (?:keeping|preserving|retaining)|without (?:losing|dropping|stripping|removing)) leading zero(?:s|es)$/;
  const suffix = qualifier.exec(task);
  if (!suffix) return false;
  const base = directed(task.slice(0, suffix.index).split(' '));
  if (!base || !base.to.some(token => ['excel', 'xlsx', 'workbook'].includes(token)) || !hasAll(base.to, excel)) return false;
  return (base.from.some(token => token === 'csv' || token === 'tsv') && hasAll(base.from, 'csv tsv')) ||
    isPastedTableToExcel(base);
}

// The workbook tool opens XLSX files. Cells from Google Sheets or an explicit
// Excel range instead use the existing local paste flow, not a cloud import.
function isSpreadsheetPaste({ from, to }: Direction) {
  const target = to.includes('markdown') || to.includes('md');
  const googleSheets = from.includes('google') && from.includes('sheets');
  const excelRange = from.includes('excel')
    && from.some(token => /^(?:paste|pasted|copy|copied|cell|cells|range)$/.test(token));
  return target && hasAll(to, markdown + ' table') && (googleSheets || excelRange)
    && hasAll(from, 'excel google sheets paste pasted copy copied cell cells range');
}

// Only plain text tables are supported here, not HTML, images, formulas or
// remote spreadsheets. Markdown tables use their own distinct converter.
function isPastedTableToExcel({ from, to }: Direction) {
  const actions = 'paste pasted copy copied';
  const cells = 'table tables cell cells row rows range csv tsv';
  return from.some(token => actions.split(' ').includes(token))
    && from.some(token => cells.split(' ').includes(token))
    && hasAll(from, actions + ' ' + cells + ' text plain')
    && to.some(token => ['excel', 'xlsx', 'workbook'].includes(token))
    && hasAll(to, excel);
}

// Obsidian is a destination for the downloaded Markdown, not another export format.
function isHancomToObsidian({ from, to }: Direction) {
  const hancomFormats = hancom.split(' ');
  return from.some(token => hancomFormats.includes(token))
    && hasAll(from, [hancom, 'korean and', ...batchModifiers].join(' '))
    && to.includes('obsidian') && hasAll(to, 'obsidian markdown md note notes vault');
}

// Obsidian is a local source of .md notes. Do not imply vault access, link
// resolution, publishing, or support for other output formats.
function obsidianToWordRoute({ from, to }: Direction) {
  if (!from.includes('obsidian') || !to.some(token => token === 'word' || token === 'docx')
    || !hasAll(from, ['obsidian note notes markdown md export', ...batchModifiers].join(' '))
    || !hasAll(to, [word, 'editable export', ...markdownWordBatchMarkers].join(' '))) return;
  return [...from, ...to].some(token => markdownWordBatchMarkers.includes(token))
    ? localePaths.markdownBatchToWord.en : localePaths.markdownToWord.en;
}

const markdownReadActions = ['open', 'read', 'view', 'preview', 'render', 'viewer'];
const isMarkdown = (word: string) => word === 'markdown' || word === 'md';
const isReading = (word: string) => markdownReadActions.includes(word);
const viewerPrivacy = /(?:^| )without (?:saving|storing)(?: (?:it|them|(?:(?:my|your|the) )?(?:files?|documents?)))?(?: or uploading)?$/;

// These modifiers describe reaching the browser viewer, not platform-specific
// software or support for additional conversion, editing or document features.
const hancomReadPlatform = / (?:on|for) (?:(?:a|an|the|my|your) )?(?:mac(?:book|os)?|windows(?: pc)?|iphone|ipad|android(?: phone| tablet)?|chromebook|linux)$/;
const hancomReadWithoutApp = / without (?:installing )?(?:(?:a|an|any|the) )?(?:hancom(?: office)?|hangul(?: office)?|apps?|software)$/;
function hancomReadWords(tokens: string[]) {
  let task = tokens.join(' ');
  while (true) {
    const next = task.replace(viewerPrivacy, '').replace(hancomReadPlatform, '').replace(hancomReadWithoutApp, '');
    if (next === task) return meaningful(task.split(' '));
    task = next;
  }
}

// Match an explicit viewing task before generic card descriptions can also
// surface converters for a read-only request.
function isMarkdownReadOnly(tokens: string[], direction?: Direction) {
  if (direction && (!direction.from.some(isMarkdown) || !direction.to.some(isReading)
    || direction.to.some(isMarkdown))) return false;
  const text = tokens.join(' ').replace(viewerPrivacy, '');
  const task = meaningful(text ? text.split(' ') : []);
  return task.some(isMarkdown) && task.some(isReading)
    && hasAll(task, [markdown, 'local locally only', ...markdownReadActions].join(' '));
}

function isMarkdownToHtml({ from, to }: Direction) {
  return from.some(isMarkdown) && hasAll(from, markdown + ' export save preview')
    && to.includes('html') && hasAll(to, 'html standalone offline');
}

// Keeping HTTPS links is supported in both Word tools, by
// opt-in. Recognize the entire qualifier so unrelated requirements stay distinct.
const wordLinkQualifier = / (?:with (?:clickable )?(?:(?:https|web) )?(?:hyperlinks?|links?)|(?:and )?(?:keep|preserve|retain) (?:clickable )?(?:(?:https|web) )?(?:hyperlinks?|links?)|without losing (?:(?:https|web) )?(?:hyperlinks?|links?))$/;

function markdownToWordWithLinksRoute(tokens: string[]) {
  const task = tokens.join(' ');
  const suffix = wordLinkQualifier.exec(task);
  if (!suffix) return;
  const base = directed(task.slice(0, suffix.index).split(' '));
  if (!base || !base.from.some(isMarkdown) || !base.to.some(token => token === 'word' || token === 'docx')) return;
  const batch = [...base.from, ...base.to].some(token => markdownWordBatchMarkers.includes(token));
  if (batch && hasAll(base.from, [markdownFiles, 'obsidian notes', ...batchModifiers].join(' '))
    && hasAll(base.to, [word, 'editable', ...markdownWordBatchMarkers].join(' '))) return localePaths.markdownBatchToWord.en;
  if (!batch && hasAll(base.from, markdownFiles + ' chatgpt generated single')
    && hasAll(base.to, word + ' editable')) return localePaths.markdownToWord.en;
}

// Word import preserves simple body HTTPS links only, with the option on.
// Do not imply batch, internal links, table links, or all-link preservation.
function isWordToMarkdownWithHttpsLinks(tokens: string[]) {
  const task = tokens.join(' ');
  const qualifier = / (?:with|(?:and )?(?:keep|preserve|retain)|while (?:keeping|preserving|retaining)|without (?:losing|dropping|removing)) (?:(?:simple|body|body paragraph) )?https (?:hyperlinks?|links?)$/;
  const suffix = qualifier.exec(task);
  if (!suffix) return false;
  const base = directed(task.slice(0, suffix.index).split(' '));
  return !!base && base.from.some(token => token === 'word' || token === 'docx')
    && hasAll(base.from, word + ' microsoft one single') && base.to.some(isMarkdown) && hasAll(base.to, markdown);
}

// Aliases of one source (for example “Excel XLSX”) do not count as a mix.
function isMixedLocalToMarkdown({ from, to }: Direction) {
  if (!to.some(isMarkdown) || !hasAll(to, markdown + ' zip')) return false;
  const sources = [hancom, 'pdf', word, 'writer odt', 'calc ods', 'powerpoint pptx', excel, 'csv tsv', 'txt'];
  const groups = new Set<number>();
  for (const token of from) {
    if (['and', 'mixed', 'together', ...batchModifiers].includes(token)) continue;
    const group = sources.findIndex(source => hasAll([token], source));
    if (group === -1) return false;
    groups.add(group);
  }
  return groups.size > 1;
}

// An explicit range belongs to the single-PDF tools, not batch or OCR.
// This only routes to the tool; the user still enters the range there.
function selectedPdfPagesRoute({ from, to }: Direction) {
  if (!from.includes('pdf') || !from.some(token => token === 'page' || token === 'pages' || token === 'range')) return;
  const numbers = from.filter(token => /^\d+$/.test(token)).map(Number);
  const sourceWords = from.filter(token => !/^\d+$/.test(token));
  if (!hasAll(sourceWords, 'pdf single one selectable text page pages range selected specific extract') ||
    numbers.length > 2 || numbers.some(page => page < 1 || page > 2000) ||
    (numbers.length === 2 && (numbers[1] < numbers[0] || numbers[1] - numbers[0] >= 200))) return;
  if (to.some(isMarkdown) && hasAll(to, markdown)) return localePaths.pdfToMarkdown.en;
  if (to.some(token => token === 'word' || token === 'docx') && hasAll(to, word + ' editable')) return localePaths.pdfToWord.en;
  if (to.some(token => token === 'hancom' || token === 'hangul' || token === 'hwpx')
    && hasAll(to, 'hancom hangul hwpx editable korean office')) return localePaths.pdfToHancom.en;
}

// Route to editable recognized text, not layout reconstruction, PDF or batch OCR.
function isImageToWord({ from, to }: Direction) {
  return from.some(token => ocrImages.split(' ').includes(token))
    && hasAll(from, ocrImages + ' ocr scan scanned still single one extract recognize text')
    && to.some(token => token === 'word' || token === 'docx')
    && hasAll(to, word + ' editable text');
}

// These are searches for converting a copied Markdown answer, not for exporting a chat account.
function isAiAnswerToPlainText({ from, to }: Direction) {
  return (from.includes('chatgpt') || from.includes('ai'))
    && from.some(token => ['answer', 'response', 'output', 'markdown', 'md'].includes(token))
    && hasAll(from, 'chatgpt ai answer response output markdown md copied copy paste pasted save')
    && (to.includes('txt') || (to.includes('plain') && to.includes('text')))
    && hasAll(to, 'plain text txt');
}

export const ENGLISH_OCR_WORD_SOURCES = [
  { route: localePaths.imageToText.en, title: 'Photo or screenshot', description: 'Extract text from one PNG, JPEG, or still WebP.' },
  { route: localePaths.scannedPdfToMarkdown.en, title: 'Scanned PDF', description: 'Read up to five pages at a time. Word is available when no pages need review.' },
] as const;

// The source format is missing, so offer a choice rather than guessing.
export function needsOcrWordSource(value: string) {
  return /^ocr to (?:editable )?(?:word|docx)$/.test(taskWords(value.slice(0, ENGLISH_TOOL_SEARCH_LIMIT)).join(' '));
}

export function searchEnglishTools(entries: readonly EnglishToolSearchEntry[], value: string) {
  const tokens = taskWords(value.slice(0, ENGLISH_TOOL_SEARCH_LIMIT));
  const query = meaningful(tokens);
  if (!query.length) return [];
  if (isLeadingZerosToExcel(tokens)) return entries.filter(entry => entry.route === localePaths.csvToXlsx.en);
  if (isWordToMarkdownWithHttpsLinks(tokens)) return entries.filter(entry => entry.route === localePaths.wordToMarkdown.en);
  const wordLinksRoute = markdownToWordWithLinksRoute(tokens);
  if (wordLinksRoute) return entries.filter(entry => entry.route === wordLinksRoute);
  const direction = directed(tokens);
  if (direction && isImageToWord(direction)) return entries.filter(entry => entry.route === localePaths.imageToText.en);
  if (direction && direction.from.includes('html') && hasAll(direction.from, 'html source code markup snippet pasted paste')
    && direction.to.length && hasAll(direction.to, markdown)) {
    return entries.filter(entry => entry.route === localePaths.htmlToMarkdown.en);
  }
  if (direction && isAiAnswerToPlainText(direction)) return entries.filter(entry => entry.route === localePaths.markdownToText.en);
  // Marp Markdown is a local slide draft here, not a theme or layout import.
  if (query.includes('marp')) {
    const from = direction?.from ?? query.filter(token => !['powerpoint', 'pptx', 'ppt', 'editable'].includes(token));
    const to = direction?.to ?? query.filter(token => ['powerpoint', 'pptx', 'ppt', 'editable'].includes(token));
    return from.includes('marp') && hasAll(from, 'marp markdown md slide slides deck draft export') &&
      to.some(token => ['powerpoint', 'pptx', 'ppt'].includes(token)) &&
      hasAll(to, 'editable powerpoint pptx ppt deck slides presentation export')
      ? entries.filter(entry => entry.route === localePaths.markdownToPptx.en) : [];
  }
  const selectedPdfRoute = direction && selectedPdfPagesRoute(direction);
  if (selectedPdfRoute) return entries.filter(entry => entry.route === selectedPdfRoute);
  if (direction && direction.from.some(isMarkdown) && hasAll(direction.from, markdown)
    && direction.to.some(token => token === 'txt' || token === 'text')
    && direction.to.some(token => ['windows', 'crlf', 'bom'].includes(token))
    && hasAll(direction.to, 'plain text txt windows compatible utf 8 bom crlf line endings')) {
    return entries.filter(entry => entry.route === localePaths.markdownToText.en);
  }
  if (direction && isMarkdownToHtml(direction)) return entries.filter(entry => entry.route === localePaths.markdownViewer.en);
  if (isMarkdownReadOnly(tokens, direction)) return entries.filter(entry => entry.route === localePaths.markdownViewer.en);
  const hancomReadQuery = hancomReadWords(tokens);
  if (!direction && hancomReadQuery.some(token => hancom.split(' ').includes(token))
    && hancomReadQuery.some(isReading)
    && hasAll(hancomReadQuery, [hancom, 'korean and or local locally only', ...markdownReadActions].join(' '))) {
    return entries.filter(entry => entry.route === localePaths.hancomToPdf.en);
  }
  const obsidianRoute = direction && obsidianToWordRoute(direction);
  if (obsidianRoute) return entries.filter(entry => entry.route === obsidianRoute);
  if (direction && isHancomToObsidian(direction)) {
    return entries.filter(entry => entry.route === localePaths.hancomBatchToMarkdown.en);
  }
  if (direction && isPastedTableToExcel(direction)) {
    return entries.filter(entry => entry.route === localePaths.csvToXlsx.en);
  }
  if (direction && isSpreadsheetPaste(direction)) {
    return entries.filter(entry => entry.route === localePaths.csvToMarkdown.en);
  }
  if (direction && direction.from.some(token => token === 'csv' || token === 'tsv')
    && hasAll(direction.from, 'csv tsv pdf docx word files and mixed ' + batchModifiers.join(' '))
    && direction.to.some(isMarkdown) && hasAll(direction.to, markdown + ' zip')
    && (direction.to.includes('zip') || direction.from.some(token => ['pdf', 'docx', 'word', 'mixed', ...batchModifiers].includes(token)))) {
    return entries.filter(entry => entry.route === localePaths.mixedToMarkdown.en);
  }
  if (direction && isMixedLocalToMarkdown(direction)) return entries.filter(entry => entry.route === localePaths.mixedToMarkdown.en);
  return entries.filter(entry => {
    if (!direction && entry.route === localePaths.mixedToMarkdown.en
      && query.some(token => token === 'csv' || token === 'tsv')
      && !query.some(token => ['mixed', 'batch', 'zip', 'combine', 'pdf', 'word', 'docx', 'xlsx', 'pptx', 'hwp', 'hwpx'].includes(token))) return false;
    const vocabulary = terms[entry.route];
    if (entry.route === markdownTextBatchRoute) {
      const input = direction?.from ?? query;
      const output = direction?.to ?? query;
      if (!input.some(isMarkdown) || !output.some(token => token === 'txt' || token === 'text')
        || ![...input, ...output].some(token => batchOrZipMarkers.has(token))) return false;
    }
    if (entry.route === localePaths.pdfBatchToHancom.en) {
      const input = direction?.from ?? query;
      const target = direction?.to ?? query;
      if (!input.some(token => token === 'pdf' || token === 'pdfs')
        || !target.some(token => ['hancom', 'hangul', 'hwpx'].includes(token))
        || !(input.includes('pdfs') || [...input, ...target].some(token => batchOrZipMarkers.has(token))
          || target.some(token => separatePdfWordOutputs.includes(token)))) return false;
    }
    if (entry.route === localePaths.pdfToHancom.en) {
      const input = direction?.from ?? query;
      const target = direction?.to ?? query;
      if (!input.includes('pdf') || !target.some(token => ['hancom', 'hangul', 'hwpx'].includes(token))
        || [...input, ...target].some(token => batchOrZipMarkers.has(token))
        || target.some(token => separatePdfWordOutputs.includes(token))) return false;
    }
    if (entry.route === localePaths.wordBatchToHancom.en) {
      const input = direction?.from ?? query;
      const target = direction?.to ?? query;
      if (!input.some(token => token === 'word' || token === 'docx')
        || !target.some(token => ['hancom', 'hangul', 'hwpx'].includes(token))
        || ![...input, ...target].some(token => batchOrZipMarkers.has(token))) return false;
    }
    if (entry.route === localePaths.markdownBatchToHancom.en) {
      const input = direction?.from ?? query;
      const target = direction?.to ?? query;
      if (!input.some(isMarkdown) || !target.some(token => ['hancom', 'hangul', 'hwpx'].includes(token))) return false;
    }
    if (entry.route === localePaths.markdownBatchToWord.en) {
      const target = direction?.to ?? query;
      const input = direction?.from ?? query;
      if (!target.some(token => token === 'word' || token === 'docx')
        || !input.some(token => token === 'markdown' || token === 'md' || token === 'txt')
        || ![...input, ...target].some(token => markdownWordBatchMarkers.includes(token))) return false;
    }
    if (direction) {
      if (entry.route === localePaths.hancomToPdf.en && !direction.from.some(token => hancom.split(" ").includes(token))) return false;
      if (entry.route === localePaths.pdfBatchToWord.en) {
        const wantsSeparateOutputs = direction.to.some(token => separatePdfWordOutputs.includes(token));
        const wantsBatch = direction.from.includes('pdfs')
          || [...direction.from, ...direction.to].some(token => batchOrZipMarkers.has(token));
        if ((!wantsSeparateOutputs && !wantsBatch)
          || !direction.to.some(token => token === 'word' || token === 'docx')) return false;
      }
      if (entry.route === localePaths.hancomBatchToWord.en
        && (![...direction.from, ...direction.to].some(token => batchOrZipMarkers.has(token))
          || !direction.to.some(token => hancomBatchTargets.includes(token)))) return false;
      const explicitScan = entry.route === localePaths.scannedPdfToMarkdown.en
        && (direction.from.some(token => token === 'scan' || token === 'scanned')
          || (direction.from.includes('pdf') && direction.from.includes('ocr')));
      const source = explicitScan ? vocabulary.from + ' ocr' : vocabulary.from;
      const target = explicitScan ? vocabulary.to + ' ' + word + ' editable hancom hangul hwpx office' : vocabulary.to;
      return hasAll(direction.from, source) && hasAll(direction.to, target);
    }
    return hasAll(query, [entry.title, entry.description, vocabulary.from, vocabulary.to, vocabulary.task ?? ''].join(' '));
  });
}
