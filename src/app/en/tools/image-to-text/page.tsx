import type { Metadata } from 'next';
import Link from 'next/link';
import { EnglishToolShell } from '@/components/growth/english-tool-shell';
import { ImageTextConverter } from '@/app/(ko)/tools/image-to-text/converter';
import { localePaths, localizedAlternates } from '@/lib/locale-paths';

const title = 'Image to Text OCR for Screenshots and Photos | MDView';
const description = 'Extract English or Korean text from PNG, JPEG, or still WebP images. Paste or open an image, then copy the text or download TXT, Markdown, or editable Word (.docx) without uploading the image.';
const alternates = localizedAlternates('imageToText', 'en');

export const metadata: Metadata = {
  title, description, alternates,
  openGraph: { title, description, url: alternates.canonical, type: 'website', locale: 'en_US', siteName: 'MDView', images: ['/banner.png'] },
  twitter: { card: 'summary', title, description, images: ['/banner.png'] },
};

export default function EnglishImageToText() {
  return (
    <EnglishToolShell koHref={localePaths.imageToText.ko}>
      <header className="guide-hero guide-article-hero">
        <p className="guide-eyebrow">English and Korean OCR · No image uploads</p>
        <h1>Extract text from a screenshot or photo</h1>
        <p className="guide-lead">Paste a screenshot, drop an image, or choose a PNG, JPG, or still WebP. Copy the text or download plain text (.txt) or Markdown. When recognition confidence is high enough, save the text as an editable Word file. No account or installation required. Correct any recognition errors on this page before copying or downloading the result.</p>
        <p>Use one image up to 12 MiB, 16 megapixels, and 8,192 pixels on either side. Your browser downloads the OCR tools and language data on first use. Your image and text are not uploaded. Open your recognized text in the Korean editor only if you want to save it as a local document.</p>
      </header>
      <ImageTextConverter locale="en" />
      <section className="guide-section">
        <h2>Get a clearer result</h2>
        <p>Crop around the text and adjust the rotation. OCR can miss handwriting, faint characters, columns or tables. Compare important numbers with the original. For animated WebP, save the frame you need as a still image.</p>
        <p>Have a PDF instead? <Link href={localePaths.scannedPdfToMarkdown.en} className="guide-editor-link">Extract text from scanned PDF pages</Link>.</p>
      </section>
    </EnglishToolShell>
  );
}
