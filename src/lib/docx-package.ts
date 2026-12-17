// Bounded OPC/ZIP32 validation, without extracting to disk. Callers explicitly
// select which parts may be inflated. The Word reader can also opt in to two
// fixed list definition parts; it never follows arbitrary relationship targets.
export const DOCX_MAX_BYTES = 16 * 1024 * 1024;
const contentTypes = '[Content_Types].xml';
const body = 'word/document.xml';
const rootRels = '_rels/.rels';
const documentRels = 'word/_rels/document.xml.rels';
const numbering = 'word/numbering.xml';
const footnotes = 'word/footnotes.xml';
const endnotes = 'word/endnotes.xml';
const maxEntries = 1024;
const xmlLimits = { [contentTypes]: 128 * 1024, [rootRels]: 64 * 1024, [body]: 2 * 1024 * 1024 } as const;
type PartName = keyof typeof xmlLimits;

function invalid(): never {
  throw new Error('Invalid or unsupported DOCX archive');
}

function crcTable() {
  return Uint32Array.from({ length: 256 }, (_, n) => {
    for (let i = 0; i < 8; i++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
    return n >>> 0;
  });
}

const crc = crcTable();
function crc32(data: Uint8Array): number {
  let state = 0xffffffff;
  for (const byte of data) state = (state >>> 8) ^ crc[(state ^ byte) & 255];
  return (~state) >>> 0;
}

type Entry = { data: Uint8Array<ArrayBuffer>; method: number; length: number; checksum: number };

function readDirectory(buffer: ArrayBuffer, isPart: (name: string) => boolean) {
  if (buffer.byteLength < 22 || buffer.byteLength > DOCX_MAX_BYTES) invalid();
  const data = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const u16 = (i: number) => view.getUint16(i, true);
  const u32 = (i: number) => view.getUint32(i, true);
  const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
  let end = buffer.byteLength - 22;
  const first = Math.max(0, end - 65535);
  while (end >= first && !(u32(end) === 0x06054b50 && end + 22 + u16(end + 20) === data.length)) end--;
  if (end < first || u16(end + 4) || u16(end + 6)) invalid();
  const count = u16(end + 10);
  const start = u32(end + 16);
  if (!count || count > maxEntries || u16(end + 8) !== count ||
    start + u32(end + 12) !== end || start < 30) invalid();

  const names = new Set<string>();
  const ranges: Array<[number, number]> = [];
  const parts = new Map<string, Entry>();

  function checkExtra(begin: number, stop: number) {
    for (let i = begin; i < stop;) {
      if (i + 4 > stop || u16(i) === 1) invalid(); // No ZIP64.
      i += 4 + u16(i + 2);
      if (i > stop) invalid();
    }
  }

  let cursor = start;
  for (let entry = 0; entry < count; entry++) {
    if (cursor + 46 > end || u32(cursor) !== 0x02014b50) invalid();
    const flags = u16(cursor + 8), method = u16(cursor + 10);
    const checksum = u32(cursor + 16), compressed = u32(cursor + 20), inflated = u32(cursor + 24);
    const nameLength = u16(cursor + 28), extraLength = u16(cursor + 30), commentLength = u16(cursor + 32);
    const local = u32(cursor + 42);
    const nameStart = cursor + 46, nameEnd = nameStart + nameLength;
    if (!nameLength || nameLength > 512 || nameEnd + extraLength + commentLength > end ||
      u16(cursor + 34) || local + 30 > start || inflated === 0xffffffff ||
      (method !== 0 && method !== 8) || (flags & ~(0x0808 | (method === 8 ? 6 : 0))) ||
      (method === 0 && compressed !== inflated)) invalid();
    const name = decoder.decode(data.subarray(nameStart, nameEnd));
    if (!/^[a-zA-Z0-9._/\[\]()%~+ -]+$/.test(name) ||
      name.replace(/\/$/, '').split('/').some(segment => !segment || segment === '.' || segment === '..')) invalid();
    const key = name.toLowerCase();
    if (names.has(key)) invalid();
    names.add(key);
    checkExtra(nameEnd, nameEnd + extraLength);

    if (u32(local) !== 0x04034b50 || u16(local + 6) !== flags || u16(local + 8) !== method ||
      u16(local + 26) !== nameLength) invalid();
    const localNameEnd = local + 30 + nameLength;
    const payload = localNameEnd + u16(local + 28);
    const payloadEnd = payload + compressed;
    if (payloadEnd > start) invalid();
    for (let i = 0; i < nameLength; i++) if (data[local + 30 + i] !== data[nameStart + i]) invalid();
    checkExtra(localNameEnd, payload);
    let recordEnd = payloadEnd;
    if (flags & 8) {
      if (recordEnd + 12 > start) invalid();
      // Accept either descriptor layout; only a complete matching record counts.
      const matches = (at: number) => at + 12 <= start &&
        u32(at) === checksum && u32(at + 4) === compressed && u32(at + 8) === inflated;
      const unsigned = matches(recordEnd);
      const signed = u32(recordEnd) === 0x08074b50 && matches(recordEnd + 4);
      if (unsigned === signed) invalid();
      recordEnd += signed ? 16 : 12;
      if ((u32(local + 14) !== 0 && u32(local + 14) !== checksum) ||
        (u32(local + 18) !== 0 && u32(local + 18) !== compressed) ||
        (u32(local + 22) !== 0 && u32(local + 22) !== inflated)) invalid();
    } else if (u32(local + 14) !== checksum || u32(local + 18) !== compressed ||
      u32(local + 22) !== inflated) invalid();
    ranges.push([local, recordEnd]);

    if (isPart(name)) {
      parts.set(name, { data: data.subarray(payload, payloadEnd), method, length: inflated, checksum });
    }
    cursor = nameEnd + extraLength + commentLength;
  }

  let expectedOffset = 0;
  for (const [a, b] of ranges.sort((x, y) => x[0] - y[0])) {
    if (a !== expectedOffset) invalid(); // No prefix, gaps or overlapping records.
    expectedOffset = b;
  }
  if (expectedOffset !== start || cursor !== end) invalid();
  return { names, parts };
}

async function readEntry(entry: Entry, signal?: AbortSignal): Promise<string> {
  signal?.throwIfAborted();
  let out = entry.data;
  if (entry.method === 8) {
    // Small writes limit not only what we retain but also the amount of output
    // a native decoder may produce per write before the size guard observes it.
    let offset = 0;
    const source = new ReadableStream<Uint8Array<ArrayBuffer>>({
      pull(controller) {
        signal?.throwIfAborted();
        if (offset === entry.data.length) return controller.close();
        const end = Math.min(entry.data.length, offset + 512);
        controller.enqueue(entry.data.subarray(offset, end));
        offset = end;
      },
    }, { highWaterMark: 0 });
    let decompressor: DecompressionStream;
    try { decompressor = new DecompressionStream('deflate-raw'); }
    catch { throw new Error('DOCX_BROWSER'); }
    const reader = source.pipeThrough(decompressor, { signal }).getReader();
    out = new Uint8Array(entry.length);
    let used = 0;
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        if (used + value.length > entry.length) invalid();
        out.set(value, used);
        used += value.length;
      }
      if (used !== entry.length) invalid();
    } finally {
      // A short file, invalid stream or oversized expansion is never returned.
      await reader.cancel().catch(() => {});
      reader.releaseLock();
    }
  }
  signal?.throwIfAborted();
  if (out.length !== entry.length || crc32(out) !== entry.checksum) invalid();
  const decoded = new TextDecoder('utf-8', { fatal: true }).decode(out);
  // Reject declarations before passing string to an XML parser.
  if (/<!\s*(?:DOCTYPE|ENTITY)\b/i.test(decoded) || decoded.includes('\x00')) invalid();
  return decoded;
}

export function openBoundedOfficeArchive(buffer: ArrayBuffer, isPart: (name: string) => boolean) {
  const { names, parts } = readDirectory(buffer, isPart);
  return {
    hasPart: (name: string) => names.has(name.toLowerCase()),
    partSize: (name: string) => parts.get(name)?.length,
    async readXml(name: string, limit: number, signal?: AbortSignal) {
      const entry = parts.get(name);
      if (!entry || !entry.length || entry.length > limit || !entry.data.length) invalid();
      return readEntry(entry, signal);
    },
  };
}

type DocxParts = {
  contentTypesXml: string;
  relationshipsXml: string;
  documentXml: string;
  linkRelationshipsXml?: string;
  listParts?: { documentRelationshipsXml: string; numberingXml: string };
  noteParts?: { documentRelationshipsXml: string; footnotesXml?: string; endnotesXml?: string };
};

export async function readDocxParts(
  buffer: ArrayBuffer, signal?: AbortSignal, includeNumbering = false, includeNotes = false, includeLinks = false,
): Promise<DocxParts> {
  signal?.throwIfAborted();
  const archive = openBoundedOfficeArchive(buffer, name => Object.hasOwn(xmlLimits, name) ||
    ((includeNumbering || includeNotes || includeLinks) && name === documentRels) || (includeNumbering && name === numbering) ||
    (includeNotes && (name === footnotes || name === endnotes)));
  if (archive.hasPart('word/vbaproject.bin')) invalid();
  const read = (name: PartName) => archive.readXml(name, xmlLimits[name], signal);
  const required: DocxParts = {
    contentTypesXml: await read(contentTypes),
    relationshipsXml: await read(rootRels),
    documentXml: await read(body),
  };
  async function optional(name: string, limit: number) {
    if (!archive.hasPart(name)) return;
    try { return await archive.readXml(name, limit, signal); }
    catch { signal?.throwIfAborted(); }
  }
  const hasList = includeNumbering && archive.hasPart(numbering);
  // Only inflate note parts when body markup may actually reference them.
  const hasFootnotes = includeNotes && /<(?:(?:[^\s<>:/]+):)?footnoteReference[\s/>]/.test(required.documentXml);
  const hasEndnotes = includeNotes && /<(?:(?:[^\s<>:/]+):)?endnoteReference[\s/>]/.test(required.documentXml);
  const hasLinks = includeLinks && /<(?:(?:[^\s<>:/]+):)?hyperlink[\s/>]/.test(required.documentXml);
  if (!hasList && !hasFootnotes && !hasEndnotes && !hasLinks) return required;
  const documentRelationshipsXml = await optional(documentRels, 64 * 1024);
  if (!documentRelationshipsXml) return required;
  const numberingXml = hasList ? await optional(numbering, 256 * 1024) : undefined;
  const footnotesXml = hasFootnotes ? await optional(footnotes, 256 * 1024) : undefined;
  const endnotesXml = hasEndnotes ? await optional(endnotes, 256 * 1024) : undefined;
  if (hasLinks) required.linkRelationshipsXml = documentRelationshipsXml;
  if (numberingXml) required.listParts = { documentRelationshipsXml, numberingXml };
  if (footnotesXml || endnotesXml) required.noteParts = { documentRelationshipsXml, footnotesXml, endnotesXml };
  return required;
}
