/**
 * Shared colour-science engine.
 *
 * Powers the /design colour tools (contrast, palettes, ramps, blindness
 * simulation) and the /images palette tools. Every conversion is perceptual
 * where it matters: mixing happens in Oklab, not sRGB, so gradients and ramps
 * do not dip through mud.
 */

export interface RGB {
  r: number;
  g: number;
  b: number;
}

export interface RGBA extends RGB {
  a: number;
}

export interface HSL {
  h: number;
  s: number;
  l: number;
}

export interface Oklch {
  l: number;
  c: number;
  h: number;
}

export interface NamedColor {
  name: string;
  hex: string;
}

const NAMED_COLORS: [string, string][] = [
  ['black', '#000000'], ['white', '#ffffff'], ['red', '#ff0000'], ['lime', '#00ff00'],
  ['blue', '#0000ff'], ['yellow', '#ffff00'], ['cyan', '#00ffff'], ['magenta', '#ff00ff'],
  ['silver', '#c0c0c0'], ['gray', '#808080'], ['maroon', '#800000'], ['olive', '#808000'],
  ['green', '#008000'], ['purple', '#800080'], ['teal', '#008080'], ['navy', '#000080'],
  ['orange', '#ffa500'], ['gold', '#ffd700'], ['coral', '#ff7f50'], ['salmon', '#fa8072'],
  ['tomato', '#ff6347'], ['crimson', '#dc143c'], ['firebrick', '#b22222'], ['darkred', '#8b0000'],
  ['indianred', '#cd5c5c'], ['lightcoral', '#f08080'], ['rosybrown', '#bc8f8f'], ['brown', '#a52a2a'],
  ['sienna', '#a0522d'], ['chocolate', '#d2691e'], ['peru', '#cd853f'], ['tan', '#d2b48c'],
  ['wheat', '#f5deb3'], ['bisque', '#ffe4c4'], ['blanchedalmond', '#ffebcd'], ['antiquewhite', '#faebd7'],
  ['beige', '#f5f5dc'], ['khaki', '#f0e68c'], ['darkkhaki', '#bdb76b'], ['palegoldenrod', '#eee8aa'],
  ['lightgoldenrodyellow', '#fafad2'], ['lightyellow', '#ffffe0'], ['ivory', '#fffff0'], ['lemonchiffon', '#fffacd'],
  ['honeydew', '#f0fff0'], ['mintcream', '#f5fffa'], ['azure', '#f0ffff'], ['aliceblue', '#f0f8ff'],
  ['ghostwhite', '#f8f8ff'], ['lavender', '#e6e6fa'], ['thistle', '#d8bfd8'], ['plum', '#dda0dd'],
  ['orchid', '#da70d6'], ['violet', '#ee82ee'], ['fuchsia', '#ff00ff'], ['mediumorchid', '#ba55d3'],
  ['darkorchid', '#9932cc'], ['darkviolet', '#9400d3'], ['blueviolet', '#8a2be2'], ['indigo', '#4b0082'],
  ['slateblue', '#6a5acd'], ['darkslateblue', '#483d8b'], ['mediumslateblue', '#7b68ee'], ['mediumpurple', '#9370db'],
  ['rebeccapurple', '#663399'], ['lavenderblush', '#fff0f5'], ['palevioletred', '#db7093'], ['mediumvioletred', '#c71585'],
  ['deeppink', '#ff1493'], ['hotpink', '#ff69b4'], ['lightpink', '#ffb6c1'], ['pink', '#ffc0cb'],
  ['mistyrose', '#ffe4e1'], ['seashell', '#fff5ee'], ['linen', '#faf0e6'], ['oldlace', '#fdf5e6'],
  ['floralwhite', '#fffaf0'], ['snow', '#fffafa'], ['whitesmoke', '#f5f5f5'], ['gainsboro', '#dcdcdc'],
  ['lightgray', '#d3d3d3'], ['lightgrey', '#d3d3d3'], ['darkgray', '#a9a9a9'], ['darkgrey', '#a9a9a9'],
  ['dimgray', '#696969'], ['dimgrey', '#696969'], ['slategray', '#708090'], ['slategrey', '#708090'],
  ['lightslategray', '#778899'], ['lightslategrey', '#778899'], ['darkslategray', '#2f4f4f'], ['darkslategrey', '#2f4f4f'],
  ['steelblue', '#4682b4'], ['lightsteelblue', '#b0c4de'], ['cornflowerblue', '#6495ed'], ['royalblue', '#4169e1'],
  ['dodgerblue', '#1e90ff'], ['deepskyblue', '#00bfff'], ['skyblue', '#87ceeb'], ['lightskyblue', '#87cefa'],
  ['lightblue', '#add8e6'], ['powderblue', '#b0e0e6'], ['cadetblue', '#5f9ea0'], ['teal', '#008080'],
  ['turquoise', '#40e0d0'], ['mediumturquoise', '#48d1cc'], ['darkturquoise', '#00ced1'], ['paleturquoise', '#afeeee'],
  ['aquamarine', '#7fffd4'], ['mediumaquamarine', '#66cdaa'], ['springgreen', '#00ff7f'], ['mediumspringgreen', '#00fa9a'],
  ['seagreen', '#2e8b57'], ['mediumseagreen', '#3cb371'], ['darkseagreen', '#8fbc8f'], ['lightseagreen', '#20b2aa'],
  ['forestgreen', '#228b22'], ['darkgreen', '#006400'], ['darkolivegreen', '#556b2f'], ['olivedrab', '#6b8e23'],
  ['yellowgreen', '#9acd32'], ['greenyellow', '#adff2f'], ['chartreuse', '#7fff00'], ['lawngreen', '#7cfc00'],
  ['palegreen', '#98fb98'], ['lightgreen', '#90ee90'], ['darkorange', '#ff8c00'], ['orange', '#ffa500'],
  ['goldenrod', '#daa520'], ['darkgoldenrod', '#b8860b'], ['sandybrown', '#f4a460'], ['burlywood', '#deb887'],
  ['navajowhite', '#ffdead'], ['peachpuff', '#ffdab9'], ['moccasin', '#ffe4b5'], ['papayawhip', '#ffefd5'],
];

export const COLOR_NAMES: NamedColor[] = NAMED_COLORS.map(([name, hex]) => ({ name, hex }));

export function clamp(value: number, min = 0, max = 1): number {
  return Math.min(max, Math.max(min, value));
}

export function normalizeHex(input: string): string {
  let hex = input.trim().replace(/^#/, '');
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  if (hex.length === 4) hex = hex.split('').map((c) => c + c).join('');
  if (hex.length === 8) hex = hex.slice(0, 6);
  if (!/^[0-9a-f]{6}$/i.test(hex)) return '#000000';
  return `#${hex.toLowerCase()}`;
}

export function parseColor(input: string): RGBA {
  const value = input.trim();
  if (value.startsWith('#')) {
    const hex = normalizeHex(value);
    return {
      r: parseInt(hex.slice(1, 3), 16),
      g: parseInt(hex.slice(3, 5), 16),
      b: parseInt(hex.slice(5, 7), 16),
      a: 1,
    };
  }
  const rgbMatch = value.match(/^rgba?\(([^)]+)\)$/i);
  if (rgbMatch) {
    const parts = rgbMatch[1].split(/[,/\s]+/).filter(Boolean).map(Number);
    return { r: parts[0] ?? 0, g: parts[1] ?? 0, b: parts[2] ?? 0, a: parts[3] ?? 1 };
  }
  const hslMatch = value.match(/^hsla?\(([^)]+)\)$/i);
  if (hslMatch) {
    const parts = hslMatch[1].split(/[,/\s]+/).filter(Boolean);
    const hsl = hslToRgb({ h: parseFloat(parts[0]) || 0, s: parseFloat(parts[1]) / 100 || 0, l: parseFloat(parts[2]) / 100 || 0 });
    return { ...hsl, a: parts[3] !== undefined ? parseFloat(parts[3]) : 1 };
  }
  const named = NAMED_COLORS.find(([name]) => name === value.toLowerCase());
  if (named) return parseColor(named[1]);
  return { r: 0, g: 0, b: 0, a: 1 };
}

export function rgbToHex({ r, g, b }: RGB): string {
  return `#${[r, g, b]
    .map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, '0'))
    .join('')}`;
}

export function rgbToHsl({ r, g, b }: RGB): HSL {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  let h = 0;
  let s = 0;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === rn) h = ((gn - bn) / d + (gn < bn ? 6 : 0)) / 6;
    else if (max === gn) h = ((bn - rn) / d + 2) / 6;
    else h = ((rn - gn) / d + 4) / 6;
  }
  return { h: h * 360, s, l };
}

export function hslToRgb({ h, s, l }: HSL): RGB {
  const hue = ((h % 360) + 360) % 360 / 360;
  if (s === 0) {
    const v = Math.round(l * 255);
    return { r: v, g: v, b: v };
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hueToRgb = (t: number): number => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return {
    r: Math.round(hueToRgb(hue + 1 / 3) * 255),
    g: Math.round(hueToRgb(hue) * 255),
    b: Math.round(hueToRgb(hue - 1 / 3) * 255),
  };
}

/* ---------------------------- Oklab / Oklch ---------------------------- */

function srgbToLinear(channel: number): number {
  const c = channel / 255;
  return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function linearToSrgb(channel: number): number {
  const c = channel <= 0.0031308 ? channel * 12.92 : 1.055 * Math.pow(channel, 1 / 2.4) - 0.055;
  return Math.round(clamp(c) * 255);
}

export function rgbToOklch(rgb: RGB): Oklch {
  const r = srgbToLinear(rgb.r);
  const g = srgbToLinear(rgb.g);
  const b = srgbToLinear(rgb.b);

  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);

  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;

  const c = Math.sqrt(A * A + B * B);
  let h = (Math.atan2(B, A) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { l: L, c, h };
}

export function oklchToRgb({ l, c, h }: Oklch): RGB {
  const hr = (h * Math.PI) / 180;
  const A = Math.cos(hr) * c;
  const B = Math.sin(hr) * c;

  const l_ = l + 0.3963377774 * A + 0.2158037573 * B;
  const m_ = l - 0.1055613458 * A - 0.0638541728 * B;
  const s_ = l - 0.0894841775 * A - 1.291485548 * B;

  const l3 = l_ * l_ * l_;
  const m3 = m_ * m_ * m_;
  const s3 = s_ * s_ * s_;

  const r = +4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3;
  const g = -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3;
  const b = -0.0041960863 * l3 - 0.7034186147 * m3 + 1.707614701 * s3;

  return { r: linearToSrgb(r), g: linearToSrgb(g), b: linearToSrgb(b) };
}

/** Pulls an out-of-gamut Oklch colour back to sRGB by reducing chroma. */
export function oklchToSrgbGamut(lch: Oklch): RGB {
  let lo = 0;
  let hi = lch.c;
  let best = oklchToRgb({ ...lch, c: 0 });
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const candidate = oklchToRgb({ ...lch, c: mid });
    const inGamut =
      candidate.r >= 0 && candidate.r <= 255 &&
      candidate.g >= 0 && candidate.g <= 255 &&
      candidate.b >= 0 && candidate.b <= 255;
    if (inGamut) {
      best = candidate;
      lo = mid;
    } else {
      hi = mid;
    }
  }
  return best;
}

export function oklchToCss({ l, c, h }: Oklch, alpha = 1): string {
  const pct = (l * 100).toFixed(2).replace(/\.?0+$/, '');
  const chroma = c.toFixed(4).replace(/\.?0+$/, '');
  const hue = h.toFixed(1).replace(/\.?0+$/, '');
  return alpha >= 1 ? `oklch(${pct}% ${chroma} ${hue})` : `oklch(${pct}% ${chroma} ${hue} / ${alpha})`;
}

export function mixOklab(a: string, b: string, t: number): string {
  const ca = rgbToOklch(parseColor(a));
  const cb = rgbToOklch(parseColor(b));
  // Shortest-hue interpolation so blue→red does not travel through green.
  let h1 = ca.h;
  let h2 = cb.h;
  if (h2 - h1 > 180) h2 -= 360;
  if (h1 - h2 > 180) h1 -= 360;
  const mixed: Oklch = {
    l: ca.l + (cb.l - ca.l) * t,
    c: ca.c + (cb.c - ca.c) * t,
    h: h1 + (h2 - h1) * t,
  };
  return rgbToHex(oklchToSrgbGamut({ ...mixed, h: ((mixed.h % 360) + 360) % 360 }));
}

/* ---------------------------- Contrast ---------------------------- */

export function relativeLuminance(rgb: RGB): number {
  const r = srgbToLinear(rgb.r);
  const g = srgbToLinear(rgb.g);
  const b = srgbToLinear(rgb.b);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(parseColor(a));
  const lb = relativeLuminance(parseColor(b));
  const light = Math.max(la, lb);
  const dark = Math.min(la, lb);
  return (light + 0.05) / (dark + 0.05);
}

export interface ContrastReport {
  ratio: number;
  aaNormal: boolean;
  aaLarge: boolean;
  aaaNormal: boolean;
  aaaLarge: boolean;
  grade: 'AAA' | 'AA' | 'AA Large' | 'Fail';
}

export function contrastReport(a: string, b: string): ContrastReport {
  const ratio = contrastRatio(a, b);
  const aaNormal = ratio >= 4.5;
  const aaLarge = ratio >= 3;
  const aaaNormal = ratio >= 7;
  const aaaLarge = ratio >= 4.5;
  return {
    ratio,
    aaNormal,
    aaLarge,
    aaaNormal,
    aaaLarge,
    grade: aaaNormal ? 'AAA' : aaNormal ? 'AA' : aaLarge ? 'AA Large' : 'Fail',
  };
}

/** Nudges one colour along lightness until it clears `target` contrast. */
export function suggestAccessible(bg: string, fg: string, target = 4.5): string {
  const bgLum = relativeLuminance(parseColor(bg));
  const base = rgbToOklch(parseColor(fg));
  const goLighter = bgLum < 0.5;
  for (let i = 0; i <= 40; i++) {
    const l = clamp(base.l + (goLighter ? 1 : -1) * i * 0.02, 0.02, 0.985);
    const candidate = rgbToHex(oklchToSrgbGamut({ ...base, l }));
    if (contrastRatio(bg, candidate) >= target) return candidate;
  }
  return goLighter ? '#ffffff' : '#000000';
}

/* ---------------------------- Harmonies ---------------------------- */

export type HarmonyId =
  | 'complementary'
  | 'analogous'
  | 'triadic'
  | 'tetradic'
  | 'split-complementary'
  | 'monochrome'
  | 'shades';

export const HARMONIES: { id: HarmonyId; label: string; description: string }[] = [
  { id: 'complementary', label: 'Complementary', description: 'Opposite on the wheel — maximum contrast.' },
  { id: 'analogous', label: 'Analogous', description: 'Neighbouring hues — calm and cohesive.' },
  { id: 'triadic', label: 'Triadic', description: 'Three evenly spaced hues — vibrant but balanced.' },
  { id: 'tetradic', label: 'Tetradic', description: 'Two complementary pairs — rich, needs a dominant hue.' },
  { id: 'split-complementary', label: 'Split complementary', description: 'Base plus the two hues flanking its complement.' },
  { id: 'monochrome', label: 'Monochrome', description: 'One hue across lightness steps.' },
  { id: 'shades', label: 'Shades & tints', description: 'Lighter, darker and desaturated variants.' },
];

export function harmonyPalette(base: string, harmony: HarmonyId): string[] {
  const lch = rgbToOklch(parseColor(base));
  const make = (h: number, dl = 0, dc = 0): string =>
    rgbToHex(oklchToSrgbGamut({ l: clamp(lch.l + dl, 0.08, 0.96), c: Math.max(0, lch.c + dc), h: ((h % 360) + 360) % 360 }));

  switch (harmony) {
    case 'complementary':
      return [base, make(lch.h + 180), make(lch.h, 0.16, -0.05), make(lch.h + 180, -0.16, -0.04)];
    case 'analogous':
      return [make(lch.h - 30), make(lch.h - 15), base, make(lch.h + 15), make(lch.h + 30)];
    case 'triadic':
      return [base, make(lch.h + 120), make(lch.h + 240), make(lch.h + 120, -0.2), make(lch.h + 240, -0.2)];
    case 'tetradic':
      return [base, make(lch.h + 90), make(lch.h + 180), make(lch.h + 270)];
    case 'split-complementary':
      return [base, make(lch.h + 150), make(lch.h + 210)];
    case 'monochrome':
      return [make(lch.h, 0.28, -0.06), make(lch.h, 0.14, -0.03), base, make(lch.h, -0.14, -0.02), make(lch.h, -0.28, -0.05)];
    case 'shades':
    default:
      return [
        make(lch.h, 0.3, 0.02),
        make(lch.h, 0.15, 0.01),
        base,
        make(lch.h, -0.14, -0.02),
        make(lch.h, -0.28, -0.04),
      ];
  }
}

export function colorRamp(base: string): { step: number; hex: string; oklch: string }[] {
  const lch = rgbToOklch(parseColor(base));
  const steps = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
  const lightness = [0.97, 0.94, 0.88, 0.8, 0.71, 0.62, 0.53, 0.45, 0.37, 0.29, 0.21];
  return steps.map((step, i) => {
    const l = lightness[i];
    const chroma = lch.c * (step === 500 ? 1 : 0.55 + 0.45 * Math.sin((Math.PI * (l - 0.1)) / 0.9));
    const rgb = oklchToSrgbGamut({ l, c: Math.max(0.01, chroma), h: lch.h });
    return {
      step,
      hex: rgbToHex(rgb),
      oklch: oklchToCss({ l, c: Math.max(0.01, chroma), h: lch.h }),
    };
  });
}

export function nearestNamedColor(hex: string): { name: string; hex: string; distance: number } {
  const target = rgbToOklch(parseColor(hex));
  let best = { name: 'black', hex: '#000000', distance: Infinity };
  for (const entry of COLOR_NAMES) {
    const candidate = rgbToOklch(parseColor(entry.hex));
    const dl = target.l - candidate.l;
    const dc = target.c - candidate.c;
    const dh = ((target.h - candidate.h + 540) % 360) - 180;
    const distance = Math.sqrt(dl * dl + dc * dc + (dh / 180) * 0.25 * (dh / 180) * 0.25);
    if (distance < best.distance) best = { name: entry.name, hex: entry.hex, distance };
  }
  return best;
}

/* ---------------------------- Colour blindness ---------------------------- */

export type BlindnessType = 'protanopia' | 'deuteranopia' | 'tritanopia' | 'achromatopsia' | 'protanomaly' | 'deuteranomaly' | 'tritanomaly';

export const BLINDNESS_TYPES: { id: BlindnessType; label: string; prevalence: string }[] = [
  { id: 'deuteranopia', label: 'Deuteranopia', prevalence: '~1 in 20 men' },
  { id: 'protanopia', label: 'Protanopia', prevalence: '~1 in 100 men' },
  { id: 'tritanopia', label: 'Tritanopia', prevalence: '~1 in 10,000' },
  { id: 'achromatopsia', label: 'Achromatopsia', prevalence: '~1 in 30,000' },
  { id: 'deuteranomaly', label: 'Deuteranomaly', prevalence: '~1 in 20 men' },
  { id: 'protanomaly', label: 'Protanomaly', prevalence: '~1 in 100 men' },
  { id: 'tritanomaly', label: 'Tritanomaly', prevalence: 'very rare' },
];

const BLINDNESS_MATRICES: Record<BlindnessType, number[]> = {
  protanopia: [0.56667, 0.43333, 0, 0.55833, 0.44167, 0, 0, 0.24167, 0.75833],
  deuteranopia: [0.625, 0.375, 0, 0.7, 0.3, 0, 0, 0.3, 0.7],
  tritanopia: [0.95, 0.05, 0, 0, 0.43333, 0.56667, 0, 0.475, 0.525],
  achromatopsia: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114],
  protanomaly: [0.81667, 0.18333, 0, 0.33333, 0.66667, 0, 0, 0.125, 0.875],
  deuteranomaly: [0.8, 0.2, 0, 0.25833, 0.74167, 0, 0, 0.14167, 0.85833],
  tritanomaly: [0.96667, 0.03333, 0, 0, 0.73333, 0.26667, 0, 0.18333, 0.81667],
};

export function simulateBlindness(hex: string, type: BlindnessType): string {
  const { r, g, b } = parseColor(hex);
  const m = BLINDNESS_MATRICES[type];
  return rgbToHex({
    r: clamp(m[0] * r + m[1] * g + m[2] * b, 0, 255),
    g: clamp(m[3] * r + m[4] * g + m[5] * b, 0, 255),
    b: clamp(m[6] * r + m[7] * g + m[8] * b, 0, 255),
  });
}

/* ---------------------------- Misc ---------------------------- */

export function isDark(hex: string): boolean {
  return relativeLuminance(parseColor(hex)) < 0.45;
}

export function readableOn(hex: string): string {
  return isDark(hex) ? '#ffffff' : '#111318';
}

export function contrastPairs(palette: string[]): { a: string; b: string; ratio: number; grade: string }[] {
  const pairs: { a: string; b: string; ratio: number; grade: string }[] = [];
  for (let i = 0; i < palette.length; i++) {
    for (let j = i + 1; j < palette.length; j++) {
      const report = contrastReport(palette[i], palette[j]);
      pairs.push({ a: palette[i], b: palette[j], ratio: report.ratio, grade: report.grade });
    }
  }
  return pairs.sort((x, y) => y.ratio - x.ratio);
}

/** Raw 3×3 channel matrix for image-wide simulation. */
export function blindnessMatrix(type: BlindnessType): number[] {
  return BLINDNESS_MATRICES[type];
}
