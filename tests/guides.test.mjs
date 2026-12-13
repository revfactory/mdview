import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import ts from 'typescript';
async function loadModule(path) {
  const source = readFileSync(new URL(path, import.meta.url), 'utf8');
  const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText;
  return import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`);
}
const { guides, getGuide, guideActionHref, guideMarkdownImportHref, guidePasteHref } = await loadModule('../src/lib/guides.ts');
const { readEntryAction } = await loadModule('../src/lib/entry-actions.ts');
test('every guide has a distinct URL, title and description', () => {
  assert.equal(guides.length, 9);
  for (const field of ['slug', 'title', 'description']) assert.equal(new Set(guides.map((guide) => guide[field])).size, guides.length);
  for (const guide of guides) assert.match(guide.slug, /^[a-z]+(?:-[a-z]+)*$/);
});
test('guide links stay on the current origin and resolve to real actions', () => {
  for (const guide of guides) {
    const href = guideActionHref(guide);
    if (guide.toolHref) {
      assert.equal(guide.action, undefined);
      assert.equal(href, '/tools/mixed-batch-to-markdown');
      continue;
    }
    assert.match(href, /^\/\?/);
    const url = new URL(href, 'https://mdview.kr'); assert.equal(url.origin, 'https://mdview.kr');
    assert.deepEqual(readEntryAction(url.searchParams), { action: guide.action, source: guide.slug });
  }
});
test('the mixed meeting guide links to exactly the public example entry and its real tool', () => {
  const guide = getGuide('meeting-files-to-markdown');
  assert.equal(guideActionHref(guide), '/tools/mixed-batch-to-markdown');
  const sample = guide.sections.find(section => section.id === guide.previewSectionId);
  assert.equal(sample.links[0].href, '/tools/mixed-batch-to-markdown#mixed-batch-example');
  assert.equal(sample.links[0].sameTab, true);
  const converter = readFileSync(new URL('../src/components/growth/local-document-batch.tsx', import.meta.url), 'utf8');
  assert.match(converter, /const exampleId = hwpWordEn \? 'hancom-word-example' : 'mixed-batch-example'/);
  assert.match(converter, /id=\{exampleId\} tabIndex=\{-1\}/);
  assert.equal(guidePasteHref(guide), undefined);
  assert.equal(guideMarkdownImportHref(guide), undefined);
});

test('related links resolve and every guide has substantive task steps', () => {
  for (const guide of guides) {
    assert.equal(getGuide(guide.slug), guide); assert.ok(guide.steps.length >= 4); assert.ok(guide.sections.length >= 3); assert.ok(guide.questions.length >= 2);
    for (const slug of guide.related) { assert.ok(getGuide(slug)); assert.notEqual(slug, guide.slug); }
  }
  assert.equal(getGuide('missing'), undefined);
});

for (const file of ['README.md', 'README.en.md']) {
  const readme = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
  const links = [...readme.matchAll(/\[[^\]]+\]\((https:\/\/(?:www\.)?mdview\.kr\/guides\/[^)\s]+)\)/g)]
    .map(([, href]) => new URL(href));

  test(`${file} directly links to every published guide`, () => {
    for (const { slug } of guides) {
      assert.ok(links.some(url => url.pathname === `/guides/${slug}` && !url.hash), `missing guide: ${slug}`);
    }
  });

  test(`${file} guide links resolve to current pages and sections`, () => {
    for (const url of links) {
      assert.equal(url.search, '', 'guide links must not carry tracking or document data');
      const guide = getGuide(url.pathname.slice('/guides/'.length));
      assert.ok(guide, `unknown guide: ${url.pathname}`);
      if (url.hash) {
        const ids = ['steps', 'questions', ...guide.sections.map((section, index) => section.id ?? `section-${index}`)];
        assert.ok(ids.includes(url.hash.slice(1)), `unknown section: ${url.href}`);
      }
    }
  });
}

test('PDF guide opens the PDF importer with an allowlisted source', () => {
 const guide=getGuide('pdf-to-markdown'); assert.equal(guide.action,'import-pdf');
 assert.equal(guideActionHref(guide),'/?action=import-pdf&source=pdf-to-markdown');
 assert.match(JSON.stringify(guide), /OCR/); assert.match(JSON.stringify(guide), /100MB/);
});

test('the PDF editing guide explains the reader’s selected-page workflow', () => {
  const guide = getGuide('pdf-to-markdown');
  const step = guide.steps.find(({ title }) => title === '읽기 전용 원본에서 변환 시작');
  const reader = readFileSync(new URL('../src/components/features/pdf/pdf-viewer.tsx', import.meta.url), 'utf8');
  for (const label of ['범위', '현재 페이지만', '선택 범위 변환']) {
    assert.ok(step.text.includes(`“${label}”`));
    assert.ok(reader.includes(`>${label}</button>`) || new RegExp(`>\\s*${label}\\s*</button>`).test(reader));
  }
  assert.match(step.text, /한 번에 최대 200페이지.*원본 PDF는 그대로/);
});

test('the canonical HWP guide exposes HWPX support and opens the same browser importer', () => {
  const guide = getGuide('hwp-to-markdown');
  assert.match(guide.title, /HWP·HWPX/);
  assert.match(guide.description, /\.hwpx/);
  assert.match(guide.actionLabel, /HWP·HWPX/);
  assert.equal(guideActionHref(guide), '/?action=import-hwp&source=hwp-to-markdown');
});

test('the HWPX and editor guides allow paste without replacing their original actions', () => {
  for (const [slug, original] of [['markdown-to-hwpx', 'import-markdown'], ['markdown-editor', 'new']]) {
    const guide = getGuide(slug);
    assert.equal(guide.action, original);
    const href = guidePasteHref(guide);
    assert.match(href, /^\/\?/);
    assert.deepEqual(readEntryAction(new URL(href, 'https://www.mdview.kr').searchParams), { action: 'paste-markdown', source: slug });
  }
  assert.equal(guidePasteHref(getGuide('hwp-to-markdown')), undefined);
  assert.match(getGuide('markdown-to-hwpx').description, /ChatGPT/);
  assert.ok(getGuide('markdown-to-hwpx').sections.some(section => section.id === 'chatgpt-to-hwpx' && section.code.includes('| 할 일 |')));
});

test('the existing editor guide adds a same-origin file action without changing other guides or section anchors', () => {
  const guide = getGuide('markdown-editor');
  assert.match(guide.title, /\.md 파일 열기/);
  assert.equal(guide.action, 'new');
  assert.equal(guide.sections[3].id, 'document-storage');
  assert.equal(guide.sections.at(-1).id, 'open-markdown');
  const url = new URL(guideMarkdownImportHref(guide), 'https://mdview.kr');
  assert.equal(url.origin, 'https://mdview.kr');
  assert.deepEqual(readEntryAction(url.searchParams), { action: 'import-markdown', source: guide.slug });
  assert.ok(guides.filter(({ slug }) => slug !== guide.slug).every(other => guideMarkdownImportHref(other) === undefined));
});

test('PDF guide adds a static before/after example without changing old anchors or import', () => {
  const guide = getGuide('pdf-to-markdown');
  assert.equal(guide.previewSectionId, 'conversion-example');
  assert.deepEqual(guide.sections.slice(0, 3).map(({ id }, index) => id ?? `section-${index}`),
    ['section-0', 'section-1', 'section-2']);
  const example = guide.sections.find(section => section.id === guide.previewSectionId);
  assert.match(example.comparison.before, /금요일\n오후까지/);
  assert.match(example.comparison.after, /^# 회의 메모\n\n/);
  assert.match(example.comparison.after, /금요일 오후까지/);
  assert.match(example.comparison.after, /확인한 항목 수: 48$/);
  assert.equal(getGuide('markdown-to-hwpx').previewSectionId, 'chatgpt-to-hwpx');
  assert.ok(guides.filter(({ slug }) => !['pdf-to-markdown', 'markdown-to-hwpx', 'hwp-to-markdown', 'meeting-files-to-markdown'].includes(slug)).every(other => other.previewSectionId === undefined));
});


test('HWP to PDF guide opens the HWP importer and distinguishes editable content from original layout', () => {
  const guide = getGuide('hwp-to-pdf');
  assert.equal(guideActionHref(guide), '/?action=import-hwp&source=hwp-to-pdf');
  assert.match(guide.summary, /원본의 페이지 모양을 그대로 보존하는 변환은 아닙니다/);
  assert.ok(guide.sections.some(section => section.id === 'original-layout'));
  assert.ok(guide.sections.some(section => section.id === 'no-print-menu' && section.paragraphs.join(' ').includes('페이지로 나뉜')));
});

test('HWP guide uses a separate static example while preserving the existing actual-file action and anchors', () => {
  const guide = getGuide('hwp-to-markdown');
  assert.equal(guide.previewSectionId, 'hwpx-conversion-example');
  assert.deepEqual(guide.sections.slice(0, 3).map(({ id }, index) => id ?? `section-${index}`),
    ['section-0', 'section-1', 'section-2']);
  const example = guide.sections.find(section => section.id === guide.previewSectionId);
  assert.equal(example.hwpxExample, true);
  assert.equal(example.comparison, undefined);
  assert.match(example.paragraphs.join(' '), /제목은 일반 문장/);
  assert.match(example.paragraphs.join(' '), /단순한 표는 마크다운 표/);
  assert.match(example.paragraphs.join(' '), /복합 표는 HTML 표/);
  assert.ok(guide.steps.some(step => step.text.includes('편집 목록에 추가하지 않고')));
  assert.equal(guideActionHref(guide), '/?action=import-hwp&source=hwp-to-markdown');
});


test('the HWPX guide prioritizes copied answers but keeps the separate Markdown file action', () => {
  const guide = getGuide('markdown-to-hwpx');
  assert.equal(guide.preferPaste, true);
  assert.match(guide.pasteLabel, /복사한 답변/);
  assert.match(guide.summary, /파일을 먼저 만들 필요가 없습니다/);
  assert.equal(guidePasteHref(guide), '/?action=paste-markdown&source=markdown-to-hwpx');
  assert.equal(guideActionHref(guide), '/?action=import-markdown&source=markdown-to-hwpx');
  assert.deepEqual(guides.filter(other => other.preferPaste).map(other => other.slug), [guide.slug]);
});

test('the Markdown batch guide exposes the one-step chooser and honest backup limits', () => {
  const guide = getGuide('markdown-batch-import');
  assert.equal(guideActionHref(guide), '/?action=import-markdown-batch&source=markdown-batch-import');
  assert.ok(getGuide('markdown-editor').related.includes(guide.slug));
  assert.match(JSON.stringify(guide), /50개.*1 MB.*8 MB/);
  assert.match(JSON.stringify(guide), /직접 복원은 지원하지 않습니다/);
});


test('the Hancom-to-Notebook guide sends readers to local conversion and official desktop instructions', () => {
  const guide = getGuide('meeting-files-to-markdown');
  const notebook = guide.sections.find(section => section.id === 'hancom-to-notebook');
  assert.ok(notebook);
  assert.match(notebook.title, /HWP·HWPX.*Gemini Notebook/);
  assert.deepEqual(notebook.links.map(({ href, sameTab }) => [href, !!sameTab]), [
    ['/tools/mixed-batch-to-markdown', true],
    ['https://support.google.com/gemininotebook/answer/16215270?co=GENIE.Platform%3DDESKTOP&hl=ko', false],
  ]);
  assert.match(notebook.paragraphs.join(' '), /각각 추가.*별도 업로드/);
  const linkedTool = readFileSync(new URL('../src/app/(ko)/tools/mixed-batch-to-markdown/page.tsx', import.meta.url), 'utf8');
  assert.match(linkedTool, /\/guides\/meeting-files-to-markdown#hancom-to-notebook/);
});

test('the English README uses one direct English entry for each promoted conversion and labels the Korean editor separately', () => {
  const readme = readFileSync(new URL('../README.en.md', import.meta.url), 'utf8');
  const english = readme.split('## 🖼 Use MDView online')[1].split('### Korean editor and guides')[0];
  const links = [...english.matchAll(/\[[^\]]+\]\((https:\/\/(?:www\.)?mdview\.kr[^)\s]+)\)/g)]
    .map(([, href]) => new URL(href));
  assert.ok(links.length > 15);
  for (const { pathname } of links) assert.match(pathname, /^\/en(?:\/|$)/);
  for (const path of ['markdown-batch-to-hwpx', 'csv-to-markdown', 'mixed-batch-to-markdown', 'pdf-to-markdown', 'markdown-to-pdf']) {
    const direct = links.filter(link => link.pathname === `/en/tools/${path}`);
    assert.equal(direct.length, 1, path);
    assert.equal(direct[0].searchParams.get('utm_campaign'), 'mdview_readme');
    assert.ok(direct[0].searchParams.get('utm_content')?.startsWith('english_'));
  }
  assert.match(readme, /### Korean editor and guides[\s\S]+\[Open the Korean editor\]/);
});
