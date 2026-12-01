import { describe, expect, it } from 'vitest';
import rawCatalog from '../../../tools-by-category.json';
import { ALL_TOOLS, IMPLEMENTED_SLUGS, TOOL_BY_SLUG } from '../../registry/catalog';
import { renderImplementedTool } from '../../registry/toolRoutes';
import {
  BLINDNESS_TYPES,
  colorRamp,
  contrastRatio,
  contrastReport,
  harmonyPalette,
  mixOklab,
  nearestNamedColor,
  oklchToSrgbGamut,
  parseColor,
  rgbToHex,
  rgbToOklch,
  simulateBlindness,
  suggestAccessible,
} from '../color';
import {
  borderRadiusCss,
  clampCss,
  gradientCss,
  gridColumns,
  goldenRatioSteps,
  meshGradientCss,
  patternCss,
  shadowCss,
  spacingScale,
  textShadowCss,
  typeScale,
} from '../design';

describe('Stage 2 catalogue and route completeness', () => {
  it('registers every /images and /design slug as implemented with a real route', () => {
    const slugs = [...rawCatalog.images, ...rawCatalog.design];
    expect(slugs.length).toBe(144);
    for (const slug of slugs) {
      expect(IMPLEMENTED_SLUGS.has(slug), `${slug} is not marked implemented`).toBe(true);
      expect(TOOL_BY_SLUG[slug]?.implemented, `${slug} meta`).toBe(true);
      expect(renderImplementedTool(slug), `${slug} has no component`).not.toBeNull();
    }
  });

  it('keeps the full 546-tool catalogue intact after the Stage 2 merge', () => {
    expect(ALL_TOOLS.length).toBe(546);
    const stage2 = ALL_TOOLS.filter((t) => t.stage === 2);
    expect(stage2.length).toBeGreaterThan(0);
    expect(stage2.every((t) => t.implemented)).toBe(true);
    expect(ALL_TOOLS.filter((t) => t.implemented).length).toBeGreaterThanOrEqual(204);
  });
});

describe('Colour engine', () => {
  it('computes WCAG contrast for the extremes exactly', () => {
    expect(contrastRatio('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contrastRatio('#ffffff', '#ffffff')).toBeCloseTo(1, 5);
    expect(contrastReport('#111318', '#ffffff').grade).toBe('AAA');
    expect(contrastReport('#9aa1ad', '#ffffff').aaNormal).toBe(false);
  });

  it('round-trips sRGB through OKLCH within a rounding tolerance', () => {
    for (const hex of ['#2563eb', '#e11d48', '#0f766e', '#f59e0b', '#7c3aed']) {
      const back = rgbToHex(oklchToSrgbGamut(rgbToOklch(parseColor(hex))));
      expect(back).toBe(hex);
    }
  });

  it('mixes in Oklab without leaving the sRGB gamut', () => {
    const mixed = mixOklab('#0000ff', '#ffff00', 0.5);
    expect(mixed).toMatch(/^#[0-9a-f]{6}$/);
    const parsed = parseColor(mixed);
    expect(parsed.r).toBeGreaterThanOrEqual(0);
    expect(parsed.r).toBeLessThanOrEqual(255);
  });

  it('builds harmony palettes of the expected size with valid hex output', () => {
    const triadic = harmonyPalette('#2563eb', 'triadic');
    expect(triadic).toHaveLength(5);
    expect(triadic.every((c) => /^#[0-9a-f]{6}$/.test(c))).toBe(true);
    expect(new Set(triadic).size).toBeGreaterThan(2);
  });

  it('produces an 11-step ramp anchored on the base hue', () => {
    const ramp = colorRamp('#2563eb');
    expect(ramp).toHaveLength(11);
    expect(ramp[0].step).toBe(50);
    expect(ramp[10].step).toBe(950);
    expect(ramp[0].hex).not.toBe(ramp[10].hex);
  });

  it('maps every colour-vision type to a deterministic hex', () => {
    for (const type of BLINDNESS_TYPES) {
      const first = simulateBlindness('#e11d48', type.id);
      expect(first).toMatch(/^#[0-9a-f]{6}$/);
      expect(simulateBlindness('#e11d48', type.id)).toBe(first);
    }
    const gray = simulateBlindness('#808080', 'achromatopsia');
    const rgb = parseColor(gray);
    expect(Math.abs(rgb.r - rgb.g)).toBeLessThanOrEqual(1);
  });

  it('suggests a passing colour when the original fails contrast', () => {
    const fixed = suggestAccessible('#ffffff', '#eeeeee', 4.5);
    expect(contrastRatio('#ffffff', fixed)).toBeGreaterThanOrEqual(4.5);
  });

  it('names a colour from the CSS vocabulary', () => {
    expect(nearestNamedColor('#ff0000').name).toBe('red');
    expect(nearestNamedColor('#000080').name).toBe('navy');
  });
});

describe('Design generators', () => {
  it('serialises shadow layers including inset', () => {
    const css = shadowCss([
      { x: 0, y: 1, blur: 2, spread: 0, color: 'rgba(0,0,0,0.1)', inset: false },
      { x: 0, y: 1, blur: 0, spread: 0, color: '#fff', inset: true },
    ]);
    expect(css).toBe('0px 1px 2px 0px rgba(0,0,0,0.1), inset 0px 1px 0px 0px #fff');
    expect(shadowCss([])).toBe('none');
    expect(textShadowCss([{ x: 1, y: 1, blur: 0, color: '#000' }])).toBe('1px 1px 0px #000');
  });

  it('collapses equal border radii and expands mixed ones', () => {
    expect(borderRadiusCss({ tl: 8, tr: 8, br: 8, bl: 8 })).toBe('8px');
    expect(borderRadiusCss({ tl: 8, tr: 4, br: 8, bl: 4 })).toBe('8px 4px');
    expect(borderRadiusCss({ tl: 1, tr: 2, br: 3, bl: 4 })).toBe('1px 2px 3px 4px');
  });

  it('orders gradient stops and emits valid CSS', () => {
    const css = gradientCss({
      type: 'linear',
      angle: 135,
      repeat: false,
      stops: [
        { color: '#fff', position: 100 },
        { color: '#000', position: 0 },
      ],
    });
    expect(css).toBe('linear-gradient(135deg, #000 0%, #fff 100%)');
    expect(gradientCss({ type: 'radial', angle: 30, repeat: true, stops: [{ color: '#000', position: 0 }] })).toContain(
      'repeating-radial-gradient'
    );
  });

  it('builds a fluid clamp formula that stays inside its bounds', () => {
    const css = clampCss(16, 24, 320, 1440);
    expect(css.startsWith('clamp(16px,')).toBe(true);
    expect(css.endsWith('24px)')).toBe(true);
    expect(css).toContain('vw');
  });

  it('generates monotonic type and spacing scales', () => {
    const scale = typeScale(16, 1.25, 8);
    expect(scale).toHaveLength(8);
    for (let i = 1; i < scale.length; i++) {
      expect(scale[i].px).toBeGreaterThan(scale[i - 1].px);
    }
    const spacing = spacingScale(4, 8);
    expect(spacing[0].px).toBe(4);
    expect(spacing[7].px).toBeGreaterThan(spacing[0].px);
  });

  it('computes grid track widths that fill the container', () => {
    const grid = gridColumns({ columns: 12, gutter: 24, margin: 32, containerWidth: 1200, breakpoint: 'lg' });
    expect(grid.trackWidth).toBeGreaterThan(0);
    expect(grid.css).toContain('repeat(12');
    const used = grid.trackWidth * 12 + 24 * 11 + 32 * 2;
    expect(Math.abs(used - 1200)).toBeLessThan(0.5);
  });

  it('keeps golden-ratio steps increasing by a constant factor', () => {
    const steps = goldenRatioSteps(10, 4);
    expect(steps).toHaveLength(4);
    expect(steps[1] / steps[0]).toBeCloseTo(1.618, 2);
    expect(steps[2] / steps[1]).toBeCloseTo(1.618, 2);
  });

  it('emits CSS for mesh gradients and patterns', () => {
    const mesh = meshGradientCss(
      [
        { color: '#ff0000', x: 20, y: 30, size: 60 },
        { color: '#0000ff', x: 80, y: 70, size: 50 },
      ],
      '#0b1020'
    );
    expect(mesh).toContain('radial-gradient(at 20% 30%, #ff0000');
    expect(mesh.endsWith('#0b1020')).toBe(true);
    const pattern = patternCss('dots', { size: 24, color: '#111', background: '#fff' });
    expect(pattern).toContain('data:image/svg+xml');
    expect(pattern).toContain('background-size: 24px 24px');
  });
});
