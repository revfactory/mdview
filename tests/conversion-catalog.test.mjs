import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';

const source = readFileSync(new URL('../src/lib/conversion-catalog.ts', import.meta.url), 'utf8');
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext } }).outputText;
const { conversionTools, sourceFormats, toolsForSource, outcomeFormats, findConversionTools, searchConversionTools } = await import('data:text/javascript;base64,' + Buffer.from(js).toString('base64'));

test('each supported conversion has a unique format pair and a real product route', () => {
  assert.equal(new Set(conversionTools.map(x => x.route)).size, conversionTools.length);
  assert.equal(new Set(conversionTools.map(x => x.from + ':' + x.to)).size, conversionTools.length);
  for (const { id } of sourceFormats) assert.ok(toolsForSource(id).length);
  for (const { route } of conversionTools) {
    if (route.startsWith('/tools/')) assert.ok(existsSync(new URL('../src/app/(ko)' + route + '/page.tsx', import.meta.url)), route);
    else assert.fail('Expected an interactive tool at ' + route);
  }
});

test('source filtering does not offer unsupported formats or send scans to a text-only PDF tool', () => {
  assert.deepEqual(toolsForSource('docx').map(x => x.route), ['/tools/docx-to-hwpx','/tools/docx-batch-to-hwpx','/tools/docx-batch-to-markdown','/tools/docx-to-markdown']);
  assert.deepEqual(toolsForSource('scan').map(x => x.route), ['/tools/scanned-pdf-to-markdown']);
  assert.deepEqual(toolsForSource('pdf').map(x => x.route), ['/tools/pdf-to-hwpx','/tools/pdf-batch-to-hwpx','/tools/pdf-to-docx','/tools/pdf-batch-to-docx','/tools/pdf-to-markdown','/tools/pdf-batch-to-markdown']);
  assert.deepEqual(toolsForSource('unknown'), []);
  assert.match(toolsForSource('scan')[0].target, /\.hwpx.*\.docx.*\.md/);
});

test('HWP Word ZIP is discoverable without replacing single Word or Markdown conversion', () => {
  assert.deepEqual(toolsForSource('hanword').map(x=>x.route), [
    '/tools/hwp-to-docx', '/tools/hwp-batch-to-docx', '/tools/hwp-batch', '/tools/hwp-to-pdf',
  ]);
});

test('outcome-only and combined filtering keeps individual, ZIP, and real OCR outputs discoverable', () => {
  assert.deepEqual(findConversionTools('', ''), conversionTools);
  for (const output of outcomeFormats) assert.ok(findConversionTools('', output.id).length);
  assert.deepEqual(findConversionTools('pdf', 'docx').map(x => x.route), [
    '/tools/pdf-to-docx', '/tools/pdf-batch-to-docx',
  ]);
  for (const out of ['hwpx', 'docx', 'markdown'])
    assert.deepEqual(findConversionTools('scan', out).map(x => x.route), ['/tools/scanned-pdf-to-markdown']);
  for (const out of ['text', 'markdown'])
    assert.deepEqual(findConversionTools('image', out).map(x => x.route), ['/tools/image-to-text']);
  assert.deepEqual(findConversionTools('image', 'xlsx'), []);
  assert.deepEqual(findConversionTools('pdf', 'arbitrary-output'), []);
  assert.deepEqual(findConversionTools('unknown-source', 'docx'), []);
});

test('task search respects direction, compatible format filters and published routes', () => {
  const routes = (query, from, to) => searchConversionTools(query, from, to).map(tool => tool.route);
  for (const query of ['PDF → Word', 'ＰＤＦ -> Ｗｏｒｄ', 'pdf TO 워드', 'PDF에서 Word로']) {
    assert.deepEqual(routes(query), ['/tools/pdf-to-docx', '/tools/pdf-batch-to-docx']);
  }
  assert.deepEqual(routes('Word → PDF'), []);
  assert.deepEqual(routes('PDF → Word', 'scan'), []);
  assert.deepEqual(routes('PDF → Word', 'pdf', 'markdown'), []);
  assert.deepEqual(routes('스캔 PDF → 마크다운'), ['/tools/scanned-pdf-to-markdown']);
});

test('task search finds aliases and preserves no-query filtering without guessing an unrelated destination', () => {
  assert.equal(searchConversionTools('엑셀 마크다운')[0].route, '/tools/xlsx-to-markdown');
  assert.equal(searchConversionTools('한글 → PDF'.normalize('NFD'))[0].route, '/tools/hwp-to-pdf');
  assert.equal(searchConversionTools('회의자료')[0].route, '/tools/mixed-batch-to-markdown');
  assert.deepEqual(searchConversionTools('OCR').map(tool => tool.route).sort(),
    ['/tools/image-to-text', '/tools/scanned-pdf-to-markdown']);
  assert.deepEqual(searchConversionTools('   ', 'pdf', 'docx'), findConversionTools('pdf', 'docx'));
  assert.deepEqual(searchConversionTools('unsupported arbitrary query'), []);
});


test('copyable text filter includes direct PDF extraction, Markdown plain text and OCR, not ZIP or Word outputs', () => {
  const routes = (from, to) => findConversionTools(from, to).map(x => x.route);
  assert.deepEqual(routes('', 'text'), [
    '/tools/pdf-to-markdown', '/tools/scanned-pdf-to-markdown', '/tools/markdown-to-text', '/tools/image-to-text',
  ]);
  assert.deepEqual(routes('pdf', 'text'), ['/tools/pdf-to-markdown']);
});

test('plain-language extraction search offers the matching PDF or image tool and respects filters', () => {
  const routes = (query, from, to) => searchConversionTools(query, from, to).map(x => x.route);
  for (const query of ['PDF에서 글자 추출', 'ＰＤＦ 글자 추출', 'PDF에서 텍스트를 복사하기']) {
    assert.deepEqual(routes(query), ['/tools/pdf-to-markdown', '/tools/scanned-pdf-to-markdown']);
  }
  assert.deepEqual(routes('스캔 PDF에서 글자 추출'), ['/tools/scanned-pdf-to-markdown']);
  assert.deepEqual(routes('텍스트 PDF 글자 추출'), ['/tools/pdf-to-markdown']);
  assert.match(searchConversionTools('PDF에서 글자 추출')[0].title, /^텍스트 PDF/);
  assert.deepEqual(routes('사진에서 글자 추출'), ['/tools/image-to-text']);
  assert.deepEqual(routes('PDF에서 글자 추출', 'scan', 'text'), ['/tools/scanned-pdf-to-markdown']);
  assert.deepEqual(routes('PDF에서 글자 추출', 'image', 'text'), []);
  assert.deepEqual(routes('PDF에서 글자 추출', '', 'xlsx'), []);
  assert.deepEqual(routes('Word에서 글자 추출'), []);
});

test('cloud brand names can be a source for downloaded Hancom files, not a destination', () => {
  const routes = (query, from, to) => searchConversionTools(query, from, to).map(x => x.route);
  const word = ['/tools/hwp-to-docx', '/tools/hwp-batch-to-docx'];
  for (const query of ['한컴독스에서 Word로 변환', '한컴오피스 클라우드에서 Word로 변환',
    '한컴오피스클라우드 -> ＤＯＣＸ', '한컴오피스 클라우드 → 워드'.normalize('NFD')]) {
    assert.deepEqual(routes(query), word, query);
    assert.deepEqual(routes(query, 'hanword', 'docx'), word);
    assert.deepEqual(routes(query, 'pdf', 'docx'), []);
    assert.deepEqual(routes(query, '', 'markdown'), []);
  }
  for (const query of ['한컴오피스클라우드 → 마크다운', '한컴독스 to MD', '한컴오피스 클라우드에서 Markdown으로 저장']) {
    assert.deepEqual(routes(query, 'hanword', 'markdown'), ['/tools/hwp-batch'], query);
  }
  for (const query of ['한컴독스 → PDF', '한컴오피스 클라우드에서 PDF로 저장',
    '한컴오피스클라우드 -> ＰＤＦ', '한컴오피스 클라우드 → PDF'.normalize('NFD')]) {
    assert.deepEqual(routes(query), ['/tools/hwp-to-pdf'], query);
    assert.deepEqual(routes(query, 'hanword', 'pdf'), ['/tools/hwp-to-pdf'], query);
    assert.deepEqual(routes(query, 'pdf', 'pdf'), [], query);
    assert.deepEqual(routes(query, 'hanword', 'docx'), [], query);
  }
  for (const query of ['한컴독스', '한컴오피스 클라우드', '한컴독스 워드',
    '한컴독스 → Word 업로드', '한컴오피스 클라우드 → PDF 업로드',
    'PDF → 한컴독스', 'PDF → 한컴오피스 클라우드', 'Word → 한컴오피스 클라우드']) {
    assert.deepEqual(routes(query), [], query);
  }
  assert.deepEqual(routes('한글 → Word'), word);
  assert.deepEqual(routes('Word → 한글'), ['/tools/docx-to-hwpx', '/tools/docx-batch-to-hwpx']);
});

test('Korean directional Markdown Word search separates one document from a batch', () => {
  for (const query of ['여러 마크다운 → Word', '마크다운 → 워드 일괄', 'md to docx ZIP']) {
    assert.deepEqual(searchConversionTools(query).map(x => x.route), ['/tools/markdown-batch-to-docx'], query);
  }
  assert.deepEqual(searchConversionTools('마크다운 → Word').map(x => x.route), ['/tools/markdown-to-docx']);
  assert.ok(!searchConversionTools('여러 마크다운 → ZIP').some(x => x.route === '/tools/markdown-batch-to-docx'));
});

test('Obsidian searches lead to the local Word tool and honor format filters', () => {
  const hit = (query, source, outcome) => searchConversionTools(query, source, outcome).map(x => x.route);
  for (const query of ['옵시디언 → Word', '옵시디언 노트를 워드로 변환', '옵시디언에서 DOCX로 저장', 'Obsidian 노트 워드'])
    assert.deepEqual(hit(query), ['/tools/markdown-to-docx'], query);
  for (const query of ['옵시디언 노트 여러 개 → Word', '옵시디언에서 Word 일괄 변환', '옵시디언 노트를 워드로 일괄 변환'])
    assert.deepEqual(hit(query), ['/tools/markdown-batch-to-docx'], query);
  for (const query of ['워드 → 옵시디언', '옵시디언 볼트 → Word', '옵시디언 노트를 하나의 워드로 변환', '옵시디언 → Word PDF'])
    assert.deepEqual(hit(query), [], query);
  assert.deepEqual(hit('옵시디언 → Word', 'pdf', 'docx'), []);
  assert.deepEqual(hit('옵시디언 → Word', 'markdown', 'xlsx'), []);
});

test('Korean HTML searches keep source conversion and offline export distinct', () => {
  assert.deepEqual(findConversionTools('markdown', 'html').map(x => x.route), ['/tools/markdown-viewer']);
  for (const query of ['마크다운에서 HTML로', '마크다운 HTML로 저장', 'md → html']) {
    assert.deepEqual(searchConversionTools(query).map(x => x.route), ['/tools/markdown-viewer'], query);
  }
  assert.deepEqual(searchConversionTools('HTML → 마크다운').map(x => x.route), ['/tools/html-to-markdown']);
  assert.deepEqual(searchConversionTools('HTML 소스를 마크다운으로 변환').map(x => x.route), ['/tools/html-to-markdown']);
  assert.deepEqual(searchConversionTools('HTML 마크다운으로 저장').map(x => x.route), ['/tools/html-to-markdown']);
  assert.deepEqual(searchConversionTools('Word → HTML'), []);
});

test('bulk table files and CSV with office documents route to mixed ZIP without stealing single CSV', () => {
  assert.deepEqual(searchConversionTools('CSV 일괄 → 마크다운 ZIP').map(x => x.route), ['/tools/mixed-batch-to-markdown']);
  assert.deepEqual(searchConversionTools('PDF CSV → 마크다운').map(x => x.route), ['/tools/mixed-batch-to-markdown']);
  assert.deepEqual(searchConversionTools('TSV → 마크다운').map(x => x.route), ['/tools/csv-to-markdown']);
});


test('Korean catalog routes photo-to-Word requests to image OCR, without promising other document formats', () => {
  const routes = (query, from, to) => searchConversionTools(query, from, to).map(tool => tool.route);
  assert.deepEqual(findConversionTools('image', 'docx').map(tool => tool.route), ['/tools/image-to-text']);
  for (const query of ['사진에서 워드로', '캡처 → DOCX', '이미지 Word', 'WebP → Word']) {
    assert.deepEqual(routes(query), ['/tools/image-to-text'], query);
  }
  for (const query of ['사진 → 한글', '사진 → PDF', 'Word → 사진']) assert.deepEqual(routes(query), [], query);
  assert.deepEqual(routes('사진 → Word', 'scan'), []);
  assert.deepEqual(routes('사진 → Word', '', 'text'), ['/tools/image-to-text']);
  assert.match(findConversionTools('image', 'docx')[0].description, /인식 신뢰도가 충분하면/);
});

test('Korean Hancom reading queries reach the local preview, not a file conversion', () => {
  for (const query of ['한글 뷰어', '온라인 HWP·HWPX 뷰어', 'hwpx 파일 열기', '한글 문서를 읽기', 'hwp 미리 보기',
    '한글 파일 모바일에서 열기', '한글 파일 뷰어 온라인', '한글 프로그램 없이 열기',
    'HWPX 파일을 설치 없이 열기', '설치 없이 HWPX 열기', 'HWP 파일 아이폰에서 열기', '한글 파일 온라인 뷰어',
    '브라우저에서 HWP 열기', 'hwp를 한글 없이 열기', '한글 파일을 읽기 전용으로 열기',
    '.HWPX 모바일에서 열기', '한글 문서 pdf로 저장', 'HWP 파일을 PDF로 인쇄']) {
    assert.deepEqual(searchConversionTools(query).map(x => x.route), ['/tools/hwp-to-pdf'], query);
  }
  assert.deepEqual(searchConversionTools('한글 뷰어', 'docx'), []);
  assert.deepEqual(searchConversionTools('한글 뷰어', '', 'docx'), []);
  assert.deepEqual(searchConversionTools('hwp → word').map(x => x.route), ['/tools/hwp-to-docx', '/tools/hwp-batch-to-docx']);
  for (const query of ['한컴 뷰어 원본 서식', 'HWP 뷰어 다운로드', 'HWP를 수정해서 원본으로 저장',
    '아이폰에서 HWP 앱 다운로드', '한글 없이 열기', 'HWP 파일을 PDF로 업로드', 'HWP 파일 모바일에서 열기 비밀번호 제거']) {
    assert.deepEqual(searchConversionTools(query), [], query);
  }
  assert.ok(!searchConversionTools('PDF 파일을 한글로 변환').some(x => x.route === '/tools/hwp-to-pdf'));
});

test('CSV and TSV can be found as an Excel output without reversing the task', () => {
  assert.deepEqual(findConversionTools('csv', 'xlsx').map(x => x.route), ['/tools/csv-to-xlsx']);
  assert.deepEqual(searchConversionTools('CSV를 엑셀로').map(x => x.route), ['/tools/csv-to-xlsx']);
  assert.deepEqual(searchConversionTools('TSV → XLSX').map(x => x.route), ['/tools/csv-to-xlsx']);
  assert.deepEqual(findConversionTools('excel', 'xlsx'), []);
});

test('copying a table to Excel finds paste-enabled XLSX without masking other formats', () => {
  const routes = (query, from, to) => searchConversionTools(query, from, to).map(tool => tool.route);
  for (const query of ['복사한 표를 엑셀로', '표 붙여넣기 엑셀', '붙여넣은 CSV → XLSX', '셀을 붙여넣어 엑셀로 변환', '복사한 표 XLSX로 저장']) {
    assert.deepEqual(routes(query), ['/tools/csv-to-xlsx'], query);
  }
  assert.deepEqual(routes('복사한 표를 엑셀로', 'pdf', 'xlsx'), []);
  assert.deepEqual(routes('복사한 표를 엑셀로', 'csv', 'markdown'), []);
  assert.deepEqual(routes('마크다운 표 → 엑셀'), ['/tools/markdown-table-to-xlsx']);
  assert.deepEqual(routes('엑셀 → csv'), []);
  for (const unsupported of ['복사한 HTML 표를 엑셀로', '여러 파일을 붙여넣어 엑셀 ZIP']) {
    assert.ok(!routes(unsupported).includes('/tools/csv-to-xlsx'), unsupported);
  }
});

test('directional Korean batch requests reach an existing ZIP workflow, not a single-file or reversed tool', () => {
  const hit = (query, source, outcome) => searchConversionTools(query, source, outcome).map(x => x.route);
  for (const [query, path] of [
    ['PDF → Word ZIP', 'pdf-batch-to-docx'],
    ['텍스트 PDF 여러 개를 Word로 일괄 변환', 'pdf-batch-to-docx'],
    ['여러 PDF → 한글', 'pdf-batch-to-hwpx'],
    ['PDF에서 마크다운 ZIP으로 저장', 'pdf-batch-to-markdown'],
    ['Word 파일을 한글로 일괄 변환', 'docx-batch-to-hwpx'],
    ['한글 파일 여러 개를 워드로 변환', 'hwp-batch-to-docx'],
    ['DOCX → 마크다운 일괄', 'docx-batch-to-markdown'],
    ['여러 HWPX → 마크다운 ZIP', 'hwp-batch'],
    ['마크다운 파일 여러 개를 한글로 변환', 'markdown-to-hwpx-batch'],
  ]) assert.deepEqual(hit(query), ['/tools/' + path], query);
  for (const query of ['PDF → ZIP', '스캔 PDF → Word ZIP', '여러 doc → HWPX', '워드 → PDF ZIP', 'CSV → 엑셀 ZIP', '텍스트 → Word ZIP']) {
    assert.deepEqual(hit(query), [], query);
  }
  assert.deepEqual(hit('PDF → Word ZIP', 'scan', 'docx'), []);
  assert.deepEqual(hit('PDF → Word ZIP', 'pdf', 'hwpx'), []);
  assert.deepEqual(hit('PDF → Word ZIP', 'pdf', 'docx'), ['/tools/pdf-batch-to-docx']);
  assert.deepEqual(hit('PDF → Word'), ['/tools/pdf-to-docx', '/tools/pdf-batch-to-docx']);
});

test('Writer ODT is distinct from Word and points only to its implemented converter', () => {
  assert.deepEqual(toolsForSource('odt').map(tool => tool.route), ['/tools/odt-to-markdown']);
  assert.deepEqual(searchConversionTools('리브레오피스 odt 마크다운').map(tool => tool.route), ['/tools/odt-to-markdown']);
});

test('Markdown to PowerPoint appears as a separate directional task and outcome', () => {
  const found = ['/tools/markdown-to-pptx'];
  for (const query of ['마크다운 → 파워포인트', '마크다운을 파워포인트로 변환', 'md to pptx']) {
    assert.deepEqual(searchConversionTools(query).map(t=>t.route), found);
  }
  assert.deepEqual(findConversionTools('markdown','pptx').map(t=>t.route), found);
  assert.deepEqual(searchConversionTools('파워포인트 → 마크다운').map(t=>t.route), ['/tools/pptx-to-markdown']);
  assert.deepEqual(searchConversionTools('마크다운 → 파워포인트','docx'), []);
});

test('Markdown to plain text is directional and does not claim reverse conversion', () => {
  const found = ['/tools/markdown-to-text'];
  for (const query of ['마크다운을 일반 텍스트로 변환', '마크다운 → 일반 텍스트', 'md to txt']) {
    assert.deepEqual(searchConversionTools(query).map(tool => tool.route), found);
  }
  assert.deepEqual(findConversionTools('markdown','text').map(tool => tool.route), found);
  assert.deepEqual(searchConversionTools('txt → 마크다운').map(tool => tool.route), []);
});

test('TXT file requests distinguish actual downloads from copied PDF text', () => {
  const routes = query => searchConversionTools(query).map(tool => tool.route);
  assert.deepEqual(routes('PDF → TXT'), []);
  assert.deepEqual(routes('스캔 PDF → TXT'), []);
  for (const query of ['사진 → TXT', 'JPG to .txt', '이미지를 TXT로 저장']) {
    assert.deepEqual(routes(query), ['/tools/image-to-text'], query);
  }
  assert.deepEqual(findConversionTools('', 'txt').map(tool => tool.route), ['/tools/markdown-to-text','/tools/markdown-to-text#markdown-text-batch','/tools/image-to-text']);
  assert.deepEqual(findConversionTools('pdf','txt').map(tool => tool.route), []);
  assert.deepEqual(routes('PDF에서 글자 추출'), ['/tools/pdf-to-markdown','/tools/scanned-pdf-to-markdown']);
});

test('explicit different local formats reach mixed Markdown rather than no result', () => {
  const routes = (query, source, outcome) => searchConversionTools(query, source, outcome).map(x => x.route);
  const mixed = ['/tools/mixed-batch-to-markdown'];
  for (const q of ['HWPX + XLSX → Markdown ZIP', '한글과 엑셀 → 마크다운', 'PDF·PPTX → 마크다운 ZIP', 'Word와 PDF → md', 'ODT, XLSX → 마크다운', 'HWPX ODS → 마크다운'])
    assert.deepEqual(routes(q), mixed, q);
  for (const q of ['HWP·HWPX → 마크다운 ZIP', '엑셀 XLSX → 마크다운 ZIP', 'HWPX XLSX → PDF', '스캔 PDF XLSX → 마크다운'])
    assert.ok(!routes(q).includes(mixed[0]), q);
  assert.deepEqual(routes('HWPX XLSX → Markdown ZIP', 'excel'), []);
  assert.deepEqual(routes('HWPX XLSX → Markdown ZIP', '', 'pdf'), []);
  assert.deepEqual(routes('HWPX XLSX → Markdown ZIP', 'mixed-documents', 'markdown'), mixed);
});

test('natural Korean object and destination particles preserve the exact conversion direction', () => {
  const routes = (query, from, to) => searchConversionTools(query, from, to).map(tool => tool.route);
  const equalDirection = [
    ['한글 파일을 PDF로 저장하기', '한글 → PDF'],
    ['PDF를 한글로 변환', 'PDF → 한글'],
    ['PDF 파일을 워드로 바꾸기', 'PDF → 워드'],
    ['마크다운 파일을 TXT로 저장', '마크다운 → TXT'],
    ['PDF와 워드를 마크다운으로 변환', 'PDF와 워드 → 마크다운'],
    ['엑셀 파일을 마크다운으로 변환', '엑셀 → 마크다운'],
    ['사진을 TXT로 저장', '사진 → TXT'],
    ['한글을 PDF로바꾸기', '한글 → PDF'],
  ];
  for (const [query, arrow] of equalDirection) assert.deepEqual(routes(query), routes(arrow), query);
  for (const query of ['워드 파일을 PDF로 변환', 'TXT를 사진으로 저장', 'PDF를 한컴독스로 업로드', '한글을 PDF로 공유하기']) {
    assert.deepEqual(routes(query), [], query);
  }
  assert.deepEqual(routes('PDF 파일을 워드로 변환', 'hanword'), []);
});

test('Korean selected-PDF-page intent reaches the single range-capable converter', () => {
  const cases = [
    ['PDF 2~3페이지만 워드로', '/tools/pdf-to-docx'],
    ['PDF에서 2-3쪽만 한글로 변환', '/tools/pdf-to-hwpx'],
    ['텍스트 PDF ５페이지 마크다운으로', '/tools/pdf-to-markdown'],
    ['PDF 특정 페이지를 워드로', '/tools/pdf-to-docx'],
    ['PDF 파일에서 2–3 페이지 .docx로 변환해 줘', '/tools/pdf-to-docx'],
  ];
  for (const [query, route] of cases) assert.deepEqual(searchConversionTools(query).map(x => x.route), [route], query);
  for (const query of ['PDF 0페이지만 워드로', 'PDF 3~2페이지만 워드로', '여러 PDF 2쪽만 워드로', '스캔 PDF 2쪽만 워드로', 'PDF 2쪽만 HWP로', 'PDF 2쪽만 파워포인트로'])
    assert.deepEqual(searchConversionTools(query).map(x => x.route), [], query);
  assert.deepEqual(searchConversionTools(cases[0][0], 'scan', 'docx'), []);
  assert.deepEqual(searchConversionTools(cases[0][0], 'pdf', 'hwpx'), []);
  assert.deepEqual(searchConversionTools(cases[0][0], 'pdf', 'docx').map(x => x.route), [cases[0][1]]);
});

test('Korean Marp searches reach editable slides without implying theme import', () => {
  const routes = (q, source = '', outcome = '') => searchConversionTools(q, source, outcome).map(x=>x.route);
  for (const q of ['Marp → 파워포인트', 'Marp to PowerPoint', '마프 발표 초안을 편집 가능한 파워포인트로 변환', 'Marp 슬라이드에서 PPTX로 저장']) {
    assert.deepEqual(routes(q), ['/tools/markdown-to-pptx'], q);
  }
  for (const q of ['Marp 테마', 'PPTX에서 Marp', 'Marp에서 PDF', 'Marp → PPTX 테마 유지']) assert.deepEqual(routes(q), [], q);
  assert.deepEqual(routes('Marp → 파워포인트', 'pdf'), []);
});

test('copied AI answer intent finds Korean TXT conversion without broadening formats', () => {
  const routes = (query, from, to) => searchConversionTools(query, from, to).map(tool => tool.route);
  for (const query of ['챗GPT 답변을 TXT로 저장', '복사한 AI 응답 일반 텍스트로', 'ChatGPT 마크다운 → .txt', '챗지피티 답변을 일반 텍스트로 변환하기']) {
    assert.deepEqual(routes(query), ['/tools/markdown-to-text'], query);
  }
  for (const query of ['챗GPT 대화 기록을 TXT로 저장', 'AI 답변 이미지 포함 TXT로', 'AI 답변을 워드로 저장', 'TXT를 AI 답변으로', 'AI 답변을 TXT와 PDF로 저장']) {
    assert.ok(!routes(query).includes('/tools/markdown-to-text'), query);
  }
  assert.deepEqual(routes('챗GPT 답변을 TXT로 저장', 'pdf'), []);
  assert.deepEqual(routes('챗GPT 답변을 TXT로 저장', '', 'docx'), []);
});

test('TXT plus another supported document family routes only to the mixed Markdown converter', () => {
  for (const query of ['TXT와 PDF를 마크다운으로', 'Word와 TXT → 마크다운 ZIP', '한글 및 TXT → MD']) {
    assert.deepEqual(searchConversionTools(query).map(x => x.route), ['/tools/mixed-batch-to-markdown'], query);
  }
  for (const query of ['스캔 PDF와 TXT → 마크다운', 'TXT와 ZIP → 마크다운', 'TXT와 PDF → Word']) {
    assert.ok(!searchConversionTools(query).some(x => x.from === 'mixed-documents'), query);
  }
});

test('multiple Markdown files to TXT resolves to the ZIP section, not the single converter', () => {
  const batch = '/tools/markdown-to-text#markdown-text-batch';
  for (const query of ['여러 마크다운 → TXT', '마크다운을 TXT로 일괄 변환', '마크다운 파일 TXT 일괄 변환', 'batch md to txt zip']) {
    assert.deepEqual(searchConversionTools(query).map(tool => tool.route), [batch], query);
  }
  assert.ok(!searchConversionTools('TXT → 마크다운 ZIP').some(tool => tool.route === batch));
  assert.ok(!searchConversionTools('마크다운 → TXT','docx').some(tool => tool.route === batch));
  assert.ok(!findConversionTools('markdown','text').some(tool => tool.route === batch));
});

test('JSON array conversion is discoverable without implying reverse or spreadsheet conversion', () => {
  const routes = q => searchConversionTools(q).map(tool => tool.route);
  assert.deepEqual(routes('JSON → 마크다운 표'), ['/tools/json-to-markdown']);
  assert.deepEqual(routes('JSON을 마크다운 표로 변환'), ['/tools/json-to-markdown']);
  assert.deepEqual(routes('마크다운 → JSON'), []);
  assert.deepEqual(routes('JSON → 엑셀'), []);
});

test('Korean tool search finds JSON Lines only for a supported direction and active filters', () => {
  const routes = (q, source, outcome) => searchConversionTools(q, source, outcome).map(x => x.route);
  for (const q of ['.JSONL → 마크다운 표', 'NDJSON을 마크다운 표로 변환', 'JSON Lines → Markdown']) {
    assert.deepEqual(routes(q), ['/tools/json-to-markdown'], q);
    assert.deepEqual(routes(q, 'csv'), [], q);
  }
  for (const q of ['마크다운 → NDJSON', 'NDJSON → CSV', '여러 JSONL → 마크다운 ZIP']) assert.deepEqual(routes(q), [], q);
});
