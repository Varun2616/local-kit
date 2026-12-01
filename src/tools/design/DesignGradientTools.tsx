import React, { useMemo, useState } from 'react';
import { Download, Shuffle } from 'lucide-react';
import {
  Callout,
  CodeBlock,
  ColorField,
  NumberField,
  Panel,
  Segmented,
  SelectField,
  Slider,
  Toggle,
} from '../../components/ui/Controls';
import {
  PATTERNS,
  blobPath,
  blobSvg,
  gradientCss,
  meshGradientCss,
  meshGradientSvg,
  mulberry32,
  noiseCss,
  noiseSvg,
  patternCss,
  patternSvg,
  type GradientStop,
  type GradientType,
  type MeshBlob,
  type PatternId,
} from '../../engines/design';
import { hslToRgb, mixOklab, rgbToHex } from '../../engines/color';
import { rasterizeSvg, svgToDataUri } from '../../engines/svg';
import { canvasToBlob, createCanvas } from '../../engines/image';
import { downloadBlobImmediate } from '../../utils/download';

export type DesignGradientMode =
  | 'gradient-generator'
  | 'mesh-gradient-generator'
  | 'background-generator'
  | 'pattern-generator'
  | 'css-pattern-generator'
  | 'noise-texture-generator'
  | 'css-noise-generator'
  | 'css-blob-generator';

const BTN =
  'lk-interactive inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40';
const PRIMARY =
  'lk-interactive inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-40';
const PREVIEW = 'overflow-hidden rounded-xl border border-[var(--border-subtle)]';

const cssUrl = (css: string): string => css.match(/url\("([^"]+)"\)/)?.[1] ?? '';

function usePngExport() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const savePng = async (svg: string, width: number, height: number, name: string) => {
    setBusy(true);
    setError('');
    try {
      const canvas = await rasterizeSvg(svg, width, height);
      downloadBlobImmediate(await canvasToBlob(canvas, 'png'), name, 'image/png');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not render that PNG.');
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, savePng };
}

const ExportRow: React.FC<{ busy: boolean; error: string; onPng: () => void; onSvg?: () => void }> = ({ busy, error, onPng, onSvg }) => (
  <div className="flex flex-wrap items-center gap-2">
    <button type="button" onClick={onPng} disabled={busy} className={PRIMARY}>
      <Download className="h-3.5 w-3.5" /> {busy ? 'Rendering…' : 'Download PNG'}
    </button>
    {onSvg && (
      <button type="button" onClick={onSvg} className={BTN}>
        <Download className="h-3 w-3" /> SVG
      </button>
    )}
    {error && <span className="text-[11px] text-[var(--danger)]">{error}</span>}
  </div>
);

/* ---------------------------- Gradient ---------------------------- */

const randomStops = (seed: number): GradientStop[] => {
  const rng = mulberry32(seed);
  const count = 3 + Math.floor(rng() * 3);
  const hue = rng() * 360;
  return Array.from({ length: count }, (_, i) => ({
    color: rgbToHex(hslToRgb({ h: hue + i * (26 + rng() * 44), s: 0.62 + rng() * 0.28, l: 0.38 + rng() * 0.32 })),
    position: Math.round((i / (count - 1)) * 100),
  }));
};

const GradientBuilder: React.FC = () => {
  const [type, setType] = useState<GradientType>('linear');
  const [angle, setAngle] = useState(135);
  const [repeat, setRepeat] = useState(false);
  const [stops, setStops] = useState<GradientStop[]>([
    { color: '#6366f1', position: 0 },
    { color: '#22d3ee', position: 100 },
  ]);
  const [seed, setSeed] = useState(1);
  const css = gradientCss({ type, angle, stops, repeat });
  const update = (index: number, patch: Partial<GradientStop>) =>
    setStops((prev) => prev.map((stop, i) => (i === index ? { ...stop, ...patch } : stop)));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
      <div className="space-y-4">
        <div className={`${PREVIEW} h-64`} style={{ background: css }} />
        <Panel title="Stops" description="Two to six stops. Positions are sorted when the CSS is written.">
          <div className="space-y-3">
            {stops.map((stop, i) => (
              <div key={i} className="grid items-end gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
                <ColorField label={`Stop ${i + 1}`} value={stop.color} onChange={(color) => update(i, { color })} />
                <Slider label="Position" value={stop.position} onChange={(position) => update(i, { position })} min={0} max={100} unit="%" />
                <button
                  type="button"
                  onClick={() => setStops((prev) => (prev.length <= 2 ? prev : prev.filter((_, index) => index !== i)))}
                  disabled={stops.length <= 2}
                  className={`${BTN} mb-1`}
                  aria-label={`Remove stop ${i + 1}`}
                >
                  Remove
                </button>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={stops.length >= 6}
                onClick={() =>
                  setStops((prev) => [
                    ...prev,
                    { color: mixOklab(prev[0].color, prev[prev.length - 1].color, 0.5), position: 50 },
                  ])
                }
                className={BTN}
              >
                Add stop
              </button>
              <button
                type="button"
                onClick={() => {
                  setStops(randomStops(seed));
                  setSeed(seed + 1);
                  setAngle(Math.round(mulberry32(seed + 7)() * 360));
                }}
                className={BTN}
              >
                <Shuffle className="h-3 w-3" /> Randomise
              </button>
            </div>
          </div>
        </Panel>
      </div>

      <div className="space-y-4">
        <Panel title="Shape">
          <div className="space-y-3">
            <Segmented
              value={type}
              onChange={setType}
              options={[
                { id: 'linear', label: 'Linear' },
                { id: 'radial', label: 'Radial' },
                { id: 'conic', label: 'Conic' },
              ]}
            />
            {type !== 'conic' && <Slider label="Angle" value={angle} onChange={setAngle} min={0} max={360} unit="deg" />}
            <Toggle label="Repeat" checked={repeat} onChange={setRepeat} hint="Tiles the ramp instead of filling the box." />
            <p className="text-[11px] text-[var(--text-muted)]">
              {type === 'radial' ? 'The angle value positions the radial centre horizontally.' : type === 'conic' ? 'The angle rotates where the conic sweep starts.' : 'Angle is measured clockwise from “to top”.'}
            </p>
          </div>
        </Panel>
        <CodeBlock code={`.gradient {\n  background: ${css};\n}`} label="CSS" maxHeight={200} />
      </div>
    </div>
  );
};

/* ---------------------------- Mesh gradient ---------------------------- */

const randomBlobs = (seed: number): MeshBlob[] => {
  const rng = mulberry32(seed);
  const hue = rng() * 360;
  return Array.from({ length: 4 }, (_, i) => ({
    x: Math.round(10 + rng() * 80),
    y: Math.round(10 + rng() * 80),
    size: Math.round(34 + rng() * 44),
    color: rgbToHex(hslToRgb({ h: hue + i * 52, s: 0.68, l: 0.55 })),
  }));
};

const MeshBuilder: React.FC = () => {
  const [blobs, setBlobs] = useState<MeshBlob[]>([
    { x: 18, y: 22, size: 46, color: '#6366f1' },
    { x: 76, y: 30, size: 52, color: '#ec4899' },
    { x: 34, y: 78, size: 58, color: '#22d3ee' },
    { x: 82, y: 74, size: 42, color: '#a3e635' },
  ]);
  const [background, setBackground] = useState('#0b1020');
  const [seed, setSeed] = useState(1);
  const css = meshGradientCss(blobs, background);
  const svg = meshGradientSvg(blobs, background, 1200, 800);
  const { busy, error, savePng } = usePngExport();
  const update = (index: number, patch: Partial<MeshBlob>) =>
    setBlobs((prev) => prev.map((blob, i) => (i === index ? { ...blob, ...patch } : blob)));

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,400px)]">
      <div className="space-y-4">
        <div className={`${PREVIEW} h-72`} style={{ background: css }} />
        <div className="grid gap-2 sm:grid-cols-2">
          <CodeBlock code={`.mesh {\n  background: ${css};\n}`} label="CSS" maxHeight={180} />
          <CodeBlock code={svg} label="SVG" maxHeight={180} />
        </div>
        <ExportRow busy={busy} error={error} onPng={() => void savePng(svg, 1200, 800, 'localkit-mesh.png')} />
      </div>

      <div className="space-y-4">
        <Panel
          title="Blobs"
          description="Radial gradients blurred into one another. Three to six blobs."
          actions={
            <button type="button" onClick={() => { setBlobs(randomBlobs(seed)); setSeed(seed + 1); }} className={BTN}>
              <Shuffle className="h-3 w-3" /> Randomise
            </button>
          }
        >
          <div className="space-y-3">
            {blobs.map((blob, i) => (
              <div key={i} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2.5">
                <div className="flex items-center gap-2">
                  <span className="h-4 w-4 rounded-full border border-[var(--border-subtle)]" style={{ background: blob.color }} />
                  <span className="text-[11px] font-medium text-[var(--text-primary)]">Blob {i + 1}</span>
                  <button
                    type="button"
                    onClick={() => setBlobs((prev) => (prev.length <= 3 ? prev : prev.filter((_, index) => index !== i)))}
                    disabled={blobs.length <= 3}
                    className="lk-interactive ml-auto rounded px-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--danger)] disabled:opacity-40"
                  >
                    Remove
                  </button>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <input
                    type="color"
                    value={blob.color}
                    onChange={(e) => update(i, { color: e.target.value })}
                    aria-label={`Blob ${i + 1} colour`}
                    className="h-6 w-8 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent p-0"
                  />
                  <div className="grid flex-1 grid-cols-3 gap-2">
                    <Slider label="X" value={blob.x} onChange={(x) => update(i, { x })} min={0} max={100} unit="%" />
                    <Slider label="Y" value={blob.y} onChange={(y) => update(i, { y })} min={0} max={100} unit="%" />
                    <Slider label="Size" value={blob.size} onChange={(size) => update(i, { size })} min={10} max={90} unit="%" />
                  </div>
                </div>
              </div>
            ))}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={blobs.length >= 6}
                onClick={() => setBlobs((prev) => [...prev, { x: 50, y: 50, size: 40, color: '#f97316' }])}
                className={BTN}
              >
                Add blob
              </button>
              <div className="min-w-40 flex-1"><ColorField label="Background" value={background} onChange={setBackground} /></div>
            </div>
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Background ---------------------------- */

type BackgroundKind = 'solid' | 'linear' | 'radial' | 'mesh';

const GRAIN_RECT =
  '<filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="3" stitchTiles="stitch"/><feColorMatrix type="saturate" values="0"/></filter>' +
  '<rect width="100%" height="100%" filter="url(#grain)" opacity="0.2"/>';

function backgroundSvg(kind: BackgroundKind, colors: string[], angle: number, blobs: MeshBlob[], grain: boolean, width = 1200, height = 800): string {
  const grainRect = grain ? GRAIN_RECT : '';
  if (kind === 'mesh') return meshGradientSvg(blobs, colors[0], width, height).replace('</svg>', `${grainRect}</svg>`);
  const stops = colors.map((color, i) => `<stop offset="${Math.round((i / (colors.length - 1)) * 100)}%" stop-color="${color}"/>`).join('');
  let body = `<rect width="${width}" height="${height}" fill="${colors[0]}"/>`;
  if (kind === 'linear') {
    body = `<defs><linearGradient id="bg" gradientTransform="rotate(${angle} 0.5 0.5)" x1="0" y1="1" x2="0" y2="0">${stops}</linearGradient></defs><rect width="${width}" height="${height}" fill="url(#bg)"/>`;
  } else if (kind === 'radial') {
    body = `<defs><radialGradient id="bg" cx="0.5" cy="0.5" r="0.8">${stops}</radialGradient></defs><rect width="${width}" height="${height}" fill="url(#bg)"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">${body}${grainRect}</svg>`;
}

const BackgroundBuilder: React.FC = () => {
  const [kind, setKind] = useState<BackgroundKind>('linear');
  const [colors, setColors] = useState<string[]>(['#0f172a', '#4338ca', '#22d3ee']);
  const [angle, setAngle] = useState(160);
  const [grain, setGrain] = useState(true);
  const [seed, setSeed] = useState(1);
  const { busy, error, savePng } = usePngExport();

  const blobs = useMemo<MeshBlob[]>(
    () => [
      { x: 22, y: 26, size: 52, color: colors[1] },
      { x: 74, y: 34, size: 48, color: colors[2] },
      { x: 38, y: 82, size: 56, color: colors[0] },
      { x: 86, y: 78, size: 44, color: colors[1] },
    ],
    [colors]
  );
  const gradient = kind === 'solid' || kind === 'mesh'
    ? ''
    : gradientCss({ type: kind === 'radial' ? 'radial' : 'linear', angle, stops: colors.map((color, i) => ({ color, position: (i / (colors.length - 1)) * 100 })), repeat: false });
  const fill = kind === 'mesh' ? meshGradientCss(blobs, colors[0]) : gradient;
  const grainLayer = `url("${svgToDataUri(noiseSvg(0.9, 3, 0.35, 7))}")`;
  const css = [
    kind === 'solid' ? `background-color: ${colors[0]};` : '',
    kind === 'mesh'
      ? `background: ${grain ? `${grainLayer}, ` : ''}${fill};`
      : fill
        ? `background-image: ${grain ? `${grainLayer}, ` : ''}${fill};`
        : grain
          ? `background-image: ${grainLayer};`
          : '',
    grain ? `background-size: 300px 300px${fill ? ', auto' : ''};` : '',
  ]
    .filter(Boolean)
    .join('\n');
  const preview = kind === 'solid' ? colors[0] : fill;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
      <div className="space-y-4">
        <div className={`${PREVIEW} relative h-72`} style={{ background: preview }}>
          {grain && (
            <div
              className="pointer-events-none absolute inset-0 opacity-25 mix-blend-overlay"
              style={{ backgroundImage: `url("${svgToDataUri(noiseSvg(0.9, 3, 1, 7))}")`, backgroundSize: '300px 300px' }}
            />
          )}
        </div>
        <CodeBlock code={`.bg {\n  ${css.replace(/\n/g, '\n  ')}\n}`} label="CSS" maxHeight={220} />
        <CodeBlock code={backgroundSvg(kind, colors, angle, blobs, grain)} label="SVG" maxHeight={110} />
        <ExportRow
          busy={busy}
          error={error}
          onPng={() => void savePng(backgroundSvg(kind, colors, angle, blobs, grain), 1200, 800, 'localkit-background.png')}
          onSvg={() => downloadBlobImmediate(backgroundSvg(kind, colors, angle, blobs, grain), 'localkit-background.svg', 'image/svg+xml')}
        />
      </div>
      <div className="space-y-4">
        <Panel title="Background">
          <div className="space-y-3">
            <Segmented
              value={kind}
              onChange={setKind}
              options={[
                { id: 'solid', label: 'Solid' },
                { id: 'linear', label: 'Linear' },
                { id: 'radial', label: 'Radial' },
                { id: 'mesh', label: 'Mesh' },
              ]}
            />
            {(kind === 'linear' || kind === 'radial') && <Slider label="Angle" value={angle} onChange={setAngle} min={0} max={360} unit="deg" />}
            <Toggle label="Film grain" checked={grain} onChange={setGrain} hint="A tiled turbulence layer above the fill." />
            <button
              type="button"
              onClick={() => {
                const rng = mulberry32(seed);
                const hue = rng() * 360;
                setColors([0, 1, 2].map((i) => rgbToHex(hslToRgb({ h: hue + i * (40 + rng() * 40), s: 0.64, l: 0.28 + i * 0.16 }))));
                setSeed(seed + 1);
              }}
              className={BTN}
            >
              <Shuffle className="h-3 w-3" /> Randomise colours
            </button>
          </div>
        </Panel>
        <Panel title="Palette">
          <div className="space-y-3">
            {colors.map((color, i) => (
              <ColorField key={i} label={`Colour ${i + 1}`} value={color} onChange={(next) => setColors((prev) => prev.map((c, index) => (index === i ? next : c)))} />
            ))}
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Patterns ---------------------------- */

const PatternBuilder: React.FC = () => {
  const [pattern, setPattern] = useState<PatternId>('grid');
  const [size, setSize] = useState(28);
  const [stroke, setStroke] = useState(2);
  const [color, setColor] = useState('#94a3b8');
  const [background, setBackground] = useState('#0b1020');
  const [seed, setSeed] = useState(1);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const css = patternCss(pattern, { size, color, background });
  const tile = patternSvg(pattern, { size, color, background, stroke });

  const exportPng = async () => {
    setBusy(true);
    setError('');
    try {
      const rendered = await rasterizeSvg(tile, size, size);
      const { canvas, ctx } = createCanvas(1200, 800, true);
      for (let y = 0; y < 800; y += size) for (let x = 0; x < 1200; x += size) ctx.drawImage(rendered, x, y);
      downloadBlobImmediate(await canvasToBlob(canvas, 'png'), 'localkit-pattern.png', 'image/png');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not tile that pattern.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
      <div className="space-y-4">
        <div
          className={`${PREVIEW} h-72`}
          style={{ backgroundColor: background, backgroundImage: `url("${cssUrl(css)}")`, backgroundSize: `${size}px ${size}px` }}
        />
        <CodeBlock code={`.pattern {\n  ${css.replace(/\n/g, '\n  ')}\n}`} label="CSS" maxHeight={220} />
        <CodeBlock code={tile} label="SVG tile" maxHeight={110} />
        <ExportRow busy={busy} error={error} onPng={() => void exportPng()} onSvg={() => downloadBlobImmediate(tile, 'localkit-pattern.svg', 'image/svg+xml')} />
      </div>
      <div className="space-y-4">
        <Panel title="Pattern">
          <div className="space-y-3">
            <SelectField label="Tile" value={pattern} onChange={setPattern} options={PATTERNS.map((p) => ({ id: p.id, label: p.label }))} />
            <Slider label="Tile size" value={size} onChange={setSize} min={8} max={120} unit="px" />
            <Slider label="Stroke" value={stroke} onChange={setStroke} min={1} max={8} unit="px" hint="Used by the SVG tile; the CSS shorthand derives its own stroke." />
            <div className="grid grid-cols-2 gap-3">
              <ColorField label="Ink" value={color} onChange={setColor} />
              <ColorField label="Background" value={background} onChange={setBackground} />
            </div>
            <button
              type="button"
              onClick={() => {
                const rng = mulberry32(seed);
                setPattern(PATTERNS[Math.floor(rng() * PATTERNS.length)].id);
                setSize(12 + Math.round(rng() * 60));
                setColor(rgbToHex(hslToRgb({ h: rng() * 360, s: 0.6, l: 0.6 })));
                setSeed(seed + 1);
              }}
              className={BTN}
            >
              <Shuffle className="h-3 w-3" /> Randomise
            </button>
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Noise ---------------------------- */

const NoiseBuilder: React.FC = () => {
  const [frequency, setFrequency] = useState(0.8);
  const [octaves, setOctaves] = useState(3);
  const [opacity, setOpacity] = useState(0.35);
  const [seed, setSeed] = useState(7);
  const { busy, error, savePng } = usePngExport();
  const css = noiseCss(frequency, octaves, opacity);
  const svg = noiseSvg(frequency, octaves, opacity, seed);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
      <div className="space-y-4">
        <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-[var(--border-subtle)]">
          {['#0b1020', '#f5f5f4'].map((paper) => (
            <div
              key={paper}
              className="relative flex h-64 items-end p-3"
              style={{ background: paper, color: paper === '#0b1020' ? '#ffffff' : '#111318' }}
            >
              <div className="absolute inset-0" style={{ backgroundImage: `url("${cssUrl(css)}")`, backgroundSize: '300px 300px' }} />
              <span className="relative font-mono text-[11px]">{paper}</span>
            </div>
          ))}
        </div>
        <CodeBlock code={`.grain {\n  ${css.replace(/\n/g, '\n  ')}\n}`} label="CSS" maxHeight={180} />
        <CodeBlock code={svg} label="SVG" maxHeight={110} />
        <ExportRow
          busy={busy}
          error={error}
          onPng={() => void savePng(svg, 900, 900, 'localkit-noise.png')}
          onSvg={() => downloadBlobImmediate(svg, 'localkit-noise.svg', 'image/svg+xml')}
        />
      </div>
      <div className="space-y-4">
        <Panel title="Turbulence" description="feTurbulence rendered as a greyscale tile.">
          <div className="space-y-3">
            <Slider label="Frequency" value={frequency} onChange={setFrequency} min={0.05} max={2} step={0.05} />
            <Slider label="Octaves" value={octaves} onChange={setOctaves} min={1} max={6} />
            <Slider label="Opacity" value={opacity} onChange={setOpacity} min={0} max={1} step={0.05} />
            <div className="flex items-end gap-2">
              <div className="flex-1">
                <NumberField label="Seed" value={seed} onChange={setSeed} min={1} max={9999} step={1} hint="Seeds the SVG and PNG export; the CSS snippet uses the engine's default seed." />
              </div>
              <button type="button" onClick={() => setSeed(Math.floor(mulberry32(seed)() * 9000) + 1)} className={`${BTN} mb-5`}>
                <Shuffle className="h-3 w-3" /> Randomise
              </button>
            </div>
            <Callout tone="info">
              Keep the tile at 300px and repeat it — that is what the snippet does, so the grain never
              blurs when the background scales.
            </Callout>
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Blobs ---------------------------- */

const BlobBuilder: React.FC = () => {
  const [seed, setSeed] = useState(9);
  const [points, setPoints] = useState(6);
  const [variance, setVariance] = useState(0.24);
  const [fill, setFill] = useState('#8b5cf6');
  const { busy, error, savePng } = usePngExport();
  const svg = blobSvg(seed, points, variance, fill, 400);
  const path = blobPath(seed, points, variance, 400);
  const clip = `.blob {\n  width: 400px;\n  aspect-ratio: 1;\n  background: ${fill};\n  clip-path: path("${path}");\n}`;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,360px)]">
      <div className="space-y-4">
        <div className="flex items-center justify-center rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-8">
          <img src={svgToDataUri(svg)} alt="Generated blob" className="h-56 w-56" />
        </div>
        <div className="grid gap-2 sm:grid-cols-2">
          <CodeBlock code={svg} label="SVG" maxHeight={200} />
          <CodeBlock code={clip} label="Clip path" maxHeight={200} />
        </div>
        <ExportRow
          busy={busy}
          error={error}
          onPng={() => void savePng(svg, 800, 800, 'localkit-blob.png')}
          onSvg={() => downloadBlobImmediate(svg, 'localkit-blob.svg', 'image/svg+xml')}
        />
      </div>
      <div className="space-y-4">
        <Panel title="Shape">
          <div className="space-y-3">
            <Slider label="Points" value={points} onChange={setPoints} min={4} max={10} />
            <Slider label="Variance" value={variance} onChange={setVariance} min={0.02} max={0.45} step={0.01} />
            <ColorField label="Fill" value={fill} onChange={setFill} />
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setSeed(seed + 1)} className={BTN}>
                <Shuffle className="h-3 w-3" /> Randomise
              </button>
              <button type="button" onClick={() => { setSeed(9); setPoints(6); setVariance(0.24); }} className={BTN}>
                Reset
              </button>
            </div>
            <Callout tone="info">
              <span className="font-mono">path()</span> uses absolute units — this blob is drawn in a
              400×400 box, so keep the element at 400px or scale the coordinates.
            </Callout>
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Entry ---------------------------- */

export const DesignGradientTools: React.FC<{ mode: DesignGradientMode }> = ({ mode }) => {
  if (mode === 'mesh-gradient-generator') return <MeshBuilder />;
  if (mode === 'background-generator') return <BackgroundBuilder />;
  if (mode === 'pattern-generator' || mode === 'css-pattern-generator') return <PatternBuilder />;
  if (mode === 'noise-texture-generator' || mode === 'css-noise-generator') return <NoiseBuilder />;
  if (mode === 'css-blob-generator') return <BlobBuilder />;
  if (mode === 'gradient-generator') return <GradientBuilder />;
  return <Callout tone="warn">Unknown gradient mode {mode}.</Callout>;
};
