export const sourceFormats = [
  { id: 'hanword', label: '한글 (.hwp, .hwpx)' },
  { id: 'docx', label: 'Word (.docx)' },
  { id: 'odt', label: 'LibreOffice Writer (.odt)' },
  { id: 'ods', label: 'LibreOffice Calc (.ods)' },
  { id: 'pdf', label: '텍스트 PDF' },
  { id: 'scan', label: '스캔 PDF' },
  { id: 'json-source', label: 'JSON·JSON Lines (.json, .jsonl, .ndjson)' },
  { id: 'html-source', label: 'HTML 소스' },
  { id: 'markdown', label: '마크다운 (.md)' },
  { id: 'excel', label: '엑셀 (.xlsx)' },
  { id: 'csv', label: 'CSV·TSV 또는 복사한 엑셀 표' },
  { id: 'pptx', label: 'PowerPoint (.pptx)' },
  { id: 'image', label: '사진·캡처 이미지' },
  { id: 'mixed-documents', label: '한글·PDF·Word·PPTX·엑셀·CSV·TXT 섞어서' },
] as const;

export const outcomeFormats = [
  { id: 'markdown', label: '마크다운 (.md)' },
  { id: 'docx', label: 'Word (.docx)' },
  { id: 'hwpx', label: '한글 (.hwpx)' },
  { id: 'pptx', label: 'PowerPoint (.pptx)' },
  { id: 'pdf', label: 'PDF' },
  { id: 'xlsx', label: '엑셀 (.xlsx)' },
  { id: 'text', label: '복사할 텍스트' },
  { id: 'txt', label: '텍스트 파일 (.txt)' },
  { id: 'html', label: '오프라인 HTML (.html)' },
] as const;

export type SourceFormat = typeof sourceFormats[number]['id'];
type OutcomeFormat = typeof outcomeFormats[number]['id'];
type TargetFormat = 'markdown' | 'markdown-zip' | 'docx' | 'docx-zip' | 'hwpx' | 'hwpx-zip' | 'pptx' | 'pdf' | 'xlsx' | 'text' | 'plain-text' | 'txt-zip' | 'html' | 'ocr-document' | 'ocr-image';
type Tool = {
  from: SourceFormat; to: TargetFormat; route: `/tools/${string}` | `/guides/${string}`;
  target: string; title: string; description: string; copiesExtractedText?: true;
};

const markdownTextRoute = '/tools/markdown-to-text';
const markdownTextBatchRoute = '/tools/markdown-to-text#markdown-text-batch';

export const conversionTools = [
  { from: 'mixed-documents', to: 'markdown-zip', route: '/tools/mixed-batch-to-markdown', target: '마크다운 (.md ZIP)', title: '한글·PDF·Word·PPTX·엑셀·CSV·TXT 함께 → 마크다운', description: '한글, 텍스트 PDF, Word, Writer ODT, Calc ODS, PowerPoint, 엑셀, CSV·TSV·TXT를 섞어 ZIP이나 하나의 .md로 받습니다.' },
  { from: 'hanword', to: 'docx', route: '/tools/hwp-to-docx', target: 'Word (.docx)', title: '한글 → Word', description: '한글 본문과 표를 편집 가능한 Word 파일로 바꿉니다.' },
  { from: 'hanword', to: 'docx-zip', route: '/tools/hwp-batch-to-docx', target: 'Word (.docx ZIP)', title: '한글 → Word 일괄 변환', description: 'HWP·HWPX를 최대 10개까지 변환하고 Word 파일을 ZIP으로 받습니다.' },
  { from: 'hanword', to: 'markdown', route: '/tools/hwp-batch', target: '마크다운 (.md ZIP)', title: '한글 → 마크다운', description: '한글 파일을 한 개 이상 선택해 마크다운 ZIP으로 받습니다.' },
  { from: 'hanword', to: 'pdf', route: '/tools/hwp-to-pdf', target: 'PDF (인쇄)', title: '한글 뷰어 · PDF 저장', description: 'HWP·HWPX 본문과 기본 표를 편집기에 등록하지 않고 읽습니다. 필요할 때만 PDF로 저장합니다.' },
  { from: 'docx', to: 'hwpx', route: '/tools/docx-to-hwpx', target: '한글 (.hwpx)', title: 'Word → 한글', description: 'Word 본문과 기본 표를 한글에서 편집 가능한 HWPX로 바꿉니다.' },
  { from: 'docx', to: 'hwpx-zip', route: '/tools/docx-batch-to-hwpx', target: '한글 (.hwpx ZIP)', title: 'Word → 한글 일괄 변환', description: 'Word 파일을 최대 10개까지 HWPX로 변환해 ZIP으로 받습니다.' },
  { from: 'docx', to: 'markdown-zip', route: '/tools/docx-batch-to-markdown', target: '마크다운 (.md ZIP)', title: '여러 Word → 마크다운 일괄 변환', description: 'Word 문서 최대 10개를 각각 마크다운으로 변환하고 ZIP으로 받습니다.' },
  { from: 'docx', to: 'markdown', route: '/tools/docx-to-markdown', target: '마크다운 (.md)', title: 'Word → 마크다운', description: 'Word 문서를 마크다운으로 받거나 편집기에서 엽니다.' },
  { from: 'odt', to: 'markdown', route: '/tools/odt-to-markdown', target: '마크다운 (.md)', title: 'LibreOffice ODT → 마크다운', description: 'Writer의 .odt 파일에서 본문과 기본 표를 마크다운 파일로 받습니다.' },
  { from: 'ods', to: 'markdown', route: '/tools/ods-to-markdown', target: '마크다운 (.md)', title: 'LibreOffice Calc ODS → 마크다운', description: 'Calc의 .ods 파일에서 원하는 표시 시트를 골라 마크다운 표로 받습니다.' },
  { from: 'pdf', to: 'hwpx', route: '/tools/pdf-to-hwpx', target: '한글 (.hwpx)', title: 'PDF → 한글', description: '텍스트 PDF의 본문과 지원되는 표를 편집 가능한 한글 HWPX로 받습니다.' },
  { from: 'pdf', to: 'hwpx-zip', route: '/tools/pdf-batch-to-hwpx', target: '한글 (.hwpx ZIP)', title: '여러 PDF → 한글 일괄 변환', description: '텍스트 PDF를 최대 10개 골라 편집 가능한 한글로 변환한 뒤 ZIP으로 받습니다.' },
  { from: 'pdf', to: 'docx', route: '/tools/pdf-to-docx', target: 'Word (.docx)', title: 'PDF → Word', description: '텍스트 PDF에서 필요한 페이지를 골라 편집 가능한 Word로 받습니다.' },
  { from: 'pdf', to: 'docx-zip', route: '/tools/pdf-batch-to-docx', target: 'Word (.docx ZIP)', title: '여러 PDF → Word 일괄 변환', description: '텍스트 PDF를 최대 10개 변환하고 편집 가능한 Word 파일을 ZIP으로 받습니다.' },
  { from: 'pdf', to: 'markdown', route: '/tools/pdf-to-markdown', copiesExtractedText: true, target: '마크다운 복사·파일 (.md)', title: '텍스트 PDF → 마크다운', description: '글자를 선택할 수 있는 PDF에서 본문과 지원하는 표를 읽고 마크다운으로 복사합니다.' },
  { from: 'pdf', to: 'markdown-zip', route: '/tools/pdf-batch-to-markdown', target: '마크다운 (.md ZIP)', title: '여러 PDF → 마크다운 일괄 변환', description: '텍스트 PDF 최대 10개를 각각 마크다운으로 변환하고 ZIP으로 받습니다.' },
  { from: 'scan', to: 'ocr-document', route: '/tools/scanned-pdf-to-markdown', copiesExtractedText: true, target: '한글 (.hwpx)·Word (.docx)·마크다운 (.md)', title: '스캔 PDF 글자 인식 (OCR)', description: '스캔에서 한글·영어를 인식해 마크다운으로 복사하거나 편집 가능한 문서로 받습니다.' },
  { from: 'markdown', to: 'docx', route: '/tools/markdown-to-docx', target: 'Word (.docx)', title: '마크다운 → Word', description: '마크다운을 붙여넣거나 파일을 선택해 Word로 받습니다.' },
  { from: 'markdown', to: 'docx-zip', route: '/tools/markdown-batch-to-docx', target: 'Word (.docx ZIP)', title: '여러 마크다운 → Word 일괄 변환', description: '마크다운 파일 최대 10개를 각각 Word로 변환하고 ZIP으로 받습니다.' },
  { from: 'markdown', to: 'hwpx', route: '/tools/markdown-to-hwpx-batch', target: '한글 (.hwpx ZIP)', title: '마크다운 → 한글', description: '마크다운 파일을 한 개 이상 선택해 HWPX ZIP으로 받습니다.' },
  { from: 'json-source', to: 'markdown', route: '/tools/json-to-markdown', target: '마크다운 표 (.md)', title: 'JSON → 마크다운 표', description: 'JSON 객체 배열을 붙여넣거나 .json 파일을 열어 표로 복사하거나 .md를 받습니다.' },
  { from: 'html-source', to: 'markdown', route: '/tools/html-to-markdown', target: '마크다운 (.md)', title: 'HTML → 마크다운', description: '웹 주소 대신 HTML 소스를 붙여넣어 마크다운으로 복사하거나 .md를 받습니다.' },
  { from: 'markdown', to: 'plain-text', route: markdownTextRoute, target: '일반 텍스트 (.txt)', title: '마크다운 → 일반 텍스트', description: '서식 표시를 뺀 글을 복사하거나 TXT 파일로 받습니다.' },
  { from: 'markdown', to: 'txt-zip', route: markdownTextBatchRoute, target: '텍스트 파일 (.txt ZIP)', title: '여러 마크다운 → TXT 일괄 변환', description: '마크다운 파일 최대 10개를 각각 일반 텍스트로 변환해 ZIP으로 받습니다.' },
  { from: 'markdown', to: 'pptx', route: '/tools/markdown-to-pptx', target: 'PowerPoint (.pptx)', title: '마크다운 → 파워포인트', description: '발표 개요를 붙여넣거나 .md 파일을 열어 편집 가능한 슬라이드로 받습니다.' },
  { from: 'markdown', to: 'pdf', route: '/tools/markdown-to-pdf', target: 'PDF', title: '마크다운 → PDF', description: '미리보기를 확인하고 브라우저 인쇄에서 PDF로 저장합니다.' },
  { from: 'markdown', to: 'html', route: '/tools/markdown-viewer', target: '오프라인 HTML (.html)', title: '마크다운 → HTML', description: '미리보기의 제목과 표를 인터넷 없이 열 수 있는 HTML 파일로 받습니다.' },
  { from: 'markdown', to: 'xlsx', route: '/tools/markdown-table-to-xlsx', target: '엑셀 (.xlsx)', title: '마크다운 표 → 엑셀', description: '마크다운 표를 편집 가능한 엑셀 파일로 받습니다.' },
  { from: 'excel', to: 'markdown', route: '/tools/xlsx-to-markdown', target: '마크다운 (.md)', title: '엑셀 → 마크다운', description: '엑셀 파일에서 원하는 시트를 선택해 마크다운 표로 받습니다.' },
  { from: 'csv', to: 'markdown', route: '/tools/csv-to-markdown', target: '마크다운 (.md)', title: 'CSV·복사한 셀 → 마크다운', description: 'CSV·TSV 파일이나 붙여넣은 표를 마크다운으로 변환합니다.' },
  { from: 'csv', to: 'xlsx', route: '/tools/csv-to-xlsx', target: '엑셀 (.xlsx)', title: 'CSV·TSV → 엑셀', description: 'CSV·TSV 파일을 열거나 복사한 표를 붙여넣어 엑셀로 변환합니다. 앞자리 0과 셀 안 줄바꿈은 텍스트로 보존합니다.' },
  { from: 'pptx', to: 'markdown', route: '/tools/pptx-to-markdown', target: '마크다운 (.md)', title: 'PowerPoint → 마크다운', description: '슬라이드 제목·본문·기본 표와 선택한 발표자 노트를 순서대로 읽습니다.' },
  { from: 'image', to: 'ocr-image', route: '/tools/image-to-text', target: '텍스트 (.txt)·마크다운 (.md)·Word (.docx)', title: '이미지 글자 인식 (OCR)', description: '사진이나 화면 캡처에서 글자를 읽어 복사하거나 TXT로 받습니다. 인식 신뢰도가 충분하면 편집 가능한 Word로도 받습니다.' },
] as const satisfies readonly Tool[];

export type CatalogToolRoute = typeof conversionTools[number]['route'];

const outputs: Record<TargetFormat, readonly OutcomeFormat[]> = {
  markdown: ['markdown'], 'markdown-zip': ['markdown'],
  docx: ['docx'], 'docx-zip': ['docx'],
  hwpx: ['hwpx'], 'hwpx-zip': ['hwpx'], pptx: ['pptx'],
  pdf: ['pdf'], xlsx: ['xlsx'], 'plain-text': ['text', 'txt'], 'txt-zip': ['txt'], text: ['text', 'markdown'], html: ['html'],
  'ocr-document': ['markdown', 'docx', 'hwpx'],
  'ocr-image': ['text', 'txt', 'markdown', 'docx'],
};

function toolOutcomes(tool: Tool): readonly OutcomeFormat[] {
  return tool.copiesExtractedText ? [...outputs[tool.to], 'text'] : outputs[tool.to];
}

export function findConversionTools(source: string, outcome: string) {
  return conversionTools.filter(tool => (!source || tool.from === source) &&
    (!outcome || toolOutcomes(tool).some(format => format === outcome)));
}

export function toolsForSource(source: string) {
  return conversionTools.filter(tool => tool.from === source);
}

const sourceSearchAliases: Record<SourceFormat, string> = {
  hanword: '한글 한컴 hwp hwpx hancom',
  docx: '워드 word docx',
  odt: '오픈도큐먼트 리브레오피스 오픈오피스 opendocument libreoffice openoffice writer odt',
  ods: 'ods calc 칼크 리브레오피스 스프레드시트 openoffice opendocument libreoffice',
  pdf: 'pdf',
  scan: '스캔 스캔pdf scannedpdf ocr',
  markdown: '마크다운 markdown md',
  excel: '엑셀 excel xlsx',
  csv: 'csv tsv 복사 붙여넣기 표',
  pptx: '파워포인트 ppt pptx powerpoint 슬라이드 발표자료',
  image: '이미지 사진 캡처 screenshot image ocr png jpg jpeg webp',
  'json-source': 'json jsonl ndjson lines 객체 배열',
  'html-source': 'html 소스 코드 마크업 붙여넣기',
  'mixed-documents': '혼합 여러형식 회의자료 회의록 묶음 mixed',
};

const outcomeSearchAliases: Record<OutcomeFormat, string> = {
  markdown: '마크다운 markdown md',
  docx: '워드 word docx',
  hwpx: '한글 한컴 hwpx hancom',
  pptx: '파워포인트 powerpoint ppt pptx 슬라이드 발표자료',
  pdf: 'pdf',
  xlsx: '엑셀 excel xlsx',
  text: '텍스트 글자 text plain 일반',
  txt: 'txt',
  html: 'html 오프라인',
};

const searchStopWords = new Set(['변환', '변환하기', '저장', '파일', '문서', 'converter', 'convert', 'file', 'files']);
const searchSuffix = /(?:으로|에서|로|을|를)$/u;

function searchTokens(value: string) {
  return (value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])
    .map(word => word.length > 2 ? word.replace(searchSuffix, '') : word)
    .filter(word => !searchStopWords.has(word));
}

type CatalogEntry = (typeof conversionTools)[number];
function matchesSide(input: readonly string[], text: string) {
  const words = searchTokens(text);
  return input.every(token => words.includes(token));
}

const batchMarkers = ['여러', '여러개', '일괄', '묶음', 'zip', 'batch', 'multiple'];
const withoutBatchMarkers = (tokens: readonly string[]) => tokens.filter(token => !batchMarkers.includes(token));
function obsidianWordRoute(from: readonly string[], to: readonly string[]) {
  if (!from.some(token => token === '옵시디언' || token === 'obsidian')) return;
  const input = withoutBatchMarkers(from);
  const output = withoutBatchMarkers(to);
  if (!output.length || !matchesSide(input, '옵시디언 obsidian 노트 메모 마크다운 markdown md')
    || !matchesSide(output, outcomeSearchAliases.docx)) return;
  return from.length !== input.length || to.length !== output.length
    ? '/tools/markdown-batch-to-docx' : '/tools/markdown-to-docx';
}

// A mixed request needs two genuinely different supported source families.
const mixedSearchSources = [
  '한글 한컴 hwp hwpx hancom', 'pdf', '워드 word docx',
  '작성기 writer odt', 'calc 칼크 ods', '파워포인트 pptx powerpoint', '엑셀 excel xlsx', 'csv tsv', 'txt',
];
function hasMixedSearchSources(from: readonly string[]) {
  const groups = new Set<number>();
  for (const word of from) {
    if (['및', '그리고', '함께', '혼합', ...batchMarkers].includes(word)) continue;
    const token = word.replace(/(?:와|과)$/u, '');
    const group = mixedSearchSources.findIndex(terms => matchesSide([token], terms));
    if (group === -1) return false;
    groups.add(group);
  }
  return groups.size > 1;
}

export const TOOL_SEARCH_MAX_LENGTH = 100;

/** Client-only lookup; returns public catalog routes, never the search query. */
export function searchConversionTools(query: string, source = '', outcome = '') {
  const base = findConversionTools(source, outcome);
  const value = query.slice(0, TOOL_SEARCH_MAX_LENGTH).normalize('NFKC').toLowerCase();
  // A copied answer is a local input, not an account integration or conversation export.
  const aiAnswerToText = /^(?:복사한\s+)?(?:ai|chatgpt|챗\s*gpt|챗지피티)\s+(?:답변|응답|출력|마크다운|markdown)(?:을|를)?(?:\s*(?:→|->)\s*|\s+)(?:\.?txt|일반\s*텍스트|평문)(?:으로|로)?(?:\s+(?:변환(?:하기|해\s*줘)?|저장(?:하기)?|바꾸기))?$/u;
  if (aiAnswerToText.test(value.trim())) {
    return base.filter(tool => tool.route === '/tools/markdown-to-text');
  }
  // Only an explicit Marp draft to PowerPoint task; never promise theme import.
  const marpToPowerPoint = /^(?:marp|마프)(?:\s+(?:마크다운|markdown|\.?md|발표\s*초안|발표자료|슬라이드|문서|파일))?(?:을|를)?(?:\s*(?:→|->|\bto\b|에서)\s*|\s+)(?:편집\s*가능한\s+)?(?:파워포인트|powerpoint|\.?pptx|\.?ppt)(?:로|으로)?(?:\s*(?:변환(?:하기)?|저장(?:하기)?|만들기))?$/u;
  if (marpToPowerPoint.test(value.trim())) {
    return base.filter(tool => tool.route === '/tools/markdown-to-pptx');
  }
  const pastedTableToExcel = /^(?:(?:복사한|붙여\s*넣은)\s+(?:표|셀|csv|tsv)(?:를|을)?|(?:표|셀|csv|tsv)(?:를|을)?\s+(?:붙여\s*넣기|붙여\s*넣어|복사))(?:\s*(?:→|->)\s*|\s+)(?:엑셀|excel|\.?xlsx)(?:으로|로)?(?:\s+(?:변환(?:하기)?|저장(?:하기)?|만들기))?$/u;
  if (pastedTableToExcel.test(value.trim())) {
    return base.filter(tool => tool.route === '/tools/csv-to-xlsx');
  }
  const hancomRead = /^(?:(?:한글|한컴|hwp(?:x)?)(?:\s*(?:·|\/|또는)\s*hwp(?:x)?)?\s*(?:파일|문서)?\s*(?:을|를)?\s*(?:뷰어|열기|읽기|미리\s*보기)|(?:뷰어|열기|읽기|미리\s*보기)\s*(?:한글|한컴|hwp(?:x)?))$/u;
  // A local viewer supports these contexts without implying an app download,
  // cloud import, original-layout fidelity, or a different conversion target.
  const hancomReadContext = /(?<=\s)(?:온라인(?:에서)?|(?:웹\s*)?브라우저에서|모바일(?:에서)?|아이폰(?:에서)?|안드로이드(?:에서)?|프로그램\s+없이|(?:앱\s+)?설치\s+없이|한글\s+없이|읽기\s+전용(?:으로)?)(?=\s)/gu;
  const hancomReadQuery = (' ' + value.trim() + ' ').replace(hancomReadContext, ' ').replace(/\s+/gu, ' ').trim();
  const hancomPdf = /^(?:한글|한컴|\.?hwpx?)(?:\s+(?:파일|문서))?(?:을|를)?\s+(?:\.?pdf)(?:로|으로)\s+(?:저장(?:하기)?|변환(?:하기)?|인쇄(?:하기)?)$/u;
  if (hancomRead.test(hancomReadQuery.replace(/^\./u, '')) || hancomPdf.test(value.trim())) {
    return base.filter(tool => tool.route === '/tools/hwp-to-pdf');
  }
  const extraction = value.trim().match(/^(pdf|텍스트\s+pdf|스캔\s*pdf|스캔|이미지|사진|캡처)(?:\s*에서\s*|\s+)(?:글자|텍스트)(?:을|를)?\s*(?:추출|복사)(?:하기)?$/u);
  if (extraction) {
    const format = extraction[1].replace(/\s+/gu, '');
    const sources: readonly SourceFormat[] = format === 'pdf' ? ['pdf', 'scan'] :
      format === '텍스트pdf' ? ['pdf'] : format.startsWith('스캔') ? ['scan'] : ['image'];
    return base.filter(tool => sources.includes(tool.from) && toolOutcomes(tool).includes('text'));
  }

  // An explicit Korean page request goes only to a single, range-capable PDF tool.
  // The range itself is still entered and validated against the chosen file there.
  const pdfPageIntent = value.trim().match(
    /^(?:텍스트\s+)?pdf(?:\s*에서|\s+파일(?:에서|의)?|의)?\s+(?:(\d{1,4})(?:\s*(?:~|∼|〜|–|—|-)\s*(\d{1,4}))?\s*|(?:특정|선택한|일부)\s+)(?:페이지|쪽)(?:만|를|을)?\s+(워드|word|\.?docx|한글|한컴|\.?hwpx|마크다운|markdown|\.?md)(?:으로|로)?(?:\s+(?:변환(?:하기|해\s*줘)?|저장(?:하기)?|바꾸기))?$/u,
  );
  if (pdfPageIntent) {
    const [, start, end, target] = pdfPageIntent;
    if (start && (Number(start) < 1 || (end && Number(end) < Number(start)))) return [];
    const route = /^(?:워드|word|\.?docx)$/u.test(target) ? '/tools/pdf-to-docx'
      : /^(?:한글|한컴|\.?hwpx)$/u.test(target) ? '/tools/pdf-to-hwpx' : '/tools/pdf-to-markdown';
    return base.filter(tool => tool.route === route);
  }
  // Phrases without a separator can still specify an output particle.
  const htmlSave = value.trim().match(/^(마크다운|markdown|\.?md|html(?:\s+(?:소스|코드))?)\s+(html|마크다운|markdown|\.?md)(?:으로|로)(?:\s+(?:저장|변환|바꾸기)(?:하기)?)?$/u);
  if (htmlSave) {
    const [, from, to] = htmlSave;
    if (from.startsWith('html') !== (to === 'html')) {
      return base.filter(tool => tool.route === (from.startsWith('html') ? '/tools/html-to-markdown' : '/tools/markdown-viewer'));
    }
    return [];
  }
  const explicitDirection = value.split(/(?:→|->|\bto\b|에서)/u);
  // An object particle plus a destination particle is directional just like
  // an arrow. Keep unsupported directions from falling back to keyword hits.
  const koreanSentence = explicitDirection.length === 1 &&
    value.trim().match(/^(.+?[을를])\s+(.+?(?:으로|로))(?:\s+(일괄|묶음))?(?:\s*(?:변환(?:하기)?|저장(?:하기)?|바꾸기))?$/u);
  const sentenceDirection = koreanSentence && [koreanSentence[1], koreanSentence[2] + ' ' + (koreanSentence[3] ?? '')];
  if (sentenceDirection && matchesSide(searchTokens(sentenceDirection[0]), sourceSearchAliases.markdown)
    && matchesSide(searchTokens(sentenceDirection[1]), outcomeSearchAliases.pptx)) {
    return base.filter(tool => tool.route === '/tools/markdown-to-pptx');
  }
  const directional = sentenceDirection || explicitDirection;
  if (directional.length === 2) {
    const [from, to] = directional.map(side => searchTokens(side.replace(/여러\s+개/gu, '여러개')));
    const obsidianRoute = obsidianWordRoute(from, to);
    if (obsidianRoute) return base.filter(tool => tool.route === obsidianRoute);
    if (from.length && to.length) {
      if (from.some(token => ['마크다운', 'markdown', 'md'].includes(token))
        && from.some(token => ['표', 'table', 'tables'].includes(token))
        && matchesSide(from, '마크다운 markdown md 표 table tables')
        && matchesSide(to, outcomeSearchAliases.xlsx)) {
        return base.filter(tool => tool.route === '/tools/markdown-table-to-xlsx');
      }
      // These are download sources, not formats or cloud integration targets.
      // Offer only local HWP/HWPX conversion when the output is explicit.
      if (/^(?:한컴독스|한컴오피스\s*클라우드)$/u.test(directional[0].trim())) {
        const supportedOutputs = ['docx', 'markdown', 'pdf'] as const;
        return base.filter(tool => tool.from === 'hanword' &&
          supportedOutputs.some(type => toolOutcomes(tool).includes(type) &&
            matchesSide(to, outcomeSearchAliases[type])));
      }
      if (from.some(token => token === 'csv' || token === 'tsv')
        && matchesSide(from, 'csv tsv pdf word docx 혼합 묶음 여러 여러개 일괄')
        && matchesSide(to, '마크다운 markdown md zip')
        && (to.includes('zip') || from.some(token => ['pdf', 'word', 'docx', '혼합', '묶음', '여러', '여러개', '일괄'].includes(token)))) {
        return base.filter(tool => tool.from === 'mixed-documents');
      }
      if (hasMixedSearchSources(from) && to.some(token => ['마크다운', 'markdown', 'md'].includes(token))
        && matchesSide(to, '마크다운 markdown md zip')) {
        return base.filter(tool => tool.from === 'mixed-documents');
      }
      const fromFormat = withoutBatchMarkers(from), toFormat = withoutBatchMarkers(to);
      const batch = from.length !== fromFormat.length || to.length !== toFormat.length;
      if (fromFormat.length && toFormat.length && matchesSide(fromFormat, sourceSearchAliases.markdown)
        && matchesSide(toFormat, outcomeSearchAliases.text + ' txt')) {
        return base.filter(tool => tool.route === (batch ? markdownTextBatchRoute : markdownTextRoute));
      }
      if (batch && fromFormat.length && toFormat.length) {
        return base.filter(tool => {
          const offersZip = tool.to.endsWith('-zip') || tool.route === '/tools/hwp-batch' ||
            tool.route === '/tools/markdown-to-hwpx-batch';
          const sourceTerms = tool.from === 'pdf' ? '텍스트 pdf' : sourceSearchAliases[tool.from];
          return offersZip && tool.from !== 'mixed-documents' &&
            (tool.from !== 'pdf' || fromFormat.includes('pdf')) && matchesSide(fromFormat, sourceTerms) &&
            toolOutcomes(tool).some(type => matchesSide(toFormat, outcomeSearchAliases[type]));
        });
      }
      if (fromFormat.length && toFormat.length && matchesSide(fromFormat, sourceSearchAliases.markdown)
        && matchesSide(toFormat, outcomeSearchAliases.docx)) {
        return base.filter(tool => tool.route === '/tools/markdown-to-docx');
      }
      if (from.some(token => ['json', 'jsonl', 'ndjson'].includes(token)) && matchesSide(from, sourceSearchAliases['json-source'])
        && to.some(token => ['마크다운', 'markdown', 'md'].includes(token))
        && matchesSide(to, '마크다운 markdown md 표 표로 table tables')) {
        return base.filter(tool => tool.route === '/tools/json-to-markdown');
      }
      const sourceMatches = (tool: CatalogEntry) => matchesSide(from, sourceSearchAliases[tool.from]) ||
        (tool.from === 'scan' && from.includes('스캔') && matchesSide(from, '스캔 pdf')) ||
        (tool.from === 'mixed-documents' && from.length > 1 && matchesSide(from, '혼합 회의 자료 여러 형식'));
      return base.filter(tool => sourceMatches(tool) &&
        toolOutcomes(tool).some(type => matchesSide(to, outcomeSearchAliases[type])));
    }
  }
  const tokens = searchTokens(value);
  if (explicitDirection.length === 1 && tokens.some(token => token === '옵시디언' || token === 'obsidian')) {
    const work = searchTokens(value.replace(/여러\s+개/gu, '여러개'));
    const pivot = work.findIndex(token => matchesSide([token], outcomeSearchAliases.docx));
    const route = pivot > 0 && obsidianWordRoute(work.slice(0, pivot), work.slice(pivot));
    if (route) return base.filter(tool => tool.route === route);
  }
  if (explicitDirection.length === 1 && tokens.length === 2 && ['csv', 'tsv'].includes(tokens[0])
    && matchesSide([tokens[1]], outcomeSearchAliases.xlsx)) {
    return base.filter(tool => tool.route === '/tools/csv-to-xlsx');
  }
  if (!tokens.length) return base;
  const matching = (tool: CatalogEntry) => {
    if (tool.from === 'mixed-documents' && tokens.some(token => token === 'csv' || token === 'tsv')
      && !tokens.some(token => ['혼합', '여러', '일괄', '묶음', '함께', 'zip', 'pdf', 'word', 'docx', '엑셀', '한글'].includes(token))) return false;
    if (tool.route === markdownTextBatchRoute && !tokens.some(token => batchMarkers.includes(token))) return false;
    const descriptor = [tool.title, tool.description, sourceSearchAliases[tool.from],
      ...toolOutcomes(tool).map(type => outcomeSearchAliases[type])].join(' ');
    const words = searchTokens(descriptor);
    return tokens.every(token => words.includes(token) ||
      (token.length >= 2 && words.some(word => word.startsWith(token))));
  };
  const hits = base.filter(matching);
  if (tokens.length !== 2) return hits;
  const direct = hits.filter(tool => matchesSide([tokens[0]], sourceSearchAliases[tool.from]) &&
    toolOutcomes(tool).some(type => matchesSide([tokens[1]], outcomeSearchAliases[type])));
  return [...direct, ...hits.filter(tool => !direct.includes(tool))];
}
