/**
 * Shared design-system engine.
 *
 * Pure generators for CSS/SVG artifacts. Keeping them here means the /design
 * tools emit identical syntax for the same parameters, and the preview and the
 * copied code can never drift apart.
 */

export interface ShadowLayer {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  inset: boolean;
}

export function shadowCss(layers: ShadowLayer[]): string {
  if (layers.length === 0) return 'none';
  return layers
    .map(
      (l) =>
        `${l.inset ? 'inset ' : ''}${l.x}px ${l.y}px ${l.blur}px ${l.spread}px ${l.color}`
    )
    .join(', ');
}

export interface TextShadowLayer {
  x: number;
  y: number;
  blur: number;
  color: string;
}

export function textShadowCss(layers: TextShadowLayer[]): string {
  if (layers.length === 0) return 'none';
  return layers.map((l) => `${l.x}px ${l.y}px ${l.blur}px ${l.color}`).join(', ');
}

export interface RadiusValue {
  tl: number;
  tr: number;
  br: number;
  bl: number;
}

export function borderRadiusCss(r: RadiusValue, unit = 'px'): string {
  const { tl, tr, br, bl } = r;
  if (tl === tr && tr === br && br === bl) return `${tl}${unit}`;
  if (tl === br && tr === bl) return `${tl}${unit} ${tr}${unit}`;
  return `${tl}${unit} ${tr}${unit} ${br}${unit} ${bl}${unit}`;
}

export type GradientType = 'linear' | 'radial' | 'conic';

export interface GradientStop {
  color: string;
  position: number;
}

export interface GradientOptions {
  type: GradientType;
  angle: number;
  stops: GradientStop[];
  repeat: boolean;
}

export function gradientCss(options: GradientOptions): string {
  const stops = [...options.stops]
    .sort((a, b) => a.position - b.position)
    .map((s) => `${s.color} ${Math.round(s.position)}%`)
    .join(', ');
  if (options.type === 'linear') {
    return `${options.repeat ? 'repeating-' : ''}linear-gradient(${options.angle}deg, ${stops})`;
  }
  if (options.type === 'radial') {
    return `${options.repeat ? 'repeating-' : ''}radial-gradient(circle at ${options.angle}% 50%, ${stops})`;
  }
  return `${options.repeat ? 'repeating-' : ''}conic-gradient(from ${options.angle}deg at 50% 50%, ${stops})`;
}

/* ---------------------------- Mesh gradient ---------------------------- */

export interface MeshBlob {
  color: string;
  x: number;
  y: number;
  size: number;
}

export function meshGradientCss(blobs: MeshBlob[], background = '#0b1020'): string {
  const layers = blobs.map(
    (b) => `radial-gradient(at ${b.x}% ${b.y}%, ${b.color} 0px, transparent ${b.size}%)`
  );
  return [...layers, background].join(', ');
}

export function meshGradientSvg(blobs: MeshBlob[], background: string, width = 1200, height = 800): string {
  const filters = blobs
    .map(
      (b, i) => `<filter id="b${i}" x="-50%" y="-50%" width="200%" height="200%">
      <feGaussianBlur stdDeviation="${Math.round(b.size / 3)}" />
    </filter>`
    )
    .join('\n    ');
  const circles = blobs
    .map(
      (b, i) =>
        `<circle cx="${(b.x / 100) * width}" cy="${(b.y / 100) * height}" r="${(b.size / 100) * width}" fill="${b.color}" filter="url(#b${i})" />`
    )
    .join('\n    ');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}">
    <defs>${filters}</defs>
    <rect width="${width}" height="${height}" fill="${background}" />
    ${circles}
  </svg>`;
}

/* ---------------------------- Patterns ---------------------------- */

export type PatternId =
  | 'stripes'
  | 'diagonal'
  | 'dots'
  | 'grid'
  | 'checker'
  | 'zigzag'
  | 'waves'
  | 'crosshatch'
  | 'circuit'
  | 'herringbone';

export const PATTERNS: { id: PatternId; label: string }[] = [
  { id: 'stripes', label: 'Stripes' },
  { id: 'diagonal', label: 'Diagonal lines' },
  { id: 'dots', label: 'Dots' },
  { id: 'grid', label: 'Grid' },
  { id: 'checker', label: 'Checkerboard' },
  { id: 'zigzag', label: 'Zigzag' },
  { id: 'waves', label: 'Waves' },
  { id: 'crosshatch', label: 'Crosshatch' },
  { id: 'circuit', label: 'Circuit' },
  { id: 'herringbone', label: 'Herringbone' },
];

export function patternSvg(
  pattern: PatternId,
  options: { size: number; color: string; background: string; stroke: number }
): string {
  const { size, color, background, stroke } = options;
  const half = size / 2;
  const common = `fill="none" stroke="${color}" stroke-width="${stroke}"`;
  const defs: Record<PatternId, string> = {
    stripes: `<rect x="0" y="0" width="${half}" height="${size}" fill="${color}" />`,
    diagonal: `<line x1="0" y1="${size}" x2="${size}" y2="0" ${common} /><line x1="${-half}" y1="${half}" x2="${half}" y2="${-half}" ${common} />`,
    dots: `<circle cx="${half}" cy="${half}" r="${Math.max(1, size / 8)}" fill="${color}" />`,
    grid: `<path d="M 0 ${size} L 0 0 L ${size} 0" ${common} />`,
    checker: `<rect x="0" y="0" width="${half}" height="${half}" fill="${color}" /><rect x="${half}" y="${half}" width="${half}" height="${half}" fill="${color}" />`,
    zigzag: `<path d="M 0 ${half} L ${half} ${half / 2} L ${size} ${half}" ${common} />`,
    waves: `<path d="M 0 ${half} Q ${size / 4} 0, ${half} ${half} T ${size} ${half}" ${common} />`,
    crosshatch: `<line x1="0" y1="0" x2="${size}" y2="${size}" ${common} /><line x1="${size}" y1="0" x2="0" y2="${size}" ${common} />`,
    circuit: `<path d="M 0 ${half} H ${half / 2} V ${size} M ${half} 0 V ${half / 2} H ${size}" ${common} /><circle cx="${half}" cy="${half}" r="${Math.max(1, stroke)}" fill="${color}" />`,
    herringbone: `<path d="M 0 0 L ${half} ${half} L 0 ${size} M ${size} 0 L ${half} ${half} L ${size} ${size}" ${common} />`,
  };
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
  <rect width="${size}" height="${size}" fill="${background}" />
  <g>${defs[pattern]}</g>
</svg>`;
}

export function patternCss(
  pattern: PatternId,
  options: { size: number; color: string; background: string }
): string {
  const svg = patternSvg(pattern, { ...options, stroke: Math.max(1, options.size / 16) });
  const encoded = encodeURIComponent(svg).replace(/'/g, '%27');
  return `background-color: ${options.background};\nbackground-image: url("data:image/svg+xml,${encoded}");\nbackground-size: ${options.size}px ${options.size}px;`;
}

/* ---------------------------- Blobs ---------------------------- */

export function blobPath(seed: number, points = 6, variance = 0.22, size = 400): string {
  const rng = mulberry32(seed);
  const cx = size / 2;
  const cy = size / 2;
  const radius = size * 0.36;
  const coords: [number, number][] = [];
  for (let i = 0; i < points; i++) {
    const angle = (i / points) * Math.PI * 2;
    const wobble = 1 + (rng() - 0.5) * 2 * variance;
    coords.push([cx + Math.cos(angle) * radius * wobble, cy + Math.sin(angle) * radius * wobble]);
  }
  let d = `M ${coords[0][0].toFixed(1)} ${coords[0][1].toFixed(1)}`;
  for (let i = 0; i < points; i++) {
    const current = coords[i];
    const next = coords[(i + 1) % points];
    const midX = (current[0] + next[0]) / 2;
    const midY = (current[1] + next[1]) / 2;
    d += ` Q ${current[0].toFixed(1)} ${current[1].toFixed(1)}, ${midX.toFixed(1)} ${midY.toFixed(1)}`;
  }
  return `${d} Z`;
}

export function blobSvg(seed: number, points: number, variance: number, fill: string, size = 400): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}">
  <path d="${blobPath(seed, points, variance, size)}" fill="${fill}" />
</svg>`;
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/* ---------------------------- Noise ---------------------------- */

export function noiseSvg(frequency: number, octaves: number, opacity: number, seed = 7): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="300">
  <filter id="n" x="0" y="0" width="100%" height="100%">
    <feTurbulence type="fractalNoise" baseFrequency="${frequency}" numOctaves="${octaves}" seed="${seed}" stitchTiles="stitch" />
    <feColorMatrix type="saturate" values="0" />
  </filter>
  <rect width="300" height="300" filter="url(#n)" opacity="${opacity}" />
</svg>`;
}

export function noiseCss(frequency: number, octaves: number, opacity: number): string {
  const svg = noiseSvg(frequency, octaves, opacity);
  const encoded = encodeURIComponent(svg).replace(/'/g, '%27');
  return `background-image: url("data:image/svg+xml,${encoded}");\nbackground-size: 300px 300px;`;
}

/* ---------------------------- Surfaces ---------------------------- */

export interface GlassOptions {
  background: string;
  tint: string;
  blur: number;
  opacity: number;
  border: string;
  radius: number;
  shadow: boolean;
}

export function glassCss(o: GlassOptions): string {
  return [
    `background: color-mix(in oklab, ${o.tint} ${Math.round(o.opacity * 100)}%, transparent);`,
    `backdrop-filter: blur(${o.blur}px) saturate(140%);`,
    `-webkit-backdrop-filter: blur(${o.blur}px) saturate(140%);`,
    `border: 1px solid ${o.border};`,
    `border-radius: ${o.radius}px;`,
    o.shadow ? `box-shadow: 0 8px 32px rgba(11, 16, 32, 0.18);` : '',
    `color: ${o.background};`,
  ]
    .filter(Boolean)
    .join('\n');
}

export interface NeumorphismOptions {
  surface: string;
  distance: number;
  blur: number;
  intensity: number;
  radius: number;
  inset: boolean;
}

export function neumorphismCss(o: NeumorphismOptions): string {
  const alpha = Math.min(0.9, Math.max(0.05, o.intensity / 100));
  const dark = `rgba(0, 0, 0, ${alpha.toFixed(2)})`;
  const light = `rgba(255, 255, 255, ${Math.min(1, alpha * 1.4).toFixed(2)})`;
  const prefix = o.inset ? 'inset ' : '';
  return [
    `background: ${o.surface};`,
    `border-radius: ${o.radius}px;`,
    `box-shadow: ${prefix}${o.distance}px ${o.distance}px ${o.blur}px ${dark}, ${prefix}${-o.distance}px ${-o.distance}px ${o.blur}px ${light};`,
  ].join('\n');
}

export interface NeoBrutalismOptions {
  background: string;
  foreground: string;
  accent: string;
  borderWidth: number;
  offset: number;
  radius: number;
}

export function neoBrutalismCss(o: NeoBrutalismOptions): string {
  return [
    `background: ${o.background};`,
    `color: ${o.foreground};`,
    `border: ${o.borderWidth}px solid ${o.foreground};`,
    `border-radius: ${o.radius}px;`,
    `box-shadow: ${o.offset}px ${o.offset}px 0 0 ${o.accent};`,
    `font-weight: 700;`,
  ].join('\n');
}

export interface ButtonOptions {
  background: string;
  color: string;
  radius: number;
  paddingX: number;
  paddingY: number;
  fontSize: number;
  weight: number;
  borderWidth: number;
  borderColor: string;
  shadow: string;
}

export function buttonCss(o: ButtonOptions): string {
  return [
    `display: inline-flex;`,
    `align-items: center;`,
    `gap: 0.5rem;`,
    `padding: ${o.paddingY}px ${o.paddingX}px;`,
    `font: ${o.weight} ${o.fontSize}px/1.2 "Geist Sans", system-ui, sans-serif;`,
    `color: ${o.color};`,
    `background: ${o.background};`,
    `border: ${o.borderWidth}px solid ${o.borderColor};`,
    `border-radius: ${o.radius}px;`,
    `box-shadow: ${o.shadow};`,
    `cursor: pointer;`,
    `transition: transform 160ms cubic-bezier(0.22, 1, 0.36, 1), box-shadow 160ms ease;`,
    `&:hover { transform: translateY(-1px); }`,
    `&:active { transform: translateY(0); }`,
  ].join('\n');
}

/* ---------------------------- Type & spacing ---------------------------- */

export interface TypeStep {
  name: string;
  px: number;
  rem: string;
  lineHeight: number;
}

export function typeScale(base: number, ratio: number, steps: number): TypeStep[] {
  const names = ['xs', 'sm', 'base', 'lg', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl', '7xl', '8xl', '9xl'];
  const out: TypeStep[] = [];
  const start = -2;
  for (let i = 0; i < steps; i++) {
    const exponent = start + i;
    const px = Math.round(base * Math.pow(ratio, exponent) * 100) / 100;
    out.push({
      name: names[i + 2] ?? `step-${i}`,
      px,
      rem: `${(px / 16).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}rem`,
      lineHeight: Math.round((1.5 - Math.min(0.35, Math.log(px / 16) * 0.12)) * 100) / 100,
    });
  }
  return out;
}

export function clampCss(min: number, max: number, viewportMin = 320, viewportMax = 1440, unit = 'px'): string {
  if (max <= min) return `clamp(${min}${unit}, ${min}${unit}, ${max}${unit})`;
  const slope = (max - min) / (viewportMax - viewportMin);
  const intercept = min - slope * viewportMin;
  const preferred = `${(slope * 100).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}vw`;
  const offset = `${intercept.toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}${unit}`;
  return `clamp(${min}${unit}, ${offset} ${intercept >= 0 ? '+' : '-'} ${preferred.replace('-', '')}, ${max}${unit})`;
}

export function goldenRatioSteps(base: number, steps = 6): number[] {
  const phi = 1.6180339887;
  return Array.from({ length: steps }, (_, i) => Math.round(base * Math.pow(phi, i) * 100) / 100);
}

export interface SpacingStep {
  token: string;
  px: number;
  rem: string;
}

export function spacingScale(base: number, steps = 12): SpacingStep[] {
  return Array.from({ length: steps }, (_, i) => {
    const px = Math.round(base * Math.pow(1.5, i) * 100) / 100;
    return { token: `space-${i}`, px, rem: `${(px / 16).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}rem` };
  });
}

/* ---------------------------- Units ---------------------------- */

export function pxToRem(px: number, root = 16): number {
  return Math.round((px / root) * 10000) / 10000;
}

export function remToPx(rem: number, root = 16): number {
  return Math.round(rem * root * 100) / 100;
}

export function aspectRatio(w: number, h: number): string {
  const gcd = (a: number, b: number): number => (b === 0 ? a : gcd(b, a % b));
  const divisor = gcd(Math.round(w), Math.round(h)) || 1;
  return `${Math.round(w) / divisor}:${Math.round(h) / divisor}`;
}

export function responsiveFont(viewportWidth: number, baseSize = 18, minVw = 320, maxVw = 1600, minSize = 16, maxSize = 22): number {
  if (viewportWidth <= minVw) return minSize;
  if (viewportWidth >= maxVw) return maxSize;
  const t = (viewportWidth - minVw) / (maxVw - minVw);
  return Math.round((minSize + t * (maxSize - minSize)) * 100) / 100 + (baseSize ? 0 : 0);
}

export function dpiInfo(widthPx: number, heightPx: number, diagonalInches: number): {
  dpi: number;
  ppi: number;
  printWidthIn: number;
  printHeightIn: number;
} {
  const diagonalPx = Math.sqrt(widthPx * widthPx + heightPx * heightPx);
  const ppi = diagonalInches > 0 ? diagonalPx / diagonalInches : 0;
  return {
    dpi: Math.round(ppi),
    ppi: Math.round(ppi * 10) / 10,
    printWidthIn: Math.round((widthPx / 96) * 100) / 100,
    printHeightIn: Math.round((heightPx / 96) * 100) / 100,
  };
}

/* ---------------------------- Grid ---------------------------- */

export interface GridSpec {
  columns: number;
  gutter: number;
  margin: number;
  containerWidth: number;
  breakpoint: string;
}

export function gridColumns(spec: GridSpec): { trackWidth: number; container: number; css: string } {
  const { columns, gutter, margin, containerWidth } = spec;
  const usable = containerWidth - margin * 2 - gutter * (columns - 1);
  const trackWidth = Math.round((usable / columns) * 100) / 100;
  return {
    trackWidth,
    container: containerWidth,
    css: `display: grid;
grid-template-columns: repeat(${columns}, minmax(0, 1fr));
gap: ${gutter}px;
padding-inline: ${margin}px;
max-width: ${containerWidth}px;
margin-inline: auto;`,
  };
}
