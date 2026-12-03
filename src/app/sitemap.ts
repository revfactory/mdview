import type { MetadataRoute } from 'next';
import { localePaths } from '@/lib/locale-paths';
import { guides, GUIDE_SITE_URL } from '@/lib/guides';
export default function sitemap(): MetadataRoute.Sitemap {
  return [
    { url: GUIDE_SITE_URL + localePaths.hancomBatchToWord.en, changeFrequency: 'monthly', priority: 0.8 },
    { url: GUIDE_SITE_URL + localePaths.mixedToMarkdown.en, changeFrequency: 'monthly', priority: 0.8 },
    { url: GUIDE_SITE_URL + localePaths.home.en, changeFrequency: 'monthly', priority: 0.8 },
    { url: GUIDE_SITE_URL + localePaths.csvToMarkdown.en, changeFrequency: 'monthly', priority: 0.8 },
    { url: GUIDE_SITE_URL + localePaths.xlsxToMarkdown.en, changeFrequency: 'monthly', priority: 0.8 },
    { url: GUIDE_SITE_URL + localePaths.wordToMarkdown.en, changeFrequency: 'monthly', priority: 0.8 },
    { url: GUIDE_SITE_URL + localePaths.pdfToMarkdown.en, changeFrequency: 'monthly', priority: 0.8 },
    { url: GUIDE_SITE_URL + localePaths.markdownToPdf.en, changeFrequency: 'monthly', priority: 0.8 },
    { url: GUIDE_SITE_URL + localePaths.markdownToWord.en, changeFrequency: 'monthly', priority: 0.8 },
    { url: GUIDE_SITE_URL, changeFrequency: 'weekly', priority: 1.0 },
    { url: `${GUIDE_SITE_URL}/guides`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/hwp-batch`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/markdown-to-hwpx-batch`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/markdown-to-pdf`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools`, changeFrequency: 'weekly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/docx-to-hwpx`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/docx-batch-to-hwpx`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/hwp-to-docx`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/hwp-batch-to-docx`, changeFrequency: 'monthly', priority: 0.8 },

    { url: `${GUIDE_SITE_URL}/tools/markdown-to-docx`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/image-to-text`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/scanned-pdf-to-markdown`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/pdf-batch-to-hwpx`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/mixed-batch-to-markdown`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/pdf-batch-to-markdown`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/pdf-batch-to-docx`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/pdf-to-hwpx`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/pdf-to-docx`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/pdf-to-markdown`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/docx-batch-to-markdown`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${GUIDE_SITE_URL}/tools/docx-to-markdown`, changeFrequency: 'monthly', priority: 0.8 },
    { url: GUIDE_SITE_URL + '/tools/pptx-to-markdown', changeFrequency: 'monthly', priority: 0.8 },
    { url: GUIDE_SITE_URL + '/tools/xlsx-to-markdown', changeFrequency: 'monthly', priority: 0.8 },
    { url: GUIDE_SITE_URL + '/tools/markdown-table-to-xlsx', changeFrequency: 'monthly', priority: 0.8 },
    { url: GUIDE_SITE_URL + '/tools/csv-to-markdown', changeFrequency: 'monthly', priority: 0.8 },
    ...guides.map((guide) => ({ url: `${GUIDE_SITE_URL}/guides/${guide.slug}`, changeFrequency: 'monthly' as const, priority: 0.8 })),
  ];
}
