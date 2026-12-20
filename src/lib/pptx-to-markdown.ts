import { DOCX_MAX_BYTES, openBoundedOfficeArchive } from './docx-package';
import { checkedPptxRange, checkedPptxSlideList, PPTX_MAX_SLIDES, PPTX_MAX_SOURCE_SLIDES, type PptxSlideSelection } from './pptx-slide-range';

export const PPTX_MAX_BYTES = DOCX_MAX_BYTES;
const maxSlideXml = 256 * 1024;
const maxMarkdown = 1024 * 1024;
const maxTableRows = 100;
const maxTableColumns = 20;
const maxTableCells = 1000;
const contents = '[Content_Types].xml';
const rootRels = '_rels/.rels';
const presentation = 'ppt/presentation.xml';
const presentationRels = 'ppt/_rels/presentation.xml.rels';
const slidePath = /^ppt\/slides\/slide[1-9]\d{0,5}\.xml$/;
const speakerNotesPart = /^ppt\/(?:slides\/_rels\/slide[1-9]\d{0,5}\.xml\.rels|notesSlides\/(?:_rels\/notesSlide[1-9]\d{0,5}\.xml\.rels|notesSlide[1-9]\d{0,5}\.xml))$/;
const mime = 'application/vnd.openxmlformats-officedocument.presentationml.';
const packageRels = 'http://schemas.openxmlformats.org/package/2006/relationships';
const typesNs = 'http://schemas.openxmlformats.org/package/2006/content-types';
const conventions = [
  { p: 'http://schemas.openxmlformats.org/presentationml/2006/main', a: 'http://schemas.openxmlformats.org/drawingml/2006/main', r: 'http://schemas.openxmlformats.org/officeDocument/2006/relationships' },
  { p: 'http://purl.oclc.org/ooxml/presentationml/main', a: 'http://purl.oclc.org/ooxml/drawingml/main', r: 'http://purl.oclc.org/ooxml/officeDocument/relationships' },
];

function fail(code = 'PPTX_INVALID'): never { throw new Error(code); }

function parse(xml: string) {
  let marks = 0;
  for (let i = xml.indexOf('<'); i !== -1; i = xml.indexOf('<', i + 1)) if (++marks > 20_000) fail('PPTX_LIMIT');
  const parsed = new DOMParser().parseFromString(xml, 'application/xml');
  if (parsed.doctype || parsed.getElementsByTagNameNS('*', 'parsererror').length) fail();
  return parsed.documentElement;
}
const is = (e: Element, ns: string, name: string) => e.localName === name && e.namespaceURI === ns;
const children = (e: Element, ns: string, name: string) => [...e.children].filter(el => is(el, ns, name));
function one(e: Element, ns: string, name: string, required = true) {
  const set = children(e, ns, name);
  if (set.length > 1 || required && set.length === 0) fail();
  return set[0];
}
const attr = (e: Element, name: string) => e.getAttribute(name) ?? '';
const internal = (e: Element) => ['', 'Internal'].includes(attr(e, 'TargetMode'));

function explicitBoolean(e: Element, key: string, defaultValue: boolean) {
  if (!e.hasAttribute(key)) return defaultValue;
  const value = attr(e, key).trim();
  if (value === '1' || value === 'true') return true;
  if (value === '0' || value === 'false') return false;
  return fail();
}

function literal(line: string) {
  return line.trim()
    .replace(/[&<>\x60*_\[\]~\\!|#=:$@]/g, c => '&#' + c.charCodeAt(0) + ';')
    .replace(/www\./gi, s => s.slice(0, -1) + '&#46;')
    .replace(/^([-+])(?=[-+\s]|$)/, c => '&#' + c.charCodeAt(0) + ';')
    .replace(/^(\d{1,9})([.)])(?=\s|$)/, (_, n: string, c: string) => n + '&#' + c.charCodeAt(0) + ';');
}

type Convention = (typeof conventions)[number];

function paragraphText(paragraph: Element, ns: Convention) {
  let out = '';
  for (const node of paragraph.children) {
    if (is(node, ns.a, 'br')) { out += '\n'; continue; }
    if (!is(node, ns.a, 'r') && !is(node, ns.a, 'fld')) continue;
    const entry = one(node, ns.a, 't', false);
    if (entry?.children.length) fail();
    out += entry?.textContent ?? '';
  }
  return out.replace(/[\u2028\u2029]/g, '\n').split(/\r\n?|\n/).map(literal).filter(Boolean).join('\n');
}

// A soft Markdown newline collapses inside a rendered paragraph. Source text
// has already been escaped, so only the exporter can emit this hard-break marker.
const hardBreaks = (text: string, indent = '') => text.replace(/\n/g, '\\\n' + indent);

function paragraphs(body: Element, ns: Convention) {
  return children(body, ns.a, 'p').map(p => paragraphText(p, ns)).filter(Boolean);
}

const bulletKinds = ['buChar', 'buNone', 'buAutoNum', 'buBlip'];

// A complete, explicitly numbered decimal text box has a known sequence.
// Leave placeholder/inherited, mixed levels, competing markers and restarts to
// the existing text fallback instead of guessing numbers or reading masters.
function flatNumberedShape(body: Element, ns: Convention, previous: string | undefined) {
  const styles = children(body, ns.a, 'lstStyle');
  if (styles.length > 1 || styles[0]?.children.length) return;
  const items = children(body, ns.a, 'p');
  if (!items.length) return;
  let start = 1;
  let sourceSeparator: '.' | ')' | undefined;
  const texts: string[] = [];
  for (const [index, paragraph] of items.entries()) {
    const props = children(paragraph, ns.a, 'pPr');
    if (props.length !== 1 || (props[0].hasAttribute('lvl') && attr(props[0], 'lvl') !== '0')) return;
    const markers = [...props[0].children].filter(e => e.namespaceURI === ns.a && bulletKinds.includes(e.localName));
    if (markers.length !== 1 || !is(markers[0], ns.a, 'buAutoNum')) return;
    const type = attr(markers[0], 'type');
    const separator = type === 'arabicPeriod' ? '.' : type === 'arabicParenR' ? ')' : undefined;
    if (!separator || (sourceSeparator && sourceSeparator !== separator)) return;
    sourceSeparator = separator;
    if (markers[0].hasAttribute('startAt')) {
      const explicit = attr(markers[0], 'startAt');
      if (index || !/^[1-9]\d{0,4}$/.test(explicit) || Number(explicit) > 32767) return;
      start = Number(explicit);
    }
    const text = paragraphText(paragraph, ns);
    if (!text) return;
    texts.push(text);
  }
  // Blank lines alone can join two adjacent Markdown lists. Alternate the
  // valid marker delimiter between independent boxes so each starts correctly.
  if (!sourceSeparator) return;
  const previousSeparator = /^\d{1,9}([.)]) /.exec(previous ?? '')?.[1];
  const separator = previousSeparator === sourceSeparator
    ? (sourceSeparator === '.' ? ')' : '.')
    : sourceSeparator;
  return texts.map((text, index) => {
    const marker = String(start + index) + separator + ' ';
    return marker + hardBreaks(text, ' '.repeat(marker.length));
  }).join('\n');
}

/** Preserve character bullets evidenced by the paragraph or its shape list style. */
function shapeBlocks(body: Element, ns: Convention, title: boolean) {
  if (title) return paragraphs(body, ns);
  const styles = children(body, ns.a, 'lstStyle');
  const style = styles.length === 1 ? styles[0] : undefined;
  const blocks: string[] = [];
  let list: string[] = [];
  const activeLevels: number[] = [];
  const flush = () => {
    if (list.length) blocks.push(list.join('\n'));
    list = [];
    activeLevels.length = 0;
  };
  for (const paragraph of children(body, ns.a, 'p')) {
    const text = paragraphText(paragraph, ns);
    const props = children(paragraph, ns.a, 'pPr');
    const level = props[0] && props[0].hasAttribute('lvl') ? attr(props[0], 'lvl') : '0';
    const levelStyle = style && /^[0-8]$/.test(level)
      ? children(style, ns.a, 'lvl' + (Number(level) + 1) + 'pPr') : [];
    const direct = props[0] && [...props[0].children].filter(node => node.namespaceURI === ns.a && bulletKinds.includes(node.localName));
    const inherited = levelStyle[0] && [...levelStyle[0].children].filter(node => node.namespaceURI === ns.a && bulletKinds.includes(node.localName));
    const marker = direct?.length ? direct : inherited;
    const bullet = props.length <= 1 && levelStyle.length <= 1 && /^[0-8]$/.test(level)
      && marker?.length === 1 && is(marker[0], ns.a, 'buChar') && Boolean(attr(marker[0], 'char'));
    if (!text || !bullet) {
      flush();
      if (text) blocks.push(hardBreaks(text));
      continue;
    }
    // Avoid an indented code block for a list beginning at a nonzero source level.
    // Only attach to a parent that actually survived extraction.
    const sourceLevel = Number(level);
    while (activeLevels.length && activeLevels[activeLevels.length - 1] >= sourceLevel) activeLevels.pop();
    const prefix = '  '.repeat(activeLevels.length);
    list.push(prefix + '- ' + hardBreaks(text, prefix + '  '));
    activeLevels.push(sourceLevel);
  }
  flush();
  return blocks;
}

function tableSpan(cell: Element, key: 'rowSpan' | 'gridSpan') {
  if (!cell.hasAttribute(key)) return 1;
  const value = attr(cell, key).trim();
  return /^[1-9]\d{0,2}$/.test(value) ? Number(value) : 0;
}

function tableMergeFlag(cell: Element, key: 'hMerge' | 'vMerge') {
  if (!cell.hasAttribute(key)) return false;
  const value = attr(cell, key).trim();
  if (value === '1' || value === 'true') return true;
  if (value === '0' || value === 'false') return false;
}

/** Use a bounded, explicit DrawingML grid. Never read text in covered cells. */
function readTable(table: Element, ns: Convention, signal: AbortSignal | undefined, locale: 'ko' | 'en') {
  const grids = children(table, ns.a, 'tblGrid');
  const props = children(table, ns.a, 'tblPr');
  if (grids.length !== 1 || props.length > 1) return;
  const width = children(grids[0], ns.a, 'gridCol').length;
  const rows = children(table, ns.a, 'tr');
  if (!width || width > maxTableColumns || !rows.length || rows.length > maxTableRows || rows.length * width > maxTableCells) return;

  const values: string[][] = [];
  const owners = Array<{ y: number; x: number; down: number; across: number } | undefined>(rows.length * width);
  let flattened = false;
  for (const [y, row] of rows.entries()) {
    signal?.throwIfAborted();
    const cells = children(row, ns.a, 'tc');
    if (cells.length !== width) return;
    const valuesInRow: string[] = [];
    for (const [x, cell] of cells.entries()) {
      const down = tableSpan(cell, 'rowSpan'), across = tableSpan(cell, 'gridSpan');
      const horizontal = tableMergeFlag(cell, 'hMerge'), vertical = tableMergeFlag(cell, 'vMerge');
      if (!down || !across || horizontal === undefined || vertical === undefined) return;
      const owner = owners[y * width + x];
      if (owner) {
        if (horizontal !== (x > owner.x) || vertical !== (y > owner.y) ||
            (down !== 1 && (vertical || down !== owner.down)) ||
            (across !== 1 && (horizontal || across !== owner.across))) return;
        valuesInRow.push('');
        continue;
      }
      if (horizontal || vertical || y + down > rows.length || x + across > width) return;
      if (down > 1 || across > 1) {
        flattened = true;
        const origin = { y, x, down, across };
        for (let row = y; row < y + down; row++) {
          for (let col = x; col < x + across; col++) {
            if (row === y && col === x) continue;
            const index = row * width + col;
            if (owners[index]) return;
            owners[index] = origin;
          }
        }
      }
      const body = children(cell, ns.a, 'txBody');
      if (body.length !== 1) return;
      // PPTX text is escaped before we insert the one trusted GFM cell break.
      // A physical newline here would end the Markdown table row.
      valuesInRow.push(paragraphs(body[0], ns).join('\n').replace(/\n/g, '<br>'));
    }
    values.push(valuesInRow);
  }
  if (!values.some(row => row.some(Boolean))) return;
  const firstRow = props[0] ? attr(props[0], 'firstRow').trim() : '';
  const useFirstRow = !flattened && ['1', 'true'].includes(firstRow) && values.length > 1 && values[0].some(Boolean);
  const header = useFirstRow ? values[0] : Array.from({ length: width }, (_, i) => (locale === 'en' ? 'Column ' : '열 ') + (i + 1));
  const line = (row: string[]) => '| ' + row.join(' | ') + ' |';
  const grid = [line(header), line(Array.from({ length: width }, () => '---')), ...values.slice(Number(useFirstRow)).map(line)].join('\n');
  const note = locale === 'en'
    ? 'Merged table: text stays in the top-left cell of each merged area; covered cells are blank.'
    : '병합 표: 병합 영역의 왼쪽 위 셀에 글자를 두고, 병합에 포함된 나머지 칸은 비워 두었습니다.';
  return { markdown: flattened ? note + '\n\n' + grid : grid, flattened };
}

function readSlide(tree: Element, ns: Convention, signal: AbortSignal | undefined, locale: 'ko' | 'en') {
  let title = '';
  let tables = 0, flattenedTables = 0, skippedTables = 0, omittedVisuals = 0;
  const blocks: string[] = [];
  const childrenType = ['sp', 'grpSp', 'graphicFrame'] as const;
  const names = { sp: 'nvSpPr', grpSp: 'nvGrpSpPr', graphicFrame: 'nvGraphicFramePr' } as const;
  function walk(group: Element, depth: number) {
    if (depth > 16) fail('PPTX_LIMIT');
    for (const el of group.children) {
      signal?.throwIfAborted();
      const kind = childrenType.find(k => is(el, ns.p, k));
      if (!kind) {
        if (is(el, ns.p, 'pic')) {
          const properties = children(el, ns.p, 'nvPicPr')[0];
          const identity = properties && children(properties, ns.p, 'cNvPr')[0];
          if (!identity || !['1', 'true'].includes(attr(identity, 'hidden').trim())) omittedVisuals++;
        }
        if (is(el, ns.p, 'contentPart') ||
          is(el, 'http://schemas.openxmlformats.org/markup-compatibility/2006', 'AlternateContent')) omittedVisuals++;
        continue;
      }
      const properties = one(el, ns.p, names[kind])!;
      if (explicitBoolean(one(properties, ns.p, 'cNvPr')!, 'hidden', false)) continue;
      if (kind === 'grpSp') { walk(el, depth + 1); continue; }
      if (kind === 'graphicFrame') {
        const graphics = children(el, ns.a, 'graphic');
        const data = graphics.length === 1 ? children(graphics[0], ns.a, 'graphicData') : [];
        const candidates = data.length === 1 ? children(data[0], ns.a, 'tbl') : [];
        if (candidates.length === 1 && attr(data[0], 'uri') === ns.a.replace(/\/main$/, '/table')) {
          const output = readTable(candidates[0], ns, signal, locale);
          if (output) { blocks.push(output.markdown); tables++; if (output.flattened) flattenedTables++; }
          else skippedTables++;
        } else if (el.getElementsByTagNameNS(ns.a, 'tbl').length) skippedTables++;
        else omittedVisuals++;
        continue;
      }
      if (el.getElementsByTagNameNS(ns.a, 'blipFill').length) omittedVisuals++;
      const body = one(el, ns.p, 'txBody', false);
      if (!body) continue;
      const owner = one(properties, ns.p, 'nvPr', false);
      const placeholder = owner && one(owner, ns.p, 'ph', false);
      const slideTitle = placeholder && ['title', 'ctrTitle'].includes(attr(placeholder, 'type'));
      const numbered = !placeholder && flatNumberedShape(body, ns, blocks.at(-1));
      if (numbered) { blocks.push(numbered); continue; }
      const text = shapeBlocks(body, ns, Boolean(slideTitle));
      if (!text.length) continue;
      if (!title && slideTitle) title = text.join(' ').replace(/\n/g, ' ');
      else blocks.push(...(slideTitle ? text.map(block => hardBreaks(block)) : text));
    }
  }
  walk(tree, 0);
  return { title, blocks, tables, flattenedTables, skippedTables, omittedVisuals };
}

type ReadNotesPart = (path: string, limit?: number) => Promise<Element>;

async function readSpeakerNotes(path: string, ns: Convention, read: ReadNotesPart, has: (p: string) => boolean, overrides: Map<string, string>) {
  const slideName = path.slice('ppt/slides/'.length);
  const relPath = 'ppt/slides/_rels/' + slideName + '.rels';
  if (!has(relPath)) return [];
  const rels = await read(relPath, 32 * 1024);
  if (!is(rels, packageRels, 'Relationships')) fail();
  const links = children(rels, packageRels, 'Relationship').filter(el => attr(el, 'Type') === ns.r + '/notesSlide');
  if (!links.length) return [];
  if (links.length !== 1 || !internal(links[0])) fail();
  const target = /^(?:\.\.\/|\/ppt\/)notesSlides\/(notesSlide[1-9]\d{0,5}\.xml)$/.exec(attr(links[0], 'Target'));
  if (!target) fail();
  const notesName = target[1];
  const notesPath = 'ppt/notesSlides/' + notesName;
  if (overrides.get('/' + notesPath.toLowerCase()) !== mime + 'notesSlide+xml') fail();
  // Only trust notes explicitly linked back to this slide. Do not infer by filename number.
  const back = await read('ppt/notesSlides/_rels/' + notesName + '.rels', 32 * 1024);
  if (!is(back, packageRels, 'Relationships')) fail();
  const owners = children(back, packageRels, 'Relationship').filter(el => attr(el, 'Type') === ns.r + '/slide');
  if (owners.length !== 1 || !internal(owners[0])
    || !['../slides/' + slideName, '/' + path].includes(attr(owners[0], 'Target'))) fail();

  const note = await read(notesPath, 64 * 1024);
  if (!is(note, ns.p, 'notes')) fail();
  const shapes = one(one(note, ns.p, 'cSld')!, ns.p, 'spTree')!;
  const bodies = children(shapes, ns.p, 'sp').flatMap(shape => {
    const props = one(shape, ns.p, 'nvSpPr')!;
    if (explicitBoolean(one(props, ns.p, 'cNvPr')!, 'hidden', false)) return [];
    const holder = one(props, ns.p, 'nvPr', false);
    const ph = holder && one(holder, ns.p, 'ph', false);
    if (!ph || attr(ph, 'type') !== 'body') return [];
    const body = one(shape, ns.p, 'txBody', false);
    return body ? [body] : [];
  });
  if (bodies.length > 1) fail();
  return bodies.length ? paragraphs(bodies[0], ns) : [];
}

export async function pptxToMarkdown(file: File, signal?: AbortSignal, locale: 'ko' | 'en' = 'ko', requested?: PptxSlideSelection, includeNotes = false) {
  const range = requested && !('slides' in requested) ? { ...checkedPptxRange(requested) } : undefined;
  const selectedSlides = requested && 'slides' in requested ? checkedPptxSlideList(requested).slides : undefined;
  const selected = selectedSlides && new Set(selectedSlides);
  if (!/\.pptx$/i.test(file.name)) fail('PPTX_TYPE');
  if (!file.size || file.size > PPTX_MAX_BYTES) fail('PPTX_LIMIT');
  signal?.throwIfAborted();
  const buffer = await file.arrayBuffer();
  signal?.throwIfAborted();

  const known = [contents, rootRels, presentation, presentationRels];
  const archive = openBoundedOfficeArchive(buffer, path => known.includes(path) || slidePath.test(path) || (includeNotes && speakerNotesPart.test(path)));
  if (archive.hasPart('ppt/vbaproject.bin')) fail('PPTX_TYPE');
  const part = async (path: string, limit = 128 * 1024) => parse(await archive.readXml(path, limit, signal));

  const types = await part(contents);
  if (!is(types, typesNs, 'Types')) fail();
  const overrides = new Map<string, string>();
  for (const item of children(types, typesNs, 'Override')) {
    const path = attr(item, 'PartName').toLowerCase();
    if (!path || overrides.has(path)) fail();
    overrides.set(path, attr(item, 'ContentType'));
  }
  if (overrides.get('/'+presentation) !== mime + 'presentation.main+xml') fail('PPTX_TYPE');

  const root = await part(rootRels);
  if (!is(root, packageRels, 'Relationships')) fail();
  const office = children(root, packageRels, 'Relationship').filter(el => conventions.some(n => attr(el, 'Type') === n.r + '/officeDocument'));
  if (office.length !== 1 || !internal(office[0]) || ![presentation, '/'+presentation].includes(attr(office[0], 'Target'))) fail();

  const deck = await part(presentation);
  const ns = conventions.find(n => is(deck, n.p, 'presentation'));
  if (!ns) fail();
  const list = children(one(deck, ns.p, 'sldIdLst')!, ns.p, 'sldId');
  if (list.length > PPTX_MAX_SOURCE_SLIDES) fail('PPTX_LIMIT');
  if ((range?.end ?? selectedSlides?.at(-1) ?? 0) > list.length) fail('PPTX_RANGE_OUTSIDE');
  if (!range && !selected && list.length > PPTX_MAX_SLIDES) fail('PPTX_RANGE_REQUIRED');
  const links = await part(presentationRels);
  if (!is(links, packageRels, 'Relationships')) fail();
  const relations = new Map<string, Element>();
  for (const item of children(links, packageRels, 'Relationship')) {
    const id = attr(item, 'Id');
    if (!id || relations.has(id)) fail();
    relations.set(id, item);
  }

  const usedParts = new Set<string>();
  const encoder = new TextEncoder();
  const sections: string[] = [];
  const omittedVisualSlides: number[] = [];
  let hidden = 0, withoutText = 0, tables = 0, flattenedTables = 0, skippedTables = 0, omittedVisuals = 0, bytes = 0;
  let notesIncluded = 0, notesSkipped = 0;
  for (const [index, item] of list.entries()) {
    signal?.throwIfAborted();
    const link = relations.get(item.getAttributeNS(ns.r, 'id') ?? '');
    if (!link || !internal(link) || attr(link, 'Type') !== ns.r + '/slide') fail();
    const target = attr(link, 'Target');
    const path = target.startsWith('/') ? target.slice(1) : 'ppt/' + target;
    if (!slidePath.test(path) || usedParts.has(path) || overrides.get('/'+path) !== mime + 'slide+xml') fail();
    if (!archive.hasPart(path)) fail();
    usedParts.add(path);
    // Resolve package relationships without reading any unselected slide XML.
    if ((selected && !selected.has(index + 1)) || (range && (index + 1 < range.start || index + 1 > range.end))) continue;
    const slide = await part(path, maxSlideXml);
    if (!is(slide, ns.p, 'sld')) fail();
    if (!explicitBoolean(slide, 'show', true)) { hidden++; continue; }
    const common = one(slide, ns.p, 'cSld')!;
    const shapes = one(common, ns.p, 'spTree')!;
    const extracted = readSlide(shapes, ns, signal, locale);
    tables += extracted.tables;
    flattenedTables += extracted.flattenedTables;
    skippedTables += extracted.skippedTables;
    const backgroundImage = children(common, ns.p, 'bg').some(bg => bg.getElementsByTagNameNS(ns.a, 'blipFill').length);
    const slideVisuals = extracted.omittedVisuals + Number(backgroundImage);
    if (slideVisuals) {
      omittedVisuals += slideVisuals;
      omittedVisualSlides.push(index + 1);
    }
    if (includeNotes) {
      try {
        const notes = await readSpeakerNotes(path, ns, part, archive.hasPart, overrides);
        signal?.throwIfAborted();
        if (notes.length) {
          notesIncluded++;
          extracted.blocks.push(locale === 'en' ? '### Speaker notes' : '### 발표자 노트', ...notes.map(note => hardBreaks(note)));
        }
      } catch {
        signal?.throwIfAborted();
        notesSkipped++;
      }
    }
    if (!extracted.title && !extracted.blocks.length) { withoutText++; continue; }
    const heading = (locale === 'en' ? '## Slide ' : '## 슬라이드 ') + (index + 1) + (extracted.title ? ' · ' + extracted.title : '');
    const section = [heading, ...extracted.blocks].join('\n\n') + '\n';
    bytes += encoder.encode(section).byteLength + Number(sections.length > 0);
    if (bytes > maxMarkdown) fail('PPTX_LIMIT');
    sections.push(section);
  }
  if (!sections.length) fail(notesSkipped ? 'PPTX_NOTES_UNREADABLE' : skippedTables ? 'PPTX_TABLES_UNSUPPORTED' : 'PPTX_EMPTY');
  return { markdown: sections.join('\n'), count: sections.length, withoutText, hidden, tables, skippedTables, ...(flattenedTables ? { flattenedTables } : {}), ...(range ? { range } : {}), ...(selectedSlides ? { selectedSlides } : {}), ...(omittedVisuals > 0 ? { omittedVisuals, omittedVisualSlides } : {}), ...(includeNotes ? { notesIncluded, notesSkipped } : {}) };
}
