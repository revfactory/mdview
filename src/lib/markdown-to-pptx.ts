import JSZip from 'jszip';
import { markdownSlideOutline, type SlideOutline, type SlideOutlineOptions } from './markdown-slide-outline';

export const MARKDOWN_PPTX_MIME = 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
const decl = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const prefix = 'http://schemas.openxmlformats.org/';
const rel = prefix + 'officeDocument/2006/relationships';
const packageNs = prefix + 'package/2006';
const drawing = prefix + 'drawingml/2006/main';
const presentation = prefix + 'presentationml/2006/main';
const slideMime = MARKDOWN_PPTX_MIME.replace(/\.presentation$/, '');
const ns = `xmlns:p="${presentation}" xmlns:a="${drawing}" xmlns:r="${rel}"`;
const width = 12192000, height = 6858000; // 13⅓ × 7½ in, 16:9
const emu = (inches: number) => Math.round(inches * 914400);

function xmlText(value: string) {
  return value.replace(/[&<>]/g, token => token === '&' ? '&amp;' : token === '<' ? '&lt;' : '&gt;');
}

function rels(...targets: [string, string][]) {
  return `<Relationships xmlns="${packageNs}/relationships">${targets.map(([kind, target], i) =>
    `<Relationship Id="rId${i + 1}" Type="${rel}/${kind}" Target="${target}"/>`).join('')}</Relationships>`;
}

const groupStart = '<p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr>' +
  '<p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>';

const colorMap = '<p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/>';
const inheritedColors = '<p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>';
const fonts = '<a:latin typeface="Aptos"/><a:ea typeface=""/><a:cs typeface=""/>';
const palette = {
  dk1: '20283A', lt1: 'FFFFFF', dk2: '142044', lt2: 'F2F4FC', accent1: '3759CF',
  accent2: '117A75', accent3: 'D76A42', accent4: '7956BF', accent5: '456580',
  accent6: 'B64A72', hlink: '3759CF', folHlink: '7956BF',
};
const solid = (color: string) => `<a:solidFill><a:srgbClr val="${color}"/></a:solidFill>`;

function theme() {
  const swatch = '<a:solidFill><a:schemeClr val="phClr"/></a:solidFill>';
  const colors = Object.entries(palette).map(([key, color]) => `<a:${key}><a:srgbClr val="${color}"/></a:${key}>`).join('');
  const lines = [9525, 19050, 28575].map(w => `<a:ln w="${w}">${swatch}</a:ln>`).join('');
  return `<a:theme xmlns:a="${drawing}" name="MDView"><a:themeElements><a:clrScheme name="MDView">${colors}</a:clrScheme>` +
    `<a:fontScheme name="MDView"><a:majorFont>${fonts}</a:majorFont><a:minorFont>${fonts}</a:minorFont></a:fontScheme>` +
    `<a:fmtScheme name="MDView"><a:fillStyleLst>${swatch.repeat(3)}</a:fillStyleLst><a:lnStyleLst>${lines}</a:lnStyleLst>` +
    `<a:effectStyleLst>${'<a:effectStyle><a:effectLst/></a:effectStyle>'.repeat(3)}</a:effectStyleLst>` +
    `<a:bgFillStyleLst>${swatch.repeat(3)}</a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;
}

function box(id: number, name: string, text: string, x: number, y: number, w: number, h: number, style: {
  size: number; color: string; bold?: boolean; bullet?: boolean; code?: boolean; lang: string; align?: 'r';
}) {
  const para = style.bullet ? ' marL="245000" indent="-190000"' : '';
  const bullet = style.bullet ? '<a:buChar char="•"/>' : '<a:buNone/>';
  const runFonts = style.code ? '<a:latin typeface="Consolas"/>' : '<a:latin typeface="Aptos"/>';
  return `<p:sp><p:nvSpPr><p:cNvPr id="${id}" name="${name}"/><p:cNvSpPr txBox="1"/><p:nvPr/></p:nvSpPr>` +
    `<p:spPr><a:xfrm><a:off x="${emu(x)}" y="${emu(y)}"/><a:ext cx="${emu(w)}" cy="${emu(h)}"/></a:xfrm>` +
    '<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:noFill/><a:ln><a:noFill/></a:ln></p:spPr>' +
    '<p:txBody><a:bodyPr wrap="square" lIns="0" tIns="0" rIns="0" bIns="0"><a:noAutofit/></a:bodyPr><a:lstStyle/>' +
    `<a:p><a:pPr algn="${style.align ?? 'l'}"${para}>${bullet}</a:pPr><a:r><a:rPr lang="${style.lang}" sz="${100 * style.size}" b="${Number(!!style.bold)}">` +
    `${solid(style.color)}${runFonts}</a:rPr><a:t>${xmlText(text)}</a:t></a:r></a:p></p:txBody></p:sp>`;
}

function slideXml(slide: SlideOutline['slides'][number], index: number, count: number, locale: 'ko' | 'en') {
  const lang = locale === 'ko' ? 'ko-KR' : 'en-US';
  const label = locale === 'ko' ? '본문' : 'Body';
  const parts = [box(2, 'Slide title', slide.title, .8, .73, 11.75, .84, { size: 36, bold: true, color: palette.dk2, lang })];
  for (const [i, line] of slide.body.entries()) {
    const x = .88 + line.depth * .37 + (line.kind === 'continuation' ? .27 : 0);
    parts.push(box(i + 3, label, line.text, x, 1.80 + i * .52, 12.55 - x, .49, {
      size: line.kind === 'code' ? 17 : line.kind === 'subheading' ? 22 : 21,
      bold: line.kind === 'subheading', bullet: line.kind === 'bullet', code: line.kind === 'code', color: palette.dk1, lang,
    }));
  }
  const continued = slide.continued ? locale === 'ko' ? '계속 · ' : 'Continued · ' : '';
  parts.push(box(32, 'Page number', continued + (index + 1) + ' / ' + count, 9.7, 7.0, 2.83, .27, { size: 12, color: palette.accent1, lang, align: 'r' }));
  return `<p:sld ${ns}><p:cSld><p:bg><p:bgPr>${solid(palette.lt1)}<a:effectLst/></p:bgPr></p:bg>${groupStart}${parts.join('')}</p:spTree></p:cSld>${inheritedColors}</p:sld>`;
}

export async function exportMarkdownPptx(markdown: string, locale: 'ko' | 'en' = 'ko', signal?: AbortSignal, options?: SlideOutlineOptions) {
  signal?.throwIfAborted();
  const outline = markdownSlideOutline(markdown, locale, options);
  const zip = new JSZip();
  const parts: [path: string, type: string][] = [];
  const add = (name: string, data: string) => zip.file(name, decl + data, { createFolders: false });
  function part(name: string, suffix: string, data: string, root = slideMime) {
    parts.push([name, root + '.' + suffix + '+xml']);
    add(name, data);
  }
  add('_rels/.rels', rels(['officeDocument', 'ppt/presentation.xml']));
  const slidePaths = outline.slides.map((_, i) => `slides/slide${i + 1}.xml`);
  add('ppt/_rels/presentation.xml.rels', rels(['slideMaster', 'slideMasters/slideMaster1.xml'], ['presProps', 'presProps.xml'],
    ...slidePaths.map((path): [string, string] => ['slide', path])));
  part('ppt/presentation.xml', 'presentation.main',
    `<p:presentation ${ns}><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst>` +
    `<p:sldIdLst>${slidePaths.map((_, i) => `<p:sldId id="${256 + i}" r:id="rId${3 + i}"/>`).join('')}</p:sldIdLst>` +
    `<p:sldSz cx="${width}" cy="${height}" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/><p:defaultTextStyle/></p:presentation>`);
  // Package relationship names and part paths are constants or bounded ordinals.
  part('ppt/presProps.xml', 'presProps', `<p:presentationPr ${ns}/>`);
  part('ppt/slideMasters/slideMaster1.xml', 'slideMaster',
    `<p:sldMaster ${ns}><p:cSld>${groupStart}</p:spTree></p:cSld>${colorMap}` +
    '<p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst>' +
    '<p:txStyles><p:titleStyle/><p:bodyStyle/><p:otherStyle/></p:txStyles></p:sldMaster>');
  add('ppt/slideMasters/_rels/slideMaster1.xml.rels', rels(['slideLayout', '../slideLayouts/slideLayout1.xml'], ['theme', '../theme/theme1.xml']));
  part('ppt/slideLayouts/slideLayout1.xml', 'slideLayout',
    `<p:sldLayout ${ns} type="blank" preserve="1"><p:cSld name="MDView">${groupStart}</p:spTree></p:cSld>${inheritedColors}</p:sldLayout>`);
  add('ppt/slideLayouts/_rels/slideLayout1.xml.rels', rels(['slideMaster', '../slideMasters/slideMaster1.xml']));
  part('ppt/theme/theme1.xml', 'theme', theme(), 'application/vnd.openxmlformats-officedocument');
  for (const [index, slide] of outline.slides.entries()) {
    signal?.throwIfAborted();
    part('ppt/' + slidePaths[index], 'slide', slideXml(slide, index, outline.slides.length, locale));
    add(`ppt/slides/_rels/slide${index + 1}.xml.rels`, rels(['slideLayout', '../slideLayouts/slideLayout1.xml']));
  }
  add('[Content_Types].xml',
    `<Types xmlns="${packageNs}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>` +
    `<Default Extension="xml" ContentType="application/xml"/>${parts.map(([path, type]) => `<Override PartName="/${path}" ContentType="${type}"/>`).join('')}</Types>`);
  const bytes = await zip.generateAsync({ type: 'arraybuffer', compression: 'DEFLATE' }, () => signal?.throwIfAborted());
  signal?.throwIfAborted();
  return { bytes, outline };
}
