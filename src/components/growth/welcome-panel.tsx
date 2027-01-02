'use client';

import Link from 'next/link';
import { lazy, Suspense, useCallback, useRef, useState, type DragEvent } from 'react';
import { createPortal } from 'react-dom';
import { ArrowRight, FilePlus2, FileText, FolderOpen, FileType2, Image as ImageIcon, ScanText } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Modal } from '@/components/ui/modal';
import { ErrorBoundary } from '@/components/ui/error-boundary';
import { analytics } from '@/lib/analytics';
import type { EntryAction } from '@/lib/entry-actions';
import { hasLocalFiles, readLocalFileDrop } from '@/lib/local-file-drop';
import { DOCX_MAX_BYTES } from '@/lib/docx-package';
import { TABLE_MAX_BYTES, XLSX_FILE_LIMIT } from '@/lib/table-file-limits';
import { HWP_BATCH_MAX_FILE_BYTES, HwpBatchLimitError, validateHwpBatch } from '@/lib/hwp-batch';
import { isPdfFileName, validatePdfFileMeta } from '@/lib/pdf-file';
import { MARKDOWN_BATCH_LIMITS, MarkdownBatchError, validateMarkdownBatchFiles } from '@/lib/markdown-batch-import';
import { isMixedMarkdownConvertible, isMixedMarkdownSource, MIXED_MARKDOWN_ACCEPT } from '@/lib/mixed-markdown-source';
import { PasteMarkdownForm } from './paste-markdown-form';
import { SiteInfoLinks } from './site-footer';
import { useToolFavoritesSnapshot } from './tool-favorites-storage';

interface WelcomePanelProps {
  onStart: (action: EntryAction) => void;
  onPasteMarkdown: (markdown: string) => Promise<void>;
  onWelcomeMarkdownFile: (file: File) => void;
  onDropMarkdownBatch: (files: readonly File[]) => void;
  onWelcomePdfFile: (file: File) => void;
  onWelcomeHwpFile: (file: File, autoRead: boolean) => void;
}
const homeDropMax = 8 * 1024 * 1024;
const WelcomeDocxConverter = lazy(() => import('./welcome-docx-converter'));
const WelcomeOdsConverter = lazy(() => import('./welcome-ods-converter'));
const WelcomeMixedConverter = lazy(() => import('./welcome-mixed-converter'));
const WelcomeFavorites = lazy(() => import('./welcome-favorites').then(module => ({ default: module.WelcomeFavorites })));

function SavedToolLinks() {
  const saved = useToolFavoritesSnapshot('ko');
  return saved && saved !== '[]' && saved.length <= 4096
    ? <Suspense fallback={null}><WelcomeFavorites /></Suspense> : null;
}

const guides = [
  { href: '/tools/markdown-viewer', title: '마크다운 파일 미리보기', description: '편집기에 저장하지 않고 제목·표·코드 확인하기' },
  { href: '/guides/hwp-to-markdown', title: 'HWP·HWPX → 마크다운', description: '한글 파일을 열고, 편집 가능한 문서로 정리하기' },
  { href: '/guides/hwp-to-pdf', title: '한글 HWP·HWPX → PDF', description: '한글 문서를 수정한 뒤 브라우저에서 PDF로 저장하기' },
  { href: '/guides/markdown-to-hwpx', title: '마크다운 → 한글 HWPX', description: '작성한 글을 한글에서 열 수 있는 파일로 내보내기' },
  { href: '/guides/pdf-to-markdown', title: 'PDF → 마크다운', description: '텍스트가 있는 PDF를 열고 편집 가능한 마크다운으로 변환하기' },
  { href: '/tools/markdown-to-pdf', title: '마크다운 → PDF', description: '붙여넣거나 파일을 열어 브라우저 인쇄 창에서 PDF로 저장하기' },
  { href: '/guides/markdown-editor', title: '마크다운 에디터 사용법', description: '문법을 몰라도 시작하는 편집과 자동저장 안내' },
];
const ocrTools = [
  { href: '/tools/image-to-text', source: 'image', label: '사진·캡처 글자 추출', icon: ImageIcon },
  { href: '/tools/scanned-pdf-to-markdown', source: 'scanned_pdf', label: '스캔 PDF 글자 추출', icon: ScanText },
] as const;

export function WelcomePanel({ onStart, onPasteMarkdown, onWelcomeMarkdownFile, onDropMarkdownBatch, onWelcomePdfFile, onWelcomeHwpFile }: WelcomePanelProps) {
  const [dropActive, setDropActive] = useState(false);
  const [dropError, setDropError] = useState('');
  const [importModal, setImportModal] = useState<{ kind: 'word'; file?: File } | { kind: 'mixed'; files: File[] } | { kind: 'ods'; file: File } | null>(null);
  const [wordSaving, setWordSaving] = useState(false);
  const closeImport = useCallback(() => setImportModal(null), []);
  const hwpPicker = useRef<HTMLInputElement>(null);
  const markdownPicker = useRef<HTMLInputElement>(null);
  const pdfPicker = useRef<HTMLInputElement>(null);
  const tablePicker = useRef<HTMLInputElement>(null);
  const mixedPicker = useRef<HTMLInputElement>(null);
  function stageMixedFiles(files: File[]) {
    if (!files.length || importModal) return;
    try {
      validateHwpBatch(files);
    } catch (error) {
      setDropError(error instanceof HwpBatchLimitError && error.code === 'count'
        ? '여러 문서는 한 번에 10개까지 선택할 수 있습니다.'
        : '여러 문서는 합계 50 MiB까지 선택할 수 있습니다.');
      return;
    }
    if (!files.some(file => isMixedMarkdownConvertible(file.name) || isMixedMarkdownSource(file.name))) {
      setDropError('한글·PDF·Word·Writer·PowerPoint·엑셀·CSV·TSV·TXT·HTML·마크다운 중 지원하는 파일을 하나 이상 선택해 주세요.');
      return;
    }
    setDropError('');
    setImportModal({ kind: 'mixed', files });
  }
  function stageTableOrSlides(file: File) {
    const format = /\.(pptx|xlsx|ods|csv|tsv)$/i.exec(file.name)?.[1].toLowerCase();
    if (!format) return false;
    if (format === 'ods') {
      const error = file.size === 0 ? '비어 있는 Calc 파일은 열 수 없습니다.'
        : file.size > XLSX_FILE_LIMIT ? 'Calc .ods 파일은 8 MiB까지 열 수 있습니다.' : '';
      setDropError(error);
      if (!error) setImportModal({ kind: 'ods', file });
      return true;
    }
    const max = format === 'pptx' ? DOCX_MAX_BYTES : format === 'xlsx' ? XLSX_FILE_LIMIT : TABLE_MAX_BYTES;
    const limit = format === 'pptx' ? '16 MiB' : format === 'xlsx' ? '8 MiB' : '256 KiB';
    const error = file.size === 0 ? '비어 있는 파일은 변환할 수 없습니다.'
      : file.size > max ? `${format.toUpperCase()} 파일은 ${limit}까지 변환할 수 있습니다.` : '';
    setDropError(error);
    if (!error) setImportModal({ kind: 'mixed', files: [file] });
    return true;
  }
  function stagePdf(file: File, fromDrop = false) {
    const error = validatePdfFileMeta(file);
    setDropError(error ?? '');
    if (error) return;
    if (fromDrop) analytics.startAction('import-pdf', 'home');
    onWelcomePdfFile(file);
  }
  function handleDrop(event: DragEvent<HTMLDivElement>) {
    if (!hasLocalFiles(event.dataTransfer)) return;
    event.preventDefault();
    setDropActive(false);
    const drop = readLocalFileDrop(event.dataTransfer);
    if (drop.kind === 'directory') {
      setDropError('폴더 대신 파일을 놓아 주세요.');
      return;
    }
    if (drop.kind !== 'files' || importModal) return;
    if (drop.files.length > 1) {
      if (drop.files.some(file => isMixedMarkdownConvertible(file.name))) {
        stageMixedFiles(drop.files);
        return;
      }
      try {
        validateMarkdownBatchFiles(drop.files);
      } catch (error) {
        setDropError(error instanceof MarkdownBatchError ? error.message : '놓은 파일을 확인할 수 없습니다.');
        return;
      }
      setDropError('');
      onDropMarkdownBatch(drop.files);
      return;
    }
    const [file] = drop.files;
    if (/\.(?:hwp|hwpx)$/i.test(file.name)) {
      const error = file.size === 0 ? '비어 있는 한글 파일은 열 수 없습니다.'
        : file.size > HWP_BATCH_MAX_FILE_BYTES ? '한글 파일은 20 MiB까지 바로 놓을 수 있습니다.' : '';
      setDropError(error);
      if (!error) onWelcomeHwpFile(file, false);
      return;
    }
    if (/\.docx$/i.test(file.name)) {
      const error = file.size === 0 ? '비어 있는 Word 파일은 열 수 없습니다.'
        : file.size > DOCX_MAX_BYTES ? 'Word 파일은 16 MiB까지 바로 놓을 수 있습니다.' : '';
      setDropError(error);
      if (!error) setImportModal({ kind: 'word', file });
      return;
    }
    if (isPdfFileName(file.name)) {
      stagePdf(file, true);
      return;
    }
    if (/\.(?:odt|oth|html?)$/i.test(file.name)) { stageMixedFiles([file]); return; }
    if (stageTableOrSlides(file)) return;
    if (!/\.(md|markdown|txt|mdx)$/i.test(file.name)) {
      setDropError('여기에는 한글(HWP·HWPX), 마크다운·텍스트, PDF, Word(.docx), Writer(.odt), PPTX, XLSX, Calc(.ods), CSV·TSV·HTML 파일을 놓을 수 있습니다.');
      return;
    }
    if (file.size > homeDropMax) {
      setDropError('바로 놓기는 8 MiB까지 지원합니다. 큰 파일은 위의 마크다운 열기 버튼을 이용하세요.');
      return;
    }
    setDropError('');
    analytics.startAction('import-markdown', 'home');
    onWelcomeMarkdownFile(file);
  }
  return (
    <section className="mx-auto flex w-full max-w-3xl flex-col px-5 py-8 sm:px-10 sm:py-12" aria-labelledby="welcome-title">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-[var(--color-accent)]">MDView · 무료 온라인 마크다운 에디터</p>
        <a href="/en" hrefLang="en" lang="en" className="text-sm font-medium text-[var(--color-accent)] underline underline-offset-4">English</a>
      </div>
      <h1 id="welcome-title" className="text-2xl font-bold leading-tight tracking-tight sm:text-4xl">한글 파일부터 마크다운까지,<br className="hidden sm:block" /> 바로 열고 편집하세요.</h1>
      <p className="mt-4 max-w-xl text-sm leading-7 text-[var(--color-text-secondary)] sm:text-base">HWP·HWPX와 .md 파일을 가져오거나 새 글을 시작하세요. PDF는 원본 그대로 열어 보고, 필요하면 마크다운으로 바꿔 편집할 수 있습니다. 설치나 회원가입 없이 마크다운 또는 HWPX로 내보낼 수 있습니다.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button className="min-h-11" type="button" icon={FolderOpen} data-welcome-hwp-pick
          aria-describedby="welcome-hwp-picker-help" onClick={() => { if (!importModal) hwpPicker.current?.click(); }}>HWP·HWPX 열기</Button>
        <span id="welcome-hwp-picker-help" className="sr-only">한글 파일 하나를 고르세요. 읽은 뒤 확인해야 브라우저에 편집용 사본이 저장됩니다.</span>
        <input ref={hwpPicker} type="file" hidden accept=".hwp,.hwpx" data-welcome-hwp-input
          onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (!file || importModal) return;
            if (!/\.(hwp|hwpx)$/i.test(file.name)) { setDropError('.hwp 또는 .hwpx 파일을 선택해 주세요.'); return; }
            if (!file.size) { setDropError('비어 있는 한글 파일은 열 수 없습니다.'); return; }
            setDropError('');
            // Keep the legacy explicit confirmation for unusually large files.
            onWelcomeHwpFile(file, file.size <= HWP_BATCH_MAX_FILE_BYTES);
          }} />
        <Button className="min-h-11" variant="secondary" type="button" icon={FileText} data-welcome-md-pick
          aria-describedby="welcome-md-picker-help" onClick={() => {
            if (importModal) return;
            analytics.startAction('import-markdown', 'home');
            markdownPicker.current?.click();
          }}>마크다운 열기</Button>
        <span id="welcome-md-picker-help" className="sr-only">마크다운이나 텍스트 파일 한 개를 고르세요. 내용을 확인한 뒤 브라우저에 저장합니다.</span>
        <input ref={markdownPicker} type="file" hidden accept=".md,.markdown,.txt,.mdx" data-welcome-md-input
          onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (!file || importModal) return;
            setDropError('');
            onWelcomeMarkdownFile(file);
          }} />
        <Button className="min-h-11" variant="secondary" type="button" icon={FileType2} data-welcome-pdf-pick
          aria-describedby="welcome-pdf-picker-help" onClick={() => {
            if (importModal) return;
            analytics.startAction('import-pdf', 'home');
            pdfPicker.current?.click();
          }}>PDF 열기</Button>
        <span id="welcome-pdf-picker-help" className="sr-only">PDF 한 개를 고르세요. 확인을 눌러야 파일을 읽고 이 브라우저에 저장합니다.</span>
        <input ref={pdfPicker} type="file" hidden accept=".pdf,application/pdf" data-welcome-pdf-input
          onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file && !importModal) stagePdf(file);
          }} />
        <Button variant="secondary" icon={FilePlus2} onClick={() => onStart('new')}>새 문서 만들기</Button>
        <Button variant="secondary" onClick={() => onStart('import-markdown-batch')}>마크다운 여러 파일 열기</Button>
        <button type="button" data-welcome-table-pick
          aria-describedby="welcome-table-formats"
          onClick={() => { if (!importModal) tablePicker.current?.click(); }}
          className="inline-flex min-h-11! items-center rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]">
          표·발표 파일 → 마크다운
        </button>
        <span id="welcome-table-formats" className="sr-only">PowerPoint, Excel, Calc ODS, CSV, TSV 파일 한 개를 선택한 뒤 변환하세요.</span>
        <input ref={tablePicker} type="file" hidden accept=".pptx,.xlsx,.ods,.csv,.tsv" data-welcome-table-input
          onChange={event => {
            const file = event.currentTarget.files?.[0];
            event.currentTarget.value = '';
            if (file && !importModal && !stageTableOrSlides(file)) {
              setDropError('PowerPoint(.pptx), Excel(.xlsx), Calc(.ods), CSV, TSV 파일을 선택해 주세요.');
            }
          }} />
      </div>
      <div
        data-welcome-markdown-drop
        className={`mt-3 hidden rounded-lg border border-dashed px-3 py-2 transition-colors sm:block ${dropActive
          ? 'border-[var(--color-accent)] bg-[var(--color-accent)]/5'
          : 'border-[var(--color-border)]'}`}
        onDragOver={event => {
          if (!hasLocalFiles(event.dataTransfer)) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'copy';
          setDropActive(true);
        }}
        onDragLeave={event => {
          if (!event.relatedTarget || !(event.relatedTarget instanceof Node) || !event.currentTarget.contains(event.relatedTarget)) {
            setDropActive(false);
          }
        }}
        onDrop={handleDrop}
      >
        <p className="text-sm text-[var(--color-text-secondary)]">파일 하나를 여기에 놓고 확인한 뒤 열기 <span className="text-xs">(한글 20 MiB 이하, 마크다운·텍스트 8 MiB 이하, PDF 100 MiB 이하, Word 16 MiB 이하)</span></p>
        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">.md·.markdown은 여러 개를 함께 놓을 수 있습니다 (최대 {MARKDOWN_BATCH_LIMITS.count}개, 파일당 1 MiB, 전체 8 MiB).</p>
        <p className="mt-1 text-xs text-[var(--color-text-secondary)]">Writer(.odt)·PowerPoint(.pptx)·Excel(.xlsx)·CSV·TSV는 하나만 놓아도 마크다운으로 바꿀 수 있습니다. 여러 형식은 함께 변환할 수 있습니다 (최대 10개, 전체 50 MiB). Calc(.ods), 일반 텍스트(.txt), HTML(.html·.htm)도 함께 변환할 수 있습니다.</p>
      </div>
      {dropError && <p role="alert" className="mt-2 text-sm text-[var(--color-danger)]">{dropError}</p>}
      <PasteMarkdownForm onCreate={onPasteMarkdown} />
      <nav aria-label="문서 변환 바로가기" className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
        <Link href="/tools/pdf-to-markdown" prefetch={false}
          className="inline-flex min-h-11 min-w-0 items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-semibold text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]">
          PDF → 마크다운
        </Link>
        <Link href="/tools/mixed-batch-to-markdown" prefetch={false}
          className="inline-flex min-h-11 min-w-0 items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-semibold text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]">
          <span><span className="whitespace-nowrap">한글·PDF·Word</span>{' '}<span className="whitespace-nowrap">일괄 변환</span></span>
        </Link>
        <button type="button" data-welcome-mixed-pick aria-describedby="welcome-mixed-picker-help"
          onClick={() => { if (!importModal) mixedPicker.current?.click(); }}
          className="inline-flex min-h-11 min-w-0 cursor-pointer items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-semibold text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]">
          여러 문서 바로 선택
        </button>
        <span id="welcome-mixed-picker-help" className="sr-only">한글·PDF·Word·Writer ODT 등 최대 10개, 합계 50 MiB까지 선택할 수 있습니다. 선택 후 변환 여부를 확인할 수 있습니다.</span>
        <input ref={mixedPicker} type="file" hidden multiple accept={MIXED_MARKDOWN_ACCEPT} data-welcome-mixed-input
          onChange={event => {
            const files = Array.from(event.currentTarget.files ?? []);
            event.currentTarget.value = '';
            stageMixedFiles(files);
          }} />
        <button type="button" aria-haspopup="dialog" onClick={() => { setDropError(''); setImportModal({ kind: 'word' }); }}
          className="inline-flex min-h-11 min-w-0 cursor-pointer items-center rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-3 py-2 text-sm font-semibold text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]">
          Word(.docx) 열기
        </button>
        <Link href="/tools" className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-[var(--color-border)] px-3 py-2 text-sm font-semibold text-[var(--color-accent)] hover:bg-[var(--color-surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]"
          prefetch={false} onNavigate={() => analytics.toolCatalogOpen()}>
          문서 변환 도구 <ArrowRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        </Link>
      </nav>
      <SavedToolLinks />
      <nav aria-label="글자 추출 도구" className="mt-3 grid grid-cols-2 gap-2 sm:mt-4 sm:flex sm:flex-wrap">
        {ocrTools.map(({ href, source, label, icon: Icon }) => (
          <Link key={href} href={href} prefetch={false}
            onNavigate={() => analytics.homeOcrToolOpen(source)}
            className="inline-flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-[var(--color-border)] bg-[var(--color-surface)] px-2.5 py-2 text-sm font-medium text-[var(--color-text)] sm:px-3 hover:bg-[var(--color-surface-hover)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-accent)]">
            <Icon className="h-4 w-4 shrink-0 text-[var(--color-accent)]" aria-hidden="true" />{label}
          </Link>
        ))}
      </nav>
      <Link href="/tools/hwp-batch" className="mt-4 w-fit text-sm font-semibold text-[var(--color-accent)] underline underline-offset-4">한글 파일 여러 개 일괄 변환</Link>
      <Link href="/tools/docx-to-markdown" className="mt-3 w-fit text-sm font-semibold text-[var(--color-accent)] underline underline-offset-4">Word 문서를 마크다운으로 열기</Link>
      <Link href="/tools/markdown-to-docx" className="mt-3 w-fit text-sm font-semibold text-[var(--color-accent)] underline underline-offset-4">마크다운을 편집 가능한 Word로 변환</Link>
      <Link href="/tools/xlsx-to-markdown" className="mt-3 w-fit text-sm font-semibold text-[var(--color-accent)] underline underline-offset-4">엑셀 .xlsx에서 시트 변환</Link>
      <Link href="/tools/csv-to-markdown" className="mt-3 w-fit text-sm font-semibold text-[var(--color-accent)] underline underline-offset-4">CSV·엑셀 표를 마크다운으로 변환</Link>
      <button className="mt-4 w-fit cursor-pointer text-sm text-[var(--color-accent)] underline underline-offset-4" onClick={() => onStart('sample')}>파일 없이 샘플 문서로 체험하기</button>
      <div className="mt-7 rounded-xl border border-[var(--color-border)] bg-[var(--color-surface)] p-4 text-xs leading-6 text-[var(--color-text-secondary)]">문서는 현재 브라우저에 자동저장됩니다. 브라우저 데이터 삭제나 다른 기기·주소로 이동하기 전에 파일로 내보내세요. 복잡한 표와 서식은 변환 후 확인이 필요합니다.</div>
      <div className="mt-10 flex items-center justify-between gap-3"><h2 className="text-base font-semibold">하려는 작업에 맞춰 시작하기</h2><Link href="/guides" className="text-xs text-[var(--color-accent)] underline underline-offset-4">전체 사용법</Link></div>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">{guides.map((guide) => (
        <Link key={guide.href} href={guide.href} className="group rounded-xl border border-[var(--color-border)] p-4 transition-colors hover:bg-[var(--color-surface)] focus-visible:outline-2 focus-visible:outline-[var(--color-accent)]"><h3 className="flex items-center justify-between gap-2 text-sm font-medium">{guide.title}<ArrowRight className="h-4 w-4 shrink-0 text-[var(--color-text-muted)]" aria-hidden="true" /></h3><p className="mt-2 text-xs leading-6 text-[var(--color-text-secondary)]">{guide.description}</p></Link>
      ))}</div>
      <SiteInfoLinks locale="ko" className="mt-8 flex flex-wrap gap-x-5 gap-y-1 border-t border-[var(--color-border)] pt-4 text-xs text-[var(--color-text-secondary)]"
        linkClassName="inline-flex min-h-8 items-center underline underline-offset-4 hover:text-[var(--color-accent)]" />
      {importModal?.kind === 'word' && createPortal(
        <Modal open title="Word 문서를 마크다운으로 열기" size="lg" dismissible={!wordSaving} onClose={closeImport}>
          <Suspense fallback={<p role="status">Word 변환 도구를 불러오는 중입니다.</p>}>
            <WelcomeDocxConverter initialFile={importModal.file} onOpeningChange={setWordSaving} />
          </Suspense>
        </Modal>, document.body)}
      {importModal?.kind === 'ods' && createPortal(
        <Modal open title="Calc 파일을 마크다운으로 변환" size="lg" onClose={closeImport}>
          <ErrorBoundary fallback={<div role="alert" className="space-y-2">
            <p>Calc 변환 도구를 불러오지 못했습니다. 원본 파일은 바뀌지 않았습니다.</p>
            <Link href="/tools/ods-to-markdown" target="_blank" rel="noopener noreferrer" prefetch={false}
              className="text-[var(--color-accent)] underline">Calc 변환 도구를 새 탭에서 열고 파일 다시 선택하기</Link>
          </div>}>
            <Suspense fallback={<p role="status">Calc 변환 도구를 불러오는 중입니다…</p>}>
              <WelcomeOdsConverter file={importModal.file} />
            </Suspense>
          </ErrorBoundary>
        </Modal>, document.body)}
      {importModal?.kind === 'mixed' && createPortal(
        <Modal open title={importModal.files.length === 1 ? "파일을 마크다운으로 변환" : "여러 파일을 마크다운으로 변환"} size="lg" onClose={closeImport} closeOnBackdrop={false}>
          <ErrorBoundary fallback={<div role="alert" className="space-y-2">
            <p>마크다운 변환 도구를 불러오지 못했습니다. 원본 파일은 바뀌지 않았습니다.</p>
            <Link href="/tools/mixed-batch-to-markdown" target="_blank" rel="noopener noreferrer" prefetch={false}
              className="text-[var(--color-accent)] underline">변환 도구를 새 탭에서 열고 파일 다시 선택하기</Link>
          </div>}>
            <Suspense fallback={<p role="status">마크다운 변환 도구를 불러오는 중입니다…</p>}>
              <WelcomeMixedConverter files={importModal.files} />
            </Suspense>
          </ErrorBoundary>
        </Modal>, document.body)}
    </section>
  );
}
