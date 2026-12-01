import React, { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Callout,
  CodeBlock,
  CopyButton,
  NumberField,
  Panel,
  Segmented,
  SelectField,
  Slider,
  StatGrid,
  TextField,
} from '../../components/ui/Controls';
import { clampCss, goldenRatioSteps, pxToRem, remToPx, responsiveFont, typeScale } from '../../engines/design';
import { downloadBlobImmediate } from '../../utils/download';

export type DesignTypeMode =
  | 'type-scale'
  | 'clamp-generator'
  | 'px-to-rem'
  | 'responsive-font-calculator'
  | 'font-pairing'
  | 'font-inspector'
  | 'golden-ratio'
  | 'lorem-ipsum';

const BTN =
  'lk-interactive inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40';
const CARD = 'rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)]';

/* ---------------------------- Type scale ---------------------------- */

const RATIOS = [1.125, 1.2, 1.25, 1.333, 1.414, 1.5, 1.618];

const preferredText = (slope: number): string => `${(slope * 100).toFixed(3).replace(/0+$/, '').replace(/\.$/, '')}vw`;

const TypeScale: React.FC = () => {
  const [base, setBase] = useState(16);
  const [ratio, setRatio] = useState('1.25');
  const [steps, setSteps] = useState(8);
  const scale = typeScale(base, Number(ratio), steps);
  const code = `:root {\n${scale.map((step) => `  --text-${step.name}: ${step.rem}; /* ${step.px}px · line-height ${step.lineHeight} */`).join('\n')}\n}`;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,330px)]">
      <div className="space-y-4">
        <Panel title="Specimen" description="Every step rendered at its real size; metadata is measured from the engine output.">
          <div className="space-y-1.5">
            {scale.map((step) => (
              <div key={step.name} className="flex items-baseline gap-3 border-b border-[var(--border-subtle)] pb-1.5 last:border-0">
                <span className="w-14 shrink-0 font-mono text-[10px] text-[var(--text-muted)]">{step.name}</span>
                <span className="min-w-0 flex-1 truncate text-[var(--text-primary)]" style={{ fontSize: `${step.px}px`, lineHeight: step.lineHeight }}>
                  Design systems
                </span>
                <span className="shrink-0 font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{step.px}px · {step.rem}</span>
                <span className="w-10 shrink-0 text-right font-mono text-[10px] tabular-nums text-[var(--text-muted)]">{step.lineHeight}</span>
              </div>
            ))}
          </div>
        </Panel>
        <CodeBlock code={code} label="CSS variables" />
      </div>
      <Panel title="Scale">
        <div className="space-y-3">
          <Slider label="Base size" value={base} onChange={setBase} min={12} max={24} unit="px" hint="The 1rem step before the ratio is applied." />
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">Ratio</span>
            <Segmented value={ratio} onChange={setRatio} options={RATIOS.map((value) => ({ id: String(value), label: String(value) }))} />
          </div>
          <Slider label="Steps" value={steps} onChange={setSteps} min={4} max={12} />
          <StatGrid columns={2} items={[
            { label: 'Smallest', value: `${scale[0].px}px` },
            { label: 'Largest', value: `${scale[scale.length - 1].px}px` },
          ]} />
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            1.125 reads as a subtle editorial scale, 1.25 is a safe product default, 1.5+ is a poster.
          </p>
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Clamp ---------------------------- */

const ClampGenerator: React.FC = () => {
  const [min, setMin] = useState(16);
  const [max, setMax] = useState(24);
  const [vwMin, setVwMin] = useState(320);
  const [vwMax, setVwMax] = useState(1440);
  const [viewport, setViewport] = useState(768);
  const css = clampCss(min, max, vwMin, vwMax);
  const span = Math.max(1, vwMax - vwMin);
  const slope = (max - min) / span;
  const intercept = min - slope * vwMin;
  const at = (width: number): number => Math.min(max, Math.max(min, intercept + slope * width));
  const sizeAt = at(viewport);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,330px)]">
      <div className="space-y-4">
        <Panel title="Fluid demo" description="The inner box is sized to the viewport slider; the text is scaled to the same maths the clamp uses.">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <div className="mx-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4" style={{ width: `${Math.max(18, (viewport / 1920) * 100)}%` }}>
              <p className="text-[var(--text-primary)]" style={{ fontSize: `${sizeAt}px` }}>Fluid type</p>
              <p className="mt-1 text-[var(--text-muted)]" style={{ fontSize: `${Math.max(9, sizeAt * 0.55)}px` }}>{viewport}px viewport → {sizeAt.toFixed(2)}px</p>
            </div>
            <p className="mt-4 text-[var(--text-primary)]" style={{ fontSize: css }}>Live in this window: the real clamp() is applied here.</p>
          </div>
          <div className="mt-3"><Slider label="Viewport" value={viewport} onChange={setViewport} min={320} max={1920} step={8} unit="px" /></div>
        </Panel>
        <CodeBlock code={`.fluid-text {\n  font-size: ${css};\n}`} label="CSS" maxHeight={140} />
        <Callout tone="info">
          Between {vwMin}px and {vwMax}px the size grows from {min}px to {max}px — about {(slope * 100).toFixed(2)}px
          for every 100px of viewport. As a middle value that is <span className="font-mono">{preferredText(slope)}</span> plus{' '}
          <span className="font-mono">{intercept.toFixed(2)}px</span>, with both ends clamped so extreme screens stay sane.
        </Callout>
      </div>
      <Panel title="Bounds">
        <div className="space-y-3">
          <Slider label="Min size" value={min} onChange={setMin} min={8} max={48} unit="px" />
          <Slider label="Max size" value={max} onChange={setMax} min={12} max={96} unit="px" />
          <Slider label="Viewport min" value={vwMin} onChange={setVwMin} min={240} max={768} step={16} unit="px" />
          <Slider label="Viewport max" value={vwMax} onChange={setVwMax} min={768} max={2560} step={16} unit="px" />
          <StatGrid columns={2} items={[
            { label: 'At 320px', value: `${at(320).toFixed(1)}px` },
            { label: 'At 1440px', value: `${at(1440).toFixed(1)}px` },
            { label: 'Growth', value: `${(slope * 100).toFixed(2)}px/100px` },
            { label: 'Preferred', value: preferredText(slope) },
          ]} />
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- px ↔ rem ---------------------------- */

const REFERENCE = [4, 8, 10, 12, 14, 16, 18, 20, 24, 28, 32, 40, 48, 56, 64];

const PxRem: React.FC = () => {
  const [root, setRoot] = useState(16);
  const [px, setPx] = useState(16);
  const rem = pxToRem(px, root);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,330px)]">
      <div className="space-y-4">
        <Panel title="Convert" description="Edit either field — the other follows the root size.">
          <div className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] sm:items-end">
            <NumberField label="Pixels" value={px} onChange={setPx} min={0} step={1} unit="px" />
            <span className="hidden pb-2 text-center text-sm text-[var(--text-muted)] sm:block">↔</span>
            <NumberField label="Root-relative" value={rem} onChange={(value) => setPx(remToPx(value, root))} min={0} step={0.0625} unit="rem" />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <CopyButton text={`${rem}rem`} label="Copy rem" />
            <CopyButton text={`${px}px`} label="Copy px" />
            <span className="text-[11px] text-[var(--text-muted)]">1rem = {root}px · {px}px = {rem}rem</span>
          </div>
        </Panel>
        <Panel title="Quick reference" description={`Computed at a ${root}px root.`}>
          <div className="grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3">
            {REFERENCE.map((value) => (
              <div key={value} className="flex items-baseline justify-between border-b border-[var(--border-subtle)] py-1 text-xs">
                <span className="font-mono text-[11px] text-[var(--text-secondary)]">{value}px</span>
                <span className="font-mono text-[11px] text-[var(--text-primary)]">{pxToRem(value, root)}rem</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <Panel title="Root size" description="The browser default is 16px. Only change it when the page overrides html font-size.">
        <div className="space-y-3">
          <Slider label="Root" value={root} onChange={setRoot} min={8} max={32} unit="px" />
          <div className="flex flex-wrap gap-1.5">
            {[10, 12, 14, 16, 18, 20, 24].map((value) => (
              <button key={value} type="button" onClick={() => setRoot(value)} className={BTN}>{value}px</button>
            ))}
          </div>
          <Callout tone="warn">Rem units inherit from the root, not the parent. Nested em units do the opposite — do not mix them in one spacing system.</Callout>
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Responsive font ---------------------------- */

const ResponsiveFont: React.FC = () => {
  const [viewport, setViewport] = useState(768);
  const [minSize, setMinSize] = useState(16);
  const [maxSize, setMaxSize] = useState(22);
  const [base, setBase] = useState(18);
  const size = responsiveFont(viewport, base, 320, 1600, minSize, maxSize);
  const stops = [320, 480, 768, 1024, 1440, 1920];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,330px)]">
      <div className="space-y-4">
        <Panel title="Sample" description="The box width tracks the slider; the type size is the value returned by the engine.">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            <div className="mx-auto rounded-lg bg-[var(--bg-surface)] p-4" style={{ width: `${Math.max(20, (viewport / 1920) * 100)}%` }}>
              <p className="text-[var(--text-primary)]" style={{ fontSize: `${size}px` }}>Readable at every width</p>
              <p className="mt-1 text-[var(--text-muted)]" style={{ fontSize: `${Math.max(9, size * 0.6)}px` }}>{size}px at {viewport}px</p>
            </div>
          </div>
          <div className="mt-3"><Slider label="Viewport width" value={viewport} onChange={setViewport} min={320} max={1920} step={8} unit="px" /></div>
        </Panel>
        <Panel title="At common breakpoints">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {stops.map((width) => (
              <div key={width} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1.5 text-center">
                <p className="font-mono text-[10px] text-[var(--text-muted)]">{width}px</p>
                <p className="font-mono text-xs font-semibold tabular-nums text-[var(--text-primary)]">{responsiveFont(width, base, 320, 1600, minSize, maxSize)}px</p>
              </div>
            ))}
          </div>
        </Panel>
        <CodeBlock code={`.body-copy {\n  font-size: ${clampCss(minSize, maxSize, 320, 1600)};\n}`} label="Fluid equivalent" maxHeight={120} />
      </div>
      <Panel title="Range">
        <div className="space-y-3">
          <Slider label="Min size" value={minSize} onChange={setMinSize} min={10} max={32} unit="px" />
          <Slider label="Max size" value={maxSize} onChange={setMaxSize} min={14} max={48} unit="px" />
          <Slider label="Base" value={base} onChange={setBase} min={12} max={24} unit="px" hint="Passed through to the engine; the ramp itself is driven by the min/max pair." />
          <StatGrid columns={2} items={[
            { label: 'Current', value: `${size}px` },
            { label: 'In rem', value: `${pxToRem(size, 16)}rem` },
            { label: 'Floor', value: `${minSize}px` },
            { label: 'Ceiling', value: `${maxSize}px` },
          ]} />
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Fonts ---------------------------- */

interface Family {
  id: string;
  label: string;
  stack: string;
  kind: 'sans' | 'serif' | 'mono';
}

const FAMILIES: Family[] = [
  { id: 'geist-sans', label: 'Geist Sans', stack: '"Geist Sans", ui-sans-serif, system-ui, sans-serif', kind: 'sans' },
  { id: 'geist-mono', label: 'Geist Mono', stack: '"Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace', kind: 'mono' },
  { id: 'system-ui', label: 'System UI', stack: 'system-ui, -apple-system, "Segoe UI", sans-serif', kind: 'sans' },
  { id: 'ui-serif', label: 'UI Serif', stack: 'ui-serif, Georgia, "Times New Roman", serif', kind: 'serif' },
  { id: 'georgia', label: 'Georgia', stack: 'Georgia, ui-serif, "Times New Roman", serif', kind: 'serif' },
  { id: 'ui-monospace', label: 'UI Monospace', stack: 'ui-monospace, SFMono-Regular, Menlo, monospace', kind: 'mono' },
];

const KIND_NOTE: Record<Family['kind'], string> = {
  sans: 'Even stroke weight and a large x-height — the safe choice for UI and body copy.',
  serif: 'Usually a smaller x-height at the same pixel size, so it reads smaller and needs a nudge up.',
  mono: 'Fixed advance widths; wide at body sizes, excellent for labels and numbers.',
};

let measureCanvas: CanvasRenderingContext2D | null = null;

function measureWidth(stack: string, text: string, size: number, weight: number): number {
  if (!measureCanvas) measureCanvas = document.createElement('canvas').getContext('2d');
  if (!measureCanvas) return 0;
  measureCanvas.font = `${weight} ${size}px ${stack}`;
  return Math.round(measureCanvas.measureText(text || 'Hamburgefonstiv').width);
}

const FontPairing: React.FC = () => {
  const [headingId, setHeadingId] = useState('geist-sans');
  const [bodyId, setBodyId] = useState('ui-serif');
  const heading = FAMILIES.find((family) => family.id === headingId) ?? FAMILIES[0];
  const body = FAMILIES.find((family) => family.id === bodyId) ?? FAMILIES[1];
  const headingWidth = useMemo(() => measureWidth(heading.stack, 'Hamburgefonstiv', 32, 600), [heading]);
  const bodyWidth = useMemo(() => measureWidth(body.stack, 'Hamburgefonstiv', 32, 400), [body]);
  const code = `:root {\n  --font-heading: ${heading.stack};\n  --font-body: ${body.stack};\n}\n\nh1, h2, h3 {\n  font-family: var(--font-heading);\n}\n\nbody {\n  font-family: var(--font-body);\n}`;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,330px)]">
      <div className="space-y-4">
        <Panel title="Specimen" description="No font is ever downloaded; a family missing on this machine falls back to the next entry in the stack.">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-6">
            <p className="text-[11px] uppercase tracking-[0.18em] text-[var(--text-muted)]">Chapter one</p>
            <h2 className="mt-2 text-[34px] leading-tight text-[var(--text-primary)]" style={{ fontFamily: heading.stack, fontWeight: 600 }}>
              A quieter kind of local
            </h2>
            <p className="mt-3 max-w-prose text-sm leading-relaxed text-[var(--text-secondary)]" style={{ fontFamily: body.stack }}>
              Every tool on this device runs in the browser. No uploads, no accounts, no waiting on a server that
              might be down. Type the sentence you actually plan to set — that is the only honest test.
            </p>
            <p className="mt-4 font-mono text-[11px] text-[var(--text-muted)]" style={{ fontFamily: body.stack }}>
              {heading.label} + {body.label}
            </p>
          </div>
        </Panel>
        <CodeBlock code={code} label="CSS" maxHeight={220} />
      </div>
      <div className="space-y-4">
        <Panel title="Pairing">
          <div className="space-y-3">
            <SelectField label="Heading" value={headingId} onChange={setHeadingId} options={FAMILIES.map((family) => ({ id: family.id, label: family.label }))} />
            <SelectField label="Body" value={bodyId} onChange={setBodyId} options={FAMILIES.map((family) => ({ id: family.id, label: family.label }))} />
          </div>
        </Panel>
        <Panel title="Measured width" description="Width of “Hamburgefonstiv” at 32px.">
          <StatGrid columns={2} items={[
            { label: 'Heading', value: `${headingWidth}px`, hint: heading.kind },
            { label: 'Body', value: `${bodyWidth}px`, hint: body.kind },
          ]} />
          <div className="mt-3 space-y-2 text-[11px] leading-relaxed text-[var(--text-muted)]">
            <p><span className="font-medium text-[var(--text-secondary)]">{heading.label}:</span> {KIND_NOTE[heading.kind]}</p>
            <p><span className="font-medium text-[var(--text-secondary)]">{body.label}:</span> {KIND_NOTE[body.kind]}</p>
            <p>{headingWidth === bodyWidth ? 'Both families measure the same width at this size.' : `${Math.abs(headingWidth - bodyWidth)}px apart at 32px — ${headingWidth > bodyWidth ? heading.label : body.label} sets wider.`}</p>
          </div>
        </Panel>
      </div>
    </div>
  );
};

const FontInspector: React.FC = () => {
  const [sample, setSample] = useState('Hamburgefonstiv 0123 — design');
  const [selected, setSelected] = useState<string[]>(['geist-sans', 'ui-serif', 'geist-mono']);
  const families = FAMILIES.filter((family) => selected.includes(family.id));
  const sizes = [14, 24, 40];
  const weights = [400, 700];

  const toggle = (id: string) => {
    setSelected((prev) => {
      if (prev.includes(id)) return prev.length === 1 ? prev : prev.filter((entry) => entry !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  };

  const widths = useMemo(
    () => families.map((family) => ({ id: family.id, rows: sizes.map((size) => weights.map((weight) => measureWidth(family.stack, sample, size, weight))) })),
    [families, sample]
  );

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
      <div className="space-y-4">
        <Panel title="Side by side" description="Up to three families, measured with the Canvas 2D text metrics.">
          <div className="grid gap-3" style={{ gridTemplateColumns: `repeat(${families.length}, minmax(0, 1fr))` }}>
            {families.map((family, familyIndex) => (
              <div key={family.id} className={`${CARD} overflow-hidden`}>
                <div className="border-b border-[var(--border-subtle)] px-3 py-2">
                  <p className="text-xs font-semibold text-[var(--text-primary)]">{family.label}</p>
                  <p className="font-mono text-[10px] text-[var(--text-muted)]">{family.kind}</p>
                </div>
                <div className="space-y-2 p-3">
                  {sizes.map((size, sizeIndex) =>
                    weights.map((weight, weightIndex) => (
                      <div key={`${size}-${weight}`}>
                        <p className="truncate text-[var(--text-primary)]" style={{ fontFamily: family.stack, fontSize: `${size}px`, fontWeight: weight }}>
                          {sample || 'Hamburgefonstiv'}
                        </p>
                        <p className="font-mono text-[9px] text-[var(--text-muted)]">
                          {size}px · {weight} · {widths[familyIndex].rows[sizeIndex][weightIndex]}px
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <div className="space-y-4">
        <Panel title="Sample">
          <TextField label="Text" value={sample} onChange={setSample} multiline rows={3} />
        </Panel>
        <Panel title="Families" description="Three at a time; the oldest drops off.">
          <div className="flex flex-wrap gap-1.5">
            {FAMILIES.map((family) => {
              const active = selected.includes(family.id);
              return (
                <button
                  key={family.id}
                  type="button"
                  onClick={() => toggle(family.id)}
                  className={`lk-interactive rounded-md border px-2.5 py-1 text-[11px] font-medium ${active ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]'}`}
                >
                  {family.label}
                </button>
              );
            })}
          </div>
          <p className="mt-3 text-[11px] leading-relaxed text-[var(--text-muted)]">
            Widths are real Canvas 2D measurements, so a family that silently falls back to a different
            installed face will show the fallback’s metrics.
          </p>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Golden ratio ---------------------------- */

const GoldenRatioTool: React.FC = () => {
  const [base, setBase] = useState(16);
  const [steps, setSteps] = useState(6);
  const values = goldenRatioSteps(base, steps);
  const largest = values[values.length - 1];
  const code = `:root {\n${values.map((value, i) => `  --phi-${i}: ${value}px;`).join('\n')}\n}`;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
      <div className="space-y-4">
        <Panel title="Proportional ruler" description="Each bar is the step’s real width, normalised to the largest value.">
          <div className="space-y-2.5">
            {values.map((value, i) => (
              <div key={i} className="flex items-center gap-3">
                <span className="w-14 shrink-0 font-mono text-[10px] text-[var(--text-muted)]">--phi-{i}</span>
                <div className="h-4 rounded" style={{ width: `${(value / largest) * 100}%`, background: `hsl(${240 - i * 18} 68% ${58 - i * 3}%)`, minWidth: '6px' }} />
                <span className="w-16 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--text-primary)]">{value}px</span>
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Type specimen">
          <div className="space-y-2">
            {values.map((value, i) => (
              <p key={i} className="truncate text-[var(--text-primary)]" style={{ fontSize: `${Math.min(value, 64)}px`, lineHeight: 1.1 }}>
                Golden section {i + 1}
              </p>
            ))}
          </div>
        </Panel>
        <CodeBlock code={code} label="CSS variables" maxHeight={160} />
      </div>
      <div className="space-y-4">
        <Panel title="Sequence">
          <div className="space-y-3">
            <Slider label="Base" value={base} onChange={setBase} min={8} max={32} unit="px" />
            <Slider label="Steps" value={steps} onChange={setSteps} min={3} max={9} />
          </div>
        </Panel>
        <Panel title="Why 1.618">
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            Each step is the previous one multiplied by φ (1.6180339…). That means every step is the sum of the
            two before it — 16, 26, 42, 68 — and the absolute difference grows while the ratio stays fixed.
            The jump is large for body text but convincing for display sizes and spacing blocks.
          </p>
          <StatGrid columns={2} items={[
            { label: 'Ratio', value: '1.618' },
            { label: 'Largest', value: `${largest}px` },
            { label: 'Total span', value: `${(largest - base).toFixed(2)}px` },
            { label: 'Doubles every', value: '≈1.44 steps' },
          ]} />
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Lorem ipsum ---------------------------- */

const CLASSIC = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum'.split(' ');
const BRIEF = 'hierarchy contrast rhythm grid spacing tokens affordance layout component baseline kerning whitespace legibility prototype wireframe iterate constraint alignment density scale surface border shadow accent typeface measure tracking balance focus state'.split(' ');

const pick = <T,>(items: T[]): T => items[Math.floor(Math.random() * items.length)];

function makeSentence(words: string[], min = 6, max = 14): string {
  const length = min + Math.floor(Math.random() * (max - min));
  const parts = Array.from({ length }, () => pick(words));
  return `${parts.join(' ').replace(/^./, (c) => c.toUpperCase())}.`;
}

function makeParagraph(words: string[]): string {
  const count = 3 + Math.floor(Math.random() * 3);
  return Array.from({ length: count }, () => makeSentence(words)).join(' ');
}

const LoremIpsum: React.FC = () => {
  const [kind, setKind] = useState<'paragraph' | 'sentence' | 'word'>('paragraph');
  const [vocabulary, setVocabulary] = useState<'classic' | 'brief'>('classic');
  const [count, setCount] = useState(3);
  const [text, setText] = useState(() => Array.from({ length: 3 }, () => makeParagraph(CLASSIC)).join('\n\n'));

  const generate = () => {
    const words = vocabulary === 'classic' ? CLASSIC : BRIEF;
    if (kind === 'word') {
      setText(Array.from({ length: count }, () => pick(words)).join(' '));
    } else if (kind === 'sentence') {
      setText(Array.from({ length: count }, () => makeSentence(words)).join(' '));
    } else {
      setText(Array.from({ length: count }, () => makeParagraph(words)).join('\n\n'));
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
      <Panel
        title="Copy"
        description={`${text.trim().split(/\s+/).filter(Boolean).length} words · ${text.length} characters`}
        actions={
          <div className="flex gap-2">
            <CopyButton text={text} label="Copy text" />
            <button type="button" onClick={() => downloadBlobImmediate(text, 'localkit-lorem.txt', 'text/plain')} className={BTN}>
              <Download className="h-3 w-3" /> .txt
            </button>
          </div>
        }
      >
        <div className="max-h-[26rem] overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
          {text.split('\n\n').map((paragraph, i) => (
            <p key={i} className="mb-3 max-w-prose text-sm leading-relaxed text-[var(--text-primary)] last:mb-0">{paragraph}</p>
          ))}
        </div>
      </Panel>
      <div className="space-y-4">
        <Panel title="Generate">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">Unit</span>
              <Segmented value={kind} onChange={setKind} options={[{ id: 'paragraph', label: 'Paragraphs' }, { id: 'sentence', label: 'Sentences' }, { id: 'word', label: 'Words' }]} />
            </div>
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">Vocabulary</span>
              <Segmented value={vocabulary} onChange={setVocabulary} options={[{ id: 'classic', label: 'Classic' }, { id: 'brief', label: 'Design brief' }]} />
            </div>
            <Slider label="Count" value={count} onChange={setCount} min={1} max={10} />
            <button
              type="button"
              onClick={generate}
              className="lk-interactive inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]"
            >
              Generate text
            </button>
            <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
              {vocabulary === 'classic'
                ? 'The Latin filler is used because readers ignore it instead of reading the copy.'
                : 'Design-brief words produce lorem that looks like the real UI copy you are about to write.'}
            </p>
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Entry ---------------------------- */

export const DesignTypeTools: React.FC<{ mode: DesignTypeMode }> = ({ mode }) => {
  if (mode === 'clamp-generator') return <ClampGenerator />;
  if (mode === 'px-to-rem') return <PxRem />;
  if (mode === 'responsive-font-calculator') return <ResponsiveFont />;
  if (mode === 'font-pairing') return <FontPairing />;
  if (mode === 'font-inspector') return <FontInspector />;
  if (mode === 'golden-ratio') return <GoldenRatioTool />;
  if (mode === 'lorem-ipsum') return <LoremIpsum />;
  if (mode === 'type-scale') return <TypeScale />;
  return <Callout tone="warn">Unknown type mode {mode}.</Callout>;
};
