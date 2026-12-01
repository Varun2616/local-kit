import React, { useState } from 'react';
import {
  Callout,
  CodeBlock,
  CopyButton,
  NumberField,
  Panel,
  Slider,
  StatGrid,
  TextField,
} from '../../components/ui/Controls';
import {
  aspectRatio,
  clampCss,
  dpiInfo,
  gridColumns,
  pxToRem,
  spacingScale,
  type GridSpec,
} from '../../engines/design';

export type DesignLayoutMode =
  | 'aspect-ratio'
  | 'grid-calculator'
  | 'spacing-calculator'
  | 'viewport-calculator'
  | 'dpi-calculator';

const BTN =
  'lk-interactive rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]';
const STAGE = 'flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4';
const fmt = (value: number, digits = 2): string => String(Number(value.toFixed(digits)));

/* ---------------------------- Aspect ratio ---------------------------- */

const STAGE_W = 400;
const STAGE_H = 225;

const AspectRatioTool: React.FC = () => {
  const [width, setWidth] = useState(1920);
  const [height, setHeight] = useState(1080);
  const [givenWidth, setGivenWidth] = useState(640);
  const [givenHeight, setGivenHeight] = useState(480);
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const ratio = aspectRatio(safeW, safeH);
  const value = safeW / safeH;
  const boxW = value >= STAGE_W / STAGE_H ? STAGE_W : STAGE_H * value;
  const boxH = boxW / value;
  const css = `aspect-ratio: ${ratio.replace(':', ' / ')};`;
  const presets: [number, number][] = [[16, 9], [4, 3], [3, 2], [1, 1], [9, 16], [21, 9]];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,330px)]">
      <div className="space-y-4">
        <Panel title="Preview" description="The box keeps this ratio and always fits the stage.">
          <div className={`${STAGE} w-full`}>
            <div className="flex w-full items-center justify-center" style={{ aspectRatio: '16 / 9' }}>
              <div
                className="flex items-center justify-center rounded-lg border border-[var(--accent)]/50 bg-[var(--accent-soft)]"
                style={{ width: `${(boxW / STAGE_W) * 100}%`, height: `${(boxH / STAGE_H) * 100}%` }}
              >
                <span className="font-mono text-[11px] text-[var(--accent)]">{ratio}</span>
              </div>
            </div>
          </div>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {presets.map(([w, h]) => (
              <button key={`${w}:${h}`} type="button" onClick={() => { setWidth(w * 120); setHeight(h * 120); }} className={BTN}>
                {w}:{h}
              </button>
            ))}
          </div>
        </Panel>
        <CodeBlock code={`.media {\n  ${css}\n  width: 100%;\n}`} label="CSS" maxHeight={140} />
      </div>

      <div className="space-y-4">
        <Panel title="Ratio">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Width" value={width} onChange={setWidth} min={1} unit="px" />
              <NumberField label="Height" value={height} onChange={setHeight} min={1} unit="px" />
            </div>
            <StatGrid columns={2} items={[
              { label: 'Simplified', value: ratio },
              { label: 'Decimal', value: value.toFixed(3) },
            ]} />
          </div>
        </Panel>
        <Panel title="Solve the missing side" description="Given one dimension, the other follows the ratio.">
          <div className="space-y-3">
            <NumberField label="If the width is" value={givenWidth} onChange={setGivenWidth} min={1} unit="px" />
            <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]">
              height = {fmt((givenWidth * safeH) / safeW)}px
            </p>
            <NumberField label="If the height is" value={givenHeight} onChange={setGivenHeight} min={1} unit="px" />
            <p className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs text-[var(--text-primary)]">
              width = {fmt((givenHeight * safeW) / safeH)}px
            </p>
            <CopyButton text={`${fmt((givenWidth * safeH) / safeW)}px × ${givenWidth}px`} label="Copy fitted size" />
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Grid ---------------------------- */

const GridCalculator: React.FC = () => {
  const [spec, setSpec] = useState<GridSpec>({
    columns: 12,
    gutter: 24,
    margin: 32,
    containerWidth: 1200,
    breakpoint: '1024',
  });
  const update = (next: Partial<GridSpec>) => setSpec((prev) => ({ ...prev, ...next }));
  const result = gridColumns(spec);
  const containerWidth = Math.max(1, spec.containerWidth);
  const marginPct = (spec.margin / containerWidth) * 100;
  const gutterPct = (spec.gutter / containerWidth) * 100;
  const trackPct = (result.trackWidth / containerWidth) * 100;
  const code = `@media (min-width: ${spec.breakpoint}px) {\n  .container {\n${result.css.split('\n').map((line) => `    ${line}`).join('\n')}\n  }\n}`;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,330px)]">
      <div className="space-y-4">
        <Panel title="Column diagram" description={`${spec.columns} columns · ${spec.gutter}px gutter · ${spec.margin}px margins inside ${spec.containerWidth}px.`}>
          <div className={`${STAGE} min-h-48 w-full`}>
            <div className="w-full" style={{ paddingLeft: `${marginPct}%`, paddingRight: `${marginPct}%` }}>
              <div className="flex" style={{ columnGap: `${gutterPct}%` }}>
                {Array.from({ length: Math.min(24, Math.max(1, spec.columns)) }, (_, i) => (
                  <div key={i} className="h-32 rounded border border-[var(--accent)]/40 bg-[var(--accent-soft)]" style={{ width: `${trackPct}%` }} />
                ))}
              </div>
            </div>
          </div>
          <div className="mt-3">
            <StatGrid columns={4} items={[
              { label: 'Column width', value: `${fmt(result.trackWidth)}px` },
              { label: 'Container', value: `${result.container}px` },
              { label: 'Gutter total', value: `${spec.gutter * (spec.columns - 1)}px` },
              { label: 'Margins', value: `${spec.margin * 2}px` },
            ]} />
          </div>
        </Panel>
        <CodeBlock code={code} label="CSS" maxHeight={220} />
      </div>
      <Panel title="Spec">
        <div className="space-y-3">
          <Slider label="Columns" value={spec.columns} onChange={(columns) => update({ columns })} min={1} max={24} />
          <Slider label="Gutter" value={spec.gutter} onChange={(gutter) => update({ gutter })} min={0} max={64} unit="px" />
          <Slider label="Page margin" value={spec.margin} onChange={(margin) => update({ margin })} min={0} max={120} unit="px" />
          <NumberField label="Container width" value={spec.containerWidth} onChange={(containerWidth) => update({ containerWidth })} min={240} max={2400} unit="px" />
          <NumberField label="Breakpoint" value={Number(spec.breakpoint)} onChange={(value) => update({ breakpoint: String(value) })} min={240} max={2400} unit="px" hint="Wraps the snippet in a min-width media query." />
          <Callout tone="info">Tracks are fractional, so the column width is the usable space divided by the count — never a fixed pixel value.</Callout>
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Spacing ---------------------------- */

const SpacingCalculator: React.FC = () => {
  const [base, setBase] = useState(4);
  const [steps, setSteps] = useState(12);
  const scale = spacingScale(base, steps);
  const max = scale[scale.length - 1].px;
  const code = `:root {\n${scale.map((step) => `  --${step.token}: ${step.rem}; /* ${step.px}px */`).join('\n')}\n}`;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,300px)]">
      <div className="space-y-4">
        <Panel title="Scale" description="Each step multiplies by 1.5 — the engine’s fixed growth factor.">
          <div className="space-y-1">
            {scale.map((step) => (
              <div key={step.token} className="flex items-center gap-3 border-b border-[var(--border-subtle)] py-1.5 last:border-0">
                <span className="w-16 shrink-0 font-mono text-[10px] text-[var(--text-muted)]">{step.token}</span>
                <div className="min-w-0 flex-1">
                  <div className="h-3 rounded bg-[var(--accent)]" style={{ width: `${Math.max(2, (step.px / max) * 100)}%`, opacity: 0.35 + (step.px / max) * 0.65 }} />
                </div>
                <span className="w-16 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--text-primary)]">{step.px}px</span>
                <span className="w-20 shrink-0 text-right font-mono text-[10px] text-[var(--text-muted)]">{step.rem}</span>
              </div>
            ))}
          </div>
        </Panel>
        <CodeBlock code={code} label="CSS variables" maxHeight={260} />
      </div>
      <div className="space-y-4">
        <Panel title="Options">
          <div className="space-y-3">
            <NumberField label="Base unit" value={base} onChange={setBase} min={1} max={16} unit="px" hint="The smallest step — usually 4px or 8px." />
            <Slider label="Steps" value={steps} onChange={setSteps} min={4} max={16} />
            <StatGrid columns={2} items={[
              { label: 'Largest', value: `${max}px` },
              { label: 'Growth', value: '1.5×' },
            ]} />
            <Callout tone="info">
              A 1.5× ramp accelerates quickly: the last step is {(Math.pow(1.5, steps - 1)).toFixed(1)}× the base. Use it for
              section rhythm, not for control padding.
            </Callout>
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Viewport units ---------------------------- */

const ViewportCalculator: React.FC = () => {
  const [vw, setVw] = useState(1440);
  const [vh, setVh] = useState(900);
  const [dpi, setDpi] = useState(96);
  const [root, setRoot] = useState(16);
  const [value, setValue] = useState(24);
  const [raw, setRaw] = useState('24px');
  const safeVw = Math.max(1, vw);
  const safeVh = Math.max(1, vh);
  const rem = pxToRem(value, root);
  const inVw = (value / safeVw) * 100;
  const inVh = (value / safeVh) * 100;
  const inches = dpi > 0 ? value / dpi : 0;
  const clamp = clampCss(Math.round(value * 0.75), Math.round(value * 1.25), 320, 1440);
  const code = `/* at ${vw}×${vh}, ${dpi} DPI, root ${root}px */\n:root {\n  --size: ${value}px;\n  --size-vw: ${fmt(inVw, 3)}vw;\n  --size-vh: ${fmt(inVh, 3)}vh;\n  --size-rem: ${rem}rem;\n}`;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
      <div className="space-y-4">
        <Panel title="Conversions">
          <div className="grid gap-2 sm:grid-cols-2">
            {[
              { label: 'vw', value: `${fmt(inVw, 3)}vw`, note: `${fmt(inVw, 3)}% of the viewport width` },
              { label: 'vh', value: `${fmt(inVh, 3)}vh`, note: `${fmt(inVh, 3)}% of the viewport height` },
              { label: 'rem', value: `${rem}rem`, note: `root is ${root}px` },
              { label: 'inches', value: `${fmt(inches, 3)}in`, note: `at ${dpi} DPI` },
            ].map((row) => (
              <div key={row.label} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2">
                <div>
                  <p className="text-[11px] text-[var(--text-muted)]">{row.label}</p>
                  <p className="font-mono text-xs text-[var(--text-primary)]">{row.value}</p>
                  <p className="text-[10px] text-[var(--text-muted)]">{row.note}</p>
                </div>
                <CopyButton text={row.value} />
              </div>
            ))}
          </div>
        </Panel>
        <Panel title="Fluid clamp equivalent" description="The same value expressed as a fluid ramp between 320px and 1440px.">
          <CodeBlock code={`.fluid {\n  font-size: ${clamp};\n}`} label="CSS" maxHeight={120} />
        </Panel>
        <CodeBlock code={code} label="CSS variables" maxHeight={160} />
      </div>
      <div className="space-y-4">
        <Panel title="Viewport">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Width" value={vw} onChange={setVw} min={240} unit="px" />
              <NumberField label="Height" value={vh} onChange={setVh} min={240} unit="px" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="DPI" value={dpi} onChange={setDpi} min={48} max={600} unit="dpi" />
              <NumberField label="Root" value={root} onChange={setRoot} min={8} max={32} unit="px" />
            </div>
          </div>
        </Panel>
        <Panel title="Value" description="Paste any CSS length — the unit is stripped before converting.">
          <div className="space-y-3">
            <TextField
              label="Paste a length"
              value={raw}
              onChange={(next) => {
                setRaw(next);
                const parsed = Number.parseFloat(next.replace(/[^\d.-]/g, ''));
                if (Number.isFinite(parsed)) setValue(parsed);
              }}
              placeholder="24px"
              mono
            />
            <Slider label="Pixels" value={value} onChange={(next) => { setValue(next); setRaw(`${next}px`); }} min={0} max={240} unit="px" />
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- DPI ---------------------------- */

const DpiCalculator: React.FC = () => {
  const [width, setWidth] = useState(3000);
  const [height, setHeight] = useState(2000);
  const [diagonal, setDiagonal] = useState(27);
  const info = dpiInfo(width, height, diagonal);
  const rows = [96, 150, 300].map((dpi) => ({
    dpi,
    width: width / dpi,
    height: height / dpi,
    cm: (width / dpi) * 2.54,
  }));
  const table = rows
    .map((row) => `${row.dpi} DPI → ${fmt(row.width, 2)} × ${fmt(row.height, 2)} in (${fmt(row.cm, 1)} cm wide)`)
    .join('\n');

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,320px)]">
      <div className="space-y-4">
        <Panel title="Result">
          <StatGrid
            columns={2}
            items={[
              { label: 'Pixels per inch', value: `${info.ppi}`, hint: 'measured on the diagonal' },
              { label: 'Rounded DPI', value: `${info.dpi}` },
              { label: 'Print width @ 96', value: `${info.printWidthIn}in`, hint: `${fmt(info.printWidthIn * 2.54, 1)} cm` },
              { label: 'Print height @ 96', value: `${info.printHeightIn}in`, hint: `${fmt(info.printHeightIn * 2.54, 1)} cm` },
            ]}
          />
          <div className="mt-3 flex items-center gap-2">
            <CopyButton text={`${width} × ${height} px on a ${diagonal}" diagonal → ${info.ppi} PPI`} label="Copy summary" />
          </div>
        </Panel>
        <Panel title="Print size by output DPI">
          <div className="space-y-1">
            {rows.map((row) => (
              <div key={row.dpi} className="flex items-center gap-3 border-b border-[var(--border-subtle)] py-1.5 text-xs last:border-0">
                <span className="w-16 shrink-0 font-mono text-[11px] text-[var(--text-muted)]">{row.dpi} DPI</span>
                <span className="font-mono text-[11px] tabular-nums text-[var(--text-primary)]">{fmt(row.width, 2)} × {fmt(row.height, 2)} in</span>
                <span className="ml-auto font-mono text-[11px] tabular-nums text-[var(--text-muted)]">{fmt(row.cm, 1)} cm</span>
              </div>
            ))}
          </div>
          <div className="mt-3">
            <CodeBlock code={table} label="plain text" language="text" maxHeight={120} />
          </div>
        </Panel>
      </div>
      <div className="space-y-4">
        <Panel title="Screen">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Width" value={width} onChange={setWidth} min={1} unit="px" />
              <NumberField label="Height" value={height} onChange={setHeight} min={1} unit="px" />
            </div>
            <NumberField label="Diagonal" value={diagonal} onChange={setDiagonal} min={1} step={0.1} unit="in" hint="The advertised panel size, e.g. 27 for a 27-inch monitor." />
          </div>
        </Panel>
        <Callout tone="info">
          PPI is a property of the display; DPI is a property of the printer. File metadata often calls both
          “DPI”, which is why a 3000px image says nothing about print quality until you choose an output size.
        </Callout>
      </div>
    </div>
  );
};

/* ---------------------------- Entry ---------------------------- */

export const DesignLayoutTools: React.FC<{ mode: DesignLayoutMode }> = ({ mode }) => {
  if (mode === 'grid-calculator') return <GridCalculator />;
  if (mode === 'spacing-calculator') return <SpacingCalculator />;
  if (mode === 'viewport-calculator') return <ViewportCalculator />;
  if (mode === 'dpi-calculator') return <DpiCalculator />;
  if (mode === 'aspect-ratio') return <AspectRatioTool />;
  return <Callout tone="warn">Unknown layout mode {mode}.</Callout>;
};
