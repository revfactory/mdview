import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AdsenseScript } from '@/components/growth/adsense-script';
import { PdfGuideExample } from '@/app/(ko)/guides/pdf-guide-example';
import { HwpxGuideExample } from '@/app/(ko)/guides/hwpx-guide-example';
import { getGuide, guideActionHref, guideMarkdownImportHref, guidePasteHref, guides, GUIDE_SITE_URL } from '@/lib/guides';
interface GuidePageProps { params: Promise<{ slug: string }> }
export const dynamicParams = false;
export function generateStaticParams() { return guides.map(({ slug }) => ({ slug })); }
export async function generateMetadata({ params }: GuidePageProps): Promise<Metadata> {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) notFound();
  const title = `${guide.title} | MDView`;
  const url = `${GUIDE_SITE_URL}/guides/${guide.slug}`;
  return {
    title, description: guide.description, alternates: { canonical: url },
    openGraph: { title, description: guide.description, url, type: 'article', locale: 'ko_KR', siteName: 'MDView', images: ['/banner.png'] },
    twitter: { card: 'summary_large_image', title, description: guide.description, images: ['/banner.png'] },
  };
}
export default async function GuidePage({ params }: GuidePageProps) {
  const { slug } = await params;
  const guide = getGuide(slug);
  if (!guide) notFound();
  const pasteHref = guidePasteHref(guide);
  const preferPaste = !!(guide.preferPaste && pasteHref);
  const pasteLink = pasteHref ? (
    <Link className={preferPaste ? "guide-button" : "guide-button guide-button-secondary"} href={pasteHref}>{guide.pasteLabel}<span aria-hidden="true">↗</span></Link>
  ) : null;
  const actionLink = (
    <Link className={preferPaste ? "guide-button guide-button-secondary" : "guide-button"} href={guideActionHref(guide)}>{guide.actionLabel}<span aria-hidden="true">↗</span></Link>
  );
  const importHref = guideMarkdownImportHref(guide);
  const importLink = importHref ? (
    <Link className="guide-button guide-button-secondary" href={importHref}>{guide.importMarkdownLabel}<span aria-hidden="true">↗</span></Link>
  ) : null;
  const entryLinks = preferPaste ? <>{pasteLink}{actionLink}{importLink}</> : <>{actionLink}{importLink}{pasteLink}</>;
  const breadcrumbs = {
    '@context': 'https://schema.org', '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'MDView', item: GUIDE_SITE_URL },
      { '@type': 'ListItem', position: 2, name: '사용 가이드', item: `${GUIDE_SITE_URL}/guides` },
      { '@type': 'ListItem', position: 3, name: guide.title, item: `${GUIDE_SITE_URL}/guides/${guide.slug}` },
    ],
  };
  return (
    <>
      <AdsenseScript />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbs).replace(/</g, '\\u003c') }} />
      <nav aria-label="현재 위치" className="guide-breadcrumb"><Link href="/guides">사용 가이드</Link><span aria-hidden="true">/</span><span>{guide.title}</span></nav>
      <article>
        <header className="guide-hero guide-article-hero"><p className="guide-eyebrow">{guide.eyebrow}</p><h1>{guide.title}</h1><p className="guide-lead">{guide.summary}</p><p className="guide-outcome">{guide.outcome}</p><div className="guide-actions">{slug === 'hwp-to-pdf' && <Link className="guide-button guide-button-secondary" href="/tools/hwp-to-pdf">편집기에 저장하지 않고 PDF로<span aria-hidden="true">↗</span></Link>}{entryLinks}{slug === 'markdown-to-pdf' && <Link className="guide-button guide-button-secondary" href="/tools/markdown-to-pdf">편집기에 저장하지 않고 PDF로<span aria-hidden="true">↗</span></Link>}{slug === 'pdf-to-markdown' && <Link className="guide-button guide-button-secondary" href="/tools/pdf-to-markdown">PDF를 바로 변환<span aria-hidden="true">↗</span></Link>}{slug === 'pdf-to-markdown' && <Link className="guide-button guide-button-secondary" href="/tools/scanned-pdf-to-markdown">스캔 PDF 글자 인식<span aria-hidden="true">↗</span></Link>}{slug === 'hwp-to-markdown' && <Link className="guide-button guide-button-secondary" href="/tools/hwp-batch">여러 파일 일괄 변환<span aria-hidden="true">↗</span></Link>}{slug === 'hwp-to-markdown' && <Link className="guide-button guide-button-secondary" href="/tools/hwp-to-docx">Word로 바로 변환<span aria-hidden="true">↗</span></Link>}{slug === 'markdown-to-hwpx' && <Link className="guide-button guide-button-secondary" href="/tools/markdown-to-hwpx-batch">마크다운 파일 일괄 변환<span aria-hidden="true">↗</span></Link>}{guide.previewSectionId && <a className="guide-button guide-button-secondary" href={`#${guide.previewSectionId}`}>변환 예시 보기</a>}</div></header>
        <div className="guide-article-layout">
          <nav className="guide-toc" aria-label="이 가이드의 목차"><p>이 가이드에서</p><a href="#steps">작업 순서</a>{guide.sections.map((section, index) => <a key={section.title} href={`#${section.id ?? `section-${index}`}`}>{section.title}</a>)}<a href="#questions">자주 묻는 질문</a></nav>
          <div className="guide-body">
            <section id="steps" className="guide-section"><h2>작업 순서</h2><ol className="guide-steps">{guide.steps.map((step, index) => <li key={step.title}><span className="guide-step-number" aria-hidden="true">{index + 1}</span><div><h3>{step.title}</h3><p>{step.text}</p></div></li>)}</ol></section>
            {guide.sections.map((section, index) => <section key={section.title} id={section.id ?? `section-${index}`} className="guide-section"><h2>{section.title}</h2>{section.code && <pre className="guide-code" role="region" tabIndex={0} aria-label={section.title}><code>{section.code}</code></pre>}{section.comparison && (
                <div className="guide-comparison">
                  <figure><figcaption>PDF 원본의 글줄 (예시)</figcaption><pre>{section.comparison.before}</pre></figure>
                  <PdfGuideExample preview={section.comparison.after} />
                </div>
              )}{section.hwpxExample && <HwpxGuideExample />}{section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}{section.sampleOutput && (
                <div className="guide-example-own">
                  <p>위 예제를 MDView로 내보낸 파일입니다. 한글에서 열어 표의 ‘금요일’을 바꿔 보고, 내 문서에 적용할 때는 아래에서 원문을 붙여넣으세요.</p>
                  <div className="guide-actions">
                    <a className="guide-button guide-button-secondary" href={section.sampleOutput.href} download>{section.sampleOutput.label}</a>
                    {pasteLink}
                  </div>
                </div>
              )}{section.comparison && <div className="guide-example-own"><Link className="guide-button guide-button-secondary" href={guideActionHref(guide)}>내 PDF 열기<span aria-hidden="true">↗</span></Link></div>}{section.hwpxExample && (
                <div className="guide-example-own"><Link className="guide-button" href={guideActionHref(guide)}>내 한글 파일로 변환하기<span aria-hidden="true">↗</span></Link></div>
              )}{section.links && <ul className="guide-bullets">{section.links.map((link) => <li key={link.href}><a href={link.href} target={link.sameTab ? undefined : "_blank"} rel={link.sameTab ? undefined : "noopener noreferrer"} className="text-[var(--color-accent)] underline underline-offset-4">{link.label}{!link.sameTab && " (새 탭)"}</a></li>)}</ul>}{section.bullets && <ul className="guide-bullets">{section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}</ul>}</section>)}
            <section id="questions" className="guide-section"><h2>자주 묻는 질문</h2>{guide.questions.map((item) => <div key={item.question} className="guide-question"><h3>{item.question}</h3><p>{item.answer}</p></div>)}</section>
            <aside className="guide-note"><h2>브라우저에서 처리하고, 중요한 문서는 따로 백업하세요</h2><p>MDView의 HWP·HWPX 변환은 브라우저에서 실행되고, 편집 문서는 브라우저의 로컬 저장소에 저장됩니다. 외부 이미지 주소를 포함하면 해당 서버로 이미지 요청이 발생할 수 있고, 사이트는 외부 글꼴과 방문 통계 서비스를 사용합니다. 광고는 사용 가이드 글에만 실으며, Google 애드센스가 쿠키와 접속 정보를 사용할 수 있습니다. 문서의 내용은 광고나 통계 서비스로 보내지 않습니다. 로컬 저장은 클라우드 백업을 의미하지 않으므로 중요한 문서는 파일로 내려받아 보관하세요. 어떤 정보가 어디로 전달되는지는 <Link href="/privacy" prefetch={false} className="guide-editor-link">개인정보처리방침</Link>에 정리했습니다.</p></aside>
            <div className="guide-bottom-cta"><h2>이제 문서로 직접 해보세요</h2><div className="guide-actions">{entryLinks}</div></div>
          </div>
        </div>
      </article>
      <section className="guide-related" aria-labelledby="related-guides"><h2 id="related-guides">이어서 보면 좋은 가이드</h2><div className="guide-grid">{guide.related.map(getGuide).filter((related) => related !== undefined).map((related) => (
        // A plain anchor starts a new document, so ads placed in this article are not carried into the next one.
        <a key={related.slug} href={`/guides/${related.slug}`} className="guide-card"><h3>{related.title}</h3><p>{related.description}</p><span className="guide-card-action">가이드 읽기 ↗</span></a>
      ))}</div></section>
    </>
  );
}
