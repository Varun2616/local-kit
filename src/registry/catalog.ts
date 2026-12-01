import rawCatalog from '../../tools-by-category.json';
import type { CategoryId, CategoryMeta, StageNumber, ToolMeta } from '../types/tool';
import { slugToTitle } from '../utils/format';

export const CATEGORIES: CategoryMeta[] = [
  { id: 'pdf', label: 'PDF Suite', description: 'View, edit, merge, split, convert, sign, inspect, and secure PDFs offline.', stage: 1 },
  { id: 'files', label: 'Files & Archives', description: 'ZIP archives, hashing, encryption, batch rename, hex viewer, and inspection.', stage: 1 },
  { id: 'images', label: 'Images', description: 'Resize, crop, convert, filter, redact, and optimize raster images.', stage: 2 },
  { id: 'design', label: 'Design', description: 'OKLCH palettes, contrast checkers, shadows, gradients, and SVG tools.', stage: 2 },
  { id: 'developer', label: 'Developer', description: 'Formatters, regex, JWT, encoders, diffs, and code utilities.', stage: 3 },
  { id: 'data', label: 'Data', description: 'CSV/JSON/YAML/SQL transforms, schema tools, and statistics.', stage: 3 },
  { id: 'text', label: 'Text', description: 'Markdown, text analysis, extraction, case transforms, and cleaning.', stage: 3 },
  { id: 'security', label: 'Security', description: 'Web Crypto encryption, key generation, redaction, and password tools.', stage: 3 },
  { id: 'utilities', label: 'Utilities', description: 'Unit converters, calculators, timers, QR codes, and generators.', stage: 4 },
  { id: 'business', label: 'Business', description: 'Invoices, receipts, margins, quotes, and financial calculators.', stage: 4 },
  { id: 'social', label: 'Social', description: 'Social image crops, caption formatting, and thread tools.', stage: 4 },
  { id: 'media', label: 'Media', description: 'Web Audio waveform, trimming, recording, and FFmpeg video tools.', stage: 4 },
];

export const CATEGORY_MAP: Record<CategoryId, CategoryMeta> = Object.fromEntries(
  CATEGORIES.map((c) => [c.id, c])
) as Record<CategoryId, CategoryMeta>;

const STAGE1_DESCRIPTIONS: Record<string, string> = {
  // PDF (61)
  'docx-to-pdf': 'Convert Word (.docx) documents into multi-page PDF files locally.',
  'html-to-pdf': 'Render HTML markup or .html files into clean multi-page PDFs.',
  'images-to-pdf': 'Combine PNG, JPG, and WebP images into a custom-sized PDF.',
  'markdown-to-pdf': 'Convert Markdown documents with headings, lists, and code into PDF.',
  'pdf-add-date': 'Stamp formatted dates onto selected PDF pages with custom placement.',
  'pdf-annotate': 'Draw freehand ink, highlight boxes, shapes, and text notes onto PDFs.',
  'pdf-attachments': 'Inspect, extract, or embed file attachments inside a PDF container.',
  'pdf-bates': 'Apply sequential Bates numbering stamps with prefix and zero-padding.',
  'pdf-booklet': 'Impose PDF pages into saddle-stitch 2-up booklet print signatures.',
  'pdf-change-password': 'Decrypt a protected PDF and re-encrypt it with a new password.',
  'pdf-color-space': 'Inspect PDF color spaces and convert pages to grayscale or high-contrast B&W.',
  'pdf-compare': 'Compare two PDFs side-by-side with pixel diff and page text comparison.',
  'pdf-compress': 'Shrink PDF file size via object-stream compaction and optional image recompression.',
  'pdf-crop': 'Trim page margins visually or by exact point/millimeter offsets.',
  'pdf-delete-blank': 'Automatically detect blank pages by text and pixel variance and remove them.',
  'pdf-delete-pages': 'Select pages visually or by range expression to delete from a PDF.',
  'pdf-duplicate': 'Clone specific pages multiple times or interleave duplicates.',
  'pdf-editor': 'Add text overlays, images, shapes, and freehand marks to PDF pages.',
  'pdf-extract': 'Extract specific page ranges into a standalone PDF or per-page ZIP.',
  'pdf-extract-odd-even': 'Pull odd pages, even pages, or split both streams into two PDFs.',
  'pdf-flatten': 'Flatten interactive AcroForm fields or rasterize annotations permanently.',
  'pdf-fonts': 'Audit every font resource, subtype, and embedding status across pages.',
  'pdf-header-footer': 'Stamp custom left/center/right headers and footers with dynamic tokens.',
  'pdf-images': 'Extract embedded raster images from PDF XObjects or render pages.',
  'pdf-inspector': 'Inspect PDF version, dimensions, metadata, forms, outlines, and security.',
  'pdf-interleave': 'Alternate pages from two PDFs (with duplex reverse option).',
  'pdf-margins': 'Expand canvas or scale page content to add uniform print margins.',
  'pdf-merge': 'Combine and reorder multiple PDF documents into a single file.',
  'pdf-n-up': 'Arrange 2, 4, 6, 9, or 16 pages per sheet in a printable N-up grid.',
  'pdf-organizer': 'Visual thumbnail grid to reorder, rotate, duplicate, and remove pages.',
  'pdf-page-counter': 'Batch count pages, sizes, and orientation across multiple PDFs.',
  'pdf-page-dimensions': 'Measure MediaBox, CropBox, and orientation for every page in pt/mm/in.',
  'pdf-page-numbers': 'Add customizable numeric or Roman page numbering to PDF pages.',
  'pdf-presentation': 'Full-screen PDF slideshow presenter with keyboard nav and laser dot.',
  'pdf-protect': 'Encrypt a PDF with RC4 128-bit user and owner passwords locally.',
  'pdf-redact': 'Draw permanent redaction boxes and rasterize affected pages to scrub text.',
  'pdf-remove-metadata': 'Strip Info dictionary fields and XMP metadata streams for privacy.',
  'pdf-reorder': 'Reorder PDF pages visually or using custom page sequence indices.',
  'pdf-resize': 'Scale PDF pages to A4, A3, A5, Letter, Legal, or custom dimensions.',
  'pdf-restrict': 'Apply owner permissions to restrict printing, copying, or modifying.',
  'pdf-reverse': 'Reverse the order of all pages in a PDF document.',
  'pdf-rotate': 'Rotate all or selected PDF pages by 90°, 180°, or 270°.',
  'pdf-screenshot': 'Capture crisp high-DPI PNG screenshots of PDF pages or copy to clipboard.',
  'pdf-sign': 'Draw, type, or upload a signature and place it onto any PDF page.',
  'pdf-size-analyzer': 'Break down PDF byte usage by images, fonts, content streams, and metadata.',
  'pdf-split': 'Split a PDF by fixed intervals, page ranges, or individual pages.',
  'pdf-structure': 'Explore internal PDF Catalog, Pages tree, outlines, and indirect objects.',
  'pdf-studio': 'Unified PDF workbench: view, organize, annotate, watermark, and export.',
  'pdf-to-html': 'Extract structured headings and paragraphs from a PDF into clean HTML.',
  'pdf-to-images': 'Render PDF pages to PNG, JPG, or WebP at configurable DPI.',
  'pdf-to-jpg': 'Convert PDF pages into compressed JPG images and download as ZIP.',
  'pdf-to-png': 'Render crisp lossless PNG images from PDF pages.',
  'pdf-to-text': 'Extract clean plain text from PDF pages with copy and .txt export.',
  'pdf-to-webp': 'Convert PDF pages into compact WebP images.',
  'pdf-unlock': 'Open a password-protected PDF locally and export an unlocked copy.',
  'pdf-version': 'Inspect PDF specification header version and rewrite clean PDF 1.7 structure.',
  'pdf-viewer': 'Fast offline PDF reader with thumbnails, zoom, search, and page jump.',
  'pdf-watermark': 'Stamp diagonal, tiled, or centered text/image watermarks on pages.',
  'pdf-word-counter': 'Count words, characters, sentences, reading time, and top terms in PDFs.',
  'pptx-to-pdf': 'Parse PowerPoint (.pptx) slides locally and export them as a PDF deck.',
  'text-to-pdf': 'Convert plain text into a paginated vector PDF with custom typography.',

  // Files (17)
  'batch-images': 'Batch resize, convert format, and compress multiple images offline.',
  'batch-rename': 'Rename files in bulk with regex, numbering, case rules, and ZIP export.',
  'contact-sheet': 'Arrange multiple images into a labeled grid contact sheet.',
  'decrypt-file': 'Decrypt .lkenc files sealed with AES-256-GCM and PBKDF2.',
  'duplicate-files': 'Find exact duplicate files by SHA-256 hash across folders or batches.',
  'encrypt-file': 'Encrypt any file locally using Web Crypto AES-256-GCM + PBKDF2.',
  'file-compare': 'Compare two files by metadata, SHA-256, line diff, or byte differences.',
  'file-hash': 'Compute MD5, SHA-1, SHA-256, SHA-512, and CRC32 checksums and verify matches.',
  'file-inspector': 'Inspect MIME type, magic bytes, SHA-256, entropy, and header preview.',
  'file-size-analyzer': 'Analyze file and folder size distribution by extension and largest items.',
  'file-type-detector': 'Identify true file formats via 50+ binary magic-byte signatures.',
  'folder-inspector': 'Inspect local folder hierarchies, counts, sizes, and export tree maps.',
  'hex-viewer': 'Paginated hexadecimal and ASCII inspector with search and byte decoder.',
  'mime-lookup': 'Searchable offline database of 150+ MIME types, extensions, and signatures.',
  'zip-browser': 'Browse inside ZIP, DOCX, and PPTX archives and preview or extract files.',
  'zip-create': 'Bundle local files and folders into a compressed ZIP archive.',
  'zip-tool': 'Create, merge, filter, recompress, and extract ZIP archives locally.',
};

const rawMap = rawCatalog as Record<CategoryId, string[]>;

export const IMPLEMENTED_SLUGS = new Set<string>([
  ...(rawMap.pdf ?? []),
  ...(rawMap.files ?? []),
]);

function buildToolCatalog(): ToolMeta[] {
  const toolMap = new Map<string, ToolMeta>();

  for (const cat of CATEGORIES) {
    const slugs = rawMap[cat.id] ?? [];
    for (const slug of slugs) {
      const existing = toolMap.get(slug);
      if (existing) {
        if (!existing.categories.includes(cat.id)) {
          existing.categories.push(cat.id);
        }
        if (cat.stage < existing.stage) {
          existing.stage = cat.stage;
          existing.primaryCategory = cat.id;
        }
        continue;
      }

      const implemented = IMPLEMENTED_SLUGS.has(slug);
      const stage: StageNumber = implemented ? 1 : cat.stage;
      const name = slugToTitle(slug);
      const description =
        STAGE1_DESCRIPTIONS[slug] ??
        `Offline client-side ${name.toLowerCase()} utility (scheduled for Stage ${stage}).`;

      toolMap.set(slug, {
        slug,
        name,
        description,
        categories: [cat.id],
        primaryCategory: cat.id,
        stage,
        implemented,
        keywords: [slug, name.toLowerCase(), cat.id, ...slug.split('-')],
      });
    }
  }

  return Array.from(toolMap.values());
}

export const ALL_TOOLS: ToolMeta[] = buildToolCatalog();

export const TOOL_BY_SLUG: Record<string, ToolMeta> = Object.fromEntries(
  ALL_TOOLS.map((t) => [t.slug, t])
);

export function getToolsForCategory(category: CategoryId): ToolMeta[] {
  const slugs = rawMap[category] ?? [];
  return slugs
    .map((slug) => TOOL_BY_SLUG[slug])
    .filter((t): t is ToolMeta => Boolean(t));
}

export function getCategoryCounts(): Record<CategoryId, { total: number; implemented: number }> {
  const counts = {} as Record<CategoryId, { total: number; implemented: number }>;
  for (const cat of CATEGORIES) {
    const tools = getToolsForCategory(cat.id);
    counts[cat.id] = {
      total: tools.length,
      implemented: tools.filter((t) => t.implemented).length,
    };
  }
  return counts;
}
