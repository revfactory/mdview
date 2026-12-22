import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';
import ts from 'typescript';

function load(path, deps = {}) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const exports = {};
  vm.runInNewContext(js, { exports, require: name => deps[name] });
  return exports;
}

const locales = load('../src/lib/locale-paths.ts');
const { searchEnglishTools, ENGLISH_TOOL_SEARCH_LIMIT, ENGLISH_OCR_WORD_SOURCES, needsOcrWordSource } = load('../src/lib/english-tool-search.ts', { './locale-paths': locales });
const entries = Object.entries(locales.localePaths).filter(([, p]) => p.en !== '/en')
  .map(([title, p]) => ({ route: p.en, title, description: '' }));
const routes = query => Array.from(searchEnglishTools(entries, query), e => e.route.replace('/en/tools/', ''));

test('directional worksheet, Word and PDF queries do not match the reversed task', () => {
  assert.deepEqual(routes('How to convert ＭＡＲＫＤＯＷＮ → ＰＤＦ'), ['markdown-to-pdf']);
  assert.deepEqual(routes('view markdown'), ['markdown-viewer']);
  assert.deepEqual(routes('md to preview'), ['markdown-viewer']);
  assert.deepEqual(routes('PDF to markdown').sort(), ['pdf-batch-to-markdown', 'pdf-to-markdown', 'scanned-pdf-to-markdown']);
  assert.deepEqual(routes('markdown tables into xlsx'), ['markdown-table-to-xlsx']);
  assert.deepEqual(routes('xlsx => markdown'), ['xlsx-to-markdown']);
  assert.deepEqual(routes('convert CSV to Excel without uploading'), ['csv-to-xlsx']);
  assert.deepEqual(routes('TSV to XLSX'), ['csv-to-xlsx']);
  assert.deepEqual(routes('XLSX to CSV'), []);
  assert.deepEqual(routes('docx -> md').sort(), ['docx-batch-to-markdown', 'docx-to-markdown']);
  assert.deepEqual(routes('multiple docx to markdown zip'), ['docx-batch-to-markdown']);
  assert.deepEqual(routes('word from markdown'), ['markdown-to-docx']);
  assert.deepEqual(routes('hwp to docx'), ['hwp-to-docx']);
  assert.deepEqual(routes('batch PDF to Markdown'), ['pdf-batch-to-markdown']);
  assert.deepEqual(routes('multiple PDFs to Markdown ZIP'), ['pdf-batch-to-markdown']);
  assert.deepEqual(routes('PDF to Word'), ['pdf-to-docx']);
  assert.deepEqual(routes('PDF to editable Word'), ['pdf-to-docx']);
  assert.deepEqual(routes('DOCX to PDF'), []);
  assert.deepEqual(routes('jpg to pdf'), []);
});

test('OCR inputs stay distinct and plain task searches use curated aliases', () => {
  assert.deepEqual(routes('extract text from a scanned PDF'), ['scanned-pdf-to-markdown']);
  assert.deepEqual(routes('scanned PDF to editable Word without uploading it'), ['scanned-pdf-to-markdown']);
  assert.deepEqual(routes('DOCX from scanned PDF'), ['scanned-pdf-to-markdown']);
  assert.deepEqual(routes('scanned PDF to Word without losing images'), []);
  assert.deepEqual(routes('extract plain text from a photo'), ['image-to-text']);
  assert.deepEqual(routes('screenshot OCR'), ['image-to-text']);
  assert.deepEqual(routes('csv').sort(), ['csv-to-markdown', 'csv-to-xlsx']);
  assert.deepEqual(routes('combine PDF Word'), ['mixed-batch-to-markdown']);
  assert.deepEqual(routes(''), []);
  assert.deepEqual(routes('  →   '), []);
  assert.deepEqual(routes('unknown-private-notes'), []);
  assert.deepEqual(routes(' '.repeat(ENGLISH_TOOL_SEARCH_LIMIT) + 'hwp'), []);
});

test('familiar web and privacy qualifiers do not break the requested direction', () => {
  assert.deepEqual(routes('Convert Markdown to an editable Word document online'), ['markdown-to-docx']);
  assert.deepEqual(routes('convert a .docx file to Markdown without uploading it').sort(),
    ['docx-batch-to-markdown', 'docx-to-markdown']);
  assert.deepEqual(routes('Excel into Markdown in my browser without uploading my files'), ['xlsx-to-markdown']);
  assert.deepEqual(routes('extract text from a scanned PDF online'), ['scanned-pdf-to-markdown']);
  assert.deepEqual(routes('PDF to Word ONLINE'), ['pdf-to-docx']);
  assert.deepEqual(routes('open Markdown file in a browser'), ['markdown-viewer']);
});

test('qualifiers do not broaden unsupported formats or constraints', () => {
  assert.deepEqual(routes('legacy .doc to Markdown online'), []);
  assert.deepEqual(routes('DOCX to PDF without uploading'), []);
  assert.deepEqual(routes('PDF to Markdown without OCR'), []);
  assert.deepEqual(routes('Word to Markdown without losing images online'), []);
  assert.deepEqual(routes('online without uploading it'), []);
});

test('copied spreadsheet ranges lead to the paste tool, not the workbook picker', () => {
  assert.deepEqual(routes('paste Excel cells to markdown'), ['csv-to-markdown']);
  assert.deepEqual(routes('Google Sheets to a Markdown table'), ['csv-to-markdown']);
  assert.deepEqual(routes('Markdown table from a range of Excel cells'), ['csv-to-markdown']);
  assert.deepEqual(routes('copy a range from Google Sheets into a Markdown table without uploading it'), ['csv-to-markdown']);
  assert.deepEqual(routes('Excel cells → MD'), ['csv-to-markdown']);
  assert.deepEqual(routes('Excel to Markdown'), ['xlsx-to-markdown']);
  assert.deepEqual(routes('Excel worksheet to Markdown'), ['xlsx-to-markdown']);
  assert.deepEqual(routes('Markdown table to Excel'), ['markdown-table-to-xlsx']);
  assert.deepEqual(routes('Google Sheets to Markdown with formulas'), []);
  assert.deepEqual(routes('Google Sheets workbook to Markdown'), []);
  assert.deepEqual(routes('Google Sheets to Word'), []);
  assert.deepEqual(routes('paste Word cells to Markdown'), []);
});

test('explicit OCR PDF searches find scanned text or editable Word without widening general searches', () => {
  for (const query of [
    'OCR PDF to Word', 'convert OCR PDF to editable DOCX without uploading',
    'OCR PDF to Markdown', 'PDF with OCR → Markdown', 'DOCX from OCR PDF', 'OCR scanned PDF to Word',
  ]) assert.deepEqual(routes(query), ['scanned-pdf-to-markdown'], query);
  assert.deepEqual(routes('OCR').sort(), ['image-to-text', 'scanned-pdf-to-markdown']);
  assert.deepEqual(routes('OCR to Markdown'), []);
  assert.deepEqual(routes('PDF to Word'), ['pdf-to-docx']);
  assert.deepEqual(routes('OCR image to Word'), ['image-to-text']);
  assert.deepEqual(routes('OCR PDF to Word without losing images'), []);
});

test('English scanned PDF to HWPX queries find the dedicated OCR route, not legacy HWP or batch formats', () => {
  for (const query of ['scanned PDF to editable Hancom HWPX', 'HWPX from a scanned PDF',
    'OCR PDF to HWPX without uploading', 'PDF with OCR → Hancom Office']) {
    assert.deepEqual(routes(query), ['scanned-pdf-to-markdown'], query);
  }
  for (const query of ['scanned PDF to HWP', 'batch scanned PDF to HWPX ZIP', 'scanned PDF to HWPX with the original layout']) {
    assert.deepEqual(routes(query), [], query);
  }
  assert.deepEqual(routes('PDF to HWPX'), ['pdf-to-hwpx']);
});

test('Hancom searches separate one document from explicit batch or ZIP intent', () => {
  assert.deepEqual(routes('convert one Korean HWP file to editable Word without uploading it'), ['hwp-to-docx']);
  assert.deepEqual(routes('HWpX into Word'), ['hwp-to-docx']);
  assert.deepEqual(routes('convert multiple HWPX files to editable Word'), ['hwp-batch-to-docx']);
  assert.deepEqual(routes('HWP to DOCX ZIP'), ['hwp-batch-to-docx']);
  assert.deepEqual(routes('HWP to Word without losing images'), []);
});

test('Hancom batch modifiers can follow the format, but cannot replace it', () => {
  for (const query of [
    'batch HWPX to Word', 'HWPX to Word batch', 'HWPX to multiple Word files',
    'HWP to DOCX bulk', 'HWPX to Word batch without uploading', 'HWPX to several Word files',
  ]) assert.deepEqual(routes(query), ['hwp-batch-to-docx'], query);
  for (const query of [
    'HWPX to batch', 'HWPX to batch PDF', 'HWPX to editable batch', 'HWPX to Word and PDF batch',
    'Word to batch', 'HWP to Word without losing images',
  ]) assert.deepEqual(routes(query), [], query);
  assert.deepEqual(routes('HWPX to editable Word'), ['hwp-to-docx']);
  assert.deepEqual(routes('HWPX to DOCX ZIP'), ['hwp-batch-to-docx']);
});

test('English PDF batch Word search targets multiple PDFs, not single files or scanned input', () => {
  for (const query of [
    'batch PDF to Word', 'PDF to Word batch', 'multiple PDFs to editable DOCX ZIP',
    'convert PDFs to Word without uploading', 'PDF to multiple Word files',
  ]) assert.deepEqual(routes(query), ['pdf-batch-to-docx'], query);
  for (const query of ['PDF to Word', 'scanned PDF to Word', 'batch PDF to Markdown', 'PDF to ZIP', 'PDF to Word without losing images']) {
    assert.ok(!routes(query).includes('pdf-batch-to-docx'), query);
  }
});

test('PDF batch search recognizes separate Word outputs, without treating source adjectives as batch', () => {
  for (const query of [
    'PDF to separate Word files', 'PDFs into individual Word documents', 'PDF to DOCX separately',
    'batch PDFs to separate DOCX', 'PDFs as separate Word files without uploading',
    'separate Word files from PDFs',
  ]) assert.deepEqual(routes(query), ['pdf-batch-to-docx'], query);
  assert.deepEqual(routes('PDF to Word'), ['pdf-to-docx']);
  assert.deepEqual(routes('scanned PDF to Word'), ['scanned-pdf-to-markdown']);
  assert.deepEqual(routes('HWPX to multiple Word files'), ['hwp-batch-to-docx']);
  assert.deepEqual(routes('PDF to ZIP'), ['pdf-batch-to-markdown']);
  for (const query of [
    'multiple PDFs into one Word file', 'individual PDF to Word', 'PDF to separate files',
    'PDF to separate Word and Markdown files', 'OCR PDF to separate Word files',
  ]) assert.ok(!routes(query).includes('pdf-batch-to-docx'), query);
});

test('direct Hancom-to-Obsidian intent finds the separate Markdown downloads', () => {
  for (const query of [
    'HWPX to Obsidian notes', 'convert HWP and HWPX files to Obsidian',
    'Hancom into my Obsidian vault', 'Obsidian notes from HWPX',
    'batch HWP to Obsidian Markdown without uploading',
  ]) assert.deepEqual(routes(query), ['hwp-batch-to-markdown'], query);
  for (const query of [
    'Obsidian', 'Obsidian to HWPX', 'PDF to Obsidian', 'HWP to Obsidian with pictures',
    'HWP to Obsidian and Word',
  ]) assert.deepEqual(routes(query), [], query);
  assert.deepEqual(routes('HWPX to Markdown'), ['hwp-batch-to-markdown']);
  assert.deepEqual(routes('HWPX to Word'), ['hwp-to-docx']);
});

test('Obsidian notes route to Word without claiming whole-vault or reverse import support', () => {
  for (const query of ['Obsidian to Word', 'Export Obsidian notes to an editable Word document', 'DOCX from an Obsidian note'])
    assert.deepEqual(routes(query), ['markdown-to-docx'], query);
  for (const query of ['batch Obsidian notes to DOCX', 'multiple Obsidian .md files to Word', 'Obsidian notes to separate Word documents', 'export Obsidian notes to DOCX ZIP without uploading'])
    assert.deepEqual(routes(query), ['markdown-batch-to-docx'], query);
  for (const query of ['Obsidian', 'Obsidian vault to Word', 'Obsidian to Word with working internal links',
    'multiple Obsidian notes to one Word file', 'Obsidian to Word and PDF', 'Word to Obsidian'])
    assert.deepEqual(routes(query), [], query);
});

test('English Hancom PDF searches keep direction, browser printing and single-file limits distinct', () => {
  for (const query of [
    'HWP to PDF', 'Save Korean HWPX as PDF without uploading',
    'HWP or HWPX to PDF', 'PDF from a Hangul document',
  ]) assert.deepEqual(routes(query), ['hwp-to-pdf'], query);
  for (const query of [
    'PDF to HWP', 'batch HWPX to PDF', 'print to PDF', 'HWP to PDF without losing layout',
  ]) assert.deepEqual(routes(query), [], query);
});

test('Markdown to offline HTML opens the viewer, not the reverse or a different converter', () => {
  for (const query of ['Markdown to HTML', 'export .md as standalone HTML', 'HTML from Markdown without uploading', 'save markdown as offline HTML']) {
    assert.deepEqual(routes(query), ['markdown-viewer'], query);
  }
  for (const query of ['HTML to Markdown', 'paste HTML code to .md', 'convert HTML source to Markdown without uploading']) {
    assert.deepEqual(routes(query), ['html-to-markdown'], query);
  }
  for (const query of ['URL to Markdown', 'code to Markdown', 'Word to HTML', 'Markdown to HTML with images']) {
    assert.deepEqual(routes(query), [], query);
  }
});

test('PNG or JPEG screenshot queries reach editable Word OCR without routing unsupported formats', () => {
  assert.deepEqual(routes('screenshot to editable Word online'), ['image-to-text']);
  assert.deepEqual(routes('JPG to DOCX without uploading'), ['image-to-text']);
  assert.deepEqual(routes('WebP to editable Word'), ['image-to-text']);
  assert.deepEqual(routes('WebP to text'), ['image-to-text']);
  assert.deepEqual(routes('animated WebP to text'), []);
  assert.deepEqual(routes('HEIC to Word'), []);
  assert.deepEqual(routes('photo to Word without losing images'), []);
  assert.deepEqual(routes('Word to screenshot'), []);
});

test('finds the optional presentation notes export without suggesting another output format', () => {
  assert.deepEqual(routes('extract speaker notes from PowerPoint'), ['pptx-to-markdown']);
  assert.deepEqual(routes('PPTX to Markdown with speaker notes'), ['pptx-to-markdown']);
  assert.deepEqual(routes('PowerPoint speaker notes to PDF'), []);
});


test('finds Word to Hancom HWPX without routing the obsolete HWP format or the reverse task', () => {
  assert.deepEqual(routes('Word to HWPX'), ['docx-to-hwpx']);
  assert.deepEqual(routes('batch Word to HWPX'), ['docx-batch-to-hwpx']);
  assert.deepEqual(routes('Microsoft Word to editable HWPX'), ['docx-to-hwpx']);
  assert.deepEqual(routes('DOCX to Hancom Office'), ['docx-to-hwpx']);
  assert.deepEqual(routes('DOCX to .hwp'), []);
  assert.deepEqual(routes('HWPX to Word'), ['hwp-to-docx']);
});

test('CSV bulk and mixed-file tasks go to the batch tool while plain CSV goes to the dedicated converter', () => {
  assert.deepEqual(routes('batch CSV to Markdown ZIP'), ['mixed-batch-to-markdown']);
  assert.deepEqual(routes('CSV and PDF to Markdown'), ['mixed-batch-to-markdown']);
  assert.deepEqual(routes('TSV to Markdown'), ['csv-to-markdown']);
});

test('English Hancom reading queries reach the private preview without hijacking conversions', () => {
  for (const query of ['HWP viewer', 'Open an HWPX file in my browser', 'read HWP or HWPX without uploading my file', 'view Korean HWP without saving my file']) {
    assert.deepEqual(routes(query), ['hwp-to-pdf'], query);
  }
  assert.deepEqual(routes('HWP to PDF'), ['hwp-to-pdf']);
  assert.deepEqual(routes('HWP to Word'), ['hwp-to-docx']);
  assert.deepEqual(routes('read HWP without losing images'), []);
});

test('explicit table paste to Excel opens the paste-enabled tool, not another converter', () => {
  for (const query of ['paste a table into Excel', 'copy cells to .xlsx', 'pasted TSV to Excel without uploading', 'paste table to xlsx online', 'copied rows to workbook']) {
    assert.deepEqual(routes(query), ['csv-to-xlsx'], query);
  }
  assert.deepEqual(routes('paste Excel cells to Markdown'), ['csv-to-markdown']);
  assert.deepEqual(routes('markdown tables into xlsx'), ['markdown-table-to-xlsx']);
  for (const unsupported of ['paste an HTML table into Excel', 'paste an image into Excel', 'paste a table into an Excel formula', 'paste tables into XLSX ZIP', 'paste a table to Google Sheets']) {
    assert.ok(!routes(unsupported).includes('csv-to-xlsx'), unsupported);
  }
  assert.deepEqual(Array.from(searchEnglishTools(entries.filter(e => e.route !== locales.localePaths.csvToXlsx.en), 'paste table to Excel')), []);
});

test('batch Word-to-HWPX queries go to the English batch flow without taking over single or reverse searches', () => {
  assert.deepEqual(routes('batch convert Word to HWPX'), ['docx-batch-to-hwpx']);
  assert.deepEqual(routes('multiple DOCX files to Hancom HWPX ZIP without uploading'), ['docx-batch-to-hwpx']);
  assert.deepEqual(routes('DOCX to HWPX'), ['docx-to-hwpx']);
  assert.deepEqual(routes('bulk HWPX to Word'), ['hwp-batch-to-docx']);
  assert.deepEqual(routes('batch DOC to HWP'), []);
});

test('website link preservation searches distinguish single and batch Word tools', () => {
  for (const query of [
    'Markdown to Word with clickable links',
    'convert chatgpt markdown to editable docx and keep HTTPS hyperlinks',
    'Word from Markdown without losing links',
    'MD to DOCX with HTTPS links without uploading',
  ]) assert.deepEqual(routes(query), ['markdown-to-docx'], query);
  for (const query of [
    'batch Markdown to Word with clickable links',
    'multiple Obsidian Markdown notes to Word ZIP with HTTPS hyperlinks',
  ]) assert.deepEqual(routes(query), ['markdown-batch-to-docx'], query);
  for (const query of [
    'batch Markdown to Word with local file links',
    'batch Markdown to Word with internal links',
    'Markdown to PDF with clickable links',
    'Word to Markdown with clickable links',
    'Markdown to Word with local file links',
    'Markdown to Word with images and clickable links',
    'ChatGPT to Word with HTTPS hyperlinks',
  ]) assert.deepEqual(routes(query), [], query);
});

test('LibreOffice Writer ODT searches reach the new converter without claiming a reverse or batch path', () => {
  assert.deepEqual(routes('convert ODT to Markdown without uploading'), ['odt-to-markdown']);
  assert.deepEqual(routes('LibreOffice Writer to .md'), ['odt-to-markdown']);
  assert.deepEqual(routes('Markdown to ODT'), []);
  assert.deepEqual(routes('batch ODT to Markdown'), []);
});

test('offers editable slides from Markdown without matching the reverse tool', () => {
  for (const query of ['Markdown to PowerPoint','md to pptx','Markdown outline to editable PowerPoint']) {
    assert.deepEqual(routes(query), ['markdown-to-pptx']);
  }
  assert.deepEqual(routes('PowerPoint to Markdown'), ['pptx-to-markdown']);
});

test('Markdown to plain text finds the route but not the reverse direction', () => {
  assert.deepEqual(routes('Markdown to plain text without uploading'), ['markdown-to-text']);
  assert.deepEqual(routes('md to txt'), ['markdown-to-text']);
  assert.deepEqual(routes('txt to md').includes('markdown-to-text'), false);
});

test('English search finds the actual image TXT download without implying a PDF TXT export', () => {
  for (const query of ['JPG to TXT', 'screenshot to .txt', 'extract txt from a photo']) {
    assert.deepEqual(routes(query), ['image-to-text'], query);
  }
  assert.deepEqual(routes('PDF to TXT'), []);
  assert.deepEqual(routes('image to DOCX'), ['image-to-text']);
});

test('explicit different local source formats find the mixed Markdown tool', () => {
  for (const query of ['HWPX + XLSX to Markdown ZIP', 'Hancom and Excel to Markdown', 'PDF and PowerPoint to MD ZIP', 'Word and PDF to Markdown', 'ODT and XLSX to markdown', 'HWPX and ODS to Markdown'])
    assert.deepEqual(routes(query), ['mixed-batch-to-markdown'], query);
  for (const query of ['HWP and HWPX to Markdown ZIP', 'Excel XLSX to Markdown ZIP', 'HWPX XLSX to PDF', 'scanned PDF and XLSX to Markdown'])
    assert.ok(!routes(query).includes('mixed-batch-to-markdown'), query);
});

test('finds the supported Windows text download without implying other encodings or input formats', () => {
  for (const query of [
    'convert Markdown to Windows-compatible TXT',
    'md to txt with CRLF line endings',
    'Markdown to UTF-8 BOM plain text',
  ]) assert.deepEqual(routes(query), ['markdown-to-text'], query);
  for (const query of [
    'Markdown to UTF-16 TXT', 'Markdown to Windows CP949 TXT',
    'PDF to Windows-compatible TXT', 'TXT to Markdown with CRLF',
    'Markdown to CRLF', 'Markdown to Windows compatible',
  ]) assert.deepEqual(routes(query), [], query);
});


test('batch PDF to Hancom preserves single, scan and reverse-direction intent', () => {
  assert.deepEqual(routes('PDF to HWPX'), ['pdf-to-hwpx']);
  assert.deepEqual(routes('batch PDF to HWPX'), ['pdf-batch-to-hwpx']);
  assert.deepEqual(routes('multiple PDFs to editable Hancom HWPX ZIP'), ['pdf-batch-to-hwpx']);
  assert.deepEqual(routes('scanned PDF to HWPX'), ['scanned-pdf-to-markdown']);
  assert.deepEqual(routes('HWPX to PDF'), ['hwp-to-pdf']);
});

test('explicit text PDF page searches reach a single range-capable tool', () => {
  assert.deepEqual(routes('PDF pages 2-3 to Word'), ['pdf-to-docx']);
  assert.deepEqual(routes('Extract selected pages from a PDF as Markdown'), ['pdf-to-markdown']);
  assert.deepEqual(routes('PDF page range to editable HWPX'), ['pdf-to-hwpx']);
  assert.deepEqual(routes('PDF pages 2 to 3 into .md without uploading'), ['pdf-to-markdown']);
  for (const query of ['scanned PDF pages to Word', 'batch PDF pages to Word', 'PDF pages to CSV',
    'PDF pages 2 and 5 to Word', 'PDF pages 8-2 to Word', 'PDF pages 1-201 to Word',
    'PDF page 2001 to Markdown', 'PDF page range to Word without losing images']) {
    assert.deepEqual(routes(query), [], query);
  }
});

test('Hancom reader searches with a platform or without Office reach the browser viewer only', () => {
  for (const query of [
    'How do I open an .hwp on my Mac?',
    'HWPX viewer for Mac',
    'Read an HWP file on Windows without installing Hancom Office',
    'Open an HWPX on iPhone without uploading my file',
    'HWP viewer for Android without an app',
    'Read an HWP file without Hancom Office on a Chromebook',
    'Preview HWPX on iPad without saving or uploading',
  ]) assert.deepEqual(routes(query), ['hwp-to-pdf'], query);
  for (const query of [
    'Edit HWPX on Mac', 'HWPX viewer for Linux with OCR',
    'Open password protected HWP on Mac', 'HWP to PDF on my Mac',
    'Open HWP on Mars', 'Download HWP viewer app for Mac',
    'Open HWP without missing formatting on Mac',
  ]) assert.deepEqual(routes(query), [], query);
});

test('finds the text-preserving CSV/TSV to Excel path when the request mentions leading zeros', () => {
  for (const query of [
    'How do I convert CSV to Excel without losing leading zeros?',
    'TSV to .xlsx and keep leading zeroes',
    'Convert a CSV to workbook without stripping leading zeros online',
    'Paste copied cells into Excel and preserve leading zeros',
  ]) assert.deepEqual(routes(query), ['csv-to-xlsx'], query);
  for (const query of [
    'XLSX to CSV without losing leading zeros', 'CSV to Excel without losing formulas',
    'PDF to XLSX with leading zeros', 'CSV to Excel preserving leading zeros and formulas',
    'CSV to Excel without losing leading zeros in a batch ZIP', 'Excel to Excel and keep leading zeros',
    'restore leading zeros in CSV to Excel', 'CSV to Excel while keeping leading zeros and changing values',
    'CSV to Excel macro-enabled with leading zeros',
  ]) assert.deepEqual(routes(query), [], query);
});

test('English search routes explicit single Word body HTTPS link needs to Word to Markdown', () => {
  for (const query of [
    'Word to Markdown without losing HTTPS links',
    'Convert DOCX to .md with simple HTTPS hyperlinks',
    'How do I convert Microsoft Word to Markdown and keep body HTTPS links?',
    'Markdown from a Word document while preserving HTTPS links without uploading',
  ]) assert.deepEqual(routes(query), ['docx-to-markdown'], query);
  for (const query of [
    'batch DOCX to Markdown with HTTPS links', 'Word to Markdown with all HTTPS links',
    'Word to Markdown with local file links', 'Word to Markdown with HTTP links',
    'Word to Markdown with table HTTPS links', 'PDF to Markdown with HTTPS links',
    'Word to Markdown without losing HTTPS links and images',
  ]) assert.deepEqual(routes(query), [], query);
  assert.deepEqual(routes('Markdown to Word with HTTPS links'), ['markdown-to-docx']);
});

test('explicit Marp Markdown to editable PowerPoint finds the local draft tool only', () => {
  for (const q of ['Marp to PowerPoint', 'Marp slides to editable PPTX', 'PowerPoint from Marp Markdown', 'download Marp PPTX']) {
    assert.deepEqual(routes(q), ['markdown-to-pptx'], q);
  }
  for (const q of ['Marp themes', 'PowerPoint to Marp', 'Marp to PDF', 'Marp to PPTX with themes', 'batch Marp slides to PPTX']) {
    assert.deepEqual(routes(q), [], q);
  }
});

test('copied AI answers route to plain TXT only when both source and target are explicit', () => {
  for (const query of [
    'ChatGPT answer to plain text', 'Save an AI response as TXT',
    'plain text from a copied ChatGPT response', 'ChatGPT Markdown to TXT without uploading',
    'paste ChatGPT output to plain text',
  ]) assert.deepEqual(routes(query), ['markdown-to-text'], query);

  for (const query of [
    'ChatGPT', 'AI to TXT', 'ChatGPT to text', 'ChatGPT answer to DOCX',
    'ChatGPT conversation history to TXT', 'ChatGPT answer with images to TXT',
    'ChatGPT answer to Markdown and TXT', 'TXT to ChatGPT answer',
  ]) assert.deepEqual(routes(query), [], query);
  assert.deepEqual(routes('Markdown to plain text'), ['markdown-to-text']);
  assert.deepEqual(routes('extract plain text from a photo'), ['image-to-text']);
});

test('single image OCR to editable Word finds a supported download but not a layout or batch converter', () => {
  for (const query of [
    'OCR image to Word', 'photo to editable Word', 'OCR PNG to DOCX',
    'extract Word text from a screenshot', 'still WebP image to editable DOCX without uploading it',
  ]) assert.deepEqual(routes(query), ['image-to-text'], query);
  for (const query of [
    'animated WebP to Word', 'HEIC to Word', 'PNG to Word with original layout', 'batch images to Word',
    'Word to PNG', 'screenshot to PDF', 'screenshot to Word preserving tables', 'OCR to Word',
  ]) assert.deepEqual(routes(query), [], query);
  assert.deepEqual(routes('scanned PDF to Word'), ['scanned-pdf-to-markdown']);
});

test('OCR to Word without a source asks which local converter to use', () => {
  for (const query of ['OCR to Word', 'ocr to DOCX', 'ＯＣＲ → editable Word', 'OCR to DOCX without uploading']) {
    assert.equal(needsOcrWordSource(query), true, query);
    assert.deepEqual(routes(query), [], query);
  }
  assert.deepEqual(Array.from(ENGLISH_OCR_WORD_SOURCES, source => source.route), [
    '/en/tools/image-to-text', '/en/tools/scanned-pdf-to-markdown',
  ]);
  for (const query of ['OCR', 'Word to OCR', 'OCR to Word with layout', 'batch OCR to DOCX',
    'OCR to Markdown', 'HEIC OCR to Word', 'OCR image to Word', 'scanned PDF OCR to Word']) {
    assert.equal(needsOcrWordSource(query), false, query);
  }
});

test('finds the supported mixed plain-text file workflow without offering unrelated formats', () => {
  for (const query of ['TXT and PDF to Markdown', 'DOCX and TXT to Markdown ZIP', '.txt + .xlsx to md']) {
    assert.deepEqual(routes(query), ['mixed-batch-to-markdown'], query);
  }
  for (const query of ['scanned PDF and TXT to Markdown', 'TXT and ZIP to Markdown', 'TXT and PDF to DOCX']) {
    assert.ok(!routes(query).includes('mixed-batch-to-markdown'), query);
  }
});

test('finds JSON to Markdown tables, not JSON-to-Excel or Markdown-to-JSON', () => {
  assert.deepEqual(routes('json to markdown table'), ['json-to-markdown']);
  assert.deepEqual(routes('json array to md'), ['json-to-markdown']);
  assert.deepEqual(routes('markdown to json'), []);
  assert.deepEqual(routes('json to excel'), []);
});

test('English searches route JSONL and NDJSON source formats without advertising reverse export', () => {
  for (const q of ['.jsonl to markdown table', 'NDJSON to Markdown without uploading', 'newline delimited JSON into Markdown']) {
    assert.deepEqual(routes(q), ['json-to-markdown'], q);
  }
  for (const q of ['Markdown to JSONL', 'NDJSON to CSV', 'batch JSONL to Markdown ZIP']) assert.deepEqual(routes(q), [], q);
});
