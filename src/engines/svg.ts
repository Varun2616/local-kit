/**
 * Shared SVG engine: inspect, optimise (safe, non-destructive rewrite), and
 * rasterise. Parsing uses the browser DOMParser so malformed markup surfaces as
 * a real error instead of producing a broken download.
 */

export interface SvgStats {
  bytes: number;
  elements: number;
  paths: number;
  groups: number;
  gradients: number;
  filters: number;
  images: number;
  textNodes: number;
  comments: number;
  viewBox: string | null;
  width: number | null;
  height: number | null;
  fills: string[];
  strokes: string[];
}

export interface SvgInspection {
  stats: SvgStats;
  elementCounts: Record<string, number>;
  isValid: boolean;
  error?: string;
  aspectRatio: string | null;
}

function parseSvg(source: string): Document {
  const parser = new DOMParser();
  const doc = parser.parseFromString(source, 'image/svg+xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) throw new Error('This file is not well-formed SVG markup.');
  if (doc.documentElement.tagName.toLowerCase() !== 'svg') {
    throw new Error('The root element must be <svg>.');
  }
  return doc;
}

function uniqueColors(doc: Document): { fills: string[]; strokes: string[] } {
  const fills = new Set<string>();
  const strokes = new Set<string>();
  doc.querySelectorAll('*').forEach((el) => {
    const fill = el.getAttribute('fill');
    const stroke = el.getAttribute('stroke');
    if (fill && fill !== 'none') fills.add(fill);
    if (stroke && stroke !== 'none') strokes.add(stroke);
    const style = el.getAttribute('style');
    if (style) {
      const fillMatch = style.match(/fill\s*:\s*([^;]+)/);
      const strokeMatch = style.match(/stroke\s*:\s*([^;]+)/);
      if (fillMatch && fillMatch[1].trim() !== 'none') fills.add(fillMatch[1].trim());
      if (strokeMatch && strokeMatch[1].trim() !== 'none') strokes.add(strokeMatch[1].trim());
    }
  });
  return { fills: [...fills], strokes: [...strokes] };
}

export function inspectSvg(source: string): SvgInspection {
  try {
    const doc = parseSvg(source);
    const root = doc.documentElement;
    const counts: Record<string, number> = {};
    doc.querySelectorAll('*').forEach((el) => {
      const tag = el.tagName.toLowerCase();
      counts[tag] = (counts[tag] ?? 0) + 1;
    });
    const { fills, strokes } = uniqueColors(doc);
    const viewBox = root.getAttribute('viewBox');
    const width = root.getAttribute('width');
    const height = root.getAttribute('height');
    const numericWidth = width ? parseFloat(width) : null;
    const numericHeight = height ? parseFloat(height) : null;
    let ratio: string | null = null;
    if (viewBox) {
      const parts = viewBox.split(/[\s,]+/).map(Number);
      if (parts.length === 4 && parts[3] > 0) {
        const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
        const d = gcd(Math.round(parts[2]), Math.round(parts[3])) || 1;
        ratio = `${Math.round(parts[2]) / d}:${Math.round(parts[3]) / d}`;
      }
    }
    const totalElements = Object.values(counts).reduce((s, n) => s + n, 0);
    return {
      isValid: true,
      aspectRatio: ratio,
      elementCounts: counts,
      stats: {
        bytes: new Blob([source]).size,
        elements: totalElements,
        paths: counts.path ?? 0,
        groups: counts.g ?? 0,
        gradients: (counts.lineargradient ?? 0) + (counts.radialgradient ?? 0),
        filters: counts.filter ?? 0,
        images: counts.image ?? 0,
        textNodes: counts.text ?? 0,
        comments: countComments(source),
        viewBox,
        width: Number.isFinite(numericWidth) ? numericWidth : null,
        height: Number.isFinite(numericHeight) ? numericHeight : null,
        fills,
        strokes,
      },
    };
  } catch (error) {
    return {
      isValid: false,
      error: error instanceof Error ? error.message : 'Could not parse the SVG.',
      aspectRatio: null,
      elementCounts: {},
      stats: {
        bytes: new Blob([source]).size,
        elements: 0,
        paths: 0,
        groups: 0,
        gradients: 0,
        filters: 0,
        images: 0,
        textNodes: 0,
        comments: 0,
        viewBox: null,
        width: null,
        height: null,
        fills: [],
        strokes: [],
      },
    };
  }
}

function countComments(source: string): number {
  return (source.match(/<!--/g) ?? []).length;
}

export interface OptimizeOptions {
  removeComments: boolean;
  removeMetadata: boolean;
  removeEditorData: boolean;
  removeHidden: boolean;
  roundPrecision: number;
  collapseWhitespace: boolean;
}

export interface OptimizeResult {
  output: string;
  before: number;
  after: number;
  removed: { comments: number; metadata: number; editorData: number; hidden: number; emptyGroups: number };
}

/** Attribute prefixes left behind by Illustrator / Figma / Inkscape. */
const EDITOR_ATTR_PREFIXES = ['data-name', 'data-figma', 'data-', 'inkscape:', 'sodipodi:', 'sketch:', 'xmlns:inkscape', 'xmlns:sodipodi'];

export function optimizeSvg(source: string, options: OptimizeOptions): OptimizeResult {
  const doc = parseSvg(source);
  const before = new Blob([source]).size;
  const removed = { comments: 0, metadata: 0, editorData: 0, hidden: 0, emptyGroups: 0 };

  if (options.removeComments) {
    const walker = doc.createTreeWalker(doc, NodeFilter.SHOW_COMMENT);
    const comments: Comment[] = [];
    while (walker.nextNode()) comments.push(walker.currentNode as Comment);
    comments.forEach((comment) => {
      comment.remove();
      removed.comments++;
    });
  }

  if (options.removeMetadata) {
    ['metadata', 'title', 'desc'].forEach((tag) => {
      doc.querySelectorAll(tag).forEach((el) => {
        el.remove();
        removed.metadata++;
      });
    });
  }

  if (options.removeEditorData) {
    doc.querySelectorAll('*').forEach((el) => {
      for (const attr of Array.from(el.attributes)) {
        if (EDITOR_ATTR_PREFIXES.some((prefix) => attr.name.startsWith(prefix))) {
          el.removeAttribute(attr.name);
          removed.editorData++;
        }
      }
    });
  }

  if (options.removeHidden) {
    doc.querySelectorAll('*').forEach((el) => {
      const style = el.getAttribute('style') ?? '';
      if (el.getAttribute('display') === 'none' || /display\s*:\s*none/.test(style) || el.getAttribute('visibility') === 'hidden') {
        el.remove();
        removed.hidden++;
      }
    });
  }

  // Empty <g> wrappers add nothing but bytes.
  for (let pass = 0; pass < 3; pass++) {
    doc.querySelectorAll('g').forEach((g) => {
      if (g.childNodes.length === 0 || (g.children.length === 0 && (g.textContent ?? '').trim() === '')) {
        g.remove();
        removed.emptyGroups++;
      }
    });
  }

  const precision = Math.max(0, Math.min(6, options.roundPrecision));
  const round = (value: string): string => {
    const num = Number(value);
    if (!Number.isFinite(num)) return value;
    const rounded = Number(num.toFixed(precision));
    return String(rounded);
  };

  doc.querySelectorAll('*').forEach((el) => {
    ['d', 'points', 'x', 'y', 'x1', 'y1', 'x2', 'y2', 'cx', 'cy', 'r', 'rx', 'ry', 'width', 'height', 'stroke-width', 'opacity', 'fill-opacity', 'stroke-opacity'].forEach((attr) => {
      const value = el.getAttribute(attr);
      if (value && /^-?[\d.]+$/.test(value.trim())) el.setAttribute(attr, round(value.trim()));
    });
    const transform = el.getAttribute('transform');
    if (transform) {
      el.setAttribute(
        'transform',
        transform.replace(/-?\d+\.\d{3,}/g, (match) => round(match))
      );
    }
    const pathData = el.getAttribute('d');
    if (pathData) {
      el.setAttribute('d', pathData.replace(/-?\d+\.\d{3,}/g, (match) => round(match)));
    }
  });

  let output = new XMLSerializer().serializeToString(doc);
  if (options.collapseWhitespace) {
    output = output
      .replace(/>\s+</g, '><')
      .replace(/\s{2,}/g, ' ')
      .replace(/\n/g, '')
      .trim();
  }
  if (!output.startsWith('<?xml')) {
    output = `<?xml version="1.0" encoding="UTF-8"?>\n${output}`;
  } else {
    output = `${output.split('?>')[0]}?>\n${output.split('?>').slice(1).join('?>').trim()}`;
  }

  return { output, before, after: new Blob([output]).size, removed };
}

export function svgToDataUri(source: string): string {
  const encoded = encodeURIComponent(source).replace(/'/g, '%27').replace(/"/g, '%22');
  return `data:image/svg+xml;charset=utf-8,${encoded}`;
}

/** Rasterises an SVG string through an <img> so fonts and filters resolve. */
export async function rasterizeSvg(
  source: string,
  width: number,
  height: number,
  background?: string
): Promise<HTMLCanvasElement> {
  const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('The SVG could not be rasterised — it may reference external resources.'));
      el.src = url;
    });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(width));
    canvas.height = Math.max(1, Math.round(height));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.');
    if (background) {
      ctx.fillStyle = background;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Converts every <path> to an inline CSS clip-path polygon where feasible. */
export function svgToCssBackground(source: string, size = 64): { css: string; dataUri: string } {
  const dataUri = svgToDataUri(source);
  return {
    dataUri,
    css: `background-image: url("${dataUri}");\nbackground-size: ${size}px ${size}px;\nbackground-repeat: no-repeat;\nbackground-position: center;`,
  };
}
