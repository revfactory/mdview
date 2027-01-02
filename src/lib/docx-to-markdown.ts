import { DOCX_MAX_BYTES, readDocxParts } from './docx-package';

const typeNs = 'http://schemas.openxmlformats.org/package/2006/content-types';
const relNs = 'http://schemas.openxmlformats.org/package/2006/relationships';
const wordNs = new Set([
  'http://schemas.openxmlformats.org/wordprocessingml/2006/main',
  'http://purl.oclc.org/ooxml/wordprocessingml/main',
]);
const officeTypes = new Set([
  'http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument',
  'http://purl.oclc.org/ooxml/officeDocument/relationships/officeDocument',
]);
const mainType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml';
const numberingType = 'application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml';
const numberingRelations = new Set([...officeTypes].map(type => type.replace(/officeDocument$/, 'numbering')));
const simpleBulletGlyphs = new Set(['•', '\uf0b7', '◦', '▪']);
const maxOutput = 1024 * 1024;
const maxNotes = 128;
const maxNoteText = 64 * 1024;
type NoteKind = 'footnote' | 'endnote';
type FlatListKind = true | { start: number; delimiter: '.' | ')' };

type Omitted = 'format' | 'objects' | 'table' | 'revision';
export type DocxMarkdownResult = { markdown: string; omitted: Omitted[]; addedTableHeaders: boolean };

export type WordGridInputCell = {
  text: string;
  columns: number;
  vertical: 'none' | 'restart' | 'continue';
};
type DocxExtractionOptions = {
  keepBodyWebLinks?: boolean;
  headerLocale?: 'ko' | 'en';
  strictContent?: boolean;
  joinTableCellParagraphs?: boolean;
  preserveTableCellLineBreaks?: boolean;
  preserveSingleRowTables?: boolean;
  preserveStrikethrough?: boolean;
  preserveSimpleBullets?: boolean;
  preserveSimpleDecimalLists?: boolean;
  renderRectangularTable?: (cells: readonly (readonly string[])[], hasHeader: boolean) => string;
  renderSpannedTable?: (cells: readonly (readonly WordGridInputCell[])[], hasHeader: boolean, declaredColumns?: number) => string | undefined;
};

function badDocument(): never {
  throw new Error('Invalid or unsupported Word document');
}

function parse(xml: string): Element {
  // Bound markup count before building a DOM; no external declarations are
  // accepted by readDocxParts. The parsed DOM is never mounted.
  let markup = 0;
  for (let i = xml.indexOf('<'); i !== -1; i = xml.indexOf('<', i + 1)) {
    if (++markup > 40000) badDocument();
  }
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.doctype || doc.getElementsByTagNameNS('http://www.mozilla.org/newlayout/xml/parsererror.xml', 'parsererror').length) badDocument();
  return doc.documentElement;
}

function cleanText(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/[\u0000-\u0020]+/g, ' ')
    .replace(/[\\`*_{}\[\]()#+!|~]/g, '\\$&');
}

// Use entities for punctuation that would otherwise create list markers,
// thematic breaks or setext headings across neighboring Word runs.
function literalLine(line: string) {
  const trimmed = line.trimStart();
  const leading = line.slice(0, line.length - trimmed.length);
  const ordered = /^([0-9]{1,9})\.(?= |$)/.exec(trimmed);
  if (ordered) return leading + ordered[1] + '&#46;' + trimmed.slice(ordered[0].length);
  if (trimmed.startsWith('-') && (trimmed.length === 1 || trimmed[1] === ' ' ||
    /^[ -]+$/.test(trimmed))) return leading + '&#45;' + trimmed.slice(1);
  if (/^=+$/.test(trimmed.trimEnd())) return leading + '&#61;' + trimmed.slice(1);
  return line;
}

export async function convertDocxFile(file: File, signal?: AbortSignal, options?: DocxExtractionOptions): Promise<DocxMarkdownResult> {
  if (!/\.docx$/i.test(file.name)) throw new Error('DOCX_TYPE');
  if (file.size > DOCX_MAX_BYTES) throw new Error('DOCX_SIZE');
  const buffer = await file.arrayBuffer();
  signal?.throwIfAborted();
  return docxToMarkdown(buffer, signal, options);
}

export async function docxToMarkdown(buffer: ArrayBuffer, signal?: AbortSignal, options: DocxExtractionOptions = {}): Promise<DocxMarkdownResult> {
  const keepLinks = options.keepBodyWebLinks === true && !options.strictContent &&
    !options.renderRectangularTable && !options.renderSpannedTable;
  const { contentTypesXml, relationshipsXml, documentXml, listParts, noteParts, linkRelationshipsXml } =
    await readDocxParts(buffer, signal, options.preserveSimpleBullets !== false,
      !options.strictContent && !options.renderRectangularTable && !options.renderSpannedTable, keepLinks);
  signal?.throwIfAborted();
  const types = parse(contentTypesXml);
  const rels = parse(relationshipsXml);
  const doc = parse(documentXml);
  if (types.namespaceURI !== typeNs || types.localName !== 'Types' ||
      rels.namespaceURI !== relNs || rels.localName !== 'Relationships' ||
      !doc.namespaceURI || !wordNs.has(doc.namespaceURI) || doc.localName !== 'document') badDocument();
  const overrides = [...types.children].filter(e => e.namespaceURI === typeNs && e.localName === 'Override' &&
    e.getAttribute('PartName')?.toLowerCase() === '/word/document.xml');
  if (overrides.length !== 1 || overrides[0].getAttribute('PartName') !== '/word/document.xml' ||
    overrides[0].getAttribute('ContentType') !== mainType) badDocument();
  const main = [...rels.children].filter(e => e.namespaceURI === relNs && e.localName === 'Relationship' &&
    officeTypes.has(e.getAttribute('Type') ?? ''));
  if (main.length !== 1 || !['', 'Internal'].includes(main[0].getAttribute('TargetMode') ?? '') ||
    !['/word/document.xml', 'word/document.xml'].includes(main[0].getAttribute('Target') ?? '')) badDocument();

  // Read only the fixed relationships part. A target is serialized, never opened.
  const linkTargets = new Map<string, string>();
  const officeRelationshipNs = [...officeTypes].map(type => type.replace(/\/officeDocument$/, ''));
  if (keepLinks && linkRelationshipsXml) {
    try {
      const root = parse(linkRelationshipsXml);
      if (root.namespaceURI === relNs && root.localName === 'Relationships') {
        const seen = new Set<string>();
        for (const rel of root.children) {
          if (rel.namespaceURI !== relNs || rel.localName !== 'Relationship') continue;
          const id = rel.getAttribute('Id') ?? '';
          if (!id) continue;
          if (seen.has(id)) { linkTargets.delete(id); continue; }
          seen.add(id);
          if (!officeRelationshipNs.some(ns => rel.getAttribute('Type') === ns + '/hyperlink') ||
              rel.getAttribute('TargetMode') !== 'External') continue;
          const target = rel.getAttribute('Target') ?? '';
          if (target.length > 2048 || !/^https:\/\/[^/]/i.test(target) || /[\s\p{C}\\]/u.test(target)) continue;
          try {
            const url = new URL(target);
            if (url.protocol !== 'https:' || !url.hostname || url.username || url.password || url.href.length > 2048) continue;
            const destination = url.href.replace(/[()<>"'\[\]|]/g, char => '%' + char.charCodeAt(0).toString(16).toUpperCase())
              .replace(/&/g, '&amp;');
            linkTargets.set(id, destination);
          } catch { /* Retain label for malformed targets. */ }
        }
      }
    } catch { /* The optional part must not block body text extraction. */ }
  }
  const ns = doc.namespaceURI;
  const tag = (e: Element | null, name: string) => !!e && e.namespaceURI === ns && e.localName === name;
  const child = (e: Element | undefined, name: string) => e && [...e.children].find(c => tag(c, name));
  const all = (e: Element, name: string) => [...e.children].filter(c => tag(c, name));
  const on = (e: Element | undefined) => !!e && !['false', '0', 'off'].includes(e.getAttributeNS(ns, 'val') ?? '');
  const val = (e?: Element) => e?.getAttributeNS(ns, 'val') ?? '';
  // A literal visible hyphen is distinct from a discretionary line-break hint.
  const wordHyphen = (e: Element) => e.children.length ? '' :
    tag(e, 'noBreakHyphen') ? '\u2011' : tag(e, 'softHyphen') ? '\u00ad' : '';
  const hasNumericId = (value: string) => /^(?:0|[1-9][0-9]{0,8})$/.test(value);

  // Strict extractors keep their existing fidelity checks. Only Markdown
  // consumers explicitly opt into these list markers on the strict path.
  const preserveDecimalLists = options.preserveSimpleDecimalLists ?? !options.strictContent;

  function flatListDefinitions() {
    const result = new Map<string, FlatListKind>();
    if (!listParts) return result;
    const declarations = [...types.children].filter(e => e.namespaceURI === typeNs && e.localName === 'Override' &&
      e.getAttribute('PartName')?.toLowerCase() === '/word/numbering.xml');
    if (declarations.length !== 1 || declarations[0].getAttribute('PartName') !== '/word/numbering.xml' ||
        declarations[0].getAttribute('ContentType') !== numberingType) return result;
    try {
      const docRels = parse(listParts.documentRelationshipsXml);
      if (docRels.namespaceURI !== relNs || docRels.localName !== 'Relationships') return result;
      const numberingRel = [...docRels.children].filter(e => e.namespaceURI === relNs && e.localName === 'Relationship' &&
        numberingRelations.has(e.getAttribute('Type') ?? ''));
      if (numberingRel.length !== 1 ||
          !['', 'Internal'].includes(numberingRel[0].getAttribute('TargetMode') ?? '') ||
          !['numbering.xml', '/word/numbering.xml'].includes(numberingRel[0].getAttribute('Target') ?? '')) return result;
      const defs = parse(listParts.numberingXml);
      if (!tag(defs, 'numbering')) return result;
      const abstracts = new Map<string, FlatListKind | undefined>();
      for (const def of all(defs, 'abstractNum')) {
        const id = def.getAttributeNS(ns, 'abstractNumId') ?? '';
        if (!hasNumericId(id)) continue;
        const levels = all(def, 'lvl').filter(level => level.getAttributeNS(ns, 'ilvl') === '0');
        const level = levels[0];
        const format = level && all(level, 'numFmt');
        const marker = level && all(level, 'lvlText');
        const supported = !abstracts.has(id) && levels.length === 1 &&
          !child(def, 'numStyleLink') && !child(def, 'styleLink') && !child(level, 'lvlPicBulletId') &&
          format.length === 1 && marker.length === 1;
        let kind: FlatListKind | undefined;
        if (supported && val(format[0]) === 'bullet' && simpleBulletGlyphs.has(val(marker[0]))) kind = true;
        const pattern = val(marker?.[0]);
        if (supported && preserveDecimalLists && !options.renderRectangularTable && !options.renderSpannedTable &&
            all(def, 'lvl').length === 1 && val(format[0]) === 'decimal' && (pattern === '%1.' || pattern === '%1)') &&
            !child(level, 'pStyle') && !child(level, 'lvlRestart') && !child(format[0], 'format')) {
          const starts = all(level, 'start');
          const start = val(starts[0]);
          if (starts.length === 1 && hasNumericId(start)) kind = { start: Number(start), delimiter: pattern === '%1)' ? ')' : '.' };
        }
        abstracts.set(id, kind);
      }
      const seen = new Set<string>();
      for (const num of all(defs, 'num')) {
        const id = num.getAttributeNS(ns, 'numId') ?? '';
        if (!hasNumericId(id) || id === '0') continue;
        if (seen.has(id)) { result.delete(id); continue; }
        seen.add(id);
        const bindings = all(num, 'abstractNumId');
        const kind = bindings.length === 1 ? abstracts.get(val(bindings[0])) : undefined;
        if (kind === undefined) continue;
        // A start override by itself does not change an unnumbered bullet.
        // An overridden level might supply a different glyph or list type.
        const overrides = all(num, 'lvlOverride');
        if (overrides.some(o => o.children.length !== 1 || !tag(o.children[0], 'startOverride') ||
            o.children[0].children.length !== 0 || !hasNumericId(val(o.children[0])) ||
            !/^[0-8]$/.test(o.getAttributeNS(ns, 'ilvl') ?? ''))) continue;
        if (kind !== true && overrides.length) {
          // An instance can restart a simple decimal list without replacing its format.
          if (overrides.length !== 1 || overrides[0].getAttributeNS(ns, 'ilvl') !== '0') continue;
          result.set(id, { ...kind, start: Number(val(overrides[0].children[0])) });
        } else result.set(id, kind);
      }
      return result;
    } catch {
      // An invalid optional part cannot hide readable main-document text.
      return result;
    }
  }

  const listDefinitions = flatListDefinitions();
  const bodies = all(doc, 'body');
  if (bodies.length !== 1) badDocument();
  const omit = new Set<Omitted>();
  const blocks: string[] = [];
  let added = 0;
  // Complex fields have an instruction phase and an optional cached result.
  // Count unresolved enclosing fields so a nested result cannot escape them.
  const fieldResults: boolean[] = [];
  let hiddenFieldCount = 0;
  let visible = false;
  let addedTableHeaders = false;

  const objects = new Set(['drawing', 'pict', 'object', 'altChunk', 'footnoteReference', 'endnoteReference', 'commentReference', 'txbxContent']);
  const revisions = new Set(['ins', 'del', 'moveFrom', 'moveTo', 'delText', 'pPrChange', 'rPrChange']);
  const nonContent = new Set(['bookmarkStart', 'bookmarkEnd', 'proofErr', 'lastRenderedPageBreak']);
  function mark(e: Element) {
    if (revisions.has(e.localName)) omit.add('revision');
    else if (objects.has(e.localName) || (options.strictContent && !nonContent.has(e.localName))) omit.add('objects');
    else omit.add('format');
  }
  const plainControlProps = new Set(['rPr', 'alias', 'lock', 'placeholder', 'showingPlcHdr', 'temporary', 'id', 'tag', 'text']);
  function plainControlContent(e: Element, kind: 'r' | 'p'): Element[] | undefined {
    // Word text fields keep their entered value in sdtContent. Leave the
    // stricter HWPX import unchanged, and never resolve bindings, placeholders,
    // date/picture/list controls, nested controls, or the glossary part.
    if (options.strictContent) return;
    const props = all(e, 'sdtPr');
    const contents = all(e, 'sdtContent');
    if (props.length !== 1 || contents.length !== 1 || all(e, 'sdtEndPr').length > 1 ||
        [...e.children].some(c => !tag(c, 'sdtPr') && !tag(c, 'sdtContent') && !tag(c, 'sdtEndPr'))) return;
    const propNames = new Set<string>();
    for (const prop of props[0].children) {
      if (prop.namespaceURI !== ns || !plainControlProps.has(prop.localName) || propNames.has(prop.localName)) return;
      propNames.add(prop.localName);
    }
    if (!propNames.has('text')) return;
    const placeholder = child(props[0], 'showingPlcHdr');
    if (placeholder && !['0', 'false', 'off'].includes(val(placeholder))) return;
    const items = [...contents[0].children];
    const textRun = (r: Element) => tag(r, 'r') && [...r.children].every(part =>
      tag(part, 'rPr') || tag(part, 't') || tag(part, 'tab') || tag(part, 'br') || tag(part, 'cr') || !!wordHyphen(part));
    return items.every(item => kind === 'r' ? textRun(item) :
      tag(item, 'p') && [...item.children].every(part => tag(part, 'pPr') || textRun(part))) ? items : undefined;
  }
  function readNotes(kind: NoteKind, xml: string | undefined) {
    const notes = new Map<string, Element>();
    if (!noteParts || !xml) return notes;
    const part = `${kind}s.xml`;
    const path = `/word/${part}`;
    const declarations = [...types.children].filter(e => e.namespaceURI === typeNs && e.localName === 'Override' &&
      e.getAttribute('PartName')?.toLowerCase() === path);
    if (declarations.length !== 1 || declarations[0].getAttribute('PartName') !== path ||
      declarations[0].getAttribute('ContentType') !== `application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}s+xml`) return notes;
    try {
      const docRels = parse(noteParts.documentRelationshipsXml);
      if (docRels.namespaceURI !== relNs || docRels.localName !== 'Relationships') return notes;
      const relTypes = new Set([...officeTypes].map(type => type.replace(/officeDocument$/, `${kind}s`)));
      const relationships = [...docRels.children].filter(e => e.namespaceURI === relNs && e.localName === 'Relationship' &&
        relTypes.has(e.getAttribute('Type') ?? ''));
      if (relationships.length !== 1 || !['', 'Internal'].includes(relationships[0].getAttribute('TargetMode') ?? '') ||
        ![part, path].includes(relationships[0].getAttribute('Target') ?? '')) return notes;
      const root = parse(xml);
      if (!tag(root, `${kind}s`)) return notes;
      const seen = new Set<string>();
      for (const note of all(root, kind)) {
        const id = note.getAttributeNS(ns, 'id') ?? '';
        if (!hasNumericId(id)) continue;
        if (seen.has(id)) { notes.delete(id); continue; }
        seen.add(id);
        if (['', 'normal'].includes(note.getAttributeNS(ns, 'type') ?? '')) notes.set(id, note);
      }
    } catch {
      // Malformed optional note data must not prevent conversion of the body.
      notes.clear();
    }
    return notes;
  }

  function simpleNote(note: Element, kind: NoteKind) {
    const lines: string[] = [];
    for (const p of note.children) {
      if (!tag(p, 'p')) return;
      const prop = child(p, 'pPr');
      if (prop && (child(prop, 'pPrChange') || child(prop, 'numPr') || child(prop, 'sectPr') ||
        on(child(child(prop, 'rPr'), 'vanish')) || on(child(child(prop, 'rPr'), 'webHidden')) ||
        !['', kind === 'footnote' ? 'FootnoteText' : 'EndnoteText'].includes(val(child(prop, 'pStyle'))))) return;
      let line = '';
      for (const r of p.children) {
        if (tag(r, 'pPr') || tag(r, 'proofErr') || tag(r, 'bookmarkStart') || tag(r, 'bookmarkEnd')) continue;
        if (!tag(r, 'r')) return;
        const pr = child(r, 'rPr');
        const style = val(child(pr, 'rStyle'));
        if (child(pr, 'rPrChange') || on(child(pr, 'vanish')) || on(child(pr, 'webHidden'))) return;
        if (style && (style !== (kind === 'footnote' ? 'FootnoteReference' : 'EndnoteReference') ||
          [...r.children].some(t => !tag(t, 'rPr') && !tag(t, `${kind}Ref`)))) return;
        for (const t of r.children) {
          if (tag(t, 'rPr') || tag(t, `${kind}Ref`)) continue;
          if (tag(t, 't') && !t.children.length) line += cleanText(t.textContent ?? '');
          else if (tag(t, 'br') || tag(t, 'cr')) line += '\n';
          else if (tag(t, 'tab')) line += ' ';
          else {
            const hyphen = wordHyphen(t);
            if (!hyphen) return;
            line += hyphen;
          }
          if (line.length > maxNoteText) return;
        }
      }
      for (const part of line.split('\n')) {
        if (part.trim()) lines.push(literalLine(part.trim()));
      }
    }
    const text = lines.join('  \n  ');
    return text.length && text.length <= maxNoteText ? text : undefined;
  }

  const noteDefinitions = {
    footnote: readNotes('footnote', noteParts?.footnotesXml),
    endnote: readNotes('endnote', noteParts?.endnotesXml),
  };
  const usedNotes = new Map<string, { marker: string; text: string }>();
  const unreadableNotes = new Set<string>();
  let usedNoteText = 0;
  function noteReference(token: Element, kind: NoteKind) {
    const id = token.getAttributeNS(ns, 'id') ?? '';
    if (!hasNumericId(id) || !['', '0', 'false', 'off'].includes(token.getAttributeNS(ns, 'customMarkFollows') ?? '')) return;
    const key = `${kind}:${id}`;
    const existing = usedNotes.get(key);
    if (existing) return existing.marker;
    const def = noteDefinitions[kind].get(id);
    if (!def || unreadableNotes.has(key) || usedNotes.size >= maxNotes || usedNoteText >= maxNoteText) return;
    const text = simpleNote(def, kind);
    if (!text || usedNoteText + text.length > maxNoteText) { unreadableNotes.add(key); return; }
    const marker = `〔${usedNotes.size + 1}〕`;
    usedNotes.set(key, { marker, text });
    usedNoteText += text.length;
    return marker;
  }
  function run(r: Element) {
    const prop = child(r, 'rPr');
    const hiddenRun = on(child(prop, 'vanish')) || on(child(prop, 'webHidden'));
    if (hiddenRun) omit.add('format');
    const bold = on(child(prop, 'b')), italic = on(child(prop, 'i'));
    const struck = on(child(prop, 'strike')) || on(child(prop, 'dstrike'));
    if (struck && options.preserveStrikethrough === false) omit.add('format');
    let text = '';
    for (const token of r.children) {
      if (tag(token, 'rPr')) continue;
      if (tag(token, 'fldChar')) {
        omit.add(options.strictContent ? 'objects' : 'format');
        const type = token.getAttributeNS(ns, 'fldCharType');
        if (type === 'begin') {
          fieldResults.push(false);
          hiddenFieldCount++;
        } else if (type === 'separate' && fieldResults.at(-1) === false) {
          fieldResults[fieldResults.length - 1] = true;
          hiddenFieldCount--;
        } else if (type === 'end' && fieldResults.pop() === false) {
          hiddenFieldCount--;
        }
        continue;
      }
      if (hiddenRun || hiddenFieldCount > 0) continue;
      if (tag(token, 'instrText')) {
        omit.add(options.strictContent ? 'objects' : 'format');
        continue;
      }
      if (tag(token, 't') && !token.children.length) text += cleanText(token.textContent ?? '');
      else if (tag(token, 'footnoteReference') || tag(token, 'endnoteReference')) {
        const marker = noteReference(token, tag(token, 'footnoteReference') ? 'footnote' : 'endnote');
        if (marker) text += marker;
        else mark(token);
      } else if (tag(token, 'tab')) text += ' ';
      else if (tag(token, 'br') || tag(token, 'cr')) text += '\n';
      else {
        const hyphen = wordHyphen(token);
        if (hyphen) text += hyphen;
        else mark(token);
      }
    }
    if (text.trim()) visible = true;
    const emphasis = bold && italic ? '***' : bold ? '**' : italic ? '*' : '';
    return { text, emphasis, strike: struck && options.preserveStrikethrough !== false };
  }
  const wrap = (value: string, delimiter: string) => delimiter
    ? value.replace(/^(\s*)(\S(?:.*\S)?)(\s*)$/, '$1' + delimiter + '$2' + delimiter + '$3')
    : value;
  function paragraph(p: Element, inlineBreak = '  \n', simpleBullet = false, bodyLinks = false) {
    const prop = child(p, 'pPr');
    const output: string[] = [];
    let strike = false;
    let emphasis = '';
    let inline: string[] = [];
    let pending: string[] = [];
    const flushInline = () => {
      if (inline.length) pending.push(wrap(inline.join(''), emphasis));
      inline = [];
    };
    const flush = () => {
      flushInline();
      if (pending.length) output.push(wrap(pending.join(''), strike ? '~~' : ''));
      pending = [];
    };
    const append = (r: Element) => {
      const part = run(r);
      if (!part || !part.text) return;
      if (part.strike !== strike) { flush(); strike = part.strike; }
      if (part.emphasis !== emphasis) { flushInline(); emphasis = part.emphasis; }
      const lines = part.text.split('\n');
      for (const [i, line] of lines.entries()) {
        if (i > 0) { flush(); output.push(inlineBreak); }
        if (line) inline.push(line);
      }
    };
    for (const token of p.children) {
      if (tag(token, 'pPr') || tag(token, 'bookmarkStart') || tag(token, 'bookmarkEnd') ||
        tag(token, 'proofErr')) continue;
      if (tag(token, 'r')) append(token);
      else if (tag(token, 'sdt')) {
        mark(token); // Preserve entered text, not the editable Word control.
        for (const r of plainControlContent(token, 'r') ?? []) append(r);
      } else if (tag(token, 'hyperlink')) {
        const ids = officeRelationshipNs.map(namespace => token.getAttributeNS(namespace, 'id')).filter(Boolean);
        const dest = bodyLinks && fieldResults.length === 0 && ids.length === 1 && !token.getAttributeNS(ns, 'anchor')
          ? linkTargets.get(ids[0]!) : undefined;
        const runs = all(token, 'r');
        // Only simple visible text labels. Complex/hidden runs continue through the old reader.
        const label = dest && runs.length === token.children.length && runs.every(r => [...r.children].every(item =>
          tag(item, 't') && !item.children.length || tag(item, 'rPr') &&
          [...item.children].every(prop => tag(prop, 'rStyle'))))
          ? cleanText(runs.map(r => all(r, 't').map(text => text.textContent).join('')).join('')) : '';
        if (label.trim()) {
          flush();
          const inner = label.trim();
          output.push(label.slice(0, label.length - label.trimStart().length) + `[${inner}](${dest})` +
            label.slice(label.trimEnd().length));
          visible = true;
        } else {
          omit.add('format');
          for (const r of runs) append(r);
        }
      } else if (tag(token, 'fldSimple')) {
        // A simple field wraps its visible cached runs. Do not read its
        // instruction attribute or resolve any relationship.
        omit.add(options.strictContent ? 'objects' : 'format');
        for (const cached of token.children) {
          if (tag(cached, 'r')) append(cached);
          else if (tag(cached, 'hyperlink')) {
            for (const r of all(cached, 'r')) append(r);
          } else mark(cached);
        }
      } else mark(token);
    }
    flush();
    const text = output.join('');
    const value = text.trim().split('\n').map(literalLine).join('\n');
    if (!value) return '';
    const style = child(prop, 'pStyle')?.getAttributeNS(ns, 'val') ?? '';
    const named = /^Heading([1-6])$/i.exec(style)?.[1];
    const explicit = child(prop, 'outlineLvl')?.getAttributeNS(ns, 'val') ?? '';
    const depth = named ? Number(named) : /^[0-5]$/.test(explicit) ? Number(explicit) + 1 : 0;
    if (child(prop, 'numPr') && !simpleBullet) omit.add('format');
    return depth && inlineBreak !== ' ' && inlineBreak !== '\n' ? '#'.repeat(depth) + ' ' + value : value;
  }
  // Only the HWPX target uses this shape. In normal Markdown, merged
  // geometry still falls back to text rather than inventing GFM cells.
  function tryRenderSpannedTable(t: Element, rows: Element[], values: string[][], hasHeader: boolean) {
    if (!options.renderSpannedTable || rows.length > 256 ||
      rows.slice(1).some(r => on(child(child(r, 'trPr'), 'tblHeader'))) ||
      [...t.children].some(e => !tag(e, 'tblPr') && !tag(e, 'tblGrid') && !tag(e, 'tr'))) return;
    const grids = all(t, 'tblGrid');
    if (grids.length > 1 || (grids[0] && [...grids[0].children].some(e => !tag(e, 'gridCol')))) return;
    const gridWidth = grids[0]?.children.length;
    if (gridWidth === 0 || (gridWidth !== undefined && gridWidth > 40)) return;
    const inputs: WordGridInputCell[][] = [];

    for (const [i, row] of rows.entries()) {
      const props = child(row, 'trPr');
      if (all(row, 'trPr').length > 1 || child(props, 'gridBefore') || child(props, 'gridAfter') ||
        [...row.children].some(e => !tag(e, 'tc') && !tag(e, 'trPr'))) return;
      const current: WordGridInputCell[] = [];
      const cells = all(row, 'tc');
      if (!cells.length || cells.length > 40) return;
      for (const [j, cell] of cells.entries()) {
        const props = child(cell, 'tcPr');
        const ps = all(cell, 'p');
        if (all(cell, 'tcPr').length > 1 || ps.length !== 1 || child(props, 'hMerge') ||
          [...cell.children].some(e => !tag(e, 'tcPr') && !tag(e, 'p'))) return;
        const widths = props ? all(props, 'gridSpan') : [];
        const sizes = props ? all(props, 'vMerge') : [];
        if (widths.length > 1 || sizes.length > 1) return;
        const span = widths[0]?.getAttributeNS(ns, 'val');
        if (widths.length && !/^(?:[1-9]|[1-3][0-9]|40)$/.test(span ?? '')) return;
        const columns = span ? Number(span) : 1;
        const merge = sizes[0];
        const vertical = merge ? (merge.getAttributeNS(ns, 'val') ?? 'continue') : 'none';
        if ((vertical !== 'restart' && vertical !== 'continue' && vertical !== 'none') || (merge && vertical === 'none')) return;
        if (vertical === 'continue' && [...ps[0].children].some(e => {
          if (tag(e, 'pPr')) return !!child(e, 'pPrChange');
          if (!tag(e, 'r')) return true;
          return [...e.children].some(part => tag(part, 'rPr') ? !!child(part, 'rPrChange')
            : !tag(part, 't') || !!part.textContent?.trim());
        })) return;
        current.push({ text: values[i][j], columns, vertical });
      }
      inputs.push(current);
    }
    return options.renderSpannedTable(inputs, hasHeader, gridWidth);
  }

  function canReadNestedCell(cell: Element) {
    const props = all(cell, 'tcPr');
    if (props.length > 1) return false;
    return !props[0] || ['vMerge', 'hMerge'].every(name => {
      const merges = all(props[0], name);
      return !merges.length || (merges.length === 1 && val(merges[0]) === 'restart');
    });
  }

  function nestedTableText(table: Element) {
    // The Word XML is already bounded. Walk only direct table/row/cell
    // relationships, without recursive calls or descendant text scraping.
    // Nested geometry is not representable in a Markdown table.
    const frames = [{ parent: table, index: 0 }];
    const texts: string[] = [];
    while (frames.length) {
      const frame = frames[frames.length - 1];
      const e = frame.parent.children[frame.index++];
      if (!e) { frames.pop(); continue; }
      if (tag(frame.parent, 'tbl')) {
        if (tag(e, 'tr')) frames.push({ parent: e, index: 0 });
        else if (!tag(e, 'tblPr') && !tag(e, 'tblGrid')) mark(e);
      } else if (tag(frame.parent, 'tr')) {
        if (tag(e, 'tc')) {
          if (canReadNestedCell(e)) frames.push({ parent: e, index: 0 });
        } else if (!tag(e, 'trPr')) mark(e);
      } else if (tag(e, 'p')) {
        const text = paragraph(e, ' ');
        if (text) texts.push(text);
      } else if (tag(e, 'tbl')) frames.push({ parent: e, index: 0 });
      else if (!tag(e, 'tcPr')) mark(e);
    }
    return texts.join(' ');
  }

  function table(t: Element) {
    const rows = all(t, 'tr');
    const hasHeader = on(child(child(rows[0], 'trPr'), 'tblHeader'));
    // Multiple Word header rows cannot be represented by a single GFM header.
    // Strict Markdown batches can preserve the grid without relaxing extraction of other content.
    const minimumRows = options.renderRectangularTable || (options.preserveSingleRowTables ?? !options.strictContent) ? 1 : 2;
    let rectangular = rows.length >= minimumRows && rows.slice(1).every(row => !on(child(child(row, 'trPr'), 'tblHeader')));
    if (options.strictContent && child(child(t, 'tblPr'), 'tblPrChange')) omit.add('revision');
    let width = 0;
    let joinedParagraphs = false;
    const canJoinParagraphs = (!options.strictContent || options.joinTableCellParagraphs) &&
      !options.renderRectangularTable && !options.renderSpannedTable;
    const preserveBreaks = options.preserveTableCellLineBreaks && canJoinParagraphs;
    const values: string[][] = [];
    for (const [i, row] of rows.entries()) {
      const cells = all(row, 'tc');
      const props = child(row, 'trPr');
      if (options.strictContent && child(props, 'trPrChange')) omit.add('revision');
      if (!i) width = cells.length;
      if (!width || width > 40 || width !== cells.length || child(props, 'gridBefore') || child(props, 'gridAfter') ||
        [...row.children].some(c => !tag(c, 'tc') && !tag(c, 'trPr'))) rectangular = false;
      values.push(cells.map(cell => {
        const p = child(cell, 'tcPr'), paragraphs = all(cell, 'p');
        if (options.strictContent && (child(p, 'tcPrChange') || child(p, 'cellMerge') ||
          child(p, 'cellIns') || child(p, 'cellDel'))) omit.add('revision');
        if (canJoinParagraphs && paragraphs.length > 1) joinedParagraphs = true;
        if (child(p, 'gridSpan') || child(p, 'vMerge') || child(p, 'hMerge') ||
          !paragraphs.length || (!canJoinParagraphs && paragraphs.length !== 1) ||
          [...cell.children].some(e => !tag(e, 'p') && !tag(e, 'tcPr'))) rectangular = false;
        const blocks = [...cell.children].map(e => {
          if (tag(e, 'p')) return paragraph(e, preserveBreaks ? '\n' : ' ');
          if (tag(e, 'tbl') && !options.strictContent && canReadNestedCell(cell)) {
            return nestedTableText(e);
          }
          if (!tag(e, 'tcPr')) mark(e);
          return '';
        });
        // Physical LF comes only from Word breaks or paragraph boundaries.
        return preserveBreaks ? blocks.join('\n').trim() : blocks.filter(Boolean).join(' ');
      }));
    }
    if ([...t.children].some(e => !tag(e, 'tblPr') && !tag(e, 'tblGrid') && !tag(e, 'tr'))) rectangular = false;
    const hasContent = options.renderRectangularTable || !hasHeader
      ? values.some(row => row.some(Boolean)) : values[0]?.some(Boolean);
    if (!rectangular || !hasContent) {
      if (hasContent) {
        const spanned = tryRenderSpannedTable(t, rows, values, hasHeader);
        if (spanned) return spanned;
      }
      omit.add('table');
      return values.flat().filter(Boolean).map(value => preserveBreaks ? value.replace(/\n+/g, ' ') : value).join('\n\n');
    }
    if (options.renderRectangularTable) return options.renderRectangularTable(values, hasHeader);
    // Warn only when multiple paragraphs were flattened instead of kept as breaks.
    if (joinedParagraphs && !preserveBreaks) omit.add('format');
    const line = (items: string[]) => '| ' + items.map(item => preserveBreaks ? item.replace(/\n/g, '<br>') : item).join(' | ') + ' |';
    const header = hasHeader ? values[0] : Array.from({ length: width }, (_, i) => `${options.headerLocale === 'en' ? 'Column' : '열'} ${i + 1}`);
    if (!hasHeader) addedTableHeaders = true;
    return [line(header), line(header.map(() => '---')), ...values.slice(hasHeader ? 1 : 0).map(line)].join('\n');
  }
  function add(line: string) {
    if (!line) return;
    added += line.length + 2;
    if (added > maxOutput) throw new Error('DOCX_SIZE');
    blocks.push(line);
  }
  function flatListId(p: Element) {
    const prop = child(p, 'pPr');
    const numbering = child(prop, 'numPr');
    if (!numbering || !prop || all(prop, 'numPr').length !== 1 || numbering.children.length !== 2 ||
        child(prop, 'outlineLvl') || /^Heading[1-6]$/i.test(val(child(prop, 'pStyle')))) return '';
    const id = val(child(numbering, 'numId'));
    return val(child(numbering, 'ilvl')) === '0' && listDefinitions.has(id) ? id : '';
  }
  const children = [...bodies[0].children];
  // A numbering ID can continue across paragraphs and nested structures.
  // Only preserve numbers when this one visible body group accounts for all
  // occurrences, so a separate list never looks as if it restarted.
  const orderedUses = new Map<string, number>();
  if ([...listDefinitions.values()].some(kind => kind !== true)) {
    const frames = [{ parent: bodies[0], index: 0 }];
    while (frames.length) {
      const frame = frames[frames.length - 1];
      const e = frame.parent.children[frame.index++];
      if (!e) { frames.pop(); continue; }
      if (tag(e, 'numId')) {
        const id = val(e);
        if (typeof listDefinitions.get(id) === 'object') orderedUses.set(id, (orderedUses.get(id) ?? 0) + 1);
      }
      if (e.children.length) frames.push({ parent: e, index: 0 });
    }
  }
  function hasDirectNumbering(p: Element) {
    return tag(p, 'p') && !!child(child(p, 'pPr'), 'numPr');
  }
  for (let i = 0; i < children.length;) {
    const e = children[i++];
    if (hasDirectNumbering(e) && listDefinitions.size) {
      const run = [e];
      while (i < children.length && hasDirectNumbering(children[i])) run.push(children[i++]);
      const id = flatListId(e);
      const kind = listDefinitions.get(id);
      const safeOrdered = !!kind && kind !== true && orderedUses.get(id) === run.length &&
        kind.start + run.length - 1 <= 999_999_999 &&
        run.every(p => {
          const props = child(p, 'pPr');
          return !child(props, 'pPrChange') && !child(props, 'pStyle') &&
            !child(child(props, 'rPr'), 'vanish');
        });
      if (id && kind && (kind === true || safeOrdered) && run.every(p => flatListId(p) === id)) {
        const items = run.map(p => paragraph(p, '  \n', true));
        if (items.every(Boolean)) {
          add(items.map((text, index) => {
            const marker = kind === true ? '- ' : `${kind.start + index}${kind.delimiter} `;
            return marker + text.replace(/\n/g, '\n' + ' '.repeat(marker.length));
          }).join('\n'));
          continue;
        }
      }
      // Keep mixed, nested, and ambiguous groups as readable text.
      for (const p of run) add(paragraph(p));
    } else if (tag(e, 'p')) add(paragraph(e, undefined, false, keepLinks));
    else if (tag(e, 'tbl')) add(table(e));
    else if (tag(e, 'sdt')) {
      mark(e);
      for (const p of plainControlContent(e, 'p') ?? []) add(paragraph(p));
    } else if (!tag(e, 'sectPr')) mark(e);
  }
  if (!visible || !blocks.length) {
    // Keep the existing error code for batch and HWPX callers. The single-file
    // UI can offer revision recovery even when there is no Markdown result.
    throw Object.assign(new Error('DOCX_EMPTY'), { hasOmittedRevisions: omit.has('revision') });
  }
  if (usedNotes.size) {
    const title = options.headerLocale === 'en' ? 'Footnotes and endnotes' : '각주와 미주';
    const section = `## ${title}\n\n` + [...usedNotes.values()].map(({ marker, text }) => `- ${marker} ${text}`).join('\n');
    // Optional notes have a separate bounded output budget.
    blocks.push(section);
  }
  return { markdown: blocks.join('\n\n') + '\n', omitted: [...omit], addedTableHeaders };
}
