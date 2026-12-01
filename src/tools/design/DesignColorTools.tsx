import React, { useEffect, useMemo, useState } from 'react';
import { Contrast, Shuffle } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import {
  Callout,
  CodeBlock,
  ColorField,
  CopyButton,
  Field,
  Panel,
  Segmented,
  SelectField,
  Slider,
  StatGrid,
  copyToClipboard,
  useObjectUrl,
} from '../../components/ui/Controls';
import {
  BLINDNESS_TYPES,
  COLOR_NAMES,
  HARMONIES,
  colorRamp,
  contrastPairs,
  contrastRatio,
  contrastReport,
  harmonyPalette,
  mixOklab,
  nearestNamedColor,
  oklchToCss,
  parseColor,
  readableOn,
  relativeLuminance,
  rgbToHex,
  rgbToHsl,
  rgbToOklch,
  simulateBlindness,
  suggestAccessible,
  type HarmonyId,
} from '../../engines/color';
import { canvasFromImage, createCanvas, decodeImage, extractPalette, type PaletteColor } from '../../engines/image';

export type DesignColorMode =
  | 'color-tools'
  | 'contrast-checker'
  | 'palette-generator'
  | 'color-extractor'
  | 'image-palette'
  | 'color-blindness-simulator';

const BTN =
  'lk-interactive inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]';
const CARD = 'rounded-xl border border-[var(--border-subtle)]';
const percent = (share: number): string => `${(share * 100).toFixed(1)}%`;
const round = (value: number, digits = 0): string => value.toFixed(digits).replace(/\.0+$/, '');

const ValueRow: React.FC<{ label: string; value: string; hint?: string }> = ({ label, value, hint }) => (
  <div className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
    <div className="min-w-0">
      <p className="text-[11px] text-[var(--text-muted)]">{label}</p>
      <p className="truncate font-mono text-xs text-[var(--text-primary)]">{value}</p>
      {hint && <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">{hint}</p>}
    </div>
    <CopyButton text={value} />
  </div>
);

/* ---------------------------- Colour tools ---------------------------- */

const ColorInspector: React.FC = () => {
  const [input, setInput] = useState('#2563eb');
  const rgba = parseColor(input);
  const hex = rgbToHex(rgba);
  const hsl = rgbToHsl(rgba);
  const lch = rgbToOklch(rgba);
  const nearest = useMemo(() => nearestNamedColor(hex), [hex]);
  const ramp = useMemo(() => colorRamp(hex), [hex]);
  const max = Math.max(rgba.r, rgba.g, rgba.b);
  const min = Math.min(rgba.r, rgba.g, rgba.b);
  const hwb = `hwb(${Math.round(hsl.h)} ${Math.round((min / 255) * 100)}% ${Math.round((1 - max / 255) * 100)}%)`;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <div className="space-y-3">
          <Panel title="Pick a colour" description="Hex, rgb(), hsl() or any CSS colour name.">
            <div className="space-y-3">
              <ColorField label="Colour" value={input} onChange={setInput} />
              <div className={`${CARD} flex h-32 items-end justify-between p-3`} style={{ background: hex, color: readableOn(hex) }}>
                <span className="font-mono text-sm">{hex}</span>
                <span className="text-[11px] opacity-80">{nearest.name}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                <CopyButton text={hex} label="Copy hex" />
                <CopyButton text={oklchToCss(lch)} label="Copy oklch" />
                <button type="button" onClick={() => setInput(COLOR_NAMES[Math.floor(Math.random() * COLOR_NAMES.length)].hex)} className={BTN}>
                  <Shuffle className="h-3 w-3" /> Random
                </button>
              </div>
            </div>
          </Panel>
          <StatGrid
            columns={2}
            items={[
              { label: 'Relative luminance', value: relativeLuminance(rgba).toFixed(4) },
              { label: 'Nearest CSS name', value: nearest.name, hint: nearest.hex },
            ]}
          />
        </div>

        <Panel title="Conversions" description="Copy any value. Each space is computed from the same sRGB source.">
          <div className="grid gap-2 sm:grid-cols-2">
            <ValueRow label="HEX" value={hex} />
            <ValueRow label="RGB" value={`rgb(${Math.round(rgba.r)} ${Math.round(rgba.g)} ${Math.round(rgba.b)})`} />
            <ValueRow label="HSL" value={`hsl(${round(hsl.h, 1)} ${round(hsl.s * 100, 1)}% ${round(hsl.l * 100, 1)}%)`} />
            <ValueRow label="OKLCH" value={oklchToCss(lch)} hint={`L ${(lch.l * 100).toFixed(1)}% · C ${lch.c.toFixed(3)} · H ${lch.h.toFixed(1)}`} />
            <ValueRow label="HWB" value={hwb} />
            <ValueRow label="Ramp 500" value={ramp[5].oklch} hint={ramp[5].hex} />
          </div>
        </Panel>
      </div>

      <Panel title="Tint scale" description="Eleven steps generated in Oklch; step 500 keeps your input hue.">
        <div className="grid grid-cols-11 gap-1.5">
          {ramp.map((step) => (
            <button key={step.step} type="button" onClick={() => void copyToClipboard(step.hex)} title={`Copy ${step.hex}`} className="lk-interactive flex flex-col items-center gap-1">
              <span
                className={[
                  'h-14 w-full rounded-lg border',
                  step.step === 500 ? 'border-[var(--text-primary)] ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--bg-surface)]' : 'border-[var(--border-subtle)]',
                ].join(' ')}
                style={{ background: step.hex }}
              />
              <span className={`font-mono text-[10px] tabular-nums ${step.step === 500 ? 'text-[var(--text-primary)]' : 'text-[var(--text-muted)]'}`}>{step.step}</span>
              <span className="w-full truncate text-center font-mono text-[9px] uppercase text-[var(--text-muted)]">{step.hex}</span>
            </button>
          ))}
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Contrast checker ---------------------------- */

const ContrastChecker: React.FC = () => {
  const [fg, setFg] = useState('#111318');
  const [bg, setBg] = useState('#f7f7f5');
  const [target, setTarget] = useState<'4.5' | '7' | '3'>('4.5');
  const [harmony, setHarmony] = useState<HarmonyId>('complementary');
  const [fixNote, setFixNote] = useState('');
  const report = contrastReport(fg, bg);
  const suggestedPalette = useMemo(() => harmonyPalette(bg, harmony), [bg, harmony]);
  const pairs = useMemo(() => contrastPairs(suggestedPalette).slice(0, 6), [suggestedPalette]);
  const chips = [
    { label: 'AA normal', pass: report.aaNormal, note: '4.5:1 · body text' },
    { label: 'AA large', pass: report.aaLarge, note: '3:1 · 24px or 19px bold' },
    { label: 'AAA normal', pass: report.aaaNormal, note: '7:1 · enhanced' },
    { label: 'AAA large', pass: report.aaaLarge, note: '4.5:1 · enhanced large' },
  ];
  const setFgClean = (value: string) => { setFg(value); setFixNote(''); };
  const setBgClean = (value: string) => { setBg(value); setFixNote(''); };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
      <Panel title="Pair under test" description="Edit either colour, or load a ranked suggestion on the right.">
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border-subtle)] px-5 py-6" style={{ background: bg, color: fg }}>
            <p className="text-base leading-relaxed">16px sample — The quick brown fox jumps over the lazy dog while the designer checks contrast.</p>
            <p className="mt-3 text-2xl font-semibold leading-snug">24px sample — Legible at a glance.</p>
            <p className="mt-3 font-mono text-[11px] opacity-70">{fg} on {bg}</p>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-40 flex-1"><ColorField label="Foreground" value={fg} onChange={setFgClean} /></div>
            <div className="min-w-40 flex-1"><ColorField label="Background" value={bg} onChange={setBgClean} /></div>
            <button type="button" onClick={() => { setFg(bg); setBg(fg); setFixNote(''); }} className={`${BTN} mb-0.5`}>Swap</button>
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-48">
              <SelectField
                label="Target ratio"
                value={target}
                onChange={setTarget}
                options={[{ id: '3', label: '3:1 — large text' }, { id: '4.5', label: '4.5:1 — AA body' }, { id: '7', label: '7:1 — AAA body' }]}
              />
            </div>
            <button
              type="button"
              onClick={() => {
                const next = suggestAccessible(bg, fg, Number(target));
                setFg(next);
                setFixNote(`Foreground moved to ${next} — ${contrastRatio(bg, next).toFixed(2)}:1 against ${bg}.`);
              }}
              className="lk-interactive mb-0.5 inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              <Contrast className="h-3.5 w-3.5" /> Auto-fix foreground
            </button>
          </div>
          {fixNote && <Callout tone="info">{fixNote}</Callout>}
        </div>
      </Panel>

      <div className="space-y-4">
        <Panel title="WCAG contrast">
          <div className="flex items-baseline gap-2">
            <span className="font-mono text-5xl font-semibold tabular-nums text-[var(--text-primary)]">{report.ratio.toFixed(2)}</span>
            <span className="text-sm text-[var(--text-muted)]">: 1</span>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Grade <span className="font-semibold text-[var(--text-primary)]">{report.grade}</span> — WCAG 2.1 relative-luminance formula.
          </p>
          <div className="mt-3 grid grid-cols-2 gap-2">
            {chips.map((chip) => (
              <div
                key={chip.label}
                className={`rounded-lg border px-2.5 py-2 ${chip.pass ? 'border-[var(--success)]/40 bg-[var(--success)]/10' : 'border-[var(--danger)]/40 bg-[var(--danger-soft)]'}`}
              >
                <p className={`text-[11px] font-semibold ${chip.pass ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>
                  {chip.pass ? 'Pass' : 'Fail'} · {chip.label}
                </p>
                <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">{chip.note}</p>
              </div>
            ))}
          </div>
        </Panel>

        <Panel title="Suggested pairs" description="Harmony palette from your background, ranked by measured ratio.">
          <div className="space-y-2">
            <SelectField label="Harmony" value={harmony} onChange={setHarmony} options={HARMONIES.map((h) => ({ id: h.id, label: h.label }))} />
            {pairs.map((pair) => (
              <button
                key={`${pair.a}-${pair.b}`}
                type="button"
                onClick={() => { setFg(pair.a); setBg(pair.b); setFixNote(''); }}
                className="lk-interactive flex w-full items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1.5 hover:border-[var(--accent)]"
              >
                <span className="h-5 w-5 rounded border border-[var(--border-subtle)]" style={{ background: pair.a }} />
                <span className="h-5 w-5 rounded border border-[var(--border-subtle)]" style={{ background: pair.b }} />
                <span className="ml-auto font-mono text-[11px] tabular-nums text-[var(--text-primary)]">{pair.ratio.toFixed(2)}:1</span>
                <span className="w-14 text-right text-[10px] text-[var(--text-muted)]">{pair.grade}</span>
              </button>
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Palette generator ---------------------------- */

const ROLE_LABELS: Record<HarmonyId, string[]> = {
  complementary: ['Base', 'Complement', 'Base tint', 'Complement tint', 'Mid'],
  analogous: ['−30°', '−15°', 'Base', '+15°', '+30°'],
  triadic: ['Base', '+120°', '+240°', '+120° deep', '+240° deep'],
  tetradic: ['Base', '+90°', '+180°', '+270°', 'Mid'],
  'split-complementary': ['Base', '+150°', '+210°', 'Tint', 'Shade'],
  monochrome: ['Lightest', 'Light', 'Base', 'Dark', 'Darkest'],
  shades: ['Tint', 'Tint deep', 'Base', 'Shade', 'Deep'],
};

function fiveColorPalette(base: string, harmony: HarmonyId): string[] {
  const colors = harmonyPalette(base, harmony).slice(0, 5);
  while (colors.length < 5) colors.push(mixOklab(colors[colors.length - 1], colors[0], 0.45));
  return colors;
}

const PaletteGenerator: React.FC = () => {
  const [base, setBase] = useState('#6366f1');
  const [harmony, setHarmony] = useState<HarmonyId>('analogous');
  const colors = useMemo(() => fiveColorPalette(base, harmony), [base, harmony]);
  const roles = ROLE_LABELS[harmony];
  const cssVariables = `:root {\n${colors.map((hex, i) => `  --palette-${i === 0 ? 'base' : i}: ${hex};`).join('\n')}\n  --palette-hover: ${mixOklab(base, '#000000', 0.16)};\n}`;
  const tailwindTheme = `@theme {\n${colors.map((hex, i) => `  --color-brand-${i === 0 ? 'base' : i}: ${hex}; /* ${roles[i]} */`).join('\n')}\n}`;
  const lightest = colors.reduce((best, hex) => (relativeLuminance(parseColor(hex)) > relativeLuminance(parseColor(best)) ? hex : best));

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
        <Panel title="Harmony" description={HARMONIES.find((h) => h.id === harmony)?.description}>
          <div className="space-y-4">
            <div className="flex flex-wrap items-end gap-3">
              <div className="min-w-44 flex-1"><ColorField label="Base colour" value={base} onChange={setBase} /></div>
              <button type="button" onClick={() => setBase(COLOR_NAMES[Math.floor(Math.random() * COLOR_NAMES.length)].hex)} className={`${BTN} mb-0.5`}>
                <Shuffle className="h-3.5 w-3.5" /> Randomise base
              </button>
            </div>
            <SelectField label="Harmony rule" value={harmony} onChange={setHarmony} options={HARMONIES.map((h) => ({ id: h.id, label: h.label }))} />
            <div className="grid grid-cols-5 overflow-hidden rounded-xl border border-[var(--border-subtle)]">
              {colors.map((hex, i) => (
                <button
                  key={`${hex}-${i}`}
                  type="button"
                  onClick={() => void copyToClipboard(hex)}
                  title={`Copy ${hex}`}
                  className="lk-interactive flex h-40 flex-col justify-end p-2.5 text-left"
                  style={{ background: hex, color: readableOn(hex) }}
                >
                  <span className="truncate text-[10px] font-medium opacity-80">{roles[i]}</span>
                  <span className="truncate font-mono text-[11px] uppercase">{hex}</span>
                </button>
              ))}
            </div>
          </div>
        </Panel>
        <div className="space-y-4">
          <StatGrid
            columns={2}
            items={[
              { label: 'Base hue', value: `${round(rgbToOklch(parseColor(base)).h)}°`, hint: harmony },
              { label: 'Lightest', value: lightest },
            ]}
          />
          <Panel title="Readability" description="Base colour on paper and ink.">
            <div className="space-y-2">
              {['#ffffff', '#111318'].map((paper) => {
                const ratio = contrastRatio(paper, base);
                return (
                  <div key={paper} className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] px-2 py-1.5">
                    <span className="h-5 w-5 rounded border border-[var(--border-subtle)]" style={{ background: paper }} />
                    <span className="font-mono text-[11px] text-[var(--text-primary)]">{paper}</span>
                    <span className="ml-auto font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">{ratio.toFixed(2)}:1</span>
                    <span className={`w-9 text-right text-[10px] font-semibold ${ratio >= 4.5 ? 'text-[var(--success)]' : 'text-[var(--danger)]'}`}>{ratio >= 4.5 ? 'AA' : 'Fail'}</span>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <CodeBlock code={cssVariables} label="CSS variables" />
        <CodeBlock code={tailwindTheme} label="Tailwind v4 @theme" />
      </div>
    </div>
  );
};

/* ---------------------------- Palettes from images ---------------------------- */

const ImagePalette: React.FC<{ variant: 'extractor' | 'palette' }> = ({ variant }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [count, setCount] = useState(8);
  const [format, setFormat] = useState<'css' | 'tailwind' | 'json'>('css');
  const [palette, setPalette] = useState<PaletteColor[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = files[0] ?? null;
  const previewUrl = useObjectUrl(file);

  useEffect(() => {
    let cancelled = false;
    if (!file) { setPalette([]); return; }
    setBusy(true);
    setError('');
    (async () => {
      try {
        const decoded = await decodeImage(file);
        const scale = Math.min(1, 420 / Math.max(decoded.width, decoded.height));
        const width = Math.max(1, Math.round(decoded.width * scale));
        const height = Math.max(1, Math.round(decoded.height * scale));
        const { canvas } = canvasFromImage(decoded, width, height);
        decoded.close();
        const colors = extractPalette(canvas, count, Math.max(1, Math.round(Math.max(width, height) / 240)));
        if (!cancelled) setPalette(colors);
      } catch (e) {
        if (!cancelled) { setPalette([]); setError(e instanceof Error ? e.message : 'Could not read that image.'); }
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => { cancelled = true; };
  }, [file, count]);

  const code = useMemo(() => {
    if (palette.length === 0) return '/* upload an image to extract its palette */';
    if (format === 'css') return `:root {\n${palette.map((c, i) => `  --swatch-${i + 1}: ${c.hex}; /* ${percent(c.share)} */`).join('\n')}\n}`;
    if (format === 'tailwind') return `@theme {\n${palette.map((c, i) => `  --color-swatch-${i + 1}: ${c.hex};`).join('\n')}\n}`;
    return JSON.stringify(palette.map((c) => ({ hex: c.hex, rgb: c.rgb.join(', '), share: percent(c.share) })), null, 2);
  }, [palette, format]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
      <div className="space-y-4">
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" label="Drop an image" hint="PNG, JPEG, WebP, AVIF or SVG — extraction runs locally." />
        {previewUrl && variant === 'palette' && (
          <img src={previewUrl} alt="Uploaded reference" className="max-h-72 w-full rounded-xl border border-[var(--border-subtle)] object-contain" />
        )}
        <Panel title="Extraction">
          <div className="space-y-3">
            <Slider label="Colours" value={count} onChange={setCount} min={2} max={16} hint="Median-cut buckets over the sampled pixels." />
            <Field label="Export format">
              <Segmented
                value={format}
                onChange={setFormat}
                options={[{ id: 'css', label: 'CSS' }, { id: 'tailwind', label: 'Tailwind' }, { id: 'json', label: 'JSON' }]}
              />
            </Field>
            {busy && <p className="text-xs text-[var(--text-muted)]">Sampling pixels…</p>}
            {error && <p className="text-xs text-[var(--danger)]">{error}</p>}
          </div>
        </Panel>
      </div>

      <Panel
        title={variant === 'extractor' ? 'Extracted swatches' : 'Dominant colours'}
        description={palette.length > 0 ? `${palette.length} colours, ordered by share of the image.` : 'Upload an image to begin.'}
      >
        {variant === 'extractor' ? (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            {palette.map((c, i) => (
              <button key={`${c.hex}-${i}`} type="button" onClick={() => void copyToClipboard(c.hex)} className="lk-interactive overflow-hidden rounded-xl border border-[var(--border-subtle)] text-left">
                <span className="flex h-20 items-end p-2" style={{ background: c.hex, color: readableOn(c.hex) }}>
                  <span className="font-mono text-[10px] uppercase">{c.hex}</span>
                </span>
                <span className="block px-2 py-1.5">
                  <span className="flex items-baseline justify-between text-[10px] text-[var(--text-muted)]">
                    <span>rgb({c.rgb.join(', ')})</span>
                    <span className="font-mono tabular-nums text-[var(--text-primary)]">{percent(c.share)}</span>
                  </span>
                  <span className="mt-1 block h-1 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                    <span className="block h-full rounded-full" style={{ width: percent(c.share), background: c.hex }} />
                  </span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <ul className="divide-y divide-[var(--border-subtle)]">
            {palette.map((c, i) => (
              <li key={`${c.hex}-${i}`} className="flex items-center gap-3 py-2">
                <span className="h-8 w-8 shrink-0 rounded-lg border border-[var(--border-subtle)]" style={{ background: c.hex }} />
                <div className="min-w-0 flex-1">
                  <p className="font-mono text-xs uppercase text-[var(--text-primary)]">{c.hex}</p>
                  <span className="mt-1 flex h-1 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                    <span className="block h-full rounded-full" style={{ width: percent(c.share), background: c.hex }} />
                  </span>
                </div>
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">{percent(c.share)}</span>
                <CopyButton text={c.hex} label="" />
              </li>
            ))}
            {palette.length === 0 && <li className="py-8 text-center text-xs text-[var(--text-muted)]">No colours yet.</li>}
          </ul>
        )}
        <div className="mt-4"><CodeBlock code={code} label={format} maxHeight={220} /></div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Colour blindness ---------------------------- */

interface Simulation { id: string; label: string; prevalence: string; url: string }
const hexPair = (value: number): string => Math.round(Math.min(255, Math.max(0, value))).toString(16).padStart(2, '0');

const BlindnessSimulator: React.FC = () => {
  const [source, setSource] = useState<'colour' | 'image'>('colour');
  const [colour, setColour] = useState('#e11d48');
  const [files, setFiles] = useState<File[]>([]);
  const [sims, setSims] = useState<Simulation[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = files[0] ?? null;
  const previewUrl = useObjectUrl(file);

  useEffect(() => {
    let cancelled = false;
    if (source !== 'image' || !file) { setSims([]); return; }
    setBusy(true);
    setError('');
    (async () => {
      try {
        const decoded = await decodeImage(file);
        const scale = Math.min(1, 160 / Math.max(decoded.width, decoded.height));
        const width = Math.max(1, Math.round(decoded.width * scale));
        const height = Math.max(1, Math.round(decoded.height * scale));
        const { canvas } = canvasFromImage(decoded, width, height);
        decoded.close();
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) throw new Error('Canvas 2D is unavailable in this browser.');
        const base = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const next: Simulation[] = [];
        for (const type of BLINDNESS_TYPES) {
          const { canvas: out, ctx: outCtx } = createCanvas(canvas.width, canvas.height, true);
          const data = new ImageData(new Uint8ClampedArray(base.data), base.width, base.height);
          for (let i = 0; i < data.data.length; i += 4) {
            if (data.data[i + 3] === 0) continue;
            const sim = simulateBlindness(`#${hexPair(data.data[i])}${hexPair(data.data[i + 1])}${hexPair(data.data[i + 2])}`, type.id);
            data.data[i] = parseInt(sim.slice(1, 3), 16);
            data.data[i + 1] = parseInt(sim.slice(3, 5), 16);
            data.data[i + 2] = parseInt(sim.slice(5, 7), 16);
          }
          outCtx.putImageData(data, 0, 0);
          next.push({ ...type, url: out.toDataURL('image/png') });
        }
        if (!cancelled) setSims(next);
      } catch (e) {
        if (!cancelled) { setSims([]); setError(e instanceof Error ? e.message : 'Could not simulate that image.'); }
      } finally {
        if (!cancelled) setBusy(false);
      }
    })();
    return () => { cancelled = true; };
  }, [source, file]);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
      <div className="space-y-4">
        <Panel title="What to simulate">
          <div className="space-y-3">
            <Segmented value={source} onChange={setSource} options={[{ id: 'colour', label: 'A colour' }, { id: 'image', label: 'An image' }]} />
            {source === 'colour' ? (
              <ColorField label="Colour" value={colour} onChange={setColour} />
            ) : (
              <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" label="Drop an image" hint="Downsampled to 160px before the per-pixel matrix pass." />
            )}
          </div>
        </Panel>
        {source === 'colour' && (
          <div className={`${CARD} flex h-32 items-end justify-between p-3`} style={{ background: colour, color: readableOn(colour) }}>
            <span className="font-mono text-sm">{colour}</span>
            <span className="text-[11px] opacity-80">original</span>
          </div>
        )}
        {source === 'image' && previewUrl && (
          <img src={previewUrl} alt="Uploaded reference" className="max-h-56 w-full rounded-xl border border-[var(--border-subtle)] object-contain" />
        )}
        <Callout tone="info">
          Matrices approximate how hues collapse for each type — a fast sanity check, not a diagnosis.
          Prevalence figures are rough and mostly describe men, because the common forms are X-linked.
        </Callout>
      </div>

      <Panel
        title={source === 'colour' ? 'Simulated colour' : 'Simulated image'}
        description={source === 'colour' ? 'Original left, simulated right.' : `${BLINDNESS_TYPES.length} full-image passes, computed on your device.`}
      >
        {busy && <p className="mb-3 text-xs text-[var(--text-muted)]">Running the matrix pass…</p>}
        {error && <p className="mb-3 text-xs text-[var(--danger)]">{error}</p>}
        {source === 'colour' ? (
          <div className="grid gap-2.5 sm:grid-cols-2">
            {BLINDNESS_TYPES.map((type) => {
              const sim = simulateBlindness(colour, type.id);
              return (
                <div key={type.id} className="overflow-hidden rounded-xl border border-[var(--border-subtle)]">
                  <div className="flex h-16">
                    <span className="flex-1" style={{ background: colour }} />
                    <span className="flex-1" style={{ background: sim }} />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-2.5 py-2">
                    <div>
                      <p className="text-xs font-medium text-[var(--text-primary)]">{type.label}</p>
                      <p className="text-[10px] text-[var(--text-muted)]">{type.prevalence}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-[11px] uppercase text-[var(--text-secondary)]">{sim}</p>
                      <CopyButton text={sim} label="" />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        ) : sims.length === 0 ? (
          <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] text-xs text-[var(--text-muted)]">
            {busy ? 'Simulating…' : 'Upload an image to see all seven simulations.'}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
            {sims.map((sim) => (
              <figure key={sim.id} className="overflow-hidden rounded-lg border border-[var(--border-subtle)]">
                <img src={sim.url} alt={`${sim.label} simulation`} className="aspect-[4/3] w-full object-cover" />
                <figcaption className="px-2 py-1.5">
                  <p className="text-[11px] font-medium text-[var(--text-primary)]">{sim.label}</p>
                  <p className="text-[10px] text-[var(--text-muted)]">{sim.prevalence}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </Panel>
    </div>
  );
};

/* ---------------------------- Entry ---------------------------- */

export const DesignColorTools: React.FC<{ mode: DesignColorMode }> = ({ mode }) => {
  if (mode === 'contrast-checker') return <ContrastChecker />;
  if (mode === 'palette-generator') return <PaletteGenerator />;
  if (mode === 'color-extractor') return <ImagePalette variant="extractor" />;
  if (mode === 'image-palette') return <ImagePalette variant="palette" />;
  if (mode === 'color-blindness-simulator') return <BlindnessSimulator />;
  if (mode === 'color-tools') return <ColorInspector />;
  return <Callout tone="warn">Unknown colour mode {mode}.</Callout>;
};
