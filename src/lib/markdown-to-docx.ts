import JSZip from 'jszip';
import { Marked, marked, type Token, type Tokens } from 'marked';
import { checkDocxInput, DocxLimitError } from './docx-input';
import { parseHwpWordTable, UnsupportedHwpWordTable, type HwpWordTable } from './hwp-docx-table-grid';

const WORD = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const OFFICE_REL = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const PACKAGE = 'http://schemas.openxmlformats.org/package/2006';
const BASE_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml';
const DECL = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAX_DEPTH = 30;
const MAX_NODES = 18_000;
const MAX_XML = 4 * 1024 * 1024;
const MAX_WEB_LINKS = 256;
const MAX_WEB_LINK_LENGTH = 2048;
const MAX_FOOTNOTES = 128;
const MAX_NOTE_TEXT = 4096;
const noteLabel = /^[\p{L}\p{N}_-]{1,64}$/u;
type NoteDefinition = Tokens.Generic & { label: string; text: string; simple: boolean };
type NoteReference = Tokens.Generic & { label: string };
type Footnote = { id: number; definition: NoteDefinition };

// Keep even unsupported note definitions out of Marked's ordinary link table.
// Otherwise one-word note bodies are treated as URLs and can vanish from Word.
function lexWordNotes(source: string) {
  const parser = new Marked({
    extensions: [{
      name: 'wordNoteDefinition',
      level: 'block',
      tokenizer(src): NoteDefinition | undefined {
        const head = /^ {0,3}\[\^([^\]\r\n]+)\]:[ \t]*([^\n]*)(?:\n|$)/.exec(src);
        if (!head) return;
        const tail = src.slice(head[0].length);
        // A plain one-line definition ends before a blank line, another note,
        // or EOF. Indented continuation text stays in the document with it.
        const series = /^ {0,3}\[\^[^\]\r\n]+\]:/.test(tail);
        const following = tail.replace(/^(?:[ \t]*\n)+/, '');
        const hasContinuation = /^(?: {4}|\t)/.test(following);
        const simple = this.lexer.state.top && noteLabel.test(head[1])
          && !!head[2].trim() && head[2].length <= MAX_NOTE_TEXT
          && !hasContinuation && (!tail.trim() || series || /^[ \t]*\n/.test(tail));
        return { type: 'wordNoteDefinition', raw: head[0], label: head[1], text: head[2], simple };
      },
    }, {
      name: 'wordNoteReference',
      level: 'inline',
      start(src) { const i = src.indexOf('[^'); return i === -1 ? undefined : i; },
      tokenizer(src): NoteReference | undefined {
        const match = /^\[\^([\p{L}\p{N}_-]{1,64})\](?![(:\[])/u.exec(src);
        if (match && !this.lexer.state.inLink) return { type: 'wordNoteReference', raw: match[0], label: match[1] };
      },
    }],
  });
  const tokens = parser.lexer(source, { ...parser.defaults, gfm: true });
  const definitions = new Map<string, NoteDefinition | null>();
  const counts = new Map<string, number>();
  parser.walkTokens(tokens, token => {
    if (token.type === 'wordNoteDefinition') {
      const def = token as NoteDefinition;
      definitions.set(def.label, definitions.has(def.label) ? null : def);
    } else if (token.type === 'wordNoteReference') {
      const label = (token as NoteReference).label;
      counts.set(label, (counts.get(label) ?? 0) + 1);
    }
  });
  const top = new Set<Token>(tokens);
  const eligible = new Map<string, NoteDefinition>();
  for (const [label, def] of definitions) {
    if (def?.simple && top.has(def) && counts.get(label) === 1 && eligible.size < MAX_FOOTNOTES) eligible.set(label, def);
  }
  return { tokens, eligible };
}

const PAGE_TEXT_WIDTH = 9026; // A4 width minus left/right 1440 dxa margins.

function xml(text: string) {
  return text.replace(/[^\u0009\u000a\u000d\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '\ufffd')
    .replace(/[&<>]/g, c => c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;');
}

const entities: Readonly<Record<string, string>> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©', reg: '®',
};
function textEntities(text: string) {
  return text.replace(/&(#x[\da-f]{1,8}|#\d{1,10}|amp|lt|gt|quot|apos|nbsp|copy|reg);/gi, (raw, encoded: string) => {
    const key = encoded.toLowerCase();
    if (!key.startsWith('#')) return entities[key] ?? raw;
    const n = key.startsWith('#x') ? parseInt(key.slice(2), 16) : Number(key.slice(1));
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : '\ufffd';
  });
}

/** A click-only Word hyperlink is opt-in; never fetch resources or create active file/command links. */
function httpsTarget(raw: string): string | undefined {
  if (raw.length > MAX_WEB_LINK_LENGTH) return;
  const value = textEntities(raw);
  if (!/^https:\/\/[^/]/i.test(value) || /[\s\p{C}\\]/u.test(value)) return;
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.href.length > MAX_WEB_LINK_LENGTH) return;
    return url.href;
  } catch { return; }
}

function xmlAttribute(text: string) { return xml(text).replace(/"/g, '&quot;'); }

function run(text: string, props = '') {
  if (!text) return '';
  const parts = text.split(/([\n\t])/).filter(Boolean).map(piece => piece === '\n' ? '<w:br/>'
    : piece === '\t' ? '<w:tab/>' : `<w:t xml:space="preserve">${xml(piece)}</w:t>`);
  return `<w:r>${props ? `<w:rPr>${props}</w:rPr>` : ''}${parts.join('')}</w:r>`;
}

const codeFont = '<w:rFonts w:ascii="Consolas" w:hAnsi="Consolas"/>';
type Format = { bold?: boolean; italic?: boolean; strike?: boolean; code?: boolean; link?: boolean; tableCell?: boolean };
const runProps = (f: Format) => (f.link ? '<w:rStyle w:val="MDViewWebLink"/>' : '') + (f.code ? codeFont : '') + (f.bold ? '<w:b/>' : '')
  + (f.italic ? '<w:i/>' : '') + (f.strike ? '<w:strike/>' : '');
const paragraph = (runs: string, props = '') =>
  `<w:p>${props ? `<w:pPr>${props}</w:pPr>` : ''}${runs}</w:p>`;
const style = (name: string) => `<w:pStyle w:val="${name}"/>`;

type NumberList = { id: number; ordered: boolean; start: number; level: number };
type Position = { depth: number; indent: number; styleName?: string; list?: NumberList; prefix?: string };
function numbering(lists: NumberList[]) {
  const abstracts = [false, true].map(ordered =>
    `<w:abstractNum w:abstractNumId="${Number(ordered)}"><w:multiLevelType w:val="multilevel"/>`
    + Array.from({ length: 9 }, (_, i) => {
      const left = (i + 1) * 420;
      return `<w:lvl w:ilvl="${i}"><w:start w:val="1"/><w:numFmt w:val="${ordered ? 'decimal' : 'bullet'}"/><w:lvlText w:val="${ordered ? `%${i + 1}.` : '•'}"/><w:lvlJc w:val="left"/><w:pPr><w:tabs><w:tab w:val="num" w:pos="${left}"/></w:tabs><w:ind w:left="${left}" w:hanging="360"/></w:pPr></w:lvl>`;
    }).join('') + '</w:abstractNum>');
  return `${DECL}<w:numbering xmlns:w="${WORD}">${abstracts.join('')}${lists.map(list =>
    `<w:num w:numId="${list.id}"><w:abstractNumId w:val="${Number(list.ordered)}"/><w:lvlOverride w:ilvl="${list.level}"><w:startOverride w:val="${list.start}"/></w:lvlOverride></w:num>`).join('')}</w:numbering>`;
}

// GFM pads short rows but Marked drops cells that exceed the header width.
function sourceTableWidth(line: string) {
  const text = line.trim();
  let delimiters = 0;
  let last = -1;
  let escaped = false;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '|' && !escaped) {
      delimiters++;
      last = i;
    }
    escaped = text[i] === '\\' && !escaped;
  }
  return delimiters + 1 - Number(text.startsWith('|')) - Number(last >= 0 && last === text.length - 1);
}

function styles(proofingLocale: 'ko' | 'en', includeWebLink: boolean) {
  const language = proofingLocale === 'en' ? 'en-US' : 'ko-KR';
  const linkStyle = includeWebLink ? '<w:style w:type="character" w:styleId="MDViewWebLink"><w:name w:val="MDView Web Link"/><w:rPr><w:color w:val="0563C1"/><w:u w:val="single"/></w:rPr></w:style>' : '';
  const headings = [34, 29, 26, 24, 22, 22].map((size, i) =>
    `<w:style w:type="paragraph" w:styleId="Heading${i + 1}"><w:name w:val="heading ${i + 1}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr><w:keepNext/><w:keepLines/><w:spacing w:before="240" w:after="100"/><w:outlineLvl w:val="${i}"/></w:pPr><w:rPr><w:b/><w:sz w:val="${size}"/></w:rPr></w:style>`);
  return `${DECL}<w:styles xmlns:w="${WORD}"><w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="22"/><w:lang w:val="${language}" w:eastAsia="ko-KR"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/><w:pPr><w:spacing w:after="120" w:line="276" w:lineRule="auto"/></w:pPr></w:style>${headings.join('')}<w:style w:type="paragraph" w:styleId="MDViewCode"><w:name w:val="MDView Code"/><w:basedOn w:val="Normal"/><w:pPr><w:shd w:fill="F1F5F9"/><w:spacing w:before="80" w:after="80"/></w:pPr><w:rPr>${codeFont}<w:sz w:val="20"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="MDViewQuote"><w:name w:val="MDView Quote"/><w:basedOn w:val="Normal"/><w:pPr><w:pBdr><w:left w:val="single" w:sz="12" w:space="8" w:color="94A3B8"/></w:pBdr><w:ind w:left="420"/></w:pPr><w:rPr><w:i/></w:rPr></w:style>${linkStyle}</w:styles>`;
}

export async function markdownToDocx(input: string, { hwpTables = false, proofingLocale = 'ko', keepWebLinks = false, nativeFootnotes = false }: { hwpTables?: boolean; proofingLocale?: 'ko' | 'en'; keepWebLinks?: boolean; nativeFootnotes?: boolean } = {}) {
  checkDocxInput(input);
  if (!input.trim()) throw new Error('empty');
  const source = input.replace(/^\uFEFF/, '');
  const notes = nativeFootnotes && source.includes('[^') ? lexWordNotes(source) : undefined;
  const tokens = notes?.tokens ?? marked.lexer(source, { gfm: true });
  const footnotes: Footnote[] = [];
  const deferredDefinitions = new Map<NoteDefinition, number>();
  const hwpTablesByToken = new Map<Token, HwpWordTable>();
  if (hwpTables) marked.walkTokens(tokens, token => {
    if (token.type !== 'html' || !/<table(?:\s|>)/i.test(token.raw)) return;
    const result = parseHwpWordTable(token.raw);
    if (!result) throw new UnsupportedHwpWordTable();
    hwpTablesByToken.set(token, result);
  });
  const lists: NumberList[] = [];
  const links = new Map<string, string>();
  const body: string[] = [];
  let nodes = 0;
  let bodySize = 0;
  let hasFallback = false;
  const visit = (depth: number) => {
    if (depth > MAX_DEPTH || ++nodes > MAX_NODES) throw new DocxLimitError('structure');
  };
  const add = (part: string) => {
    bodySize += part.length;
    if (bodySize > MAX_XML) throw new DocxLimitError('output');
    body.push(part);
  };
  function inline(items: Token[], depth: number, f: Format = {}): string {
    return items.map(item => {
      visit(depth);
      switch (item.type) {
        case 'strong': return inline((item as Tokens.Strong).tokens, depth + 1, { ...f, bold: true });
        case 'em': return inline((item as Tokens.Em).tokens, depth + 1, { ...f, italic: true });
        case 'del': return inline((item as Tokens.Del).tokens, depth + 1, { ...f, strike: true });
        case 'link': {
          const link = item as Tokens.Link;
          const target = keepWebLinks && !f.link ? httpsTarget(link.href) : undefined;
          if (target && (links.has(target) || links.size < MAX_WEB_LINKS)) {
            const label = inline(link.tokens, depth + 1, { ...f, link: true });
            if (!label) return '';
            const id = links.get(target) ?? `rId${links.size + 3}`;
            links.set(target, id);
            return `<w:hyperlink r:id="${id}">${label}</w:hyperlink>`;
          }
          hasFallback = true;
          return inline(link.tokens, depth + 1, f);
        }
        case 'image': {
          hasFallback = true;
          const alt = textEntities((item as Tokens.Image).text);
          return run(alt ? `[이미지: ${alt}]` : '[이미지]', runProps(f));
        }
        case 'codespan': return run((item as Tokens.Codespan).text, runProps({ ...f, code: true }));
        case 'br': return '<w:r><w:br/></w:r>';
        case 'html':
          // Match only a plain break token in a GFM table cell. Escaped text,
          // code, attributed tags, and any HTML outside the cell stay literal.
          if (f.tableCell && /^<br[ \t]*\/?>$/i.test(item.raw)) return '<w:r><w:br/></w:r>';
          hasFallback = true;
          return run(item.raw, runProps(f));
        case 'wordNoteReference': {
          const def = notes?.eligible.get((item as NoteReference).label);
          if (def) {
            const id = footnotes.length + 2;
            footnotes.push({ id, definition: def });
            return `<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="${id}"/></w:r>`;
          }
          hasFallback = true;
          return run(item.raw, runProps(f));
        }
        case 'checkbox': return ''; // Task state is emitted once by the containing list item.
        case 'text': {
          const t = item as Tokens.Text;
          return t.tokens ? inline(t.tokens, depth + 1, f) : run(textEntities(t.text).replace(/\n/g, ' '), runProps(f));
        }
        case 'escape': return run((item as Tokens.Escape).text, runProps(f));
        default:
          hasFallback = true;
          return run(item.raw, runProps(f));
      }
    }).join('');
  }
  function startTable(columns: number) {
    const width = Math.floor(PAGE_TEXT_WIDTH / columns);
    const border = ['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(side =>
      `<w:${side} w:val="single" w:sz="6" w:color="CBD5E1"/>`).join('');
    add(`<w:tbl><w:tblPr><w:tblW w:w="${PAGE_TEXT_WIDTH}" w:type="dxa"/><w:tblBorders>${border}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${`<w:gridCol w:w="${width}"/>`.repeat(columns)}</w:tblGrid>`);
    return width;
  }
  function mergedHwpTable(table: HwpWordTable, depth: number) {
    const width = startTable(table.columns);
    for (const row of table.rows) {
      visit(depth);
      add('<w:tr>');
      for (const cell of row) {
        visit(depth);
        const span = cell.cols > 1 ? `<w:gridSpan w:val="${cell.cols}"/>` : '';
        const vertical = cell.vertical ? `<w:vMerge w:val="${cell.vertical}"/>` : '';
        add(`<w:tc><w:tcPr><w:tcW w:w="${width * cell.cols}" w:type="dxa"/>${span}${vertical}</w:tcPr>${paragraph(run(textEntities(cell.encodedText)))}</w:tc>`);
      }
      add('</w:tr>');
    }
    add('</w:tbl>');
  }
  function table(t: Tokens.Table, depth: number) {
    const columns = t.header.length;
    if (!columns || columns > 24 || t.rows.length > 500) throw new DocxLimitError('table');
    const source = t.raw.trimEnd();
    const lines = source.split('\n');
    if (lines.length !== t.rows.length + 2 || lines.slice(2).some(line => sourceTableWidth(line) > columns)) {
      hasFallback = true;
      add(paragraph(run(source), style('MDViewCode')));
      return;
    }
    const width = startTable(columns);
    for (const [i, row] of [t.header, ...t.rows].entries()) {
      visit(depth);
      add(i === 0 ? '<w:tr><w:trPr><w:tblHeader/></w:trPr>' : '<w:tr>');
      for (const [col, cell] of row.entries()) {
        visit(depth);
        const align = t.align[col];
        const alignXml = align === 'left' || align === 'center' || align === 'right' ? `<w:jc w:val="${align}"/>` : '';
        add(`<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${i === 0 ? '<w:shd w:fill="E2E8F0"/>' : ''}</w:tcPr>${paragraph(inline(cell.tokens, depth + 1, { bold: i === 0, tableCell: true }), alignXml)}</w:tc>`);
      }
      add('</w:tr>');
    }
    add('</w:tbl>');
  }
  function blocks(items: Token[], pos: Position) {
    let list = pos.list;
    let prefix = pos.prefix;
    const emit = (runs: string, styleName = pos.styleName, extra = '') => {
      const numbering = list ? `<w:numPr><w:ilvl w:val="${list.level}"/><w:numId w:val="${list.id}"/></w:numPr>` : '';
      const indent = !list && pos.indent ? `<w:ind w:left="${pos.indent}"/>` : '';
      add(paragraph(run(prefix ?? '') + runs, (styleName ? style(styleName) : '') + numbering + extra + indent));
      list = undefined;
      prefix = undefined;
    };
    for (const t of items) {
      visit(pos.depth);
      const merged = hwpTablesByToken.get(t);
      if (merged) {
        if (list) emit('');
        mergedHwpTable(merged, pos.depth + 1);
        hwpTablesByToken.delete(t);
        continue;
      }
      switch (t.type) {
        case 'wordNoteDefinition': {
          const definition = t as NoteDefinition;
          if (notes?.eligible.get(definition.label) === definition && !list) {
            deferredDefinitions.set(definition, body.length);
            emit(run(t.raw.trimEnd()));
            break;
          }
          hasFallback = true;
          emit(run(t.raw.trimEnd()));
          break;
        }
        case 'space': case 'def': case 'checkbox': break;
        case 'heading': {
          const heading = t as Tokens.Heading;
          emit(inline(heading.tokens, pos.depth + 1), `Heading${heading.depth}`);
          break;
        }
        case 'text': case 'paragraph': {
          const p = t as Tokens.Paragraph;
          emit(p.tokens ? inline(p.tokens, pos.depth + 1) : run(p.text.trimEnd()));
          break;
        }
        case 'code': {
          const content = (t as Tokens.Code).text;
          emit(run(content), 'MDViewCode');
          break;
        }
        case 'blockquote':
          if (list) emit('');
          blocks((t as Tokens.Blockquote).tokens, { depth: pos.depth + 1, indent: pos.indent || 420, styleName: 'MDViewQuote' });
          break;
        case 'list': {
          if (list) emit('');
          const token = t as Tokens.List;
          const level = Math.min(8, Math.floor(pos.indent / 420));
          const n = { id: lists.length + 1, ordered: token.ordered, start: token.start === '' ? 1 : token.start, level };
          lists.push(n);
          for (const item of token.items) {
            visit(pos.depth + 1);
            blocks(item.tokens, { depth: pos.depth + 1, indent: (level + 1) * 420, list: n, prefix: item.task ? (item.checked ? '☑ ' : '☐ ') : undefined });
          }
          break;
        }
        case 'table':
          if (list) emit('');
          table(t as Tokens.Table, pos.depth + 1);
          break;
        case 'hr':
          emit('', undefined, '<w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="94A3B8"/></w:pBdr>');
          break;
        default:
          hasFallback = true;
          emit(run(t.raw.trimEnd()));
      }
    }
    if (list) emit('');
  }
  blocks(tokens, { depth: 0, indent: 0 });
  for (const { definition } of footnotes) {
    const index = deferredDefinitions.get(definition);
    if (index !== undefined) body[index] = '';
    deferredDefinitions.delete(definition);
  }
  if (deferredDefinitions.size) hasFallback = true;
  if (hwpTablesByToken.size) throw new UnsupportedHwpWordTable();
  if (!body.length) throw new Error('empty');
  const zip = new JSZip();
  zip.file('[Content_Types].xml', `${DECL}<Types xmlns="${PACKAGE}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="${BASE_TYPE}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${BASE_TYPE}.styles+xml"/><Override PartName="/word/numbering.xml" ContentType="${BASE_TYPE}.numbering+xml"/>${footnotes.length ? `<Override PartName="/word/footnotes.xml" ContentType="${BASE_TYPE}.footnotes+xml"/><Override PartName="/word/settings.xml" ContentType="${BASE_TYPE}.settings+xml"/>` : ''}</Types>`);
  zip.file('_rels/.rels', `${DECL}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE_REL}/officeDocument" Target="word/document.xml"/></Relationships>`);
  const webRels = Array.from(links, ([target, id]) =>
    `<Relationship Id="${id}" Type="${OFFICE_REL}/hyperlink" Target="${xmlAttribute(target)}" TargetMode="External"/>`).join('');
  zip.file('word/_rels/document.xml.rels', `${DECL}<Relationships xmlns="${PACKAGE}/relationships"><Relationship Id="rId1" Type="${OFFICE_REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${OFFICE_REL}/numbering" Target="numbering.xml"/>${webRels}${footnotes.length ? `<Relationship Id="rIdFootnotes" Type="${OFFICE_REL}/footnotes" Target="footnotes.xml"/><Relationship Id="rIdSettings" Type="${OFFICE_REL}/settings" Target="settings.xml"/>` : ''}</Relationships>`);
  if (footnotes.length) {
    zip.file('word/settings.xml', `${DECL}<w:settings xmlns:w="${WORD}"><w:footnotePr><w:footnote w:id="0"/><w:footnote w:id="1"/></w:footnotePr></w:settings>`);
    const parts = footnotes.map(({ id, definition }) => `<w:footnote w:id="${id}">${paragraph('<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteRef/></w:r>' + run(' ' + definition.text.trim()))}</w:footnote>`).join('');
    zip.file('word/footnotes.xml', `${DECL}<w:footnotes xmlns:w="${WORD}"><w:footnote w:type="separator" w:id="0"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="1"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>${parts}</w:footnotes>`);
  }
  zip.file('word/styles.xml', styles(proofingLocale, links.size > 0));
  zip.file('word/numbering.xml', numbering(lists));
  zip.file('word/document.xml', `${DECL}<w:document xmlns:w="${WORD}"${links.size ? ` xmlns:r="${OFFICE_REL}"` : ''}><w:body>${body.join('')}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1440" w:right="1440" w:bottom="1440" w:left="1440" w:header="720" w:footer="720" w:gutter="0"/></w:sectPr></w:body></w:document>`);
  return { bytes: await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' }), hasFallback };
}
