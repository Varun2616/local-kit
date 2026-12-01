import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  Callout,
  CodeBlock,
  ColorField,
  NumberField,
  Panel,
  SelectField,
  Slider,
  TextField,
  Toggle,
} from '../../components/ui/Controls';
import {
  borderRadiusCss,
  buttonCss,
  glassCss,
  neoBrutalismCss,
  neumorphismCss,
  shadowCss,
  textShadowCss,
  type ButtonOptions,
  type GlassOptions,
  type NeoBrutalismOptions,
  type NeumorphismOptions,
  type RadiusValue,
} from '../../engines/design';

export type DesignSurfaceMode =
  | 'css-shadow'
  | 'text-shadow-generator'
  | 'border-radius'
  | 'glassmorphism-generator'
  | 'neumorphism-generator'
  | 'neo-brutalism-generator'
  | 'css-button-generator';

const BTN =
  'lk-interactive inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40';
const BTN_ICON =
  'lk-interactive inline-flex h-6 w-6 items-center justify-center rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40';
const STAGE = 'flex items-center justify-center rounded-xl border border-[var(--border-subtle)] p-6';

/** Reads one declaration back out of an engine-generated rule so the preview and the code cannot drift. */
const decl = (css: string, property: string): string => css.match(new RegExp(`(?:^|\\n)${property}:\\s*([^;]+);`))?.[1] ?? '';

interface Layer {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  inset: boolean;
}

const BOX_LAYERS: Layer[] = [
  { x: 0, y: 1, blur: 2, spread: 0, color: 'rgba(17, 19, 24, 0.10)', inset: false },
  { x: 0, y: 12, blur: 32, spread: -10, color: 'rgba(17, 19, 24, 0.22)', inset: false },
];
const TEXT_LAYERS: Layer[] = [
  { x: 0, y: 1, blur: 0, spread: 0, color: 'rgba(17, 19, 24, 0.35)', inset: false },
  { x: 0, y: 6, blur: 14, spread: 0, color: 'rgba(37, 99, 235, 0.35)', inset: false },
];

/* ---------------------------- Shadows ---------------------------- */

const ShadowBuilder: React.FC<{ kind: 'box' | 'text' }> = ({ kind }) => {
  const isBox = kind === 'box';
  const [layers, setLayers] = useState<Layer[]>(isBox ? BOX_LAYERS : TEXT_LAYERS);
  const [sample, setSample] = useState('LocalKit');
  const [fontSize, setFontSize] = useState(64);
  const css = isBox
    ? shadowCss(layers)
    : textShadowCss(layers.map((layer) => ({ x: layer.x, y: layer.y, blur: layer.blur, color: layer.color })));
  const patch = (index: number, next: Partial<Layer>) =>
    setLayers((prev) => prev.map((layer, i) => (i === index ? { ...layer, ...next } : layer)));
  const move = (index: number, direction: -1 | 1) =>
    setLayers((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  const reset = () => setLayers(isBox ? BOX_LAYERS : TEXT_LAYERS);
  const code = isBox
    ? `.card {\n  border-radius: 16px;\n  box-shadow: ${css};\n}`
    : `.headline {\n  text-shadow: ${css};\n}`;

  return (
    <div className="space-y-4">
      <Panel title={isBox ? 'Card preview' : 'Text preview'} description={isBox ? 'Layers stack top to bottom, exactly as the CSS reads.' : 'Text shadows have no spread or inset.'}>
        <div className={`${STAGE} min-h-64`} style={{ background: '#eef0f4' }}>
          {isBox ? (
            <div className="flex h-40 w-full max-w-xs flex-col justify-between rounded-2xl bg-white p-4" style={{ boxShadow: css }}>
              <span className="text-[11px] uppercase tracking-widest text-[#6c7484]">Surface</span>
              <div>
                <p className="text-sm font-semibold text-[#111318]">Layered shadow</p>
                <p className="text-[11px] text-[#6c7484]">{layers.length} layer{layers.length === 1 ? '' : 's'}</p>
              </div>
            </div>
          ) : (
            <span className="text-center font-semibold leading-tight text-[#111318]" style={{ fontSize: `${fontSize}px`, textShadow: css }}>
              {sample || 'LocalKit'}
            </span>
          )}
        </div>
        {!isBox && (
          <div className="mt-3 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <TextField label="Sample text" value={sample} onChange={setSample} placeholder="Type something" />
            <Slider label="Font size" value={fontSize} onChange={setFontSize} min={24} max={110} unit="px" />
          </div>
        )}
      </Panel>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
        <Panel
          title="Layers"
          description="Reorder with the arrows; the CSS order is the paint order."
          actions={
            <div className="flex gap-2">
              <button type="button" onClick={reset} className={BTN}>
                <RotateCcw className="h-3 w-3" /> Reset
              </button>
              <button type="button" disabled={layers.length >= 5} onClick={() => setLayers((prev) => [...prev, { x: 0, y: 4, blur: 8, spread: 0, color: 'rgba(17, 19, 24, 0.16)', inset: false }])} className={BTN}>
                <Plus className="h-3 w-3" /> Add layer
              </button>
            </div>
          }
        >
          <div className="space-y-3">
            {layers.map((layer, i) => (
              <div key={i} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-semibold text-[var(--text-primary)]">Layer {i + 1}</span>
                  <span className="truncate font-mono text-[10px] text-[var(--text-muted)]">
                    {isBox ? shadowCss([layer]) : textShadowCss([{ x: layer.x, y: layer.y, blur: layer.blur, color: layer.color }])}
                  </span>
                  <div className="ml-auto flex gap-1">
                    <button type="button" onClick={() => move(i, -1)} disabled={i === 0} className={BTN_ICON} aria-label="Move layer up"><ArrowUp className="h-3 w-3" /></button>
                    <button type="button" onClick={() => move(i, 1)} disabled={i === layers.length - 1} className={BTN_ICON} aria-label="Move layer down"><ArrowDown className="h-3 w-3" /></button>
                    <button type="button" onClick={() => setLayers((prev) => prev.filter((_, index) => index !== i))} disabled={layers.length === 1} className={BTN_ICON} aria-label="Remove layer"><Trash2 className="h-3 w-3" /></button>
                  </div>
                </div>
                <div className={`mt-2 grid gap-2 ${isBox ? 'grid-cols-2 sm:grid-cols-4' : 'grid-cols-3'}`}>
                  <Slider label="X" value={layer.x} onChange={(x) => patch(i, { x })} min={-60} max={60} unit="px" />
                  <Slider label="Y" value={layer.y} onChange={(y) => patch(i, { y })} min={-60} max={60} unit="px" />
                  <Slider label="Blur" value={layer.blur} onChange={(blur) => patch(i, { blur })} min={0} max={100} unit="px" />
                  {isBox && <Slider label="Spread" value={layer.spread} onChange={(spread) => patch(i, { spread })} min={-40} max={40} unit="px" />}
                </div>
                <div className="mt-2 flex flex-wrap items-end gap-3">
                  <div className="min-w-44 flex-1"><ColorField label="Colour" value={layer.color} onChange={(color) => patch(i, { color })} /></div>
                  {isBox && <div className="pb-1"><Toggle label="Inset" checked={layer.inset} onChange={(inset) => patch(i, { inset })} /></div>}
                </div>
              </div>
            ))}
          </div>
        </Panel>
        <div className="space-y-4">
          <CodeBlock code={code} label="CSS" maxHeight={180} />
          <Callout tone="info">
            {isBox
              ? 'Stack two or three layers: a tight contact shadow plus a wide ambient one reads far better than a single blur.'
              : 'Keep offsets below 2px for a crisp edge, or push them further for a deliberate retro extrusion.'}
          </Callout>
        </div>
      </div>
    </div>
  );
};

/* ---------------------------- Border radius ---------------------------- */

const RadiusBuilder: React.FC = () => {
  const [radius, setRadius] = useState<RadiusValue>({ tl: 32, tr: 8, br: 32, bl: 8 });
  const [linked, setLinked] = useState(false);
  const css = borderRadiusCss(radius);
  const setAll = (value: number) => setRadius({ tl: value, tr: value, br: value, bl: value });
  const corners: { key: keyof RadiusValue; label: string }[] = [
    { key: 'tl', label: 'Top left' },
    { key: 'tr', label: 'Top right' },
    { key: 'br', label: 'Bottom right' },
    { key: 'bl', label: 'Bottom left' },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
      <div className="space-y-4">
        <Panel title="Shape preview">
          <div className={`${STAGE} min-h-64`} style={{ background: '#eef0f4' }}>
            <div className="relative">
              <div className="h-44 w-64" style={{ borderRadius: css, background: 'linear-gradient(135deg, #6366f1, #22d3ee)' }} />
              <span className="absolute left-2 top-2 font-mono text-[10px] text-white/90">{radius.tl}px</span>
              <span className="absolute right-2 top-2 font-mono text-[10px] text-white/90">{radius.tr}px</span>
              <span className="absolute bottom-2 left-2 font-mono text-[10px] text-white/90">{radius.bl}px</span>
              <span className="absolute bottom-2 right-2 font-mono text-[10px] text-white/90">{radius.br}px</span>
            </div>
          </div>
        </Panel>
        <CodeBlock code={`.shape {\n  border-radius: ${css};\n}`} label="CSS" maxHeight={140} />
      </div>

      <Panel title="Corners" description="Radius is clamped by the shorter side of the box, so 999px reads as a pill.">
        <div className="space-y-3">
          <Toggle label="Link all four corners" checked={linked} onChange={(next) => { setLinked(next); if (next) setAll(radius.tl); }} hint="One value drives every corner." />
          {linked ? (
            <Slider label="Radius" value={radius.tl} onChange={setAll} min={0} max={160} unit="px" />
          ) : (
            <div className="grid grid-cols-2 gap-3">
              {corners.map((corner) => (
                <Slider key={corner.key} label={corner.label} value={radius[corner.key]} onChange={(value) => setRadius((prev) => ({ ...prev, [corner.key]: value }))} min={0} max={160} unit="px" />
              ))}
            </div>
          )}
          <NumberField label="All corners" value={radius.tl} onChange={setAll} min={0} max={200} unit="px" />
          <div className="flex flex-wrap gap-1.5">
            {[0, 4, 8, 12, 16, 24, 32, 999].map((value) => (
              <button key={value} type="button" onClick={() => setAll(value)} className={BTN}>{value}px</button>
            ))}
          </div>
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            Shorthand collapses to one value when all corners match, two when the pairs mirror — that is
            why the code block sometimes shows fewer numbers than you picked.
          </p>
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Glassmorphism ---------------------------- */

const GlassBuilder: React.FC = () => {
  const [options, setOptions] = useState<GlassOptions>({
    background: '#111318',
    tint: '#ffffff',
    blur: 18,
    opacity: 0.2,
    border: 'rgba(255, 255, 255, 0.45)',
    radius: 22,
    shadow: true,
  });
  const update = (next: Partial<GlassOptions>) => setOptions((prev) => ({ ...prev, ...next }));
  const css = glassCss(options);
  const glassStyle: React.CSSProperties = {
    background: decl(css, 'background'),
    backdropFilter: decl(css, 'backdrop-filter'),
    WebkitBackdropFilter: decl(css, 'backdrop-filter'),
    border: decl(css, 'border'),
    borderRadius: decl(css, 'border-radius'),
    boxShadow: decl(css, 'box-shadow') || undefined,
    color: decl(css, 'color'),
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
      <div className="space-y-4">
        <div className="relative flex min-h-80 items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)]" style={{ background: 'linear-gradient(135deg, #4338ca 0%, #db2777 52%, #f59e0b 100%)' }}>
          <span className="absolute -left-10 top-6 h-44 w-44 rounded-full" style={{ background: 'rgba(103, 232, 249, 0.55)', filter: 'blur(44px)' }} />
          <span className="absolute -right-8 bottom-0 h-52 w-52 rounded-full" style={{ background: 'rgba(190, 242, 100, 0.45)', filter: 'blur(52px)' }} />
          <span className="absolute left-1/3 top-1/2 h-24 w-24 rounded-full" style={{ background: 'rgba(255, 255, 255, 0.5)', filter: 'blur(30px)' }} />
          <div className="relative w-72 p-5" style={glassStyle}>
            <p className="text-[10px] uppercase tracking-[0.18em] opacity-70">Frosted</p>
            <p className="mt-1 text-lg font-semibold">Glass panel</p>
            <p className="mt-1 text-xs leading-relaxed opacity-80">Backdrop blur, a 1px light border and a tint mixed in Oklab.</p>
            <span className="mt-3 inline-flex rounded-full px-2.5 py-1 text-[10px] font-medium" style={{ background: 'rgba(255, 255, 255, 0.25)' }}>Try your own tint</span>
          </div>
        </div>
        <CodeBlock code={`.glass {\n  ${css.replace(/\n/g, '\n  ')}\n}`} label="CSS" maxHeight={220} />
      </div>

      <Panel title="Glass" description="Text colour comes from the engine’s `color` declaration — keep it darker than the tint.">
        <div className="space-y-3">
          <ColorField label="Tint" value={options.tint} onChange={(tint) => update({ tint })} />
          <ColorField label="Text colour" value={options.background} onChange={(background) => update({ background })} />
          <Slider label="Blur" value={options.blur} onChange={(blur) => update({ blur })} min={0} max={48} unit="px" />
          <Slider label="Tint opacity" value={Math.round(options.opacity * 100)} onChange={(value) => update({ opacity: value / 100 })} min={0} max={90} unit="%" />
          <Slider label="Radius" value={options.radius} onChange={(radius) => update({ radius })} min={0} max={48} unit="px" />
          <TextField label="Border" value={options.border} onChange={(border) => update({ border })} mono />
          <Toggle label="Drop shadow" checked={options.shadow} onChange={(shadow) => update({ shadow })} hint="A soft 32px ambient shadow." />
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Neumorphism ---------------------------- */

const NeumorphismBuilder: React.FC = () => {
  const [options, setOptions] = useState<NeumorphismOptions>({
    surface: '#e6e7ee',
    distance: 9,
    blur: 20,
    intensity: 24,
    radius: 26,
    inset: false,
  });
  const update = (next: Partial<NeumorphismOptions>) => setOptions((prev) => ({ ...prev, ...next }));
  const css = neumorphismCss(options);
  const softStyle: React.CSSProperties = {
    background: decl(css, 'background'),
    borderRadius: decl(css, 'border-radius'),
    boxShadow: decl(css, 'box-shadow'),
  };
  const pressedStyle: React.CSSProperties = {
    ...softStyle,
    borderRadius: '9999px',
    boxShadow: decl(neumorphismCss({ ...options, inset: true }), 'box-shadow'),
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
      <div className="space-y-4">
        <div className="flex min-h-80 flex-col items-center justify-center gap-6 rounded-xl border border-[var(--border-subtle)] p-8" style={{ background: options.surface }}>
          <div className="flex h-32 w-64 flex-col justify-center gap-1 px-5" style={softStyle}>
            <p className="text-sm font-semibold text-[#3c4257]">Soft surface</p>
            <p className="text-[11px] text-[#7b8194]">Extruded from the same colour as the page.</p>
          </div>
          <div className="flex items-center gap-4">
            <div className="flex h-11 w-11 items-center justify-center rounded-full text-[11px] font-medium text-[#5b6178]" style={softStyle}>On</div>
            <div className="h-11 w-24 rounded-full" style={pressedStyle} />
            <div className="flex h-11 w-11 items-center justify-center rounded-full text-[11px] font-medium text-[#5b6178]" style={softStyle}>Off</div>
          </div>
        </div>
        <CodeBlock code={`.soft {\n  ${css.replace(/\n/g, '\n  ')}\n}`} label="CSS" maxHeight={160} />
      </div>

      <Panel title="Soft UI" description="The surface must sit on the same colour for the light and dark edges to read.">
        <div className="space-y-3">
          <ColorField label="Surface" value={options.surface} onChange={(surface) => update({ surface })} />
          <Slider label="Distance" value={options.distance} onChange={(distance) => update({ distance })} min={1} max={24} unit="px" />
          <Slider label="Blur" value={options.blur} onChange={(blur) => update({ blur })} min={0} max={48} unit="px" />
          <Slider label="Intensity" value={options.intensity} onChange={(intensity) => update({ intensity })} min={4} max={80} hint="Maps to the alpha of the dark edge inside the engine." />
          <Slider label="Radius" value={options.radius} onChange={(radius) => update({ radius })} min={0} max={60} unit="px" />
          <Toggle label="Inset (pressed)" checked={options.inset} onChange={(inset) => update({ inset })} />
          <Callout tone="info">Raised and inset controls use the same pair of shadows, mirrored.</Callout>
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Neo-brutalism ---------------------------- */

const BrutalismBuilder: React.FC = () => {
  const [options, setOptions] = useState<NeoBrutalismOptions>({
    background: '#fde047',
    foreground: '#111318',
    accent: '#2563eb',
    borderWidth: 3,
    offset: 8,
    radius: 6,
  });
  const update = (next: Partial<NeoBrutalismOptions>) => setOptions((prev) => ({ ...prev, ...next }));
  const css = neoBrutalismCss(options);
  const cardStyle: React.CSSProperties = {
    background: options.background,
    color: options.foreground,
    border: `${options.borderWidth}px solid ${options.foreground}`,
    borderRadius: `${options.radius}px`,
    boxShadow: `${options.offset}px ${options.offset}px 0 0 ${options.accent}`,
    fontWeight: 700,
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
      <div className="space-y-4">
        <div
          className={`${STAGE} min-h-80`}
          style={{ background: '#f4f4ef', backgroundImage: 'radial-gradient(rgba(17, 19, 24, 0.14) 1px, transparent 1px)', backgroundSize: '14px 14px' }}
        >
          <div className="w-72 p-5" style={cardStyle}>
            <p className="text-[10px] uppercase tracking-[0.2em]">New drop</p>
            <p className="mt-1 text-2xl leading-none">LOUD AND CLEAR</p>
            <p className="mt-2 text-[11px] font-medium leading-relaxed">Heavy borders, flat colour, one hard offset shadow. No gradients, no apologies.</p>
            <span className="mt-4 inline-flex border-2 px-3 py-1 text-[11px] font-bold uppercase" style={{ borderColor: options.foreground, background: options.accent, color: '#ffffff' }}>
              Grab it
            </span>
          </div>
        </div>
        <CodeBlock code={`.brutal {\n  ${css.replace(/\n/g, '\n  ')}\n}`} label="CSS" maxHeight={200} />
      </div>

      <Panel title="Brutalist block" description="Offset shadow in the background colour, border in the text colour.">
        <div className="space-y-3">
          <ColorField label="Fill" value={options.background} onChange={(background) => update({ background })} />
          <ColorField label="Ink" value={options.foreground} onChange={(foreground) => update({ foreground })} />
          <ColorField label="Offset shadow" value={options.accent} onChange={(accent) => update({ accent })} />
          <Slider label="Border" value={options.borderWidth} onChange={(borderWidth) => update({ borderWidth })} min={0} max={8} unit="px" />
          <Slider label="Shadow offset" value={options.offset} onChange={(offset) => update({ offset })} min={0} max={20} unit="px" />
          <Slider label="Corner radius" value={options.radius} onChange={(radius) => update({ radius })} min={0} max={24} unit="px" />
          <Callout tone="warn">Keep saturation high and type heavy — the style collapses if the colours turn polite.</Callout>
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Buttons ---------------------------- */

const SHADOWS = {
  flat: 'none',
  soft: '0 1px 2px rgba(11, 16, 32, 0.14)',
  lifted: '0 12px 28px -10px rgba(11, 16, 32, 0.45)',
  brutal: '4px 4px 0 0 #111318',
} as const;

const ButtonBuilder: React.FC = () => {
  const [options, setOptions] = useState<ButtonOptions>({
    background: '#2563eb',
    color: '#ffffff',
    radius: 10,
    paddingX: 20,
    paddingY: 10,
    fontSize: 14,
    weight: 600,
    borderWidth: 0,
    borderColor: '#1d4ed8',
    shadow: SHADOWS.soft,
  });
  const [shadowKey, setShadowKey] = useState<keyof typeof SHADOWS>('soft');
  const update = (next: Partial<ButtonOptions>) => setOptions((prev) => ({ ...prev, ...next }));
  const css = buttonCss(options);
  const buttonStyle: React.CSSProperties = {
    fontSize: `${options.fontSize}px`,
    fontWeight: options.weight,
    padding: `${options.paddingY}px ${options.paddingX}px`,
    color: options.color,
    background: options.background,
    border: `${options.borderWidth}px solid ${options.borderColor}`,
    borderRadius: `${options.radius}px`,
    boxShadow: options.shadow,
    lineHeight: 1.2,
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
      <div className="space-y-4">
        <div className={`${STAGE} min-h-64 flex-col gap-8`} style={{ background: '#f4f4ef', backgroundImage: 'linear-gradient(rgba(17,19,24,0.05) 1px, transparent 1px), linear-gradient(90deg, rgba(17,19,24,0.05) 1px, transparent 1px)', backgroundSize: '24px 24px' }}>
          <span className="select-none" style={buttonStyle}>Get started</span>
          <div className="flex items-center gap-4">
            <span className="select-none opacity-60" style={buttonStyle}>Disabled</span>
            <span className="select-none" style={{ ...buttonStyle, transform: 'translateY(-1px)', boxShadow: options.shadow === 'none' ? undefined : options.shadow }}>Hover</span>
          </div>
        </div>
        <CodeBlock code={`.button {\n  ${css.replace(/\n/g, '\n  ')}\n}`} label="CSS" maxHeight={300} />
      </div>

      <Panel title="Button" description="The snippet uses native CSS nesting for the hover and active states.">
        <div className="space-y-3">
          <ColorField label="Background" value={options.background} onChange={(background) => update({ background })} />
          <ColorField label="Label" value={options.color} onChange={(color) => update({ color })} />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Padding X" value={options.paddingX} onChange={(paddingX) => update({ paddingX })} min={0} max={60} unit="px" />
            <NumberField label="Padding Y" value={options.paddingY} onChange={(paddingY) => update({ paddingY })} min={0} max={40} unit="px" />
          </div>
          <Slider label="Font size" value={options.fontSize} onChange={(fontSize) => update({ fontSize })} min={10} max={28} unit="px" />
          <Slider label="Weight" value={options.weight} onChange={(weight) => update({ weight })} min={300} max={800} step={100} />
          <Slider label="Radius" value={options.radius} onChange={(radius) => update({ radius })} min={0} max={32} unit="px" />
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Border" value={options.borderWidth} onChange={(borderWidth) => update({ borderWidth })} min={0} max={6} unit="px" />
            <ColorField label="Border colour" value={options.borderColor} onChange={(borderColor) => update({ borderColor })} />
          </div>
          <SelectField
            label="Shadow"
            value={shadowKey}
            onChange={(next) => { setShadowKey(next); update({ shadow: SHADOWS[next] }); }}
            options={[
              { id: 'flat', label: 'Flat' },
              { id: 'soft', label: 'Soft' },
              { id: 'lifted', label: 'Lifted' },
              { id: 'brutal', label: 'Hard offset' },
            ]}
          />
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Entry ---------------------------- */

export const DesignSurfaceTools: React.FC<{ mode: DesignSurfaceMode }> = ({ mode }) => {
  if (mode === 'text-shadow-generator') return <ShadowBuilder kind="text" />;
  if (mode === 'border-radius') return <RadiusBuilder />;
  if (mode === 'glassmorphism-generator') return <GlassBuilder />;
  if (mode === 'neumorphism-generator') return <NeumorphismBuilder />;
  if (mode === 'neo-brutalism-generator') return <BrutalismBuilder />;
  if (mode === 'css-button-generator') return <ButtonBuilder />;
  if (mode === 'css-shadow') return <ShadowBuilder kind="box" />;
  return <Callout tone="warn">Unknown surface mode {mode}.</Callout>;
};
