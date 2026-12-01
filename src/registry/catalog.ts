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

const STAGE2_DESCRIPTIONS: Record<string, string> = {
  'color-blindness-simulator': 'Preview a colour or image under seven colour-vision deficiency models.',
  'color-extractor': 'Pull the dominant colours out of an image with their proportional share.',
  'image-palette': 'Extract a palette from an image and copy it as CSS, Tailwind, or JSON.',
  'image-convert': 'Convert any browser-decodable image between PNG, JPEG, WebP, and AVIF with quality control.',
  'image-optimizer': 'Rebuild an image at the smallest size that keeps it visually identical, with a before/after byte report.',
  'image-compress': 'Shrink a photo by re-encoding it with adjustable quality and optional downscaling.',
  'batch-compress': 'Compress a whole folder of images one at a time and download every result together.',
  'batch-convert': 'Convert many images to a single target format in one sequential pass.',
  'jpg-to-png': 'Convert JPEG photos into lossless PNG files locally.',
  'png-to-jpg': 'Flatten PNG transparency onto a solid colour and export a compact JPEG.',
  'png-to-webp': 'Convert PNG screenshots and graphics into WebP with optional transparency.',
  'webp-to-png': 'Decode WebP images and export them as universally supported PNGs.',
  'webp-to-jpg': 'Convert WebP images to JPEG with a background colour for transparency.',
  'jpg-to-webp': 'Convert JPEG photos to WebP for a smaller file at similar quality.',
  'avif-to-png': "Decode AVIF images with the browser's native decoder and export PNG.",
  'avif-to-jpg': 'Convert AVIF photos to JPEG with quality control.',
  'bmp-to-png': 'Convert uncompressed BMP bitmaps to PNG for web use.',
  'image-resize': 'Resize an image by exact pixels or percentage with contain, cover, fill, or inside fitting.',
  'batch-resize': 'Resize every image in a batch to the same bounds while preserving aspect ratio.',
  'image-crop': 'Crop visually by dragging a selection rectangle or by entering exact pixel bounds.',
  'batch-crop': 'Apply the same percentage crop to every image in a batch.',
  'image-rotate': 'Rotate an image by 90°, 180°, or 270° without recompression artefacts.',
  'batch-rotate': 'Rotate an entire batch of images by the same angle.',
  'image-flip': 'Mirror an image horizontally, vertically, or on both axes.',
  'image-transform': 'Combine rotation, mirroring, and scaling into a single export pass.',
  'circle-crop': 'Mask an image into a perfect circle on a transparent or solid background.',
  'rounded-corners': "Round an image's corners by an exact radius with transparency preserved.",
  'image-border': 'Add a solid border and optional outer radius around an image.',
  'image-split': 'Slice an image into equal horizontal or vertical pieces for tiling or carousels.',
  'image-filters': 'Stack an ordered chain of colour, blur, and stylisation filters with a live preview.',
  'image-effects': 'Compose multiple photographic effects and export the full-resolution result.',
  'grayscale-image': 'Convert an image to perceptually weighted grayscale using Rec. 709 luminance.',
  'sepia-filter': 'Apply a warm sepia tone using the classic colour-matrix transform.',
  'invert-image': 'Invert every colour channel to produce a photographic negative.',
  'blur-image': 'Blur an image with a radius in pixels using a separable box-blur approximation.',
  'sharpen-image': 'Sharpen edges with an adjustable unsharp convolution kernel.',
  'emboss-image': 'Produce a raised, embossed relief using a directional convolution kernel.',
  'edge-detection': 'Extract edges with a Laplacian kernel to produce a line-art result.',
  'threshold-image': 'Reduce an image to pure black and white at a chosen luminance threshold.',
  'posterize-image': 'Reduce an image to a limited number of tonal levels per channel.',
  'solarize-image': 'Invert only the tones above a threshold for a darkroom solarisation effect.',
  'halftone-generator': 'Render an image as a dot-screen halftone with a configurable cell size.',
  'hue-shift': 'Rotate every hue by a set number of degrees along the colour wheel.',
  'gamma-correction': 'Adjust midtone brightness with a true gamma curve rather than a linear offset.',
  'vignette-effect': 'Darken the corners with a radial falloff to draw the eye to the centre.',
  'film-grain': 'Add monochromatic film grain at a controlled intensity.',
  'image-pixelate': 'Pixelate an image by averaging blocks of a chosen size — useful for redaction.',
  'duotone-generator': 'Map luminance between two colours to produce a precise duotone print effect.',
  'colorize-image': 'Push a monochrome image toward a warm or cool colour cast while keeping its luminance.',
  'photo-to-sketch': 'Turn a photo into a pencil sketch with a colour-dodge edge pass.',
  'add-text-to-image': 'Place wrapped, styled text anywhere on an image with backing and shadow options.',
  'add-caption': 'Add classic top and bottom caption bars with heavy stroked lettering.',
  'image-watermark': 'Stamp a tiled or single text/image watermark with adjustable opacity and angle.',
  'meme-generator': 'Build a two-panel meme with captions baked over each panel.',
  'green-screen-remover': 'Chroma-key a green background away with edge flood-fill and tolerance control.',
  'remove-white-background': 'Make a white paper or studio background transparent via edge flood-fill.',
  'remove-background': 'Sample the corner colour and flood-fill matching background pixels to transparency.',
  'signature-extractor': 'Isolate dark ink from light paper and trim to the signature bounds.',
  'image-redact': 'Draw destructive redaction boxes or pixelation regions and bake them into the export.',
  'image-combine': 'Place two or more images side by side or stacked with a controlled gap.',
  'image-compare': 'Wipe between two versions and measure the actual per-pixel difference.',
  'screenshot-stitch-horizontal': 'Stitch screenshots left to right into one continuous image.',
  'screenshot-stitch-vertical': 'Stitch screenshots top to bottom into one long scrolling capture.',
  'browser-mockup': 'Frame a screenshot in a browser window chrome with traffic lights and address bar.',
  'laptop-mockup': 'Drop a screenshot into a laptop screen frame with a base and trackpad.',
  'phone-mockup': 'Place a screenshot inside a rounded phone bezel with a notch.',
  'macos-window-frame': 'Wrap an image in a macOS-style window with traffic lights and rounded corners.',
  'windows-window-frame': 'Wrap an image in a Windows-style title bar with the LocalKit caption.',
  'image-to-base64': 'Encode an image as a data URL with ready-to-paste CSS and HTML snippets.',
  'image-to-ico': 'Build a multi-resolution .ico file from any image with correct directory entries.',
  'image-to-ascii': 'Render an image as ASCII art with selectable character ramps and column count.',
  'pixel-art-maker': 'Reduce a photo to pixel art with nearest-neighbour scaling and a limited palette.',
  'app-icon-generator': 'Generate every Android and iOS icon size from one source image and zip them.',
  'gif-maker': 'Turn a set of still frames into an animated GIF with per-frame delay and palette size.',
  'gif-frames': 'Decode every frame of an animated GIF and export them as individual PNGs.',
  'gif-to-png': 'Extract any single frame from an animated GIF as a lossless PNG.',
  'webcam-photo': 'Take a photo from your webcam with a countdown and mirror control, fully offline.',
  'screenshot-studio': 'Annotate a pasted screenshot with arrows, boxes, text, and blur regions.',
  'photo-editor': 'Apply rotation, crop, tonal adjustments, and vignette to a photo in one export.',
  'image-viewer': 'Inspect an image at up to 800% zoom with pixel readout and a palette strip.',
  'image-metadata': 'Read EXIF, GPS, camera, and container metadata from an image before sharing it.',
  'remove-metadata': 'Strip EXIF, GPS, XMP, and ICC data by re-encoding the pixels only.',
  'image-dimensions': 'Batch-read pixel dimensions, aspect ratios, and megapixels for many images.',
  'image-color-blindness': 'Preview an image under seven colour-vision deficiencies and export the simulation.',
  'color-tools': 'Convert a colour across HEX, RGB, HSL, and OKLCH and see its nearest CSS name.',
  'contrast-checker': 'Measure WCAG contrast between two colours and auto-fix failures to AA or AAA.',
  'palette-generator': 'Generate complementary, analogous, triadic, and tetradic palettes in OKLCH.',
  'css-shadow': 'Compose multi-layer box shadows with live preview and copyable CSS.',
  'text-shadow-generator': 'Stack text shadows for outlines and glows with copyable CSS.',
  'border-radius': 'Set four independent corner radii or link them, with a live shape preview.',
  'glassmorphism-generator': 'Build frosted-glass surfaces with backdrop blur, tint, and border tokens.',
  'neumorphism-generator': 'Build soft-UI extruded surfaces with paired light and dark shadows.',
  'neo-brutalism-generator': 'Build hard-edged neo-brutalist cards with offset blocks and heavy borders.',
  'css-button-generator': 'Design a button with padding, radius, weight, and state transitions, then copy the CSS.',
  'gradient-generator': 'Build linear, radial, and conic gradients with multiple stops and live CSS.',
  'mesh-gradient-generator': 'Compose a mesh gradient from coloured blobs and export CSS, SVG, or PNG.',
  'background-generator': 'Generate a page background from gradients, grain, and mesh presets.',
  'pattern-generator': 'Generate ten procedural patterns with a live preview and PNG export.',
  'css-pattern-generator': 'Generate a repeating CSS background from an inline SVG pattern.',
  'css-noise-generator': 'Generate SVG fractal-noise textures and their CSS background rule.',
  'noise-texture-generator': 'Tune turbulence frequency and octaves to create grain and paper textures.',
  'css-blob-generator': 'Generate seeded organic blob shapes with SVG, PNG, and clip-path output.',
  'type-scale': 'Build a modular type scale from a base size and ratio with a rendered specimen.',
  'clamp-generator': 'Convert a min/max font size into a fluid clamp() formula with a live demo.',
  'px-to-rem': 'Convert pixels to rem and back against a configurable root font size.',
  'responsive-font-calculator': 'Preview the computed font size for any viewport width.',
  'font-pairing': 'Compare heading and body typeface pairings with a specimen and CSS output.',
  'font-inspector': 'Compare up to three font families side by side at several sizes and weights.',
  'golden-ratio': 'Generate a golden-ratio size sequence and visualise the proportions.',
  'lorem-ipsum': 'Generate placeholder paragraphs, sentences, or words with copy and .txt export.',
  'aspect-ratio': 'Solve and explain an aspect ratio, including the CSS aspect-ratio property.',
  'grid-calculator': 'Calculate column widths from container, gutter, and margin, with a column diagram.',
  'spacing-calculator': 'Build a geometric spacing scale with a visual ruler and CSS variables.',
  'viewport-calculator': 'Convert between px, rem, vw, and vh at any viewport size.',
  'dpi-calculator': 'Compute PPI and physical print sizes from pixel dimensions and screen diagonal.',
  'svg-inspector': "Inspect an SVG's viewBox, element counts, gradients, and fill/stroke palette.",
  'svg-optimizer': 'Strip comments, metadata, and editor attributes and round path coordinates.',
  'svg-tools': 'Convert SVG to a data URI, CSS background, or JSX-safe markup.',
  'svg-to-png': 'Rasterise an SVG to PNG at an exact size or scale with background control.',
  'sprite-sheet-generator': 'Combine assets into a grid sprite sheet and emit background-position CSS.',
  'code-to-image': 'Render a syntax-coloured code snippet to a PNG with window chrome.',
  'placeholder-image': 'Generate a labelled placeholder image at any size and export PNG or SVG.',
  'favicon-generator': 'Produce a full favicon set from an image or glyph and zip it with the HTML snippet.',
  'text-favicon': 'Render one to three characters as a crisp favicon with PNG and SVG output.',
  'css-formatter': 'Format, sort, or minify CSS with a byte-savings readout.',
  'css-playground': 'Live-edit CSS against a sample card with an isolated style scope.',
};

const STAGE3_DESCRIPTIONS: Record<string, string> = {
  'ascii-converter': 'Convert text to decimal, hex, or binary ASCII codes and back.',
  'ascii-table': 'Format delimited rows into aligned ASCII or Unicode box-drawing tables.',
  'axios-generator': 'Build ready-to-paste Axios request code from HTTP parameters.',
  'base32-encoder': 'Encode and decode RFC 4648 Base32 strings locally.',
  'base64-decode': 'Decode standard Base64 or Base64URL payloads to UTF-8 text.',
  'binary-converter': 'Convert between UTF-8 text and 8-bit binary byte streams.',
  'browser-info': 'Inspect local viewport, DPR, CPU threads, timezone, and Web API support.',
  'chmod-calculator': 'Convert between POSIX octal permissions (755) and symbolic modes (rwxr-xr-x).',
  'cidr-splitter': 'Subdivide an IPv4 CIDR block into smaller subnets cleanly.',
  'code-point-converter': 'Convert characters to Unicode code points and JS/CSS escape sequences.',
  'conventional-commit': 'Format Conventional Commits headers with scope and breaking-change footers.',
  'cron-helper': 'Explain 5-field cron schedules in plain English and list upcoming runs.',
  'css-minifier': 'Minify CSS stylesheets and optionally sort declarations.',
  'curl-converter': 'Convert cURL commands into Fetch API, Axios, or HTTPie snippets.',
  'curl-generator': 'Build properly quoted cURL commands from method, headers, and body.',
  'diff-checker': 'Compare two text blocks line-by-line with added/removed counts.',
  'fetch-generator': 'Generate modern JavaScript Fetch API request snippets.',
  'git-branch-name': 'Sanitize task or issue titles into clean slugged Git branch names.',
  'git-commands': 'Searchable offline cheat sheet for everyday Git workflows.',
  'github-url-parser': 'Parse GitHub web and SSH URLs into owner, repo, resource type, and ref.',
  'gitignore-generator': 'Generate clean .gitignore templates for Node, Python, Go, Rust, and IDEs.',
  'hex-decoder': 'Decode hexadecimal byte strings back to UTF-8 text.',
  'hex-encoder': 'Encode UTF-8 text as formatted hexadecimal byte sequences.',
  'html-decode': 'Decode named and numeric HTML character entities to plain text.',
  'html-entities': 'Encode or decode HTML special characters and non-ASCII entities.',
  'html-formatter': 'Pretty-print HTML markup with configurable indentation.',
  'html-minifier': 'Strip comments and redundant whitespace from HTML documents.',
  'html-playground': 'Edit HTML and CSS side-by-side with a sandboxed live preview.',
  'http-client': 'Build and inspect raw HTTP/1.1 wire messages, cURL, Fetch, and Axios offline.',
  'http-headers-reference': 'Searchable offline reference for standard HTTP request and response headers.',
  'http-status': 'Look up RFC HTTP status codes, categories, and meanings.',
  'httpie-generator': 'Generate concise HTTPie CLI commands from request parameters.',
  'ip-converter': 'Convert IPv4 addresses across dotted decimal, uint32, hex, binary, and IPv6-mapped.',
  'ip-range-to-cidr': 'Convert an arbitrary start–end IPv4 range into minimal CIDR blocks.',
  'ipv6-calculator': 'Expand, compress, and compute network/interface IDs for IPv6 prefixes.',
  'javascript-playground': 'Run JavaScript snippets locally and capture console output and return values.',
  'keyboard-tester': 'Inspect live DOM KeyboardEvent key, code, keyCode, and modifier flags.',
  'mock-json': 'Generate deterministic seeded JSON mock arrays from a field schema.',
  'morse-code': 'Encode plain text to International Morse Code and decode back.',
  'number-base-converter': 'Convert big integers simultaneously across binary, octal, decimal, hex, and base-36.',
  'octal-converter': 'Convert between UTF-8 text and octal byte sequences.',
  'og-image-maker': 'Design 1200×630 Open Graph preview cards and export PNG + meta tags.',
  'query-string-builder': 'Assemble URL-encoded query strings from key=value pairs.',
  'query-string-parser': 'Parse URL query strings into decoded parameter tables and JSON.',
  'regex-escape': 'Escape literal strings safely for inclusion inside regular expressions.',
  'regex-library': 'Curated offline library of tested regex patterns with live test input.',
  'regex-match-extractor': 'Extract all regex matches from text as a clean list.',
  'regex-splitter': 'Split input text across regular expression delimiters.',
  'regex-tester': 'Test regular expressions with flags and inspect match indices and capture groups.',
  'rot13': 'Apply symmetric ROT13 letter substitution to text.',
  'semver-calculator': 'Increment SemVer versions, compare precedence, and test range satisfaction.',
  'semver-parser': 'Parse SemVer 2.0.0 strings into major, minor, patch, and prerelease parts.',
  'sql-formatter': 'Format SQL queries with uppercase keywords and clean indentation.',
  'sql-in-clause': 'Convert lists of IDs or strings into chunked SQL IN (...) predicates.',
  'sql-insert-generator': 'Generate batched SQL INSERT statements from CSV rows.',
  'sql-minifier': 'Strip SQL comments and collapse queries to compact single-line statements.',
  'subnet-calculator': 'Compute network, broadcast, netmask, and usable host range from IPv4 CIDR.',
  'timestamp-converter': 'Convert Unix epoch timestamps (seconds/ms) and ISO dates.',
  'unicode-converter': 'Convert text to U+XXXX, JS \\u{...}, and CSS escapes or decode them back.',
  'unix-timestamp': 'Convert between Unix epoch seconds/milliseconds and human-readable dates.',
  'url-cleaner': 'Strip tracking parameters (utm_*, fbclid, gclid), fragments, and www prefixes.',
  'url-decoder': 'Decode percent-encoded URLs and form-encoded query values.',
  'url-encoder': 'Percent-encode text or full URLs safely using encodeURIComponent/encodeURI.',
  'url-parser': 'Break any URL into protocol, host, port, pathname, hash, and query params.',
  'user-agent': 'Parse User-Agent strings into browser, engine, OS, device, and bot signals.',
  'utm-builder': 'Attach utm_source, utm_medium, utm_campaign, term, and content tags cleanly.',
  'utm-cleaner': 'Remove all utm_* campaign parameters from a URL.',
  'xml-formatter': 'Indent and pretty-print XML documents cleanly.',
  'xml-validator': 'Validate XML well-formedness locally with browser DOMParser.',
  'yaml-formatter': 'Format and validate YAML documents via lazy-loaded js-yaml.',
};

const rawMap = rawCatalog as Record<CategoryId, string[]>;

const IMPLEMENTED_STAGE: Record<string, StageNumber> = {};
for (const slug of rawMap.pdf ?? []) IMPLEMENTED_STAGE[slug] = 1;
for (const slug of rawMap.files ?? []) IMPLEMENTED_STAGE[slug] = 1;
for (const slug of rawMap.images ?? []) if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 2;
for (const slug of rawMap.design ?? []) if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 2;
for (const slug of rawMap.data ?? []) if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 3;
for (const slug of rawMap.text ?? []) if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 3;
for (const slug of rawMap.security ?? []) if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 3;
for (const slug of rawMap.developer ?? []) if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 3;
for (const slug of rawMap.utilities ?? []) if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 4;
for (const slug of rawMap.business ?? []) if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 4;
for (const slug of rawMap.social ?? []) if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 4;
for (const slug of rawMap.media ?? []) if (!IMPLEMENTED_STAGE[slug]) IMPLEMENTED_STAGE[slug] = 4;

const PENDING_SLUGS = new Set<string>([
  'extract-audio',
  'gif-maker-media',
  'mute-video',
  'video-compress',
  'video-converter',
  'video-crop',
  'video-frames',
  'video-inspector',
  'video-resize',
  'video-rotate',
  'video-speed',
  'video-thumbnails',
  'video-to-gif',
  'video-trim',
]);
for (const slug of PENDING_SLUGS) delete IMPLEMENTED_STAGE[slug];

export const IMPLEMENTED_SLUGS = new Set<string>(Object.keys(IMPLEMENTED_STAGE));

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

      const implementedStage = IMPLEMENTED_STAGE[slug];
      const implemented = implementedStage !== undefined;
      const stage: StageNumber = implemented ? implementedStage : cat.stage;
      const name = slugToTitle(slug);
      const description =
        STAGE1_DESCRIPTIONS[slug] ??
        STAGE2_DESCRIPTIONS[slug] ??
        STAGE3_DESCRIPTIONS[slug] ??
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
