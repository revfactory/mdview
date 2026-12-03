export const sourceFormats = [
  { id: 'hanword', label: '한글 (.hwp, .hwpx)' },
  { id: 'docx', label: 'Word (.docx)' },
  { id: 'pdf', label: '텍스트 PDF' },
  { id: 'scan', label: '스캔 PDF' },
  { id: 'markdown', label: '마크다운 (.md)' },
  { id: 'excel', label: '엑셀 (.xlsx)' },
  { id: 'csv', label: 'CSV·TSV 또는 복사한 엑셀 표' },
  { id: 'pptx', label: 'PowerPoint (.pptx)' },
  { id: 'image', label: '사진·캡처 이미지' },
  { id: 'mixed-documents', label: '한글·PDF·Word·PPTX·엑셀 섞어서' },
] as const;

export const outcomeFormats = [
  { id: 'markdown', label: '마크다운 (.md)' },
  { id: 'docx', label: 'Word (.docx)' },
  { id: 'hwpx', label: '한글 (.hwpx)' },
  { id: 'pdf', label: 'PDF' },
  { id: 'xlsx', label: '엑셀 (.xlsx)' },
  { id: 'text', label: '복사할 텍스트' },
] as const;

export type SourceFormat = typeof sourceFormats[number]['id'];
type OutcomeFormat = typeof outcomeFormats[number]['id'];
type TargetFormat = 'markdown' | 'markdown-zip' | 'docx' | 'docx-zip' | 'hwpx' | 'hwpx-zip' | 'pdf' | 'xlsx' | 'text' | 'ocr-document';
type Tool = {
  from: SourceFormat; to: TargetFormat; route: `/tools/${string}` | `/guides/${string}`;
  target: string; title: string; description: string;
};

export const conversionTools = [
  { from: 'mixed-documents', to: 'markdown-zip', route: '/tools/mixed-batch-to-markdown', target: '마크다운 (.md ZIP)', title: '한글·PDF·Word·PPTX·엑셀 함께 → 마크다운', description: '한글, 텍스트 PDF, Word, PowerPoint, 엑셀을 섞어 ZIP이나 하나의 .md로 받습니다.' },
  { from: 'hanword', to: 'docx', route: '/tools/hwp-to-docx', target: 'Word (.docx)', title: '한글 → Word', description: '한글 본문과 표를 편집 가능한 Word 파일로 바꿉니다.' },
  { from: 'hanword', to: 'docx-zip', route: '/tools/hwp-batch-to-docx', target: 'Word (.docx ZIP)', title: '한글 → Word 일괄 변환', description: 'HWP·HWPX를 최대 10개까지 변환하고 Word 파일을 ZIP으로 받습니다.' },
  { from: 'hanword', to: 'markdown', route: '/tools/hwp-batch', target: '마크다운 (.md ZIP)', title: '한글 → 마크다운', description: '한글 파일을 한 개 이상 선택해 마크다운 ZIP으로 받습니다.' },
  { from: 'hanword', to: 'pdf', route: '/guides/hwp-to-pdf', target: 'PDF (사용법)', title: '한글 → PDF 사용법', description: '편집기에서 문서를 열고 인쇄 창에서 PDF로 저장합니다.' },
  { from: 'docx', to: 'hwpx', route: '/tools/docx-to-hwpx', target: '한글 (.hwpx)', title: 'Word → 한글', description: 'Word 본문과 기본 표를 한글에서 편집 가능한 HWPX로 바꿉니다.' },
  { from: 'docx', to: 'hwpx-zip', route: '/tools/docx-batch-to-hwpx', target: '한글 (.hwpx ZIP)', title: 'Word → 한글 일괄 변환', description: 'Word 파일을 최대 10개까지 HWPX로 변환해 ZIP으로 받습니다.' },
  { from: 'docx', to: 'markdown-zip', route: '/tools/docx-batch-to-markdown', target: '마크다운 (.md ZIP)', title: '여러 Word → 마크다운 일괄 변환', description: 'Word 문서 최대 10개를 각각 마크다운으로 변환하고 ZIP으로 받습니다.' },
  { from: 'docx', to: 'markdown', route: '/tools/docx-to-markdown', target: '마크다운 (.md)', title: 'Word → 마크다운', description: 'Word 문서를 마크다운으로 받거나 편집기에서 엽니다.' },
  { from: 'pdf', to: 'hwpx', route: '/tools/pdf-to-hwpx', target: '한글 (.hwpx)', title: 'PDF → 한글', description: '텍스트 PDF의 본문과 지원되는 표를 편집 가능한 한글 HWPX로 받습니다.' },
  { from: 'pdf', to: 'hwpx-zip', route: '/tools/pdf-batch-to-hwpx', target: '한글 (.hwpx ZIP)', title: '여러 PDF → 한글 일괄 변환', description: '텍스트 PDF를 최대 10개 골라 편집 가능한 한글로 변환한 뒤 ZIP으로 받습니다.' },
  { from: 'pdf', to: 'docx', route: '/tools/pdf-to-docx', target: 'Word (.docx)', title: 'PDF → Word', description: '텍스트 PDF에서 필요한 페이지를 골라 편집 가능한 Word로 받습니다.' },
  { from: 'pdf', to: 'docx-zip', route: '/tools/pdf-batch-to-docx', target: 'Word (.docx ZIP)', title: '여러 PDF → Word 일괄 변환', description: '텍스트 PDF를 최대 10개 변환하고 편집 가능한 Word 파일을 ZIP으로 받습니다.' },
  { from: 'pdf', to: 'markdown', route: '/tools/pdf-to-markdown', target: '마크다운 (.md)', title: 'PDF → 마크다운', description: '글자를 선택할 수 있는 PDF에서 본문과 지원하는 표를 읽습니다.' },
  { from: 'pdf', to: 'markdown-zip', route: '/tools/pdf-batch-to-markdown', target: '마크다운 (.md ZIP)', title: '여러 PDF → 마크다운 일괄 변환', description: '텍스트 PDF 최대 10개를 각각 마크다운으로 변환하고 ZIP으로 받습니다.' },
  { from: 'scan', to: 'ocr-document', route: '/tools/scanned-pdf-to-markdown', target: '한글 (.hwpx)·Word (.docx)·마크다운 (.md)', title: '스캔 PDF 글자 인식 (OCR)', description: '스캔에서 한글·영어를 인식해 편집할 수 있는 문서로 받습니다.' },
  { from: 'markdown', to: 'docx', route: '/tools/markdown-to-docx', target: 'Word (.docx)', title: '마크다운 → Word', description: '마크다운을 붙여넣거나 파일을 선택해 Word로 받습니다.' },
  { from: 'markdown', to: 'hwpx', route: '/tools/markdown-to-hwpx-batch', target: '한글 (.hwpx ZIP)', title: '마크다운 → 한글', description: '마크다운 파일을 한 개 이상 선택해 HWPX ZIP으로 받습니다.' },
  { from: 'markdown', to: 'pdf', route: '/tools/markdown-to-pdf', target: 'PDF', title: '마크다운 → PDF', description: '미리보기를 확인하고 브라우저 인쇄에서 PDF로 저장합니다.' },
  { from: 'markdown', to: 'xlsx', route: '/tools/markdown-table-to-xlsx', target: '엑셀 (.xlsx)', title: '마크다운 표 → 엑셀', description: '마크다운 표를 편집 가능한 엑셀 파일로 받습니다.' },
  { from: 'excel', to: 'markdown', route: '/tools/xlsx-to-markdown', target: '마크다운 (.md)', title: '엑셀 → 마크다운', description: '엑셀 파일에서 원하는 시트를 선택해 마크다운 표로 받습니다.' },
  { from: 'csv', to: 'markdown', route: '/tools/csv-to-markdown', target: '마크다운 (.md)', title: 'CSV·복사한 셀 → 마크다운', description: 'CSV·TSV 파일이나 붙여넣은 표를 마크다운으로 변환합니다.' },
  { from: 'pptx', to: 'markdown', route: '/tools/pptx-to-markdown', target: '마크다운 (.md)', title: 'PowerPoint → 마크다운', description: '슬라이드 제목·본문·기본 표를 순서대로 읽습니다.' },
  { from: 'image', to: 'text', route: '/tools/image-to-text', target: '텍스트 복사·마크다운 (.md)', title: '이미지 → 텍스트', description: '사진이나 화면 캡처에서 글자를 읽어 복사합니다.' },
] as const satisfies readonly Tool[];

export type CatalogToolRoute = typeof conversionTools[number]['route'];

const outputs: Record<TargetFormat, readonly OutcomeFormat[]> = {
  markdown: ['markdown'], 'markdown-zip': ['markdown'],
  docx: ['docx'], 'docx-zip': ['docx'],
  hwpx: ['hwpx'], 'hwpx-zip': ['hwpx'],
  pdf: ['pdf'], xlsx: ['xlsx'], text: ['text', 'markdown'],
  'ocr-document': ['markdown', 'docx', 'hwpx'],
};

export function findConversionTools(source: string, outcome: string) {
  return conversionTools.filter(tool => (!source || tool.from === source) &&
    (!outcome || outputs[tool.to].some(format => format === outcome)));
}

export function toolsForSource(source: string) {
  return conversionTools.filter(tool => tool.from === source);
}
