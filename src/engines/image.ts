/**
 * Shared raster-image engine.
 *
 * Every Stage 2 image tool funnels through this module so decode, resample,
 * pixel filters, palette quantisation and encoding exist exactly once.
 * All entry points are synchronous-ish canvas work behind async decode/encode,
 * and every decoded bitmap is closed by the caller via `decoded.close()`.
 */

export type RasterFormat = 'png' | 'jpeg' | 'webp' | 'avif';

export interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  /** Releases the bitmap / object URL backing `source`. Idempotent. */
  close: () => void;
}

export interface Canvas2D {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
}

/** Guard against 8 GB-RAM laptops trying to allocate a 200 MP canvas. */
export const MAX_PIXELS = 40_000_000;

export const FORMAT_MIME: Record<RasterFormat, string> = {
  png: 'image/png',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  avif: 'image/avif',
};

export const FORMAT_EXT: Record<RasterFormat, string> = {
  png: 'png',
  jpeg: 'jpg',
  webp: 'webp',
  avif: 'avif',
};

/* ------------------------------------------------------------------ */
/* Decode                                                              */
/* ------------------------------------------------------------------ */

function loadHtmlImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('This file could not be decoded as an image.'));
    img.src = url;
  });
}

export async function decodeImage(input: Blob): Promise<DecodedImage> {
  try {
    const bitmap = await createImageBitmap(input);
    let closed = false;
    return {
      source: bitmap,
      width: bitmap.width,
      height: bitmap.height,
      close: () => {
        if (closed) return;
        closed = true;
        bitmap.close();
      },
    };
  } catch {
    // SVG, HEIC and a few exotic formats only decode through <img>.
    const url = URL.createObjectURL(input);
    let closed = false;
    try {
      const img = await loadHtmlImage(url);
      const width = img.naturalWidth || img.width || 1024;
      const height = img.naturalHeight || img.height || 1024;
      return {
        source: img,
        width,
        height,
        close: () => {
          if (closed) return;
          closed = true;
          img.src = '';
          URL.revokeObjectURL(url);
        },
      };
    } catch (error) {
      URL.revokeObjectURL(url);
      throw error;
    }
  }
}

/* ------------------------------------------------------------------ */
/* Canvas plumbing                                                     */
/* ------------------------------------------------------------------ */

export function createCanvas(width: number, height: number, readback = false): Canvas2D {
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (w * h > MAX_PIXELS) {
    throw new Error(
      `That would need a ${w}×${h} canvas (${Math.round((w * h) / 1_000_000)} MP). The limit is 40 MP — scale the image down first.`
    );
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', readback ? { willReadFrequently: true } : undefined);
  if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.');
  return { canvas, ctx };
}

export function canvasFromImage(
  image: DecodedImage | HTMLCanvasElement,
  width: number,
  height: number,
  background?: string
): Canvas2D {
  const { canvas, ctx } = createCanvas(width, height, true);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const source = 'source' in image ? image.source : image;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

export function cloneCanvas(source: HTMLCanvasElement): Canvas2D {
  const { canvas, ctx } = createCanvas(source.width, source.height, true);
  ctx.drawImage(source, 0, 0);
  return { canvas, ctx };
}

export function readPixels(canvas: HTMLCanvasElement): ImageData {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.');
  return ctx.getImageData(0, 0, canvas.width, canvas.height);
}

export function writePixels(canvas: HTMLCanvasElement, data: ImageData): void {
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.');
  ctx.putImageData(data, 0, 0);
}

/* ------------------------------------------------------------------ */
/* Encode                                                              */
/* ------------------------------------------------------------------ */

export function supportsFormat(format: RasterFormat): boolean {
  if (format === 'png' || format === 'jpeg') return true;
  try {
    const probe = document.createElement('canvas');
    probe.width = 1;
    probe.height = 1;
    return probe.toDataURL(FORMAT_MIME[format]).startsWith(`data:${FORMAT_MIME[format]}`);
  } catch {
    return false;
  }
}

export function canvasToBlob(
  canvas: HTMLCanvasElement,
  format: RasterFormat = 'png',
  quality = 0.9
): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error(`Encoding to ${format.toUpperCase()} failed.`));
      },
      FORMAT_MIME[format],
      format === 'png' ? undefined : Math.min(1, Math.max(0.05, quality))
    );
  });
}

export async function canvasToBytes(
  canvas: HTMLCanvasElement,
  format: RasterFormat = 'png',
  quality = 0.9
): Promise<Uint8Array> {
  return new Uint8Array(await (await canvasToBlob(canvas, format, quality)).arrayBuffer());
}

export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read the file.'));
    reader.readAsDataURL(blob);
  });
}

export async function downloadFileName(name: string): Promise<string> {
  return name.replace(/\.[^.]+$/, '');
}

/* ------------------------------------------------------------------ */
/* Geometry                                                            */
/* ------------------------------------------------------------------ */

export type FitMode = 'contain' | 'cover' | 'fill' | 'inside';

export interface ResizeOptions {
  width?: number;
  height?: number;
  fit?: FitMode;
  background?: string;
  minimum?: boolean;
}

export function resizeCanvas(image: DecodedImage, options: ResizeOptions): Canvas2D {
  const fit = options.fit ?? 'contain';
  const targetW = Math.max(1, Math.round(options.width ?? image.width));
  const targetH = Math.max(1, Math.round(options.height ?? image.height));

  if (fit === 'fill' || fit === 'inside') {
    const ratio = Math.min(targetW / image.width, targetH / image.height);
    if (fit === 'inside' && ratio >= 1 && options.minimum !== true) {
      return canvasFromImage(image, image.width, image.height);
    }
    return canvasFromImage(image, image.width * ratio, image.height * ratio, options.background);
  }

  const { canvas, ctx } = createCanvas(targetW, targetH, true);
  if (options.background) {
    ctx.fillStyle = options.background;
    ctx.fillRect(0, 0, targetW, targetH);
  }
  const scale =
    fit === 'cover'
      ? Math.max(targetW / image.width, targetH / image.height)
      : Math.min(targetW / image.width, targetH / image.height);
  const drawW = image.width * scale;
  const drawH = image.height * scale;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(image.source, (targetW - drawW) / 2, (targetH - drawH) / 2, drawW, drawH);
  return { canvas, ctx };
}

/** Nearest-neighbour scale — used by pixel-art and ico tools. */
export function resizeNearest(source: HTMLCanvasElement, width: number, height: number): Canvas2D {
  const { canvas, ctx } = createCanvas(width, height, true);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

export function cropCanvas(
  source: HTMLCanvasElement,
  x: number,
  y: number,
  width: number,
  height: number,
  background?: string
): Canvas2D {
  const { canvas, ctx } = createCanvas(width, height, true);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.drawImage(source, x, y, width, height, 0, 0, canvas.width, canvas.height);
  return { canvas, ctx };
}

export function rotateCanvas(
  source: HTMLCanvasElement,
  degrees: number,
  background?: string
): Canvas2D {
  const normalized = ((Math.round(degrees / 90) * 90) % 360 + 360) % 360;
  if (normalized === 0) return cloneCanvas(source);
  const quarter = normalized === 90 || normalized === 270;
  const outW = quarter ? source.height : source.width;
  const outH = quarter ? source.width : source.height;
  const { canvas, ctx } = createCanvas(outW, outH, true);
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, outW, outH);
  }
  ctx.translate(outW / 2, outH / 2);
  ctx.rotate((normalized * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return { canvas, ctx };
}

export function flipCanvas(source: HTMLCanvasElement, axis: 'horizontal' | 'vertical' | 'both'): Canvas2D {
  const { canvas, ctx } = createCanvas(source.width, source.height, true);
  ctx.translate(axis === 'horizontal' || axis === 'both' ? source.width : 0, axis === 'vertical' || axis === 'both' ? source.height : 0);
  ctx.scale(axis === 'horizontal' || axis === 'both' ? -1 : 1, axis === 'vertical' || axis === 'both' ? -1 : 1);
  ctx.drawImage(source, 0, 0);
  return { canvas, ctx };
}

export function roundedCornersCanvas(source: HTMLCanvasElement, radius: number): Canvas2D {
  const { canvas, ctx } = createCanvas(source.width, source.height, true);
  const r = Math.max(0, Math.min(radius, Math.min(canvas.width, canvas.height) / 2));
  ctx.beginPath();
  roundRectPath(ctx, 0, 0, canvas.width, canvas.height, r);
  ctx.clip();
  ctx.drawImage(source, 0, 0);
  return { canvas, ctx };
}

export function circleCropCanvas(source: HTMLCanvasElement): Canvas2D {
  const size = Math.min(source.width, source.height);
  const { canvas, ctx } = createCanvas(size, size, true);
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
  ctx.clip();
  ctx.drawImage(
    source,
    (source.width - size) / 2,
    (source.height - size) / 2,
    size,
    size,
    0,
    0,
    size,
    size
  );
  return { canvas, ctx };
}

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number
): void {
  const r = Math.max(0, Math.min(radius, Math.min(width, height) / 2));
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function addBorder(
  source: HTMLCanvasElement,
  width: number,
  color: string,
  radius = 0
): Canvas2D {
  const pad = Math.max(0, Math.round(width));
  const { canvas, ctx } = createCanvas(source.width + pad * 2, source.height + pad * 2, true);
  ctx.fillStyle = color;
  ctx.beginPath();
  roundRectPath(ctx, 0, 0, canvas.width, canvas.height, radius + pad);
  ctx.fill();
  if (radius > 0) {
    ctx.save();
    ctx.beginPath();
    roundRectPath(ctx, pad, pad, source.width, source.height, radius);
    ctx.clip();
    ctx.drawImage(source, pad, pad);
    ctx.restore();
  } else {
    ctx.drawImage(source, pad, pad);
  }
  return { canvas, ctx };
}

/* ------------------------------------------------------------------ */
/* Pixel filters                                                       */
/* ------------------------------------------------------------------ */

export type FilterId =
  | 'grayscale'
  | 'sepia'
  | 'invert'
  | 'threshold'
  | 'posterize'
  | 'solarize'
  | 'gamma'
  | 'brightness-contrast'
  | 'saturate'
  | 'hue-rotate'
  | 'duotone'
  | 'vignette'
  | 'grain'
  | 'blur'
  | 'sharpen'
  | 'emboss'
  | 'edge'
  | 'pixelate'
  | 'halftone'
  | 'sketch'
  | 'tint'
  | 'colorize';

export interface FilterStep {
  id: FilterId;
  amount?: number;
  color?: string;
  secondary?: string;
  size?: number;
}

export interface FilterContext {
  width: number;
  height: number;
}

type PixelFn = (data: Uint8ClampedArray, step: FilterStep, ctx: FilterContext) => void;

const clamp255 = (v: number): number => (v < 0 ? 0 : v > 255 ? 255 : v);

function parseHexColor(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((c) => c + c)
          .join('')
      : clean.padEnd(6, '0').slice(0, 6);
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function luma(r: number, g: number, b: number): number {
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function eachPixel(data: Uint8ClampedArray, fn: (r: number, g: number, b: number, a: number, i: number) => [number, number, number, number]) {
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = fn(data[i], data[i + 1], data[i + 2], data[i + 3], i);
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = a;
  }
}

const FILTERS: Record<Exclude<FilterId, 'blur' | 'sharpen' | 'emboss' | 'edge' | 'pixelate' | 'halftone' | 'sketch' | 'vignette' | 'grain'>, PixelFn> = {
  grayscale: (data) =>
    eachPixel(data, (r, g, b, a) => {
      const y = luma(r, g, b);
      return [y, y, y, a];
    }),
  sepia: (data) =>
    eachPixel(data, (r, g, b, a) => [
      clamp255(0.393 * r + 0.769 * g + 0.189 * b),
      clamp255(0.349 * r + 0.686 * g + 0.168 * b),
      clamp255(0.272 * r + 0.534 * g + 0.131 * b),
      a,
    ]),
  invert: (data) => eachPixel(data, (r, g, b, a) => [255 - r, 255 - g, 255 - b, a]),
  threshold: (data, step) => {
    const t = step.amount ?? 128;
    eachPixel(data, (r, g, b, a) => {
      const v = luma(r, g, b) >= t ? 255 : 0;
      return [v, v, v, a];
    });
  },
  posterize: (data, step) => {
    const levels = Math.max(2, Math.round(step.amount ?? 5));
    const table = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) table[i] = Math.round((Math.round((i / 255) * (levels - 1)) / (levels - 1)) * 255);
    eachPixel(data, (r, g, b, a) => [table[r], table[g], table[b], a]);
  },
  solarize: (data, step) => {
    const t = step.amount ?? 128;
    eachPixel(data, (r, g, b, a) => [
      r > t ? 255 - r : r,
      g > t ? 255 - g : g,
      b > t ? 255 - b : b,
      a,
    ]);
  },
  gamma: (data, step) => {
    const g = Math.max(0.05, step.amount ?? 1);
    const table = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) table[i] = clamp255(Math.pow(i / 255, 1 / g) * 255);
    eachPixel(data, (r, gr, b, a) => [table[r], table[gr], table[b], a]);
  },
  'brightness-contrast': (data, step) => {
    const brightness = step.amount ?? 0; // -100..100
    const contrast = ((step.size ?? 0) + 100) / 100; // size carries -100..100
    const table = new Uint8ClampedArray(256);
    for (let i = 0; i < 256; i++) {
      table[i] = clamp255((i - 128) * contrast + 128 + (brightness / 100) * 128);
    }
    eachPixel(data, (r, g, b, a) => [table[r], table[g], table[b], a]);
  },
  saturate: (data, step) => {
    const s = Math.max(0, (step.amount ?? 100) / 100);
    eachPixel(data, (r, g, b, a) => {
      const y = luma(r, g, b);
      return [clamp255(y + (r - y) * s), clamp255(y + (g - y) * s), clamp255(y + (b - y) * s), a];
    });
  },
  'hue-rotate': (data, step) => {
    const deg = ((step.amount ?? 0) * Math.PI) / 180;
    const cos = Math.cos(deg);
    const sin = Math.sin(deg);
    const m = [
      0.213 + cos * 0.787 - sin * 0.213,
      0.715 - cos * 0.715 - sin * 0.715,
      0.072 - cos * 0.072 + sin * 0.928,
      0.213 - cos * 0.213 + sin * 0.143,
      0.715 + cos * 0.285 + sin * 0.14,
      0.072 - cos * 0.072 - sin * 0.283,
      0.213 - cos * 0.213 - sin * 0.787,
      0.715 - cos * 0.715 + sin * 0.715,
      0.072 + cos * 0.928 + sin * 0.072,
    ];
    eachPixel(data, (r, g, b, a) => [
      clamp255(m[0] * r + m[1] * g + m[2] * b),
      clamp255(m[3] * r + m[4] * g + m[5] * b),
      clamp255(m[6] * r + m[7] * g + m[8] * b),
      a,
    ]);
  },
  duotone: (data, step) => {
    const [sr, sg, sb] = parseHexColor(step.color ?? '#0b1020');
    const [hr, hg, hb] = parseHexColor(step.secondary ?? '#f4d58d');
    eachPixel(data, (r, g, b, a) => {
      const t = luma(r, g, b) / 255;
      return [sr + (hr - sr) * t, sg + (hg - sg) * t, sb + (hb - sb) * t, a];
    });
  },
  tint: (data, step) => {
    const [tr, tg, tb] = parseHexColor(step.color ?? '#2563eb');
    const strength = Math.min(1, Math.max(0, (step.amount ?? 40) / 100));
    eachPixel(data, (r, g, b, a) => [
      clamp255(r * (1 - strength) + tr * strength),
      clamp255(g * (1 - strength) + tg * strength),
      clamp255(b * (1 - strength) + tb * strength),
      a,
    ]);
  },
  colorize: (data, step) => {
    const [hr, hg, hb] = parseHexColor(step.color ?? '#e0a35c');
    const [sr, sg, sb] = parseHexColor(step.secondary ?? '#1b2a4a');
    eachPixel(data, (r, g, b, a) => {
      const t = luma(r, g, b) / 255;
      // Preserve luminance shape, push mid-tones toward the warm hue.
      const warm = t;
      const out = [
        sr + (hr - sr) * warm,
        sg + (hg - sg) * warm,
        sb + (hb - sb) * warm,
      ];
      return [out[0] * 0.75 + r * 0.25, out[1] * 0.75 + g * 0.25, out[2] * 0.75 + b * 0.25, a];
    });
  },
};

function boxBlurPass(src: Uint8ClampedArray, dst: Uint8ClampedArray, width: number, height: number, radius: number, horizontal: boolean): void {
  const r = Math.max(1, Math.round(radius));
  const window = r * 2 + 1;
  const len = horizontal ? width : height;
  const outer = horizontal ? height : width;
  for (let o = 0; o < outer; o++) {
    let sumR = 0;
    let sumG = 0;
    let sumB = 0;
    let sumA = 0;
    for (let k = -r; k <= r; k++) {
      const i = Math.min(len - 1, Math.max(0, k));
      const p = horizontal ? (o * width + i) * 4 : (i * width + o) * 4;
      sumR += src[p];
      sumG += src[p + 1];
      sumB += src[p + 2];
      sumA += src[p + 3];
    }
    for (let i = 0; i < len; i++) {
      const p = horizontal ? (o * width + i) * 4 : (i * width + o) * 4;
      dst[p] = sumR / window;
      dst[p + 1] = sumG / window;
      dst[p + 2] = sumB / window;
      dst[p + 3] = sumA / window;
      const addIdx = Math.min(len - 1, i + r + 1);
      const subIdx = Math.max(0, i - r);
      const pa = horizontal ? (o * width + addIdx) * 4 : (addIdx * width + o) * 4;
      const ps = horizontal ? (o * width + subIdx) * 4 : (subIdx * width + o) * 4;
      sumR += src[pa] - src[ps];
      sumG += src[pa + 1] - src[ps + 1];
      sumB += src[pa + 2] - src[ps + 2];
      sumA += src[pa + 3] - src[ps + 3];
    }
  }
}

function blurImageData(imageData: ImageData, radius: number, passes = 3): void {
  const { width, height } = imageData;
  const src = new Uint8ClampedArray(imageData.data);
  const tmp = new Uint8ClampedArray(src.length);
  let remaining = passes;
  while (remaining-- > 0) {
    boxBlurPass(src, tmp, width, height, radius, true);
    boxBlurPass(tmp, src, width, height, radius, false);
  }
  imageData.data.set(src);
}

function convolve3x3(src: Uint8ClampedArray, dst: Uint8ClampedArray, width: number, height: number, kernel: number[], divisor: number, offset: number): void {
  const copy = new Uint8ClampedArray(src);
  const d = divisor === 0 ? 1 : divisor;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let k = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++, k++) {
          const px = Math.min(width - 1, Math.max(0, x + kx));
          const py = Math.min(height - 1, Math.max(0, y + ky));
          const p = (py * width + px) * 4;
          r += copy[p] * kernel[k];
          g += copy[p + 1] * kernel[k];
          b += copy[p + 2] * kernel[k];
        }
      }
      const p = (y * width + x) * 4;
      dst[p] = clamp255(r / d + offset);
      dst[p + 1] = clamp255(g / d + offset);
      dst[p + 2] = clamp255(b / d + offset);
      dst[p + 3] = copy[p + 3];
    }
  }
}

/**
 * Applies an ordered filter stack to a canvas in place. Convolution and blur
 * steps run on a copied buffer so ordering is predictable.
 */
export function applyFilters(canvas: HTMLCanvasElement, steps: FilterStep[]): HTMLCanvasElement {
  if (steps.length === 0) return canvas;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.');

  for (const step of steps) {
    const width = canvas.width;
    const height = canvas.height;
    const imageData = ctx.getImageData(0, 0, width, height);
    const data = imageData.data;

    switch (step.id) {
      case 'blur':
        blurImageData(imageData, Math.max(1, step.amount ?? 4));
        break;
      case 'sharpen': {
        const amount = Math.min(3, Math.max(0, (step.amount ?? 50) / 100));
        const dst = new Uint8ClampedArray(data.length);
        convolve3x3(data, dst, width, height, [0, -amount, 0, -amount, 1 + 4 * amount, -amount, 0, -amount, 0], 1, 0);
        data.set(dst);
        break;
      }
      case 'emboss': {
        const dst = new Uint8ClampedArray(data.length);
        convolve3x3(data, dst, width, height, [-2, -1, 0, -1, 1, 1, 0, 1, 2], 1, 128);
        data.set(dst);
        break;
      }
      case 'edge': {
        const dst = new Uint8ClampedArray(data.length);
        convolve3x3(data, dst, width, height, [-1, -1, -1, -1, 8, -1, -1, -1, -1], 1, 0);
        data.set(dst);
        break;
      }
      case 'pixelate': {
        const block = Math.max(2, Math.round(step.amount ?? 10));
        for (let y = 0; y < height; y += block) {
          for (let x = 0; x < width; x += block) {
            let r = 0;
            let g = 0;
            let b = 0;
            let a = 0;
            let n = 0;
            for (let by = 0; by < block && y + by < height; by++) {
              for (let bx = 0; bx < block && x + bx < width; bx++) {
                const q = ((y + by) * width + (x + bx)) * 4;
                r += data[q];
                g += data[q + 1];
                b += data[q + 2];
                a += data[q + 3];
                n++;
              }
            }
            for (let by = 0; by < block && y + by < height; by++) {
              for (let bx = 0; bx < block && x + bx < width; bx++) {
                const q = ((y + by) * width + (x + bx)) * 4;
                data[q] = r / n;
                data[q + 1] = g / n;
                data[q + 2] = b / n;
                data[q + 3] = a / n;
              }
            }
          }
        }
        break;
      }
      case 'halftone': {
        const cell = Math.max(3, Math.round(step.amount ?? 6));
        const out = new Uint8ClampedArray(data.length);
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const p = (y * width + x) * 4;
            const cx = (x % cell) - cell / 2;
            const cy = (y % cell) - cell / 2;
            const dist = Math.sqrt(cx * cx + cy * cy) / (cell / Math.SQRT2);
            const v = luma(data[p], data[p + 1], data[p + 2]) / 255;
            const ink = v < 0.5 ? 1 : 1 - v * 2 + 0.5;
            const on = dist < ink ? 0 : 255;
            out[p] = on;
            out[p + 1] = on;
            out[p + 2] = on;
            out[p + 3] = 255;
          }
        }
        data.set(out);
        break;
      }
      case 'sketch': {
        const gray = new Uint8ClampedArray(data.length);
        for (let i = 0; i < data.length; i += 4) {
          const y = luma(data[i], data[i + 1], data[i + 2]);
          gray[i] = y;
          gray[i + 1] = y;
          gray[i + 2] = y;
          gray[i + 3] = 255;
        }
        const blurred = new Uint8ClampedArray(gray);
        const blurData = new ImageData(new Uint8ClampedArray(gray), width, height);
        blurImageData(blurData, 6, 2);
        blurred.set(blurData.data);
        for (let i = 0; i < data.length; i += 4) {
          const dodge = Math.min(255, (gray[i] * 255) / Math.max(1, 255 - blurred[i] + 1));
          data[i] = dodge;
          data[i + 1] = dodge;
          data[i + 2] = dodge;
          data[i + 3] = 255;
        }
        break;
      }
      case 'vignette': {
        const strength = Math.min(1, Math.max(0, (step.amount ?? 60) / 100));
        const cx = width / 2;
        const cy = height / 2;
        const maxDist = Math.sqrt(cx * cx + cy * cy);
        for (let y = 0; y < height; y++) {
          for (let x = 0; x < width; x++) {
            const dx = x - cx;
            const dy = y - cy;
            const t = Math.sqrt(dx * dx + dy * dy) / maxDist;
            const factor = 1 - strength * Math.pow(Math.max(0, t - 0.35) / 0.65, 2);
            const p = (y * width + x) * 4;
            data[p] *= factor;
            data[p + 1] *= factor;
            data[p + 2] *= factor;
          }
        }
        break;
      }
      case 'grain': {
        const amount = Math.min(1, Math.max(0, (step.amount ?? 25) / 100));
        for (let i = 0; i < data.length; i += 4) {
          const n = (Math.random() - 0.5) * 255 * amount;
          data[i] = clamp255(data[i] + n);
          data[i + 1] = clamp255(data[i + 1] + n);
          data[i + 2] = clamp255(data[i + 2] + n);
        }
        break;
      }
      default: {
        const fn = FILTERS[step.id as keyof typeof FILTERS];
        if (fn) fn(data, step, { width, height });
      }
    }

    ctx.putImageData(imageData, 0, 0);
  }
  return canvas;
}

/* ------------------------------------------------------------------ */
/* Palette + quantisation                                              */
/* ------------------------------------------------------------------ */

export interface PaletteColor {
  hex: string;
  rgb: [number, number, number];
  share: number;
}

function toHex(r: number, g: number, b: number): string {
  return `#${[r, g, b].map((v) => Math.round(clamp255(v)).toString(16).padStart(2, '0')).join('')}`;
}

interface Bucket {
  pixels: [number, number, number][];
  min: [number, number, number];
  max: [number, number, number];
}

function bucketFrom(pixels: [number, number, number][]): Bucket {
  const min: [number, number, number] = [255, 255, 255];
  const max: [number, number, number] = [0, 0, 0];
  for (const p of pixels) {
    for (let c = 0; c < 3; c++) {
      if (p[c] < min[c]) min[c] = p[c];
      if (p[c] > max[c]) max[c] = p[c];
    }
  }
  return { pixels, min, max };
}

/** Median-cut palette extraction with alpha awareness. */
export function extractPalette(source: HTMLCanvasElement, count = 8, sampleStep = 3): PaletteColor[] {
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.');
  const { width, height } = source;
  const data = ctx.getImageData(0, 0, width, height).data;
  const pixels: [number, number, number][] = [];
  const step = Math.max(1, sampleStep);
  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const p = (y * width + x) * 4;
      if (data[p + 3] < 16) continue;
      pixels.push([data[p], data[p + 1], data[p + 2]]);
    }
  }
  if (pixels.length === 0) return [];

  let buckets: Bucket[] = [bucketFrom(pixels)];
  while (buckets.length < count) {
    let index = -1;
    let bestRange = -1;
    buckets.forEach((bucket, i) => {
      if (bucket.pixels.length < 2) return;
      const range = Math.max(
        bucket.max[0] - bucket.min[0],
        bucket.max[1] - bucket.min[1],
        bucket.max[2] - bucket.min[2]
      );
      if (range > bestRange) {
        bestRange = range;
        index = i;
      }
    });
    if (index < 0) break;
    const bucket = buckets[index];
    const channel = (bucket.max[0] - bucket.min[0] >= bucket.max[1] - bucket.min[1] && bucket.max[0] - bucket.min[0] >= bucket.max[2] - bucket.min[2]) ? 0 : bucket.max[1] - bucket.min[1] >= bucket.max[2] - bucket.min[2] ? 1 : 2;
    const sorted = [...bucket.pixels].sort((a, b) => a[channel] - b[channel]);
    const mid = Math.floor(sorted.length / 2);
    const next = buckets.filter((_, i) => i !== index);
    next.push(bucketFrom(sorted.slice(0, mid)), bucketFrom(sorted.slice(mid)));
    buckets = next;
  }

  const total = pixels.length;
  return buckets
    .filter((b) => b.pixels.length > 0)
    .map((b) => {
      let r = 0;
      let g = 0;
      let bl = 0;
      for (const p of b.pixels) {
        r += p[0];
        g += p[1];
        bl += p[2];
      }
      const n = b.pixels.length;
      const rgb: [number, number, number] = [Math.round(r / n), Math.round(g / n), Math.round(bl / n)];
      return { hex: toHex(rgb[0], rgb[1], rgb[2]), rgb, share: n / total };
    })
    .sort((a, b) => b.share - a.share);
}

/** Posterize a canvas down to `count` colours via the extracted palette. */
export function quantizeCanvas(source: HTMLCanvasElement, count = 8): Canvas2D {
  const palette = extractPalette(source, count, 1).map((c) => c.rgb);
  if (palette.length === 0) return cloneCanvas(source);
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.');
  const imageData = ctx.getImageData(0, 0, source.width, source.height);
  const data = imageData.data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 8) continue;
    let best = 0;
    let bestDist = Infinity;
    for (let p = 0; p < palette.length; p++) {
      const dr = data[i] - palette[p][0];
      const dg = data[i + 1] - palette[p][1];
      const db = data[i + 2] - palette[p][2];
      const dist = dr * dr + dg * dg + db * db;
      if (dist < bestDist) {
        bestDist = dist;
        best = p;
      }
    }
    data[i] = palette[best][0];
    data[i + 1] = palette[best][1];
    data[i + 2] = palette[best][2];
  }
  const out = createCanvas(source.width, source.height, true);
  out.ctx.putImageData(imageData, 0, 0);
  return out;
}

/* ------------------------------------------------------------------ */
/* Cutouts                                                             */
/* ------------------------------------------------------------------ */

export type CutoutMode = 'white' | 'green' | 'blue' | 'auto';

/**
 * Chroma-key / paper-background removal. Samples the four corners to learn the
 * actual background colour, then flood-fills from the edges with a tolerance —
 * interior subject pixels that merely resemble the background stay opaque.
 */
export function removeBackground(
  source: HTMLCanvasElement,
  mode: CutoutMode = 'auto',
  tolerance = 32,
  feather = false
): Canvas2D {
  const { canvas, ctx } = createCanvas(source.width, source.height, true);
  ctx.drawImage(source, 0, 0);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  const { width, height } = canvas;

  const cornerIdx = [0, (width - 1) * 4, (height - 1) * width * 4, ((height - 1) * width + width - 1) * 4];
  let br = 0;
  let bg = 0;
  let bb = 0;
  for (const i of cornerIdx) {
    br += data[i];
    bg += data[i + 1];
    bb += data[i + 2];
  }
  br /= 4;
  bg /= 4;
  bb /= 4;

  const seeds: [number, number, number] = [br, bg, bb];
  if (mode === 'green') {
    seeds[0] = 0;
    seeds[1] = 177;
    seeds[2] = 64;
  } else if (mode === 'blue') {
    seeds[0] = 0;
    seeds[1] = 71;
    seeds[2] = 171;
  } else if (mode === 'white' && br + bg + bb < 600) {
    // Corner sampling landed on a dark subject; fall back to pure white.
    seeds[0] = 255;
    seeds[1] = 255;
    seeds[2] = 255;
  }

  const tol = Math.max(1, tolerance);
  const matches = (i: number): boolean => {
    const dr = data[i] - seeds[0];
    const dg = data[i + 1] - seeds[1];
    const db = data[i + 2] - seeds[2];
    return Math.sqrt(dr * dr + dg * dg + db * db) <= tol;
  };

  const visited = new Uint8Array(width * height);
  const queue: number[] = [];
  const push = (x: number, y: number) => {
    const idx = y * width + x;
    if (visited[idx]) return;
    visited[idx] = 1;
    if (!matches(idx * 4)) return;
    queue.push(idx);
  };
  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }

  while (queue.length > 0) {
    const idx = queue.pop() as number;
    const x = idx % width;
    const y = (idx - x) / width;
    data[idx * 4 + 3] = feather ? 120 : 0;
    if (x > 0) push(x - 1, y);
    if (x < width - 1) push(x + 1, y);
    if (y > 0) push(x, y - 1);
    if (y < height - 1) push(x, y + 1);
  }

  ctx.putImageData(imageData, 0, 0);
  return { canvas, ctx };
}

/** Isolates dark ink on light paper — used by the signature extractor. */
export function extractInk(source: HTMLCanvasElement, threshold = 60, keepColor = false): Canvas2D {
  const ctx = source.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.');
  const imageData = ctx.getImageData(0, 0, source.width, source.height);
  const data = imageData.data;
  const t = 255 - Math.max(1, Math.min(250, threshold)) * 2;
  for (let i = 0; i < data.length; i += 4) {
    const y = luma(data[i], data[i + 1], data[i + 2]);
    if (y < t) {
      if (!keepColor) {
        data[i] = 15;
        data[i + 1] = 18;
        data[i + 2] = 24;
      }
      data[i + 3] = 255;
    } else {
      data[i + 3] = 0;
    }
  }
  const out = createCanvas(source.width, source.height, true);
  out.ctx.putImageData(imageData, 0, 0);
  return out;
}

/* ------------------------------------------------------------------ */
/* Composition                                                         */
/* ------------------------------------------------------------------ */

export interface GridItem {
  canvas: HTMLCanvasElement;
  label?: string;
}

export interface GridOptions {
  columns: number;
  gap: number;
  padding: number;
  background: string;
  labelHeight: number;
  labelColor: string;
  cellWidth?: number;
}

export function composeGrid(items: GridItem[], options: GridOptions): Canvas2D {
  const columns = Math.max(1, options.columns);
  const rows = Math.ceil(items.length / columns);
  const cellW = options.cellWidth ?? Math.max(...items.map((i) => i.canvas.width));
  const maxH = Math.max(...items.map((i) => i.canvas.height));
  const labelH = options.labelHeight;
  const width = options.padding * 2 + columns * cellW + (columns - 1) * options.gap;
  const height = options.padding * 2 + rows * (maxH + labelH) + (rows - 1) * options.gap;
  const { canvas, ctx } = createCanvas(width, height, true);
  ctx.fillStyle = options.background;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  items.forEach((item, i) => {
    const col = i % columns;
    const row = Math.floor(i / columns);
    const x = options.padding + col * (cellW + options.gap);
    const y = options.padding + row * (maxH + labelH + options.gap);
    const scale = Math.min(cellW / item.canvas.width, maxH / item.canvas.height);
    const w = item.canvas.width * scale;
    const h = item.canvas.height * scale;
    ctx.drawImage(item.canvas, x + (cellW - w) / 2, y + (maxH - h) / 2, w, h);
    if (item.label) {
      ctx.fillStyle = options.labelColor;
      ctx.font = `500 ${Math.max(10, Math.round(labelH * 0.4))}px "Geist Mono", ui-monospace, monospace`;
      ctx.fillText(item.label, x + cellW / 2, y + maxH + labelH / 2, cellW - 8);
    }
  });

  return { canvas, ctx };
}

export function stitchCanvases(
  canvases: HTMLCanvasElement[],
  direction: 'horizontal' | 'vertical',
  gap = 0,
  background = '#ffffff'
): Canvas2D {
  const horizontal = direction === 'horizontal';
  const totalW = horizontal
    ? canvases.reduce((s, c) => s + c.width, 0) + gap * (canvases.length - 1)
    : Math.max(...canvases.map((c) => c.width));
  const totalH = horizontal
    ? Math.max(...canvases.map((c) => c.height))
    : canvases.reduce((s, c) => s + c.height, 0) + gap * (canvases.length - 1);
  const { canvas, ctx } = createCanvas(totalW, totalH, true);
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, totalW, totalH);
  let offset = 0;
  for (const c of canvases) {
    if (horizontal) {
      ctx.drawImage(c, offset, 0);
      offset += c.width + gap;
    } else {
      ctx.drawImage(c, 0, offset);
      offset += c.height + gap;
    }
  }
  return { canvas, ctx };
}

export function splitCanvas(
  source: HTMLCanvasElement,
  pieces: number,
  direction: 'horizontal' | 'vertical',
  overlap = 0
): HTMLCanvasElement[] {
  const horizontal = direction === 'horizontal';
  const total = horizontal ? source.width : source.height;
  const size = Math.ceil(total / pieces);
  const out: HTMLCanvasElement[] = [];
  for (let i = 0; i < pieces; i++) {
    const start = Math.max(0, i * size - (i > 0 ? overlap : 0));
    const length = Math.min(size + (i > 0 ? overlap : 0), total - start);
    if (length <= 0) break;
    const piece = horizontal
      ? cropCanvas(source, start, 0, length, source.height).canvas
      : cropCanvas(source, 0, start, source.width, length).canvas;
    out.push(piece);
  }
  return out;
}

export interface TextOverlayOptions {
  text: string;
  fontFamily: string;
  fontSize: number;
  weight: number;
  color: string;
  align: CanvasTextAlign;
  position: 'top-left' | 'top-center' | 'top-right' | 'bottom-left' | 'bottom-center' | 'bottom-right' | 'center';
  padding: number;
  background?: string;
  backgroundOpacity?: number;
  shadow: boolean;
  maxWidthRatio: number;
}

export function drawTextOverlay(source: HTMLCanvasElement, options: TextOverlayOptions): Canvas2D {
  const { canvas, ctx } = createCanvas(source.width, source.height, true);
  ctx.drawImage(source, 0, 0);
  const fontSize = Math.max(8, Math.round(options.fontSize));
  ctx.font = `${options.weight} ${fontSize}px ${options.fontFamily}`;
  ctx.fillStyle = options.color;
  ctx.textBaseline = 'top';

  const maxWidth = canvas.width * options.maxWidthRatio;
  const words = options.text.split(/\s+/);
  const lines: string[] = [];
  let current = '';
  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
  }
  if (current) lines.push(current);

  const lineHeight = fontSize * 1.25;
  const blockHeight = lines.length * lineHeight;
  const pad = options.padding;
  const blockWidth = Math.min(
    maxWidth,
    Math.max(...lines.map((line) => ctx.measureText(line).width))
  );

  let x = pad;
  if (options.align === 'center') x = canvas.width / 2;
  if (options.align === 'right') x = canvas.width - pad;
  ctx.textAlign = options.align;

  let y = pad;
  if (options.position.startsWith('bottom')) y = canvas.height - pad - blockHeight;
  if (options.position === 'center') y = (canvas.height - blockHeight) / 2;

  if (options.background) {
    ctx.save();
    ctx.globalAlpha = options.backgroundOpacity ?? 0.75;
    ctx.fillStyle = options.background;
    const bgX = options.align === 'center' ? x - blockWidth / 2 : options.align === 'right' ? x - blockWidth : x;
    ctx.fillRect(bgX - pad * 0.6, y - pad * 0.4, blockWidth + pad * 1.2, blockHeight + pad * 0.8);
    ctx.restore();
  }

  if (options.shadow) {
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = Math.max(2, fontSize / 8);
    ctx.shadowOffsetY = Math.max(1, fontSize / 16);
  }

  lines.forEach((line, i) => ctx.fillText(line, x, y + i * lineHeight));
  return { canvas, ctx };
}

export function drawWatermark(
  source: HTMLCanvasElement,
  text: string,
  options: { opacity: number; angle: number; scale: number; color: string; tiled: boolean; tileGap: number }
): Canvas2D {
  const { canvas, ctx } = createCanvas(source.width, source.height, true);
  ctx.drawImage(source, 0, 0);
  const size = Math.max(10, Math.round(Math.min(canvas.width, canvas.height) * options.scale));
  ctx.font = `600 ${size}px "Geist Sans", system-ui, sans-serif`;
  ctx.fillStyle = options.color;
  ctx.globalAlpha = options.opacity;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const radians = (options.angle * Math.PI) / 180;

  if (!options.tiled) {
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(radians);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  } else {
    const gap = Math.max(40, options.tileGap);
    for (let y = -canvas.height; y < canvas.height * 2; y += gap) {
      for (let x = -canvas.width; x < canvas.width * 2; x += gap * 2) {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(radians);
        ctx.fillText(text, 0, 0);
        ctx.restore();
      }
    }
  }
  return { canvas, ctx };
}

/* ------------------------------------------------------------------ */
/* Device mockups                                                      */
/* ------------------------------------------------------------------ */

export type MockupDevice = 'browser' | 'macos' | 'windows' | 'laptop' | 'phone';

export function frameInMockup(source: HTMLCanvasElement, device: MockupDevice): Canvas2D {
  const pad = Math.round(Math.min(source.width, source.height) * 0.05) + 12;

  if (device === 'phone') {
    const bezel = Math.round(source.width * 0.09) + 14;
    const notchW = Math.round(source.width * 0.28);
    const w = source.width + bezel * 2;
    const h = source.height + bezel * 2 + Math.round(bezel * 0.6);
    const { canvas, ctx } = createCanvas(w, h, true);
    ctx.fillStyle = '#0b0d12';
    ctx.beginPath();
    roundRectPath(ctx, 0, 0, w, h, Math.round(w * 0.13));
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    roundRectPath(ctx, bezel, bezel, source.width, source.height, Math.round(w * 0.06));
    ctx.clip();
    ctx.drawImage(source, bezel, bezel);
    ctx.restore();
    ctx.fillStyle = '#0b0d12';
    ctx.beginPath();
    roundRectPath(ctx, (w - notchW) / 2, bezel - 2, notchW, Math.round(bezel * 0.9), Math.round(bezel * 0.45));
    ctx.fill();
    return { canvas, ctx };
  }

  if (device === 'laptop') {
    const baseH = Math.round(source.height * 0.035) + 16;
    const w = source.width + pad * 2;
    const h = source.height + pad * 2 + baseH;
    const { canvas, ctx } = createCanvas(w, h, true);
    ctx.fillStyle = '#14161a';
    ctx.beginPath();
    roundRectPath(ctx, 0, 0, w, h - baseH, 18);
    ctx.fill();
    ctx.fillStyle = '#0a0b0e';
    ctx.fillRect(0, h - baseH, w, baseH);
    ctx.fillStyle = '#2b2f36';
    ctx.beginPath();
    roundRectPath(ctx, w * 0.32, h - baseH + 5, w * 0.36, baseH * 0.35, 4);
    ctx.fill();
    ctx.drawImage(source, pad, pad);
    return { canvas, ctx };
  }

  const chromeH =
    device === 'browser' ? 44 : device === 'macos' ? 38 : device === 'windows' ? 36 : 40;

  const w = source.width + pad * 2;
  const h = source.height + pad * 2 + chromeH;
  const { canvas, ctx } = createCanvas(w, h, true);
  ctx.fillStyle = '#e8e8e4';
  ctx.beginPath();
  roundRectPath(ctx, 0, 0, w, h, 12);
  ctx.fill();
  ctx.fillStyle = '#f4f4f0';
  ctx.beginPath();
  roundRectPath(ctx, 0, 0, w, chromeH, 12);
  ctx.fill();
  ctx.fillRect(0, chromeH - 12, w, 12);

  if (device === 'macos' || device === 'browser') {
    const dots = ['#ff5f57', '#febc2e', '#28c840'];
    dots.forEach((color, i) => {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(pad * 0.8 + i * 18, chromeH / 2, 5.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }
  if (device === 'windows') {
    ctx.fillStyle = '#5b6069';
    ctx.font = '600 12px "Geist Sans", system-ui, sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText('LocalKit', w - 120, chromeH / 2);
  }
  if (device === 'browser') {
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    roundRectPath(ctx, pad + 66, 9, w - pad * 2 - 80, chromeH - 18, 8);
    ctx.fill();
    ctx.fillStyle = '#9aa1ad';
    ctx.font = '500 11px "Geist Mono", ui-monospace, monospace';
    ctx.textBaseline = 'middle';
    ctx.fillText('localkit.local', pad + 78, chromeH / 2);
  }

  ctx.drawImage(source, pad, chromeH + pad - 4);
  return { canvas, ctx };
}

/* ------------------------------------------------------------------ */
/* ASCII                                                               */
/* ------------------------------------------------------------------ */

export function canvasToAscii(
  source: HTMLCanvasElement,
  options: { columns: number; charset: string; invert: boolean }
): string {
  const cols = Math.max(8, Math.min(240, Math.round(options.columns)));
  const aspect = source.height / source.width;
  const rows = Math.max(1, Math.round(cols * aspect * 0.5));
  const { ctx } = createCanvas(cols, rows, true);
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(source, 0, 0, cols, rows);
  const data = ctx.getImageData(0, 0, cols, rows).data;
  const charset = options.charset.length >= 2 ? options.charset : '@%#*+=-:. ';
  const lines: string[] = [];
  for (let y = 0; y < rows; y++) {
    let line = '';
    for (let x = 0; x < cols; x++) {
      const i = (y * cols + x) * 4;
      let v = luma(data[i], data[i + 1], data[i + 2]) / 255;
      if (options.invert) v = 1 - v;
      const idx = Math.min(charset.length - 1, Math.round(v * (charset.length - 1)));
      line += charset[idx];
    }
    lines.push(line.replace(/\s+$/, ''));
  }
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* ICO                                                                 */
/* ------------------------------------------------------------------ */

/** Packs PNG payloads into a single multi-resolution .ico container. */
export function encodeIco(entries: { size: number; png: Uint8Array }[]): Uint8Array {
  const count = entries.length;
  const headerSize = 6;
  const dirSize = 16 * count;
  const total = headerSize + dirSize + entries.reduce((s, e) => s + e.png.byteLength, 0);
  const out = new Uint8Array(total);
  const view = new DataView(out.buffer);

  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type: icon
  view.setUint16(4, count, true);

  let offset = headerSize + dirSize;
  entries.forEach((entry, i) => {
    const base = headerSize + i * 16;
    out[base] = entry.size >= 256 ? 0 : entry.size;
    out[base + 1] = entry.size >= 256 ? 0 : entry.size;
    out[base + 2] = 0;
    out[base + 3] = 0;
    view.setUint16(base + 4, 1, true); // colour planes
    view.setUint16(base + 6, 32, true); // bits per pixel
    view.setUint32(base + 8, entry.png.byteLength, true);
    view.setUint32(base + 12, offset, true);
    out.set(entry.png, offset);
    offset += entry.png.byteLength;
  });

  return out;
}

/* ------------------------------------------------------------------ */
/* GIF                                                                 */
/* ------------------------------------------------------------------ */

export interface GifFrameInput {
  canvas: HTMLCanvasElement;
  /** Hundredths of a second, per the GIF89a spec. */
  delay: number;
}

export async function encodeGif(
  frames: GifFrameInput[],
  options: { loop?: boolean; maxColors?: number; dither?: boolean; width?: number; height?: number }
): Promise<Uint8Array> {
  if (frames.length === 0) throw new Error('Add at least one frame before encoding a GIF.');
  const { GIFEncoder, quantize, applyPalette } = await import('gifenc');
  const first = frames[0].canvas;
  const width = options.width ?? first.width;
  const height = options.height ?? first.height;
  const encoder = GIFEncoder();
  const maxColors = Math.min(256, Math.max(2, options.maxColors ?? 256));

  frames.forEach((frame, index) => {
    const ctx = createCanvas(width, height, true).ctx;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(frame.canvas, 0, 0, width, height);
    const { data } = ctx.getImageData(0, 0, width, height);
    const rgba = new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
    const palette = quantize(rgba, maxColors, { format: 'rgba4444' });
    const indexed = applyPalette(rgba, palette, 'rgba4444');
    encoder.writeFrame(indexed, width, height, {
      palette,
      delay: Math.max(2, Math.round(frame.delay)),
      repeat: options.loop === false ? -1 : 0,
      first: index === 0,
      dispose: 2,
    });
  });

  encoder.finish();
  return encoder.bytes();
}

export interface DecodedGifFrame {
  canvas: HTMLCanvasElement;
  delay: number;
}

/** Decodes every frame of an animated GIF into its own canvas. */
export async function decodeGifFrames(blob: Blob): Promise<DecodedGifFrame[]> {
  const { parseGIF, decompressFrames } = await import('gifuct-js');
  const buffer = await blob.arrayBuffer();
  const gif = parseGIF(buffer);
  const frames = decompressFrames(gif, true);
  const out: DecodedGifFrame[] = [];
  if (frames.length === 0) return out;

  const width = frames[0].dims.width;
  const height = frames[0].dims.height;
  const composedCtx = createCanvas(width, height, true).ctx;
  let previous: ImageData | null = null;

  for (const frame of frames) {
    const patch = new ImageData(
      new Uint8ClampedArray(frame.patch),
      frame.dims.width,
      frame.dims.height
    );
    const { canvas: patchCanvas, ctx: patchCtx } = createCanvas(frame.dims.width, frame.dims.height, true);
    patchCtx.putImageData(patch, 0, 0);

    if (frame.disposalType === 3 && previous) {
      composedCtx.putImageData(previous, 0, 0);
    }
    if (frame.disposalType === 2) {
      previous = composedCtx.getImageData(0, 0, width, height);
    }
    composedCtx.drawImage(patchCanvas, frame.dims.left, frame.dims.top);

    const { canvas: snapshot, ctx: snapshotCtx } = createCanvas(width, height, true);
    snapshotCtx.drawImage(composedCtx.canvas, 0, 0);
    out.push({
      canvas: snapshot,
      delay: Math.max(2, Math.round(frame.delay)),
    });

    if (frame.disposalType === 2 && previous) {
      composedCtx.putImageData(previous, 0, 0);
      previous = null;
    }
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

export function dimensionsLabel(width: number, height: number): string {
  const ratio = (width / height).toFixed(2);
  return `${width} × ${height} px · ${ratio}:1`;
}

export function fileBaseName(name: string): string {
  return name.replace(/\.[^.]+$/, '') || 'image';
}

export function formatFromFilename(name: string): RasterFormat | null {
  const ext = name.split('.').pop()?.toLowerCase() ?? '';
  if (ext === 'jpg' || ext === 'jpeg') return 'jpeg';
  if (ext === 'png') return 'png';
  if (ext === 'webp') return 'webp';
  if (ext === 'avif') return 'avif';
  return null;
}

/** Ensures a decoded image renders onto a white (not transparent) background. */
export function flattenOnto(source: HTMLCanvasElement, color = '#ffffff'): Canvas2D {
  const { canvas, ctx } = createCanvas(source.width, source.height, true);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(source, 0, 0);
  return { canvas, ctx };
}
