import type { PDFDict, PDFDocument, PDFPage } from 'pdf-lib';

let pdfLibPromise: Promise<typeof import('pdf-lib')> | null = null;
let pdfJsPromise: Promise<typeof import('pdfjs-dist')> | null = null;

export async function getPdfLib() {
  if (!pdfLibPromise) {
    pdfLibPromise = import('pdf-lib');
  }
  return pdfLibPromise;
}

export async function getPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = (async () => {
      const [pdfjs, workerMod] = await Promise.all([
        import('pdfjs-dist'),
        import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
      ]);
      pdfjs.GlobalWorkerOptions.workerSrc = workerMod.default;
      return pdfjs;
    })();
  }
  return pdfJsPromise;
}

export async function openPdfJsDocument(bytes: Uint8Array, password?: string) {
  const pdfjs = await getPdfJs();
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const task = pdfjs.getDocument({ data: copy, password });
  return task.promise;
}

export async function closePdfJsDocument(
  doc: Awaited<ReturnType<typeof openPdfJsDocument>> | null | undefined
): Promise<void> {
  if (!doc) return;
  try {
    await doc.cleanup();
  } catch {
    // ignore cleanup errors
  }
  try {
    await doc.loadingTask.destroy();
  } catch {
    // ignore destroy errors
  }
}

export function parsePageRange(expr: string, totalPages: number): number[] {
  const trimmed = expr.trim();
  if (!trimmed) {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  const indices: number[] = [];
  const seen = new Set<number>();
  for (const part of trimmed.split(',')) {
    const token = part.trim();
    if (!token) continue;
    if (token.includes('-')) {
      const [startStr, endStr] = token.split('-');
      const start = Math.max(1, Math.min(totalPages, parseInt(startStr.trim(), 10) || 1));
      const end = Math.max(1, Math.min(totalPages, parseInt(endStr.trim(), 10) || totalPages));
      const step = start <= end ? 1 : -1;
      for (let p = start; step > 0 ? p <= end : p >= end; p += step) {
        if (!seen.has(p - 1)) {
          seen.add(p - 1);
          indices.push(p - 1);
        }
      }
    } else {
      const p = parseInt(token, 10);
      if (Number.isFinite(p) && p >= 1 && p <= totalPages && !seen.has(p - 1)) {
        seen.add(p - 1);
        indices.push(p - 1);
      }
    }
  }
  return indices;
}

export async function renderPdfPageToCanvas(
  pdfDoc: Awaited<ReturnType<typeof openPdfJsDocument>>,
  pageNum1Based: number,
  scale = 1.5
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const page = await pdfDoc.getPage(pageNum1Based);
  const viewport = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize 2D canvas context');
  }
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport, canvas }).promise;
  page.cleanup();
  return { canvas, width: canvas.width, height: canvas.height };
}

export function disposeCanvas(canvas: HTMLCanvasElement | null | undefined): void {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
}

export async function canvasToUint8Array(
  canvas: HTMLCanvasElement,
  mimeType: 'image/png' | 'image/jpeg' | 'image/webp',
  quality = 0.9
): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Canvas export returned empty blob'))),
      mimeType,
      quality
    );
  });
  return new Uint8Array(await blob.arrayBuffer());
}

/** Replace characters outside WinAnsi so pdf-lib StandardFonts never throw. */
export function toWinAnsiSafe(text: string): string {
  return text
    .replace(/\r/g, '')
    .replace(/\t/g, '  ')
    .replace(/[\u200B-\u200D\uFEFF\u00AD]/g, '')
    .replace(/[\u2018\u2019\u201A]/g, "'")
    .replace(/[\u201C\u201D\u201E]/g, '"')
    .replace(/[\u2010-\u2013\u2212]/g, '-')
    .replace(/\u2014|\u2015/g, '--')
    .replace(/\u2026/g, '...')
    .replace(/[\u2022\u25CF\u25CB\u25AA]/g, '*')
    .replace(/\u2192/g, '->')
    .replace(/\u2190/g, '<-')
    .replace(/\u20AC/g, 'EUR ')
    .replace(/\u20B9/g, 'Rs. ')
    .replace(/\u00A0/g, ' ')
    .replace(/[\x00-\x1F\x7F-\x9F]/g, ' ')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

export function hexToRgbTuple(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;
  return [
    Number.isFinite(r) ? r : 0,
    Number.isFinite(g) ? g : 0,
    Number.isFinite(b) ? b : 0,
  ];
}

export async function mergePdfs(
  sources: { bytes: Uint8Array; pageRange?: string }[]
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const outDoc = await PDFDocument.create();
  for (const src of sources) {
    const doc = await PDFDocument.load(src.bytes, { ignoreEncryption: true });
    const indices = src.pageRange
      ? parsePageRange(src.pageRange, doc.getPageCount())
      : doc.getPageIndices();
    const copied = await outDoc.copyPages(doc, indices);
    for (const p of copied) outDoc.addPage(p);
  }
  return outDoc.save({ useObjectStreams: true });
}

export async function splitPdf(
  bytes: Uint8Array,
  mode: 'every-page' | 'fixed-chunk' | 'ranges',
  opts: { chunkSize?: number; ranges?: string; baseName?: string }
): Promise<{ name: string; bytes: Uint8Array }[]> {
  const { PDFDocument } = await getPdfLib();
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = srcDoc.getPageCount();
  const base = (opts.baseName ?? 'document').replace(/\.pdf$/i, '');
  const groups: number[][] = [];

  if (mode === 'every-page') {
    for (let i = 0; i < total; i++) groups.push([i]);
  } else if (mode === 'fixed-chunk') {
    const chunk = Math.max(1, opts.chunkSize ?? 1);
    for (let i = 0; i < total; i += chunk) {
      const g: number[] = [];
      for (let j = i; j < Math.min(total, i + chunk); j++) g.push(j);
      groups.push(g);
    }
  } else {
    const segments = (opts.ranges ?? `1-${total}`)
      .split(';')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const seg of segments) {
      const idx = parsePageRange(seg, total);
      if (idx.length > 0) groups.push(idx);
    }
    if (groups.length === 0) {
      groups.push(srcDoc.getPageIndices());
    }
  }

  const results: { name: string; bytes: Uint8Array }[] = [];
  for (let i = 0; i < groups.length; i++) {
    const out = await PDFDocument.create();
    const copied = await out.copyPages(srcDoc, groups[i]);
    for (const p of copied) out.addPage(p);
    const outBytes = await out.save({ useObjectStreams: true });
    results.push({
      name: `${base}-part-${String(i + 1).padStart(2, '0')}.pdf`,
      bytes: outBytes,
    });
  }
  return results;
}

export async function extractOddEven(
  bytes: Uint8Array,
  mode: 'odd' | 'even' | 'both',
  baseName = 'document'
): Promise<{ name: string; bytes: Uint8Array }[]> {
  const { PDFDocument } = await getPdfLib();
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = srcDoc.getPageCount();
  const clean = baseName.replace(/\.pdf$/i, '');

  const buildSubset = async (indices: number[]) => {
    const doc = await PDFDocument.create();
    const pages = await doc.copyPages(srcDoc, indices);
    for (const p of pages) doc.addPage(p);
    return doc.save({ useObjectStreams: true });
  };

  const oddIdx = Array.from({ length: total }, (_, i) => i).filter((i) => (i + 1) % 2 === 1);
  const evenIdx = Array.from({ length: total }, (_, i) => i).filter((i) => (i + 1) % 2 === 0);

  const out: { name: string; bytes: Uint8Array }[] = [];
  if ((mode === 'odd' || mode === 'both') && oddIdx.length > 0) {
    out.push({ name: `${clean}-odd.pdf`, bytes: await buildSubset(oddIdx) });
  }
  if ((mode === 'even' || mode === 'both') && evenIdx.length > 0) {
    out.push({ name: `${clean}-even.pdf`, bytes: await buildSubset(evenIdx) });
  }
  return out;
}

export async function transformPageSequence(
  bytes: Uint8Array,
  sequence: { index: number; rotateDeg?: number }[]
): Promise<Uint8Array> {
  const { PDFDocument, degrees } = await getPdfLib();
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  const validIndices = sequence.map((s) => s.index);
  const copied = await outDoc.copyPages(srcDoc, validIndices);
  copied.forEach((page, i) => {
    const extra = sequence[i]?.rotateDeg ?? 0;
    if (extra !== 0) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + extra) % 360));
    }
    outDoc.addPage(page);
  });
  return outDoc.save({ useObjectStreams: true });
}

export async function interleavePdfs(
  bytesA: Uint8Array,
  bytesB: Uint8Array,
  reverseSecond = false
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const docA = await PDFDocument.load(bytesA, { ignoreEncryption: true });
  const docB = await PDFDocument.load(bytesB, { ignoreEncryption: true });
  const out = await PDFDocument.create();

  const countA = docA.getPageCount();
  const countB = docB.getPageCount();
  const bIndices = Array.from({ length: countB }, (_, i) => i);
  if (reverseSecond) bIndices.reverse();

  const maxLen = Math.max(countA, countB);
  for (let i = 0; i < maxLen; i++) {
    if (i < countA) {
      const [pA] = await out.copyPages(docA, [i]);
      out.addPage(pA);
    }
    if (i < bIndices.length) {
      const [pB] = await out.copyPages(docB, [bIndices[i]]);
      out.addPage(pB);
    }
  }
  return out.save({ useObjectStreams: true });
}

async function safeEmbedPage(outDoc: PDFDocument, srcPage: PDFPage) {
  if (!srcPage.node.Contents()) {
    return null;
  }
  return outDoc.embedPage(srcPage);
}

export async function nUpPdf(
  bytes: Uint8Array,
  perSheet: 2 | 4 | 6 | 9 | 16,
  opts: { landscape?: boolean; gapPt?: number; drawBorder?: boolean } = {}
): Promise<Uint8Array> {
  const { PDFDocument, rgb } = await getPdfLib();
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();

  const gridMap: Record<2 | 4 | 6 | 9 | 16, [number, number]> = {
    2: [2, 1],
    4: [2, 2],
    6: [3, 2],
    9: [3, 3],
    16: [4, 4],
  };
  const [cols, rows] = gridMap[perSheet];
  const sheetW = opts.landscape ? 841.89 : 595.28;
  const sheetH = opts.landscape ? 595.28 : 841.89;
  const gap = opts.gapPt ?? 12;
  const cellW = (sheetW - gap * (cols + 1)) / cols;
  const cellH = (sheetH - gap * (rows + 1)) / rows;

  const srcPages = srcDoc.getPages();
  for (let i = 0; i < srcPages.length; i += perSheet) {
    const sheet = outDoc.addPage([sheetW, sheetH]);
    for (let j = 0; j < perSheet && i + j < srcPages.length; j++) {
      const srcPage = srcPages[i + j];
      const col = j % cols;
      const row = Math.floor(j / cols);
      const cellX = gap + col * (cellW + gap);
      const cellY = sheetH - gap - (row + 1) * cellH - row * gap;

      const embedded = await safeEmbedPage(outDoc, srcPage);
      if (embedded) {
        const scale = Math.min(cellW / embedded.width, cellH / embedded.height);
        const drawW = embedded.width * scale;
        const drawH = embedded.height * scale;
        const x = cellX + (cellW - drawW) / 2;
        const y = cellY + (cellH - drawH) / 2;
        sheet.drawPage(embedded, { x, y, width: drawW, height: drawH });
      }
      if (opts.drawBorder) {
        sheet.drawRectangle({
          x: cellX,
          y: cellY,
          width: cellW,
          height: cellH,
          borderColor: rgb(0.75, 0.75, 0.78),
          borderWidth: 0.5,
        });
      }
    }
  }
  return outDoc.save({ useObjectStreams: true });
}

export async function bookletPdf(bytes: Uint8Array): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  const srcPages = srcDoc.getPages();
  const total = srcPages.length;
  const paddedTotal = Math.ceil(total / 4) * 4;

  const sheetW = 841.89; // A4 landscape
  const sheetH = 595.28;
  const halfW = sheetW / 2;

  const drawSlot = async (sheet: PDFPage, pageIdx0: number, isRight: boolean) => {
    if (pageIdx0 >= total) return;
    const embedded = await safeEmbedPage(outDoc, srcPages[pageIdx0]);
    if (!embedded) return;
    const scale = Math.min((halfW - 24) / embedded.width, (sheetH - 24) / embedded.height);
    const drawW = embedded.width * scale;
    const drawH = embedded.height * scale;
    const slotX = isRight ? halfW : 0;
    const x = slotX + (halfW - drawW) / 2;
    const y = (sheetH - drawH) / 2;
    sheet.drawPage(embedded, { x, y, width: drawW, height: drawH });
  };

  for (let i = 0; i < paddedTotal / 2; i++) {
    const leftIdx = i % 2 === 0 ? paddedTotal - 1 - i : i;
    const rightIdx = i % 2 === 0 ? i : paddedTotal - 1 - i;
    const sheet = outDoc.addPage([sheetW, sheetH]);
    await drawSlot(sheet, leftIdx, false);
    await drawSlot(sheet, rightIdx, true);
  }
  return outDoc.save({ useObjectStreams: true });
}

export async function resizePdf(
  bytes: Uint8Array,
  targetWidthPt: number,
  targetHeightPt: number,
  fit: 'contain' | 'cover' | 'stretch' = 'contain'
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  for (const srcPage of srcDoc.getPages()) {
    const embedded = await safeEmbedPage(outDoc, srcPage);
    const newPage = outDoc.addPage([targetWidthPt, targetHeightPt]);
    if (!embedded) continue;
    let drawW = targetWidthPt;
    let drawH = targetHeightPt;
    if (fit !== 'stretch') {
      const fn = fit === 'contain' ? Math.min : Math.max;
      const scale = fn(targetWidthPt / embedded.width, targetHeightPt / embedded.height);
      drawW = embedded.width * scale;
      drawH = embedded.height * scale;
    }
    const x = (targetWidthPt - drawW) / 2;
    const y = (targetHeightPt - drawH) / 2;
    newPage.drawPage(embedded, { x, y, width: drawW, height: drawH });
  }
  return outDoc.save({ useObjectStreams: true });
}

export async function cropPdf(
  bytes: Uint8Array,
  marginsPt: { top: number; right: number; bottom: number; left: number },
  pageIndices?: number[]
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  const targets = pageIndices ?? pages.map((_, i) => i);
  for (const idx of targets) {
    const page = pages[idx];
    if (!page) continue;
    const { x, y, width, height } = page.getMediaBox();
    const newX = x + marginsPt.left;
    const newY = y + marginsPt.bottom;
    const newW = Math.max(36, width - marginsPt.left - marginsPt.right);
    const newH = Math.max(36, height - marginsPt.top - marginsPt.bottom);
    page.setCropBox(newX, newY, newW, newH);
    page.setMediaBox(newX, newY, newW, newH);
  }
  return doc.save({ useObjectStreams: true });
}

export async function addMarginsPdf(
  bytes: Uint8Array,
  marginsPt: { top: number; right: number; bottom: number; left: number },
  mode: 'expand' | 'scale' = 'expand'
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const srcDoc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();

  for (const srcPage of srcDoc.getPages()) {
    const { width, height } = srcPage.getSize();
    const embedded = await safeEmbedPage(outDoc, srcPage);
    if (mode === 'expand') {
      const newW = width + marginsPt.left + marginsPt.right;
      const newH = height + marginsPt.top + marginsPt.bottom;
      const page = outDoc.addPage([newW, newH]);
      if (embedded) page.drawPage(embedded, { x: marginsPt.left, y: marginsPt.bottom, width, height });
    } else {
      const page = outDoc.addPage([width, height]);
      if (embedded) {
        const availW = Math.max(36, width - marginsPt.left - marginsPt.right);
        const availH = Math.max(36, height - marginsPt.top - marginsPt.bottom);
        const scale = Math.min(availW / width, availH / height);
        const drawW = width * scale;
        const drawH = height * scale;
        const x = marginsPt.left + (availW - drawW) / 2;
        const y = marginsPt.bottom + (availH - drawH) / 2;
        page.drawPage(embedded, { x, y, width: drawW, height: drawH });
      }
    }
  }
  return outDoc.save({ useObjectStreams: true });
}

export async function compressPdf(
  bytes: Uint8Array,
  mode: 'lossless' | 'balanced' | 'compact',
  opts: { dpi?: number; jpegQuality?: number } = {}
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  if (mode === 'lossless') {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    doc.setTitle('');
    doc.setAuthor('');
    doc.setCreator('LocalKit');
    doc.setProducer('LocalKit');
    return doc.save({ useObjectStreams: true, addDefaultPage: false });
  }

  const dpi = opts.dpi ?? (mode === 'balanced' ? 144 : 96);
  const quality = opts.jpegQuality ?? (mode === 'balanced' ? 0.75 : 0.52);
  const scale = dpi / 72;

  const pdfJsDoc = await openPdfJsDocument(bytes);
  const outDoc = await PDFDocument.create();
  try {
    for (let p = 1; p <= pdfJsDoc.numPages; p++) {
      const { canvas } = await renderPdfPageToCanvas(pdfJsDoc, p, scale);
      const jpgBytes = await canvasToUint8Array(canvas, 'image/jpeg', quality);
      disposeCanvas(canvas);
      const img = await outDoc.embedJpg(jpgBytes);
      const origPage = await pdfJsDoc.getPage(p);
      const vp1 = origPage.getViewport({ scale: 1 });
      origPage.cleanup();
      const outPage = outDoc.addPage([vp1.width, vp1.height]);
      outPage.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
    }
  } finally {
    await pdfJsDoc.loadingTask.destroy();
  }
  return outDoc.save({ useObjectStreams: true });
}

export async function flattenPdf(
  bytes: Uint8Array,
  mode: 'forms' | 'rasterize',
  dpi = 150
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  if (mode === 'forms') {
    const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
    try {
      const form = doc.getForm();
      form.flatten();
    } catch {
      // PDF has no interactive AcroForm; still rewrite cleanly
    }
    return doc.save({ useObjectStreams: true });
  }

  const pdfJsDoc = await openPdfJsDocument(bytes);
  const outDoc = await PDFDocument.create();
  const scale = dpi / 72;
  try {
    for (let p = 1; p <= pdfJsDoc.numPages; p++) {
      const { canvas } = await renderPdfPageToCanvas(pdfJsDoc, p, scale);
      const pngBytes = await canvasToUint8Array(canvas, 'image/png');
      disposeCanvas(canvas);
      const img = await outDoc.embedPng(pngBytes);
      const origPage = await pdfJsDoc.getPage(p);
      const vp1 = origPage.getViewport({ scale: 1 });
      origPage.cleanup();
      const outPage = outDoc.addPage([vp1.width, vp1.height]);
      outPage.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
    }
  } finally {
    await pdfJsDoc.loadingTask.destroy();
  }
  return outDoc.save({ useObjectStreams: true });
}

export async function colorSpaceTransformPdf(
  bytes: Uint8Array,
  mode: 'grayscale' | 'bw' | 'sepia' | 'invert',
  dpi = 150
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const pdfJsDoc = await openPdfJsDocument(bytes);
  const outDoc = await PDFDocument.create();
  const scale = dpi / 72;

  try {
    for (let p = 1; p <= pdfJsDoc.numPages; p++) {
      const { canvas } = await renderPdfPageToCanvas(pdfJsDoc, p, scale);
      const ctx = canvas.getContext('2d')!;
      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      for (let i = 0; i < d.length; i += 4) {
        const r = d[i];
        const g = d[i + 1];
        const b = d[i + 2];
        if (mode === 'grayscale') {
          const y = Math.round(0.299 * r + 0.587 * g + 0.114 * b);
          d[i] = d[i + 1] = d[i + 2] = y;
        } else if (mode === 'bw') {
          const y = 0.299 * r + 0.587 * g + 0.114 * b;
          const v = y >= 150 ? 255 : 0;
          d[i] = d[i + 1] = d[i + 2] = v;
        } else if (mode === 'sepia') {
          d[i] = Math.min(255, Math.round(0.393 * r + 0.769 * g + 0.189 * b));
          d[i + 1] = Math.min(255, Math.round(0.349 * r + 0.686 * g + 0.168 * b));
          d[i + 2] = Math.min(255, Math.round(0.272 * r + 0.534 * g + 0.131 * b));
        } else {
          d[i] = 255 - r;
          d[i + 1] = 255 - g;
          d[i + 2] = 255 - b;
        }
      }
      ctx.putImageData(imgData, 0, 0);
      const jpgBytes = await canvasToUint8Array(canvas, 'image/jpeg', 0.88);
      disposeCanvas(canvas);

      const embedded = await outDoc.embedJpg(jpgBytes);
      const origPage = await pdfJsDoc.getPage(p);
      const vp1 = origPage.getViewport({ scale: 1 });
      origPage.cleanup();
      const outPage = outDoc.addPage([vp1.width, vp1.height]);
      outPage.drawImage(embedded, { x: 0, y: 0, width: vp1.width, height: vp1.height });
    }
  } finally {
    await pdfJsDoc.loadingTask.destroy();
  }
  return outDoc.save({ useObjectStreams: true });
}

export type StampPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right'
  | 'center';

function toRoman(num: number): string {
  const table: [number, string][] = [
    [1000, 'm'],
    [900, 'cm'],
    [500, 'd'],
    [400, 'cd'],
    [100, 'c'],
    [90, 'xc'],
    [50, 'l'],
    [40, 'xl'],
    [10, 'x'],
    [9, 'ix'],
    [5, 'v'],
    [4, 'iv'],
    [1, 'i'],
  ];
  let n = Math.max(1, num);
  let out = '';
  for (const [v, sym] of table) {
    while (n >= v) {
      out += sym;
      n -= v;
    }
  }
  return out;
}

export async function stampTextPages(
  bytes: Uint8Array,
  opts: {
    getText: (pageNum1: number, total: number) => string;
    position: StampPosition;
    fontSize?: number;
    marginPt?: number;
    colorHex?: string;
    opacity?: number;
    rotateDeg?: number;
    skipFirst?: boolean;
    pageRange?: string;
    tileWatermark?: boolean;
  }
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, degrees, rgb } = await getPdfLib();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  const targets = opts.pageRange ? parsePageRange(opts.pageRange, total) : pages.map((_, i) => i);
  const fontSize = opts.fontSize ?? 11;
  const margin = opts.marginPt ?? 24;
  const [r, g, b] = hexToRgbTuple(opts.colorHex ?? '#111827');
  const opacity = opts.opacity ?? 0.9;
  const angle = opts.rotateDeg ?? 0;

  for (const idx of targets) {
    if (opts.skipFirst && idx === 0) continue;
    const page = pages[idx];
    if (!page) continue;
    const { width, height } = page.getSize();
    const label = toWinAnsiSafe(opts.getText(idx + 1, total));
    if (!label) continue;
    const textW = font.widthOfTextAtSize(label, fontSize);

    if (opts.tileWatermark) {
      const stepX = Math.max(160, textW + 80);
      const stepY = 140;
      for (let y = 40; y < height; y += stepY) {
        for (let x = 20; x < width; x += stepX) {
          page.drawText(label, {
            x,
            y,
            size: fontSize,
            font,
            color: rgb(r, g, b),
            opacity,
            rotate: degrees(angle),
          });
        }
      }
      continue;
    }

    let x = margin;
    let y = margin;
    if (opts.position.includes('center') && opts.position !== 'center') {
      x = Math.max(margin, (width - textW) / 2);
    } else if (opts.position.includes('right')) {
      x = Math.max(margin, width - margin - textW);
    }
    if (opts.position.startsWith('top')) {
      y = height - margin - fontSize;
    } else if (opts.position === 'center') {
      x = Math.max(12, (width - textW) / 2);
      y = height / 2;
    }

    page.drawText(label, {
      x,
      y,
      size: fontSize,
      font,
      color: rgb(r, g, b),
      opacity,
      rotate: degrees(angle),
    });
  }
  return doc.save({ useObjectStreams: true });
}

export function formatPageNumberLabel(
  page1: number,
  total: number,
  format: 'number' | 'page-of' | 'slash' | 'roman-lower' | 'roman-upper',
  startAt = 1
): string {
  const n = page1 - 1 + startAt;
  const tot = total - 1 + startAt;
  switch (format) {
    case 'page-of':
      return `Page ${n} of ${tot}`;
    case 'slash':
      return `${n} / ${tot}`;
    case 'roman-lower':
      return toRoman(n);
    case 'roman-upper':
      return toRoman(n).toUpperCase();
    default:
      return String(n);
  }
}

export async function removePdfMetadata(bytes: Uint8Array): Promise<Uint8Array> {
  const { PDFDocument, PDFName } = await getPdfLib();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  doc.setTitle('');
  doc.setAuthor('');
  doc.setSubject('');
  doc.setKeywords([]);
  doc.setCreator('');
  doc.setProducer('');
  try {
    doc.catalog.delete(PDFName.of('Metadata'));
    const infoRef = doc.context.trailerInfo.Info;
    if (infoRef) {
      doc.context.delete(infoRef as never);
      delete doc.context.trailerInfo.Info;
    }
  } catch {
    // ignore missing XMP/Info
  }
  return doc.save({ useObjectStreams: true });
}

export interface PdfInspectionReport {
  headerVersion: string;
  pageCount: number;
  fileSize: number;
  encrypted: boolean;
  metadata: {
    title?: string;
    author?: string;
    subject?: string;
    keywords?: string;
    creator?: string;
    producer?: string;
    creationDate?: string;
    modificationDate?: string;
  };
  pages: {
    pageNumber: number;
    widthPt: number;
    heightPt: number;
    rotation: number;
    cropBox: { x: number; y: number; width: number; height: number };
    colorSpaces: string[];
  }[];
  fonts: { name: string; subtype: string; encoding: string; embedded: boolean; pages: number[] }[];
  formFields: { name: string; type: string }[];
  outlinesCount: number;
  attachmentsCount: number;
  sizeBreakdown: {
    imagesBytes: number;
    fontsBytes: number;
    contentsBytes: number;
    metadataBytes: number;
    otherObjectsBytes: number;
    indirectObjectCount: number;
  };
  structurePreview: { ref: string; type: string; keys: string[] }[];
}

export async function inspectPdfDeep(bytes: Uint8Array): Promise<PdfInspectionReport> {
  const { PDFDocument, PDFName, PDFDict, PDFStream, PDFRef } = await getPdfLib();
  const headerSlice = new TextDecoder('ascii').decode(bytes.slice(0, 32));
  const versionMatch = headerSlice.match(/%PDF-(\d\.\d)/);
  const headerVersion = versionMatch ? versionMatch[1] : '1.x';

  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const encrypted = Boolean(doc.context.trailerInfo.Encrypt);
  const pages = doc.getPages();

  const fontMap = new Map<
    string,
    { name: string; subtype: string; encoding: string; embedded: boolean; pages: number[] }
  >();

  const pageSummaries = pages.map((page, idx) => {
    const { width, height } = page.getSize();
    const cropBox = page.getCropBox();
    const rotation = page.getRotation().angle;
    const csSet = new Set<string>();

    try {
      const resources = page.node.Resources();
      if (resources) {
        const fontDict = resources.lookup(PDFName.of('Font'), PDFDict);
        if (fontDict) {
          for (const [, val] of fontDict.entries()) {
            const resolved = doc.context.lookupMaybe(val, PDFDict);
            if (!resolved) continue;
            const baseFont = resolved.get(PDFName.of('BaseFont'))?.toString()?.replace(/^\//, '') ?? 'Unknown';
            const subtype = resolved.get(PDFName.of('Subtype'))?.toString()?.replace(/^\//, '') ?? 'Font';
            const enc = resolved.get(PDFName.of('Encoding'))?.toString()?.replace(/^\//, '') ?? 'Built-in';
            const desc = resolved.lookupMaybe(PDFName.of('FontDescriptor'), PDFDict);
            const embedded = Boolean(
              desc &&
                (desc.has(PDFName.of('FontFile')) ||
                  desc.has(PDFName.of('FontFile2')) ||
                  desc.has(PDFName.of('FontFile3')))
            );
            const key = `${baseFont}|${subtype}`;
            const entry = fontMap.get(key) ?? {
              name: baseFont,
              subtype,
              encoding: enc,
              embedded,
              pages: [],
            };
            if (!entry.pages.includes(idx + 1)) entry.pages.push(idx + 1);
            fontMap.set(key, entry);
          }
        }
        const csDict = resources.lookup(PDFName.of('ColorSpace'), PDFDict);
        if (csDict) {
          for (const [k, v] of csDict.entries()) {
            csSet.add(`${k.asString().replace(/^\//, '')}: ${v.toString().slice(0, 40)}`);
          }
        }
      }
    } catch {
      // non-fatal font/colorspace inspection error
    }

    return {
      pageNumber: idx + 1,
      widthPt: Math.round(width * 100) / 100,
      heightPt: Math.round(height * 100) / 100,
      rotation,
      cropBox: {
        x: Math.round(cropBox.x * 100) / 100,
        y: Math.round(cropBox.y * 100) / 100,
        width: Math.round(cropBox.width * 100) / 100,
        height: Math.round(cropBox.height * 100) / 100,
      },
      colorSpaces: Array.from(csSet),
    };
  });

  const formFields: { name: string; type: string }[] = [];
  try {
    const form = doc.getForm();
    for (const f of form.getFields()) {
      formFields.push({ name: f.getName(), type: f.constructor.name });
    }
  } catch {
    // no AcroForm
  }

  let outlinesCount = 0;
  try {
    const outlines = doc.catalog.lookupMaybe(PDFName.of('Outlines'), PDFDict);
    if (outlines) {
      outlinesCount = Number(outlines.get(PDFName.of('Count'))?.toString() ?? 1) || 1;
    }
  } catch {
    // ignore
  }

  let attachmentsCount = 0;
  try {
    const names = doc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
    const ef = names?.lookupMaybe(PDFName.of('EmbeddedFiles'), PDFDict);
    if (ef) {
      const arr = ef.get(PDFName.of('Names'));
      if (arr && 'size' in arr && typeof arr.size === 'function') {
        attachmentsCount = Math.floor(arr.size() / 2);
      }
    }
  } catch {
    // ignore
  }

  let imagesBytes = 0;
  let fontsBytes = 0;
  let contentsBytes = 0;
  let metadataBytes = 0;
  let otherObjectsBytes = 0;
  let indirectObjectCount = 0;
  const structurePreview: { ref: string; type: string; keys: string[] }[] = [];

  for (const [ref, obj] of doc.context.enumerateIndirectObjects()) {
    indirectObjectCount++;
    if (obj instanceof PDFStream) {
      const len = obj.getContents().byteLength;
      const subtype = obj.dict.get(PDFName.of('Subtype'))?.toString() ?? '';
      const typeStr = obj.dict.get(PDFName.of('Type'))?.toString() ?? '';
      if (subtype === '/Image') imagesBytes += len;
      else if (subtype === '/XML' || typeStr === '/Metadata') metadataBytes += len;
      else if (obj.dict.has(PDFName.of('Length1')) || subtype === '/Type1C' || subtype === '/CIDFontType0C')
        fontsBytes += len;
      else contentsBytes += len;

      if (structurePreview.length < 80) {
        structurePreview.push({
          ref: ref instanceof PDFRef ? `${ref.objectNumber} ${ref.generationNumber} R` : String(ref),
          type: subtype || typeStr || 'Stream',
          keys: Array.from(obj.dict.keys()).map((k) => k.asString()),
        });
      }
    } else if (obj instanceof PDFDict) {
      otherObjectsBytes += 64;
      const typeStr = obj.get(PDFName.of('Type'))?.toString() ?? 'Dict';
      if (structurePreview.length < 80) {
        structurePreview.push({
          ref: ref instanceof PDFRef ? `${ref.objectNumber} ${ref.generationNumber} R` : String(ref),
          type: typeStr,
          keys: Array.from(obj.keys()).map((k) => k.asString()),
        });
      }
    } else {
      otherObjectsBytes += 24;
    }
  }

  const safeRead = <T,>(fn: () => T): T | undefined => {
    if (encrypted) return undefined;
    try {
      return fn();
    } catch {
      return undefined;
    }
  };

  return {
    headerVersion,
    pageCount: pages.length,
    fileSize: bytes.byteLength,
    encrypted,
    metadata: {
      title: safeRead(() => doc.getTitle()),
      author: safeRead(() => doc.getAuthor()),
      subject: safeRead(() => doc.getSubject()),
      keywords: safeRead(() => doc.getKeywords()),
      creator: safeRead(() => doc.getCreator()),
      producer: safeRead(() => doc.getProducer()),
      creationDate: safeRead(() => doc.getCreationDate()?.toISOString()),
      modificationDate: safeRead(() => doc.getModificationDate()?.toISOString()),
    },
    pages: pageSummaries,
    fonts: Array.from(fontMap.values()),
    formFields,
    outlinesCount,
    attachmentsCount,
    sizeBreakdown: {
      imagesBytes,
      fontsBytes,
      contentsBytes,
      metadataBytes,
      otherObjectsBytes,
      indirectObjectCount,
    },
    structurePreview,
  };
}

export interface PdfExtractedAttachment {
  name: string;
  bytes: Uint8Array;
  mimeType: string;
}

export async function listAndExtractAttachments(
  bytes: Uint8Array
): Promise<PdfExtractedAttachment[]> {
  const { PDFDocument, PDFName, PDFDict, PDFArray, PDFStream, PDFString, PDFHexString } =
    await getPdfLib();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const results: PdfExtractedAttachment[] = [];

  const readNameString = (node: unknown): string => {
    if (node instanceof PDFString || node instanceof PDFHexString) return node.decodeText();
    return String(node ?? 'attachment.bin');
  };

  const extractFromFileSpec = (fallbackName: string, spec: unknown) => {
    const specDict = doc.context.lookupMaybe(spec as never, PDFDict);
    if (!specDict) return;
    const uf = specDict.get(PDFName.of('UF')) ?? specDict.get(PDFName.of('F'));
    const fileName = uf ? readNameString(uf) : fallbackName;
    const ef = specDict.lookupMaybe(PDFName.of('EF'), PDFDict);
    const streamObj = ef?.get(PDFName.of('UF')) ?? ef?.get(PDFName.of('F'));
    const stream = doc.context.lookupMaybe(streamObj as never, PDFStream);
    if (!stream) return;
    results.push({
      name: fileName,
      bytes: stream.getContents(),
      mimeType: 'application/octet-stream',
    });
  };

  const walkTree = (node: PDFDict) => {
    const namesArr = node.lookupMaybe(PDFName.of('Names'), PDFArray);
    if (namesArr) {
      for (let i = 0; i + 1 < namesArr.size(); i += 2) {
        const key = readNameString(namesArr.get(i));
        extractFromFileSpec(key, namesArr.get(i + 1));
      }
    }
    const kids = node.lookupMaybe(PDFName.of('Kids'), PDFArray);
    if (kids) {
      for (let i = 0; i < kids.size(); i++) {
        const kid = doc.context.lookupMaybe(kids.get(i), PDFDict);
        if (kid) walkTree(kid);
      }
    }
  };

  const names = doc.catalog.lookupMaybe(PDFName.of('Names'), PDFDict);
  const embeddedFiles = names?.lookupMaybe(PDFName.of('EmbeddedFiles'), PDFDict);
  if (embeddedFiles) walkTree(embeddedFiles);

  return results;
}

export async function attachFilesToPdf(
  pdfBytes: Uint8Array,
  filesToAttach: { name: string; bytes: Uint8Array; mimeType?: string }[]
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  for (const item of filesToAttach) {
    await doc.attach(item.bytes, item.name, {
      mimeType: item.mimeType || 'application/octet-stream',
      description: `Attached locally via LocalKit`,
    });
  }
  return doc.save({ useObjectStreams: true });
}

export async function extractEmbeddedImagesFromPdf(
  pdfBytes: Uint8Array
): Promise<{ name: string; bytes: Uint8Array; mimeType: string; width: number; height: number }[]> {
  const { PDFDocument, PDFName, PDFRawStream } = await getPdfLib();
  const doc = await PDFDocument.load(pdfBytes, { ignoreEncryption: true });
  const results: {
    name: string;
    bytes: Uint8Array;
    mimeType: string;
    width: number;
    height: number;
  }[] = [];

  let idx = 1;
  for (const [, obj] of doc.context.enumerateIndirectObjects()) {
    if (!(obj instanceof PDFRawStream)) continue;
    const subtype = obj.dict.get(PDFName.of('Subtype'))?.toString();
    if (subtype !== '/Image') continue;

    const filter = obj.dict.get(PDFName.of('Filter'))?.toString() ?? '';
    const w = Number(obj.dict.get(PDFName.of('Width'))?.toString() ?? 0);
    const h = Number(obj.dict.get(PDFName.of('Height'))?.toString() ?? 0);

    if (filter.includes('DCTDecode')) {
      results.push({
        name: `image-${String(idx++).padStart(3, '0')}.jpg`,
        bytes: obj.getContents(),
        mimeType: 'image/jpeg',
        width: w,
        height: h,
      });
    } else if (filter.includes('JPXDecode')) {
      results.push({
        name: `image-${String(idx++).padStart(3, '0')}.jp2`,
        bytes: obj.getContents(),
        mimeType: 'image/jp2',
        width: w,
        height: h,
      });
    }
  }
  return results;
}

export async function detectBlankPages(
  bytes: Uint8Array,
  threshold = 0.002
): Promise<{ blankPages1Based: number[]; totalPages: number }> {
  const pdfJsDoc = await openPdfJsDocument(bytes);
  const blankPages1Based: number[] = [];
  try {
    for (let p = 1; p <= pdfJsDoc.numPages; p++) {
      const page = await pdfJsDoc.getPage(p);
      const textContent = await page.getTextContent();
      const textLen = textContent.items
        .map((it) => ('str' in it ? it.str.trim() : ''))
        .join('').length;

      if (textLen > 0) {
        page.cleanup();
        continue;
      }

      const viewport = page.getViewport({ scale: 0.4 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      page.cleanup();

      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let nonWhite = 0;
      const totalPixels = canvas.width * canvas.height;
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] < 245 || data[i + 1] < 245 || data[i + 2] < 245) {
          nonWhite++;
        }
      }
      disposeCanvas(canvas);
      if (nonWhite / Math.max(1, totalPixels) <= threshold) {
        blankPages1Based.push(p);
      }
    }
    return { blankPages1Based, totalPages: pdfJsDoc.numPages };
  } finally {
    await pdfJsDoc.loadingTask.destroy();
  }
}

export interface PageOverlayItem {
  id: string;
  page1Based: number;
  kind: 'text' | 'rect' | 'highlight' | 'redact' | 'image' | 'freehand';
  /** Normalized 0..1 coordinates relative to page width/height from top-left */
  xNorm: number;
  yNorm: number;
  wNorm: number;
  hNorm: number;
  text?: string;
  fontSize?: number;
  colorHex?: string;
  opacity?: number;
  imageBytes?: Uint8Array;
  imageMime?: 'image/png' | 'image/jpeg';
  pointsNorm?: { x: number; y: number }[];
}

export async function applyOverlaysToPdf(
  bytes: Uint8Array,
  overlays: PageOverlayItem[],
  rasterizeRedactedPages = true
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
  const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();

  const redactedPagesSet = new Set<number>();

  for (const ov of overlays) {
    const page = pages[ov.page1Based - 1];
    if (!page) continue;
    const { width, height } = page.getSize();
    const x = ov.xNorm * width;
    const w = ov.wNorm * width;
    const h = ov.hNorm * height;
    const yBottom = height - (ov.yNorm + ov.hNorm) * height;
    const [r, g, b] = hexToRgbTuple(ov.colorHex ?? '#111827');

    if (ov.kind === 'redact') {
      redactedPagesSet.add(ov.page1Based);
      page.drawRectangle({
        x,
        y: yBottom,
        width: w,
        height: h,
        color: rgb(0, 0, 0),
        opacity: 1,
      });
    } else if (ov.kind === 'highlight') {
      page.drawRectangle({
        x,
        y: yBottom,
        width: w,
        height: h,
        color: rgb(1, 0.92, 0.23),
        opacity: ov.opacity ?? 0.38,
      });
    } else if (ov.kind === 'rect') {
      page.drawRectangle({
        x,
        y: yBottom,
        width: w,
        height: h,
        borderColor: rgb(r, g, b),
        borderWidth: 2,
      });
    } else if (ov.kind === 'text' && ov.text) {
      const fs = ov.fontSize ?? 14;
      page.drawText(toWinAnsiSafe(ov.text), {
        x,
        y: height - ov.yNorm * height - fs,
        size: fs,
        font,
        color: rgb(r, g, b),
        opacity: ov.opacity ?? 1,
      });
    } else if (ov.kind === 'image' && ov.imageBytes) {
      const embedded =
        ov.imageMime === 'image/jpeg'
          ? await doc.embedJpg(ov.imageBytes)
          : await doc.embedPng(ov.imageBytes);
      page.drawImage(embedded, {
        x,
        y: yBottom,
        width: Math.max(12, w),
        height: Math.max(12, h),
      });
    } else if (ov.kind === 'freehand' && ov.pointsNorm && ov.pointsNorm.length > 1) {
      for (let i = 1; i < ov.pointsNorm.length; i++) {
        const p0 = ov.pointsNorm[i - 1];
        const p1 = ov.pointsNorm[i];
        page.drawLine({
          start: { x: p0.x * width, y: height - p0.y * height },
          end: { x: p1.x * width, y: height - p1.y * height },
          thickness: 2,
          color: rgb(r, g, b),
          opacity: ov.opacity ?? 1,
        });
      }
    }
  }

  let savedBytes = await doc.save({ useObjectStreams: true });

  // True security redaction: rasterize pages containing redaction boxes so underlying text is unrecoverable
  if (rasterizeRedactedPages && redactedPagesSet.size > 0) {
    const pdfJsDoc = await openPdfJsDocument(savedBytes);
    const cleanDoc = await PDFDocument.load(savedBytes);
    const finalDoc = await PDFDocument.create();
    try {
      for (let p = 1; p <= pdfJsDoc.numPages; p++) {
        if (redactedPagesSet.has(p)) {
          const { canvas } = await renderPdfPageToCanvas(pdfJsDoc, p, 2);
          const pngBytes = await canvasToUint8Array(canvas, 'image/png');
          disposeCanvas(canvas);
          const img = await finalDoc.embedPng(pngBytes);
          const origPage = await pdfJsDoc.getPage(p);
          const vp1 = origPage.getViewport({ scale: 1 });
          origPage.cleanup();
          const outPage = finalDoc.addPage([vp1.width, vp1.height]);
          outPage.drawImage(img, { x: 0, y: 0, width: vp1.width, height: vp1.height });
        } else {
          const [copied] = await finalDoc.copyPages(cleanDoc, [p - 1]);
          finalDoc.addPage(copied);
        }
      }
    } finally {
      await pdfJsDoc.loadingTask.destroy();
    }
    savedBytes = await finalDoc.save({ useObjectStreams: true });
  }

  return savedBytes;
}
