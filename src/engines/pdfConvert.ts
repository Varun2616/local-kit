import {
  canvasToUint8Array,
  closePdfJsDocument,
  disposeCanvas,
  getPdfLib,
  openPdfJsDocument,
  parsePageRange,
  renderPdfPageToCanvas,
  toWinAnsiSafe,
} from './pdfCore';

export type PagePreset = 'fit' | 'a4' | 'letter' | 'legal';

const PRESET_DIMS: Record<Exclude<PagePreset, 'fit'>, [number, number]> = {
  a4: [595.28, 841.89],
  letter: [612, 792],
  legal: [612, 1008],
};

async function imageFileToPngOrJpgBytes(
  file: File
): Promise<{ kind: 'png' | 'jpg'; bytes: Uint8Array; width: number; height: number }> {
  const raw = new Uint8Array(await file.arrayBuffer());
  const isJpg = raw[0] === 0xff && raw[1] === 0xd8;
  const isPng = raw[0] === 0x89 && raw[1] === 0x50 && raw[2] === 0x4e && raw[3] === 0x47;

  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error(`Could not decode image: ${file.name}`));
      el.src = url;
    });
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;

    if (isJpg) return { kind: 'jpg', bytes: raw, width: w, height: h };
    if (isPng) return { kind: 'png', bytes: raw, width: w, height: h };

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const pngBytes = await canvasToUint8Array(canvas, 'image/png');
    disposeCanvas(canvas);
    return { kind: 'png', bytes: pngBytes, width: w, height: h };
  } finally {
    URL.revokeObjectURL(url);
  }
}

export async function imagesToPdf(
  files: File[],
  opts: { pagePreset?: PagePreset; landscape?: boolean; marginPt?: number } = {}
): Promise<Uint8Array> {
  const { PDFDocument } = await getPdfLib();
  const doc = await PDFDocument.create();
  const preset = opts.pagePreset ?? 'a4';
  const margin = opts.marginPt ?? 24;

  for (const file of files) {
    const decoded = await imageFileToPngOrJpgBytes(file);
    const embedded =
      decoded.kind === 'jpg'
        ? await doc.embedJpg(decoded.bytes)
        : await doc.embedPng(decoded.bytes);

    if (preset === 'fit') {
      const page = doc.addPage([decoded.width + margin * 2, decoded.height + margin * 2]);
      page.drawImage(embedded, {
        x: margin,
        y: margin,
        width: decoded.width,
        height: decoded.height,
      });
    } else {
      const [baseW, baseH] = PRESET_DIMS[preset];
      const pageW = opts.landscape ? baseH : baseW;
      const pageH = opts.landscape ? baseW : baseH;
      const page = doc.addPage([pageW, pageH]);
      const availW = Math.max(36, pageW - margin * 2);
      const availH = Math.max(36, pageH - margin * 2);
      const scale = Math.min(availW / decoded.width, availH / decoded.height);
      const drawW = decoded.width * scale;
      const drawH = decoded.height * scale;
      page.drawImage(embedded, {
        x: (pageW - drawW) / 2,
        y: (pageH - drawH) / 2,
        width: drawW,
        height: drawH,
      });
    }
  }
  return doc.save({ useObjectStreams: true });
}

export async function pdfToImages(
  bytes: Uint8Array,
  opts: {
    format: 'png' | 'jpg' | 'webp';
    dpi?: number;
    quality?: number;
    pageRange?: string;
    baseName?: string;
  }
): Promise<{ name: string; bytes: Uint8Array; mimeType: string; width: number; height: number }[]> {
  const pdfJsDoc = await openPdfJsDocument(bytes);
  const scale = (opts.dpi ?? 150) / 72;
  const mime =
    opts.format === 'png'
      ? 'image/png'
      : opts.format === 'webp'
        ? 'image/webp'
        : 'image/jpeg';
  const ext = opts.format;
  const base = (opts.baseName ?? 'page').replace(/\.pdf$/i, '');
  const indices = opts.pageRange
    ? parsePageRange(opts.pageRange, pdfJsDoc.numPages)
    : Array.from({ length: pdfJsDoc.numPages }, (_, i) => i);

  const out: {
    name: string;
    bytes: Uint8Array;
    mimeType: string;
    width: number;
    height: number;
  }[] = [];

  try {
    for (const idx0 of indices) {
      const page1 = idx0 + 1;
      const { canvas, width, height } = await renderPdfPageToCanvas(pdfJsDoc, page1, scale);
      const imgBytes = await canvasToUint8Array(canvas, mime, opts.quality ?? 0.9);
      disposeCanvas(canvas);
      out.push({
        name: `${base}-p${String(page1).padStart(3, '0')}.${ext}`,
        bytes: imgBytes,
        mimeType: mime,
        width,
        height,
      });
    }
  } finally {
    await closePdfJsDocument(pdfJsDoc);
  }
  return out;
}

export interface PdfTextPage {
  pageNumber: number;
  text: string;
  lines: { text: string; fontSize: number }[];
}

export async function extractPdfTextPages(bytes: Uint8Array): Promise<PdfTextPage[]> {
  const pdfJsDoc = await openPdfJsDocument(bytes);
  const result: PdfTextPage[] = [];

  try {
    for (let p = 1; p <= pdfJsDoc.numPages; p++) {
      const page = await pdfJsDoc.getPage(p);
      const tc = await page.getTextContent();
      const lines: { text: string; fontSize: number; y: number }[] = [];
      let currentLine = '';
      let currentY: number | null = null;
      let currentSize = 12;

      for (const rawItem of tc.items) {
        if (!('str' in rawItem)) continue;
        const y = Array.isArray(rawItem.transform) ? rawItem.transform[5] : 0;
        const size = Array.isArray(rawItem.transform)
          ? Math.max(6, Math.abs(rawItem.transform[0]) || Math.abs(rawItem.transform[3]) || 12)
          : 12;

        if (currentY !== null && Math.abs(y - currentY) > Math.max(4, size * 0.45)) {
          if (currentLine.trim()) {
            lines.push({ text: currentLine.trimEnd(), fontSize: currentSize, y: currentY });
          }
          currentLine = rawItem.str;
          currentY = y;
          currentSize = size;
        } else {
          currentY = currentY ?? y;
          currentSize = size;
          currentLine += currentLine && !currentLine.endsWith(' ') && !rawItem.str.startsWith(' ') && rawItem.str ? ` ${rawItem.str}` : rawItem.str;
        }
        if ('hasEOL' in rawItem && rawItem.hasEOL) {
          if (currentLine.trim()) {
            lines.push({ text: currentLine.trimEnd(), fontSize: currentSize, y: currentY ?? 0 });
          }
          currentLine = '';
          currentY = null;
        }
      }
      if (currentLine.trim() && currentY !== null) {
        lines.push({ text: currentLine.trimEnd(), fontSize: currentSize, y: currentY });
      }
      page.cleanup();
      result.push({
        pageNumber: p,
        text: lines.map((l) => l.text).join('\n'),
        lines: lines.map(({ text, fontSize }) => ({ text, fontSize })),
      });
    }
  } finally {
    await closePdfJsDocument(pdfJsDoc);
  }
  return result;
}

export function pdfPagesToSemanticHtml(pages: PdfTextPage[], title = 'Extracted Document'): string {
  const allSizes = pages.flatMap((p) => p.lines.map((l) => l.fontSize));
  const sorted = [...allSizes].sort((a, b) => a - b);
  const medianSize = sorted.length > 0 ? sorted[Math.floor(sorted.length / 2)] : 12;

  const esc = (s: string) =>
    s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

  const sections = pages.map((page) => {
    const blocks = page.lines.map((line) => {
      if (line.fontSize >= medianSize * 1.45) return `  <h1>${esc(line.text)}</h1>`;
      if (line.fontSize >= medianSize * 1.2) return `  <h2>${esc(line.text)}</h2>`;
      return `  <p>${esc(line.text)}</p>`;
    });
    return `<section data-page="${page.pageNumber}">\n${blocks.join('\n')}\n</section>`;
  });

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${esc(title)}</title>
  <style>
    body { font-family: system-ui, sans-serif; max-width: 78ch; margin: 2rem auto; line-height: 1.6; color: #111827; padding: 0 1rem; }
    section { padding: 1.5rem 0; border-bottom: 1px solid #e5e7eb; }
    h1 { font-size: 1.5rem; margin: 0.75rem 0; }
    h2 { font-size: 1.2rem; margin: 0.6rem 0; }
    p { margin: 0.35rem 0; }
  </style>
</head>
<body>
${sections.join('\n')}
</body>
</html>`;
}

export interface DocumentBlock {
  kind: 'h1' | 'h2' | 'h3' | 'p' | 'li' | 'code' | 'quote' | 'hr' | 'image';
  text: string;
  imageDataUrl?: string;
}

async function dataUrlToEmbeddableImage(
  doc: Awaited<ReturnType<Awaited<ReturnType<typeof getPdfLib>>['PDFDocument']['create']>>,
  dataUrl: string
) {
  const match = dataUrl.match(/^data:([^;]+);base64,(.+)$/i);
  if (!match) return null;
  const mime = match[1].toLowerCase();
  const bin = atob(match[2].replace(/\s+/g, ''));
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

  try {
    if (mime.includes('jpeg') || mime.includes('jpg')) return await doc.embedJpg(bytes);
    if (mime.includes('png')) return await doc.embedPng(bytes);
    // Normalize WebP/GIF/BMP via offscreen canvas to PNG in browser environments
    if (typeof document !== 'undefined' && typeof createImageBitmap === 'function') {
      const bmp = await createImageBitmap(new Blob([bytes], { type: mime }));
      try {
        const canvas = document.createElement('canvas');
        canvas.width = bmp.width;
        canvas.height = bmp.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) return null;
        ctx.drawImage(bmp, 0, 0);
        const pngBytes = await canvasToUint8Array(canvas, 'image/png');
        disposeCanvas(canvas);
        return await doc.embedPng(pngBytes);
      } finally {
        bmp.close();
      }
    }
  } catch {
    return null;
  }
  return null;
}

export async function renderBlocksToPdf(
  blocks: DocumentBlock[],
  opts: {
    pageSize?: 'a4' | 'letter' | 'legal';
    fontFamily?: 'Helvetica' | 'TimesRoman' | 'Courier';
    fontSize?: number;
    marginPt?: number;
    lineHeight?: number;
  } = {}
): Promise<Uint8Array> {
  const { PDFDocument, StandardFonts, rgb } = await getPdfLib();
  const doc = await PDFDocument.create();

  const family = opts.fontFamily ?? 'Helvetica';
  const regularFont = await doc.embedFont(
    family === 'TimesRoman'
      ? StandardFonts.TimesRoman
      : family === 'Courier'
        ? StandardFonts.Courier
        : StandardFonts.Helvetica
  );
  const boldFont = await doc.embedFont(
    family === 'TimesRoman'
      ? StandardFonts.TimesRomanBold
      : family === 'Courier'
        ? StandardFonts.CourierBold
        : StandardFonts.HelveticaBold
  );
  const monoFont = await doc.embedFont(StandardFonts.Courier);

  const [pageW, pageH] = PRESET_DIMS[opts.pageSize ?? 'a4'];
  const margin = opts.marginPt ?? 48;
  const baseSize = opts.fontSize ?? 11;
  const lhMultiplier = opts.lineHeight ?? 1.45;
  const maxWidth = pageW - margin * 2;
  const maxHeight = pageH - margin * 2;

  let page = doc.addPage([pageW, pageH]);
  let cursorY = pageH - margin;

  const ensureSpace = (needed: number) => {
    if (cursorY - needed < margin) {
      page = doc.addPage([pageW, pageH]);
      cursorY = pageH - margin;
    }
  };

  const splitOversizedWord = (
    word: string,
    font: typeof regularFont,
    size: number,
    widthLimit: number
  ): string[] => {
    if (font.widthOfTextAtSize(word, size) <= widthLimit) return [word];
    const chunks: string[] = [];
    let cur = '';
    for (const ch of word) {
      const cand = cur + ch;
      if (font.widthOfTextAtSize(cand, size) <= widthLimit || cur.length === 0) {
        cur = cand;
      } else {
        chunks.push(cur);
        cur = ch;
      }
    }
    if (cur) chunks.push(cur);
    return chunks;
  };

  const wrapLine = (line: string, font: typeof regularFont, size: number, widthLimit: number) => {
    const safe = toWinAnsiSafe(line);
    const rawWords = safe.split(/ +/).flatMap((w) => (w ? splitOversizedWord(w, font, size, widthLimit) : []));
    const out: string[] = [];
    let current = '';
    for (const w of rawWords) {
      const candidate = current ? `${current} ${w}` : w;
      if (font.widthOfTextAtSize(candidate, size) <= widthLimit) {
        current = candidate;
      } else {
        if (current) out.push(current);
        current = w;
      }
    }
    if (current) out.push(current);
    return out.length > 0 ? out : [''];
  };

  for (const block of blocks) {
    if (block.kind === 'image' && block.imageDataUrl) {
      const embedded = await dataUrlToEmbeddableImage(doc, block.imageDataUrl);
      if (embedded) {
        const scale = Math.min(1, maxWidth / embedded.width, maxHeight / embedded.height);
        const drawW = embedded.width * scale;
        const drawH = embedded.height * scale;
        ensureSpace(drawH + 8);
        page.drawImage(embedded, {
          x: margin,
          y: cursorY - drawH,
          width: drawW,
          height: drawH,
        });
        cursorY -= drawH + 10;
      }
      continue;
    }

    if (block.kind === 'hr') {
      ensureSpace(16);
      cursorY -= 6;
      page.drawLine({
        start: { x: margin, y: cursorY },
        end: { x: pageW - margin, y: cursorY },
        thickness: 0.75,
        color: rgb(0.8, 0.82, 0.86),
      });
      cursorY -= 12;
      continue;
    }

    const size =
      block.kind === 'h1'
        ? baseSize * 1.75
        : block.kind === 'h2'
          ? baseSize * 1.38
          : block.kind === 'h3'
            ? baseSize * 1.15
            : block.kind === 'code'
              ? Math.max(9, baseSize * 0.9)
              : baseSize;
    const font =
      block.kind === 'h1' || block.kind === 'h2' || block.kind === 'h3'
        ? boldFont
        : block.kind === 'code'
          ? monoFont
          : regularFont;
    const indent =
      block.kind === 'li' ? 16 : block.kind === 'quote' ? 14 : block.kind === 'code' ? 10 : 0;
    const color =
      block.kind === 'quote'
        ? rgb(0.32, 0.36, 0.44)
        : block.kind === 'code'
          ? rgb(0.15, 0.2, 0.28)
          : rgb(0.08, 0.1, 0.14);

    if (block.kind === 'h1' || block.kind === 'h2') cursorY -= 6;

    const rawLines = block.text.split(/\r?\n/);
    const step = size * lhMultiplier;

    for (let li = 0; li < rawLines.length; li++) {
      const prefix = block.kind === 'li' && li === 0 ? '* ' : '';
      const wrapped = wrapLine(prefix + rawLines[li], font, size, maxWidth - indent);

      for (const wl of wrapped) {
        ensureSpace(step);
        if (block.kind === 'quote') {
          page.drawRectangle({
            x: margin + 2,
            y: cursorY - size + 1,
            width: 2,
            height: size + 2,
            color: rgb(0.55, 0.6, 0.7),
          });
        }
        page.drawText(wl, {
          x: margin + indent,
          y: cursorY - size,
          size,
          font,
          color,
        });
        cursorY -= step;
      }
    }
    cursorY -= block.kind === 'p' || block.kind === 'quote' || block.kind === 'code' ? 6 : 4;
  }

  return doc.save({ useObjectStreams: true });
}

export async function textToPdf(
  text: string,
  opts?: Parameters<typeof renderBlocksToPdf>[1]
): Promise<Uint8Array> {
  const blocks: DocumentBlock[] = text.split(/\r?\n\r?\n/).map((para) => ({
    kind: 'p',
    text: para,
  }));
  return renderBlocksToPdf(blocks, opts);
}

export async function markdownToPdf(
  markdown: string,
  opts?: Parameters<typeof renderBlocksToPdf>[1]
): Promise<Uint8Array> {
  const { marked } = await import('marked');
  const tokens = marked.lexer(markdown);
  const blocks: DocumentBlock[] = [];

  for (const tok of tokens) {
    if (tok.type === 'heading') {
      const kind = tok.depth === 1 ? 'h1' : tok.depth === 2 ? 'h2' : 'h3';
      blocks.push({ kind, text: tok.text });
    } else if (tok.type === 'paragraph') {
      blocks.push({ kind: 'p', text: tok.text });
    } else if (tok.type === 'blockquote') {
      blocks.push({ kind: 'quote', text: tok.text });
    } else if (tok.type === 'code') {
      blocks.push({ kind: 'code', text: tok.text });
    } else if (tok.type === 'hr') {
      blocks.push({ kind: 'hr', text: '' });
    } else if (tok.type === 'list') {
      for (const item of tok.items) {
        blocks.push({ kind: 'li', text: item.text });
      }
    } else if ('raw' in tok && typeof tok.raw === 'string' && tok.raw.trim()) {
      blocks.push({ kind: 'p', text: tok.raw.trim() });
    }
  }
  return renderBlocksToPdf(blocks, opts);
}

function extractTextWithBreaks(el: Element): string {
  const parts: string[] = [];
  for (const node of Array.from(el.childNodes)) {
    if (node.nodeType === 3) {
      parts.push(node.textContent ?? '');
    } else if (node.nodeType === 1) {
      const child = node as Element;
      const tag = child.tagName.toLowerCase();
      if (tag === 'br') parts.push('\n');
      else if (tag !== 'script' && tag !== 'style' && tag !== 'img') {
        parts.push(extractTextWithBreaks(child));
      }
    }
  }
  return parts.join('').replace(/[ \t]+\n/g, '\n').trim();
}

export async function htmlToPdf(
  html: string,
  opts?: Parameters<typeof renderBlocksToPdf>[1]
): Promise<Uint8Array> {
  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');
  const blocks: DocumentBlock[] = [];

  const emitImages = (el: Element) => {
    for (const img of Array.from(el.querySelectorAll('img'))) {
      const src = img.getAttribute('src');
      if (src && src.startsWith('data:image/')) {
        blocks.push({ kind: 'image', text: img.getAttribute('alt') ?? '', imageDataUrl: src });
      }
    }
  };

  const walk = (el: Element) => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'script' || tag === 'style' || tag === 'noscript') return;
    if (tag === 'img') {
      const src = el.getAttribute('src');
      if (src && src.startsWith('data:image/')) {
        blocks.push({ kind: 'image', text: el.getAttribute('alt') ?? '', imageDataUrl: src });
      }
      return;
    }
    if (tag === 'h1') {
      const txt = extractTextWithBreaks(el);
      if (txt) blocks.push({ kind: 'h1', text: txt });
    } else if (tag === 'h2') {
      const txt = extractTextWithBreaks(el);
      if (txt) blocks.push({ kind: 'h2', text: txt });
    } else if (tag === 'h3' || tag === 'h4' || tag === 'h5' || tag === 'h6') {
      const txt = extractTextWithBreaks(el);
      if (txt) blocks.push({ kind: 'h3', text: txt });
    } else if (tag === 'pre') {
      blocks.push({ kind: 'code', text: el.textContent ?? '' });
    } else if (tag === 'blockquote') {
      const txt = extractTextWithBreaks(el);
      if (txt) blocks.push({ kind: 'quote', text: txt });
    } else if (tag === 'li') {
      const txt = extractTextWithBreaks(el);
      if (txt) blocks.push({ kind: 'li', text: txt });
      emitImages(el);
    } else if (tag === 'hr') {
      blocks.push({ kind: 'hr', text: '' });
    } else if (tag === 'p') {
      const txt = extractTextWithBreaks(el);
      if (txt) blocks.push({ kind: 'p', text: txt });
      emitImages(el);
    } else if (tag === 'tr') {
      const cells = Array.from(el.querySelectorAll('th,td')).map((c) => extractTextWithBreaks(c).replace(/\n+/g, ' '));
      if (cells.some(Boolean)) blocks.push({ kind: 'p', text: cells.join('  |  ') });
      emitImages(el);
    } else {
      if (el.children.length === 0) {
        const txt = extractTextWithBreaks(el);
        if (txt) blocks.push({ kind: 'p', text: txt });
      } else {
        for (const node of Array.from(el.childNodes)) {
          if (node.nodeType === 1) {
            walk(node as Element);
          } else if (node.nodeType === 3) {
            const txt = node.textContent?.trim();
            if (txt) blocks.push({ kind: 'p', text: txt });
          }
        }
      }
    }
  };

  if (doc.body) {
    for (const node of Array.from(doc.body.childNodes)) {
      if (node.nodeType === 1) walk(node as Element);
      else if (node.nodeType === 3 && node.textContent?.trim()) {
        blocks.push({ kind: 'p', text: node.textContent.trim() });
      }
    }
  }

  return renderBlocksToPdf(blocks.length > 0 ? blocks : [{ kind: 'p', text: '(Empty document)' }], opts);
}

function rtfToPlainText(rtf: string): string {
  // Lightweight RTF group/control-word stripper keeping paragraphs & hex escapes
  let out = '';
  let skipDepth = 0;
  let depth = 0;
  for (let i = 0; i < rtf.length; i++) {
    const ch = rtf[i];
    if (ch === '{') {
      depth++;
      if (rtf.slice(i + 1, i + 12).match(/^\\\*?\\?(fonttbl|colortbl|stylesheet|info|pict|object|header|footer)/i)) {
        if (!skipDepth) skipDepth = depth;
      }
    } else if (ch === '}') {
      if (skipDepth === depth) skipDepth = 0;
      depth = Math.max(0, depth - 1);
    } else if (skipDepth) {
      continue;
    } else if (ch === '\\') {
      const next = rtf[i + 1];
      if (!next) break;
      if (next === "'" && i + 3 < rtf.length) {
        const hex = parseInt(rtf.slice(i + 2, i + 4), 16);
        if (!Number.isNaN(hex)) out += String.fromCharCode(hex);
        i += 3;
      } else if (next === '\\' || next === '{' || next === '}') {
        out += next;
        i++;
      } else if (next === '~') {
        out += ' ';
        i++;
      } else {
        const m = rtf.slice(i + 1).match(/^([a-zA-Z]+)(-?\d+)? ?/);
        if (m) {
          const word = m[1].toLowerCase();
          if (word === 'par' || word === 'line') out += '\n';
          else if (word === 'tab') out += '  ';
          i += m[0].length;
        }
      }
    } else if (ch !== '\r' && ch !== '\n') {
      out += ch;
    }
  }
  return out.trim();
}

export async function docxToPdf(
  docBytes: Uint8Array,
  filename = 'document.docx',
  opts?: Parameters<typeof renderBlocksToPdf>[1]
): Promise<{ pdf: Uint8Array; html: string }> {
  if (docBytes.length === 0) {
    throw new Error('The selected document file is empty.');
  }

  const isZip = docBytes[0] === 0x50 && docBytes[1] === 0x4b;
  const isOle2 = docBytes[0] === 0xd0 && docBytes[1] === 0xcf && docBytes[2] === 0x11 && docBytes[3] === 0xe0;
  const headText = new TextDecoder('utf-8', { fatal: false }).decode(docBytes.subarray(0, Math.min(512, docBytes.length))).trimStart();

  // Handle HTML, RTF, Markdown, and Plain Text documents even when saved with .doc or dropped directly
  if (headText.startsWith('{\\rtf')) {
    const full = new TextDecoder('utf-8', { fatal: false }).decode(docBytes);
    const plain = rtfToPlainText(full);
    const escaped = plain
      .split(/\n{2,}/)
      .map((p) => `<p>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br/>')}</p>`)
      .join('\n');
    return { pdf: await textToPdf(plain, opts), html: escaped };
  }

  if (headText.startsWith('<!doctype html') || headText.startsWith('<html') || /\.(html?|xhtml)$/i.test(filename)) {
    const html = new TextDecoder('utf-8', { fatal: false }).decode(docBytes);
    return { pdf: await htmlToPdf(html, opts), html };
  }

  if (/\.(md|markdown)$/i.test(filename)) {
    const md = new TextDecoder('utf-8', { fatal: false }).decode(docBytes);
    const { marked } = await import('marked');
    return { pdf: await markdownToPdf(md, opts), html: await marked.parse(md) };
  }

  if (/\.txt$/i.test(filename)) {
    const txt = new TextDecoder('utf-8', { fatal: false }).decode(docBytes);
    const escaped = `<pre>${txt.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</pre>`;
    return { pdf: await textToPdf(txt, opts), html: escaped };
  }

  if (isOle2) {
    throw new Error(
      'Legacy binary Word (.doc OLE2) format cannot be parsed reliably without a server converter. Re-save the file as .docx, .odt, .rtf, or .html in Word/LibreOffice/Google Docs and convert it here cleanly.'
    );
  }

  if (!isZip) {
    // Plain-text fallback when a text file was renamed .doc or lacks extension
    const asText = new TextDecoder('utf-8', { fatal: false }).decode(docBytes);
    const printableRatio =
      asText.replace(/[\x20-\x7E\r\n\t\u00A0-\u024F]/g, '').length / Math.max(1, asText.length);
    if (printableRatio < 0.12 && asText.trim().length > 0) {
      const escaped = `<p>${asText.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n+/g, '</p><p>')}</p>`;
      return { pdf: await textToPdf(asText, opts), html: escaped };
    }
    throw new Error('Unrecognized document binary. Supported formats: .docx, .odt, .rtf, .md, .html, and .txt.');
  }

  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(docBytes);

  // Handle OpenDocument Text (.odt)
  if (zip.file('content.xml') && !zip.file('word/document.xml')) {
    const xmlStr = await zip.file('content.xml')!.async('string');
    const xmlDoc = new DOMParser().parseFromString(xmlStr, 'application/xml');
    const blocks: DocumentBlock[] = [];
    const htmlParts: string[] = [];
    const body = xmlDoc.getElementsByTagName('office:text')[0] ?? xmlDoc.documentElement;
    for (const el of Array.from(body.querySelectorAll('h, p, list-item'))) {
      const local = el.localName;
      const txt = (el.textContent ?? '').trim();
      if (!txt) continue;
      if (local === 'h') {
        blocks.push({ kind: 'h2', text: txt });
        htmlParts.push(`<h2>${txt}</h2>`);
      } else if (local === 'list-item') {
        blocks.push({ kind: 'li', text: txt });
        htmlParts.push(`<li>${txt}</li>`);
      } else {
        blocks.push({ kind: 'p', text: txt });
        htmlParts.push(`<p>${txt}</p>`);
      }
    }
    if (blocks.length === 0) throw new Error('No readable text content found inside this .odt archive.');
    return { pdf: await renderBlocksToPdf(blocks, opts), html: htmlParts.join('\n') };
  }

  // Handle standard OOXML Word (.docx)
  if (!zip.file('word/document.xml')) {
    throw new Error('This ZIP archive is not a valid .docx document (missing word/document.xml).');
  }

  const mammothMod = await import('mammoth');
  const mammoth = mammothMod.default ?? mammothMod;
  const ab = docBytes.buffer.slice(docBytes.byteOffset, docBytes.byteOffset + docBytes.byteLength) as ArrayBuffer;

  const res = await mammoth.convertToHtml(
    { arrayBuffer: ab },
    {
      convertImage: mammoth.images.imgElement(async (image) => {
        try {
          const b64 = await image.read('base64');
          return { src: `data:${image.contentType || 'image/png'};base64,${b64}` };
        } catch {
          return { src: '', alt: '[Embedded image omitted]' };
        }
      }),
    }
  );

  let htmlOut = (res.value ?? '').trim();

  // Fallback for DOCX documents using shapes/textboxes (<w:txbxContent>) that Mammoth omits
  if (!htmlOut) {
    const docXml = await zip.file('word/document.xml')!.async('string');
    const parsedXml = new DOMParser().parseFromString(docXml, 'application/xml');
    const paras = Array.from(parsedXml.getElementsByTagName('w:p'))
      .map((p) =>
        Array.from(p.getElementsByTagName('w:t'))
          .map((t) => t.textContent ?? '')
          .join('')
          .trim()
      )
      .filter(Boolean);
    htmlOut = paras.length > 0
      ? paras.map((p) => `<p>${p.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}</p>`).join('\n')
      : '<p>(Empty document)</p>';
  }

  const pdf = await htmlToPdf(htmlOut, opts);
  return { pdf, html: htmlOut };
}

export async function pptxToPdf(pptxBytes: Uint8Array): Promise<{ pdf: Uint8Array; slideCount: number }> {
  const { default: JSZip } = await import('jszip');
  const { PDFDocument } = await getPdfLib();
  const zip = await JSZip.loadAsync(pptxBytes);

  const slideNames = Object.keys(zip.files)
    .filter((name) => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
      const nb = parseInt(b.match(/slide(\d+)\.xml/i)?.[1] ?? '0', 10);
      return na - nb;
    });

  if (slideNames.length === 0) {
    throw new Error('No slides found inside PPTX archive (expected ppt/slides/slide*.xml).');
  }

  const parser = new DOMParser();
  const outDoc = await PDFDocument.create();
  const slideW = 960;
  const slideH = 540;

  for (let sIdx = 0; sIdx < slideNames.length; sIdx++) {
    const xmlStr = await zip.file(slideNames[sIdx])!.async('string');
    const xmlDoc = parser.parseFromString(xmlStr, 'application/xml');
    const paragraphs = Array.from(xmlDoc.getElementsByTagName('a:p'))
      .map((p) =>
        Array.from(p.getElementsByTagName('a:t'))
          .map((t) => t.textContent ?? '')
          .join('')
          .trim()
      )
      .filter(Boolean);

    const canvas = document.createElement('canvas');
    canvas.width = slideW * 1.5;
    canvas.height = slideH * 1.5;
    const ctx = canvas.getContext('2d')!;
    ctx.scale(1.5, 1.5);

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, slideW, slideH);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(0, 0, slideW, 6);

    const title = paragraphs[0] ?? `Slide ${sIdx + 1}`;
    ctx.fillStyle = '#0f172a';
    ctx.font = '600 28px "Geist Sans", system-ui, sans-serif';
    ctx.fillText(title.slice(0, 75), 48, 76, slideW - 96);

    ctx.fillStyle = '#334155';
    ctx.font = '400 18px "Geist Sans", system-ui, sans-serif';
    let y = 132;
    for (let i = 1; i < paragraphs.length && y < slideH - 48; i++) {
      const line = `• ${paragraphs[i]}`;
      const words = line.split(/\s+/);
      let cur = '';
      for (const w of words) {
        const cand = cur ? `${cur} ${w}` : w;
        if (ctx.measureText(cand).width > slideW - 110) {
          ctx.fillText(cur, 52, y);
          y += 28;
          cur = `  ${w}`;
        } else {
          cur = cand;
        }
      }
      if (cur && y < slideH - 48) {
        ctx.fillText(cur, 52, y);
        y += 34;
      }
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = '500 12px "Geist Mono", monospace';
    ctx.fillText(`${sIdx + 1} / ${slideNames.length}`, slideW - 72, slideH - 24);

    const pngBytes = await canvasToUint8Array(canvas, 'image/png');
    disposeCanvas(canvas);
    const img = await outDoc.embedPng(pngBytes);
    const page = outDoc.addPage([slideW, slideH]);
    page.drawImage(img, { x: 0, y: 0, width: slideW, height: slideH });
  }

  return {
    pdf: await outDoc.save({ useObjectStreams: true }),
    slideCount: slideNames.length,
  };
}
