import React, { useEffect, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import {
  Callout,
  CodeBlock,
  ColorField,
  ErrorCallout,
  NumberField,
  Panel,
  PrimaryButton,
  Segmented,
  Slider,
  StatGrid,
  TextField,
  Toggle,
  useDebounced,
  useObjectUrl,
} from '../../components/ui/Controls';
import { inspectSvg, optimizeSvg, rasterizeSvg, svgToCssBackground, svgToDataUri, type OptimizeOptions } from '../../engines/svg';
import { blobToDataUrl, canvasToBlob, canvasToBytes, composeGrid, createCanvas, decodeImage, encodeIco } from '../../engines/image';
import { bundleAndDownloadZip, downloadBlobImmediate } from '../../utils/download';

export type DesignSvgMode =
  | 'svg-inspector'
  | 'svg-optimizer'
  | 'svg-tools'
  | 'svg-to-png'
  | 'sprite-sheet-generator'
  | 'code-to-image'
  | 'placeholder-image'
  | 'favicon-generator'
  | 'text-favicon';

const BTN =
  'lk-interactive inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40';
const STAGE = 'flex items-center justify-center rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)]';
const SPLIT = 'grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]';
const CHECKER: React.CSSProperties = {
  backgroundImage:
    'linear-gradient(45deg, rgba(120,120,120,0.12) 25%, transparent 25%, transparent 75%, rgba(120,120,120,0.12) 75%), linear-gradient(45deg, rgba(120,120,120,0.12) 25%, transparent 25%, transparent 75%, rgba(120,120,120,0.12) 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0, 8px 8px',
};

const SAMPLE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64">
  <defs>
    <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#6366f1"/>
      <stop offset="1" stop-color="#22d3ee"/>
    </linearGradient>
  </defs>
  <circle cx="32" cy="32" r="30" fill="url(#g)"/>
  <path d="M20 34l8 8 16-18" fill="none" stroke="#ffffff" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const escapeXml = (value: string): string => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/* ---------------------------- Source ---------------------------- */

const SvgSourceInput: React.FC<{ value: string; onChange: (value: string) => void }> = ({ value, onChange }) => {
  const [files, setFiles] = useState<File[]>([]);
  const handleFiles = async (next: File[]) => {
    setFiles(next);
    if (!next[0]) return;
    try {
      onChange(await next[0].text());
    } catch {
      onChange('');
    }
  };
  return (
    <div className="space-y-3">
      <FileDropzone files={files} onFilesChange={(next) => void handleFiles(next)} accept=".svg,image/svg+xml" label="Drop an SVG file" hint="Or paste the markup below — nothing is uploaded." />
      <TextField label="SVG markup" value={value} onChange={onChange} multiline rows={6} mono />
    </div>
  );
};

/* ---------------------------- Inspector ---------------------------- */

const ColorChips: React.FC<{ label: string; values: string[] }> = ({ label, values }) => (
  <div>
    <p className="text-[11px] text-[var(--text-muted)]">{label} ({values.length})</p>
    <div className="mt-1 flex flex-wrap gap-1.5">
      {values.length === 0 && <span className="text-[11px] text-[var(--text-muted)]">None</span>}
      {values.slice(0, 12).map((value) => (
        <span key={value} className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
          <span className="h-2.5 w-2.5 rounded-sm border border-[var(--border-subtle)]" style={{ background: /^(#|rgb|hsl|oklch)/.test(value) ? value : 'transparent' }} />
          {value}
        </span>
      ))}
    </div>
  </div>
);

const Inspector: React.FC = () => {
  const [source, setSource] = useState(SAMPLE_SVG);
  const inspection = useMemo(() => inspectSvg(source), [source]);
  const rows = useMemo(() => Object.entries(inspection.elementCounts).sort((a, b) => b[1] - a[1]), [inspection]);
  const max = rows.length > 0 ? rows[0][1] : 1;
  const stats = inspection.stats;

  return (
    <div className={SPLIT}>
      <div className="space-y-4">
        <Panel title="Preview" description="Rendered through an <img> data URI, so scripts inside the file can never run.">
          <div className={`${STAGE} min-h-56 p-6`}>
            <img src={svgToDataUri(source)} alt="SVG preview" className="max-h-48 max-w-full" />
          </div>
        </Panel>
        <Panel title="Element counts" description={rows.length > 0 ? `${rows.length} distinct tags` : 'No elements parsed yet.'}>
          <div className="space-y-1">
            {rows.map(([tag, count]) => (
              <div key={tag} className="flex items-center gap-3 border-b border-[var(--border-subtle)] py-1 last:border-0">
                <span className="w-24 shrink-0 truncate font-mono text-[11px] text-[var(--text-secondary)]">{tag}</span>
                <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--bg-muted)]">
                  <div className="h-full rounded-full bg-[var(--accent)]" style={{ width: `${(count / max) * 100}%` }} />
                </div>
                <span className="w-8 shrink-0 text-right font-mono text-[11px] tabular-nums text-[var(--text-primary)]">{count}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>
      <div className="space-y-4">
        <SvgSourceInput value={source} onChange={setSource} />
        {!inspection.isValid && <ErrorCallout message={inspection.error ?? 'This is not a valid SVG.'} />}
        <Panel title="Stats">
          <StatGrid
            columns={2}
            items={[
              { label: 'Bytes', value: `${stats.bytes}` },
              { label: 'Elements', value: `${stats.elements}` },
              { label: 'Paths', value: `${stats.paths}` },
              { label: 'Groups', value: `${stats.groups}` },
              { label: 'Gradients', value: `${stats.gradients}` },
              { label: 'Text nodes', value: `${stats.textNodes}` },
              { label: 'Aspect ratio', value: inspection.aspectRatio ?? 'none' },
              { label: 'viewBox', value: stats.viewBox ?? 'missing' },
            ]}
          />
          <div className="mt-3 space-y-2">
            <ColorChips label="Fills" values={stats.fills} />
            <ColorChips label="Strokes" values={stats.strokes} />
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Optimizer ---------------------------- */

const Optimizer: React.FC = () => {
  const [source, setSource] = useState(SAMPLE_SVG);
  const [options, setOptions] = useState<OptimizeOptions>({
    removeComments: true,
    removeMetadata: true,
    removeEditorData: true,
    removeHidden: false,
    roundPrecision: 2,
    collapseWhitespace: true,
  });
  const update = (next: Partial<OptimizeOptions>) => setOptions((prev) => ({ ...prev, ...next }));
  const outcome = useMemo(() => {
    try {
      return { ok: true as const, result: optimizeSvg(source, options) };
    } catch (e) {
      return { ok: false as const, message: e instanceof Error ? e.message : 'Could not optimise this SVG.' };
    }
  }, [source, options]);
  const savings = outcome.ok && outcome.result.before > 0 ? Math.round((1 - outcome.result.after / outcome.result.before) * 100) : 0;

  return (
    <div className={SPLIT}>
      <div className="space-y-4">
        <Panel title="Optimised preview">
          <div className={`${STAGE} min-h-52 p-6`}>
            {outcome.ok ? <img src={svgToDataUri(outcome.result.output)} alt="Optimised preview" className="max-h-44 max-w-full" /> : <span className="text-xs text-[var(--text-muted)]">Nothing to render</span>}
          </div>
        </Panel>
        {!outcome.ok && <ErrorCallout message={outcome.message} />}
        {outcome.ok && (
          <>
            <Panel title="Size">
              <StatGrid
                columns={3}
                items={[
                  { label: 'Before', value: `${outcome.result.before} B` },
                  { label: 'After', value: `${outcome.result.after} B` },
                  { label: 'Saved', value: `${savings}%`, hint: `${outcome.result.before - outcome.result.after} bytes` },
                ]}
              />
              <div className="mt-3 flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => downloadBlobImmediate(outcome.result.output, 'optimised.svg', 'image/svg+xml')} className={BTN}>
                  <Download className="h-3 w-3" /> Download SVG
                </button>
                <span className="text-[11px] text-[var(--text-muted)]">
                  Removed {outcome.result.removed.comments} comments, {outcome.result.removed.metadata} metadata, {outcome.result.removed.editorData} editor attributes
                </span>
              </div>
            </Panel>
            <CodeBlock code={outcome.result.output} label="Optimised SVG" maxHeight={260} />
          </>
        )}
      </div>
      <div className="space-y-4">
        <SvgSourceInput value={source} onChange={setSource} />
        <Panel title="Passes">
          <div className="space-y-2.5">
            <Toggle label="Strip comments" checked={options.removeComments} onChange={(removeComments) => update({ removeComments })} />
            <Toggle label="Strip metadata" checked={options.removeMetadata} onChange={(removeMetadata) => update({ removeMetadata })} hint="title, desc, metadata" />
            <Toggle label="Strip editor data" checked={options.removeEditorData} onChange={(removeEditorData) => update({ removeEditorData })} hint="Figma, Illustrator and Inkscape attributes" />
            <Toggle label="Remove hidden nodes" checked={options.removeHidden} onChange={(removeHidden) => update({ removeHidden })} />
            <Toggle label="Collapse whitespace" checked={options.collapseWhitespace} onChange={(collapseWhitespace) => update({ collapseWhitespace })} />
            <Slider label="Number precision" value={options.roundPrecision} onChange={(roundPrecision) => update({ roundPrecision })} min={0} max={6} hint="Decimal places kept in path data and transforms." />
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Conversion ---------------------------- */

const toJsx = (source: string): string =>
  source
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/\sxmlns(:\w+)?="[^"]*"/g, '')
    .replace(/\sdata-[\w-]+="[^"]*"/g, '')
    .replace(/\sclass=/g, ' className=')
    .replace(/\s([a-z]+(?:-[a-z]+)+)=/g, (_match, name: string) => ` ${name.replace(/-([a-z])/g, (_dash, letter: string) => letter.toUpperCase())}=`)
    .replace(/style="([^"]*)"/g, (_match, body: string) => {
      const declarations = body
        .split(';')
        .filter((part) => part.includes(':'))
        .map((part) => {
          const [property, ...rest] = part.split(':');
          const key = property.trim().replace(/-([a-z])/g, (_dash, letter: string) => letter.toUpperCase());
          return `${key}: '${rest.join(':').trim()}'`;
        });
      return `style={{ ${declarations.join(', ')} }}`;
    })
    .trim();

const SvgConversion: React.FC = () => {
  const [source, setSource] = useState(SAMPLE_SVG);
  const dataUri = svgToDataUri(source);
  const background = svgToCssBackground(source, 64);
  const jsx = useMemo(() => toJsx(source), [source]);

  return (
    <div className={SPLIT}>
      <div className="space-y-4">
        <Panel title="Source">
          <div className={`${STAGE} min-h-44 p-6`}>
            <img src={dataUri} alt="SVG preview" className="max-h-36 max-w-full" />
          </div>
        </Panel>
        <CodeBlock code={dataUri} label="Data URI" maxHeight={120} />
        <CodeBlock code={background.css} label="CSS background" maxHeight={160} />
        <CodeBlock code={jsx} label="JSX-safe markup" maxHeight={260} />
      </div>
      <div className="space-y-4">
        <SvgSourceInput value={source} onChange={setSource} />
        <Callout tone="info">
          The JSX pass strips xmlns and editor data attributes, converts kebab-case attributes to camelCase,
          turns <span className="font-mono">class</span> into <span className="font-mono">className</span> and rewrites
          inline style strings as objects.
        </Callout>
      </div>
    </div>
  );
};

/* ---------------------------- SVG → PNG ---------------------------- */

const SvgToPng: React.FC = () => {
  const [source, setSource] = useState(SAMPLE_SVG);
  const [mode, setMode] = useState<'scale' | 'size'>('scale');
  const [scale, setScale] = useState(4);
  const [width, setWidth] = useState(512);
  const [height, setHeight] = useState(512);
  const [background, setBackground] = useState<'transparent' | 'white' | 'custom'>('transparent');
  const [custom, setCustom] = useState('#f7f7f5');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [png, setPng] = useState<{ url: string; blob: Blob } | null>(null);

  const intrinsic = useMemo(() => {
    const inspection = inspectSvg(source);
    const box = inspection.stats.viewBox?.split(/[\s,]+/).map(Number);
    const boxW = box && box.length === 4 && Number.isFinite(box[2]) ? box[2] : 512;
    const boxH = box && box.length === 4 && Number.isFinite(box[3]) ? box[3] : 512;
    return { w: inspection.stats.width ?? boxW, h: inspection.stats.height ?? boxH };
  }, [source]);
  const outW = mode === 'scale' ? Math.max(1, Math.round(intrinsic.w * scale)) : Math.max(1, width);
  const outH = mode === 'scale' ? Math.max(1, Math.round(intrinsic.h * scale)) : Math.max(1, height);

  useEffect(() => {
    return () => {
      if (png) URL.revokeObjectURL(png.url);
    };
  }, [png]);

  const rasterise = async () => {
    setBusy(true);
    setError('');
    try {
      const canvas = await rasterizeSvg(source, outW, outH, background === 'transparent' ? undefined : background === 'white' ? '#ffffff' : custom);
      const blob = await canvasToBlob(canvas, 'png');
      setPng({ url: URL.createObjectURL(blob), blob });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not rasterise that SVG.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={SPLIT}>
      <div className="space-y-4">
        <Panel title="Raster preview" description={`${outW} × ${outH} px`}>
          <div className="flex min-h-56 items-center justify-center rounded-xl border border-[var(--border-subtle)] p-4" style={CHECKER}>
            {png ? <img src={png.url} alt="Rasterised PNG" className="max-h-48 max-w-full" /> : <span className="text-xs text-[var(--text-muted)]">Rasterise to see the PNG</span>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <PrimaryButton onClick={() => void rasterise()} busy={busy} busyLabel="Rasterising…" icon={<Download className="h-3.5 w-3.5" />}>Rasterise PNG</PrimaryButton>
            {png && <button type="button" onClick={() => downloadBlobImmediate(png.blob, `localkit-${outW}x${outH}.png`, 'image/png')} className={BTN}>Download PNG</button>}
          </div>
          {error && <div className="mt-3"><ErrorCallout message={error} /></div>}
        </Panel>
      </div>
      <div className="space-y-4">
        <SvgSourceInput value={source} onChange={setSource} />
        <Panel title="Output size" description={`Source is ${intrinsic.w} × ${intrinsic.h}.`}>
          <div className="space-y-3">
            <Segmented value={mode} onChange={setMode} options={[{ id: 'scale', label: 'Scale ×' }, { id: 'size', label: 'Exact size' }]} />
            {mode === 'scale' ? (
              <Slider label="Scale" value={scale} onChange={setScale} min={0.25} max={8} step={0.25} unit="×" />
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <NumberField label="Width" value={width} onChange={setWidth} min={1} max={4000} unit="px" />
                <NumberField label="Height" value={height} onChange={setHeight} min={1} max={4000} unit="px" />
              </div>
            )}
            <Segmented value={background} onChange={setBackground} options={[{ id: 'transparent', label: 'Transparent' }, { id: 'white', label: 'White' }, { id: 'custom', label: 'Custom' }]} />
            {background === 'custom' && <ColorField label="Background colour" value={custom} onChange={setCustom} />}
          </div>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Sprite sheet ---------------------------- */

const SpriteSheet: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [columns, setColumns] = useState(4);
  const [cell, setCell] = useState(96);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sprite, setSprite] = useState<{ url: string; blob: Blob } | null>(null);
  const [sheetSize, setSheetSize] = useState({ w: 0, h: 0 });

  useEffect(() => {
    return () => {
      if (sprite) URL.revokeObjectURL(sprite.url);
    };
  }, [sprite]);

  const build = async () => {
    if (files.length === 0) return;
    setBusy(true);
    setError('');
    try {
      const tiles: HTMLCanvasElement[] = [];
      for (const file of files) {
        const decoded = await decodeImage(file);
        const { canvas, ctx } = createCanvas(cell, cell, true);
        const ratio = Math.min(cell / decoded.width, cell / decoded.height);
        const w = decoded.width * ratio;
        const h = decoded.height * ratio;
        ctx.drawImage(decoded.source, (cell - w) / 2, (cell - h) / 2, w, h);
        decoded.close();
        tiles.push(canvas);
      }
      const { canvas } = composeGrid(tiles.map((tile) => ({ canvas: tile })), {
        columns: Math.max(1, columns), gap: 8, padding: 8, background: '#ffffff', labelHeight: 0, labelColor: '#000000', cellWidth: cell,
      });
      const blob = await canvasToBlob(canvas, 'png');
      setSprite({ url: URL.createObjectURL(blob), blob });
      setSheetSize({ w: canvas.width, h: canvas.height });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build the sprite sheet.');
    } finally {
      setBusy(false);
    }
  };

  const cols = Math.max(1, columns);
  const rows = Math.ceil(files.length / cols);
  const css = [
    `.icon {\n  display: inline-block;\n  width: ${cell}px;\n  height: ${cell}px;\n  background-image: url("sprite.png");\n  background-repeat: no-repeat;\n}`,
    ...files.map((file, i) => {
      const x = 8 + (i % cols) * (cell + 8);
      const y = 8 + Math.floor(i / cols) * (cell + 8);
      return `.icon-${file.name.replace(/\.[^.]+$/, '').replace(/[^a-z0-9-_]/gi, '-')} { background-position: -${x}px -${y}px; }`;
    }),
  ].join('\n');

  return (
    <div className={SPLIT}>
      <div className="space-y-4">
        <FileDropzone files={files} onFilesChange={setFiles} accept=".svg,image/svg+xml,image/png,image/jpeg,image/webp" multiple label="Drop icons or SVG files" hint="Each file becomes one square cell, centred and contained." />
        <Panel title="Sheet" description={sheetSize.w > 0 ? `${sheetSize.w} × ${sheetSize.h} px · ${cols} columns × ${rows} rows` : 'Build the sheet to preview it.'}>
          <div className="flex min-h-48 items-center justify-center overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            {sprite ? <img src={sprite.url} alt="Sprite sheet" className="max-h-64 max-w-full" /> : <span className="text-xs text-[var(--text-muted)]">No sheet yet</span>}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <PrimaryButton onClick={() => void build()} busy={busy} busyLabel="Composing…" disabled={files.length === 0} icon={<Download className="h-3.5 w-3.5" />}>Build sprite sheet</PrimaryButton>
            {sprite && <button type="button" onClick={() => downloadBlobImmediate(sprite.blob, 'sprite.png', 'image/png')} className={BTN}>Download PNG</button>}
          </div>
          {error && <div className="mt-3"><ErrorCallout message={error} /></div>}
        </Panel>
        <CodeBlock code={css} label="Sprite CSS" maxHeight={240} />
      </div>
      <Panel title="Grid">
        <div className="space-y-3">
          <Slider label="Columns" value={columns} onChange={setColumns} min={1} max={8} />
          <Slider label="Cell size" value={cell} onChange={setCell} min={32} max={192} step={8} unit="px" />
          <StatGrid columns={2} items={[{ label: 'Cells', value: `${files.length}` }, { label: 'Rows', value: `${rows}` }]} />
          <Callout tone="info">SVG sources are sized through the bitmap decoder, so icons without width/height fall back to their viewBox ratio.</Callout>
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Code to image ---------------------------- */

interface CodeTheme {
  bg: string;
  chrome: string;
  text: string;
  muted: string;
  keyword: string;
  string: string;
  number: string;
  comment: string;
  dots: string[];
}

const THEMES: { id: 'dark' | 'light'; label: string; colors: CodeTheme }[] = [
  {
    id: 'dark',
    label: 'Dark',
    colors: { bg: '#0b1020', chrome: '#161b28', text: '#e2e8f0', muted: '#64748b', keyword: '#c084fc', string: '#86efac', number: '#fbbf24', comment: '#64748b', dots: ['#ff5f57', '#febc2e', '#28c840'] },
  },
  {
    id: 'light',
    label: 'Light',
    colors: { bg: '#ffffff', chrome: '#f1f2f4', text: '#0f172a', muted: '#94a3b8', keyword: '#7c3aed', string: '#047857', number: '#b45309', comment: '#94a3b8', dots: ['#ff5f57', '#febc2e', '#28c840'] },
  },
];

const KEYWORDS = new Set(['const', 'let', 'var', 'function', 'return', 'import', 'from', 'export', 'default', 'if', 'else', 'for', 'while', 'await', 'async', 'class', 'new', 'type', 'interface', 'extends', 'try', 'catch', 'throw']);
type TokenKind = 'text' | 'keyword' | 'string' | 'number' | 'comment';
const TOKEN_RE = /(\/\/.*$|\/\*[\s\S]*?\*\/|'(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|`(?:[^`\\]|\\.)*`|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*\b)/g;

const classify = (token: string): TokenKind => {
  if (token.startsWith('//') || token.startsWith('/*')) return 'comment';
  if (/^['"`]/.test(token)) return 'string';
  if (/^\d/.test(token)) return 'number';
  return KEYWORDS.has(token) ? 'keyword' : 'text';
};

const tokenize = (line: string): { text: string; kind: TokenKind }[] =>
  line.split(TOKEN_RE).filter((part) => part.length > 0).map((part) => ({ text: part, kind: classify(part) }));

const CODE_SAMPLE = `// LocalKit — everything runs here
export function sum(values: number[]) {
  let total = 0;
  for (const value of values) {
    total += value; // add each one
  }
  return total;
}`;

function drawCode(code: string, theme: CodeTheme, fontSize: number, padding: number, chrome: boolean, numbers: boolean): HTMLCanvasElement {
  const lines = code.replace(/\t/g, '  ').split('\n');
  const lineHeight = Math.round(fontSize * 1.6);
  const font = `${fontSize}px "Geist Mono", ui-monospace, SFMono-Regular, Menlo, monospace`;
  const probe = document.createElement('canvas').getContext('2d');
  if (!probe) throw new Error('Canvas 2D is unavailable in this browser.');
  probe.font = font;
  const gutter = numbers ? Math.round(fontSize * 2.6) : 0;
  const maxWidth = Math.max(1, ...lines.map((line) => probe.measureText(line).width));
  const chromeHeight = chrome ? Math.round(fontSize * 2.1) : 0;
  const width = Math.ceil(maxWidth + gutter + padding * 2);
  const height = Math.ceil(lines.length * lineHeight + padding * 2 + chromeHeight);
  const { canvas, ctx } = createCanvas(width, height, true);
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);
  if (chrome) {
    ctx.fillStyle = theme.chrome;
    ctx.fillRect(0, 0, width, chromeHeight);
    theme.dots.forEach((color, i) => {
      ctx.beginPath();
      ctx.arc(padding + 8 + i * 20, chromeHeight / 2, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
    });
  }
  ctx.font = font;
  ctx.textBaseline = 'top';
  lines.forEach((line, index) => {
    const y = chromeHeight + padding + index * lineHeight;
    if (numbers) {
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'right';
      ctx.fillText(String(index + 1), padding + gutter - 12, y);
      ctx.textAlign = 'left';
    }
    let x = padding + gutter;
    for (const token of tokenize(line)) {
      ctx.fillStyle = theme[token.kind];
      ctx.fillText(token.text, x, y);
      x += probe.measureText(token.text).width;
    }
  });
  return canvas;
}

const CodeToImage: React.FC = () => {
  const [code, setCode] = useState(CODE_SAMPLE);
  const [themeId, setThemeId] = useState<'dark' | 'light'>('dark');
  const [fontSize, setFontSize] = useState(14);
  const [padding, setPadding] = useState(28);
  const [chrome, setChrome] = useState(true);
  const [numbers, setNumbers] = useState(true);
  const [url, setUrl] = useState<string | null>(null);
  const [error, setError] = useState('');
  const deferred = useDebounced(code, 260);
  const theme = THEMES.find((entry) => entry.id === themeId) ?? THEMES[0];

  useEffect(() => {
    try {
      setUrl(drawCode(deferred, theme.colors, fontSize, padding, chrome, numbers).toDataURL('image/png'));
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not render that snippet.');
    }
  }, [deferred, theme, fontSize, padding, chrome, numbers]);

  const download = async () => {
    try {
      downloadBlobImmediate(await canvasToBlob(drawCode(code, theme.colors, fontSize, padding, chrome, numbers), 'png'), 'localkit-code.png', 'image/png');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not export that snippet.');
    }
  };

  return (
    <div className={SPLIT}>
      <div className="space-y-4">
        <Panel title="Preview" description="A tiny local tokenizer colours keywords, strings, numbers and comments.">
          <div className="flex min-h-56 items-center justify-center overflow-auto rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4">
            {url ? <img src={url} alt="Rendered code" className="max-h-72 max-w-full" /> : <span className="text-xs text-[var(--text-muted)]">Type something</span>}
          </div>
          <div className="mt-3">
            <PrimaryButton onClick={() => void download()} icon={<Download className="h-3.5 w-3.5" />}>Download PNG</PrimaryButton>
          </div>
          {error && <div className="mt-3"><ErrorCallout message={error} /></div>}
        </Panel>
        <Panel title="Snippet"><TextField label="Code" value={code} onChange={setCode} multiline rows={10} mono /></Panel>
      </div>
      <Panel title="Style">
        <div className="space-y-3">
          <Segmented value={themeId} onChange={setThemeId} options={THEMES.map((entry) => ({ id: entry.id, label: entry.label }))} />
          <Slider label="Font size" value={fontSize} onChange={setFontSize} min={10} max={28} unit="px" />
          <Slider label="Padding" value={padding} onChange={setPadding} min={8} max={64} unit="px" />
          <Toggle label="Window chrome" checked={chrome} onChange={setChrome} hint="A title bar with three dots." />
          <Toggle label="Line numbers" checked={numbers} onChange={setNumbers} />
          <Callout tone="info">Rendering is canvas-only, so the exported PNG is exactly the pixel grid you see — no fonts loading late.</Callout>
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Placeholder ---------------------------- */

function placeholderSvg(width: number, height: number, label: string, bg: string, fg: string): string {
  const fontSize = Math.max(12, Math.min(160, Math.round(Math.min(width, height) * 0.14)));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <rect width="${width}" height="${height}" fill="${bg}"/>
  <text x="50%" y="50%" fill="${fg}" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="${fontSize}" font-weight="600" text-anchor="middle" dominant-baseline="central">${escapeXml(label)}</text>
</svg>`;
}

const PlaceholderImage: React.FC = () => {
  const [width, setWidth] = useState(1200);
  const [height, setHeight] = useState(800);
  const [label, setLabel] = useState('');
  const [bg, setBg] = useState('#e9e9e3');
  const [fg, setFg] = useState('#6c7484');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const svg = placeholderSvg(width, height, label.trim() || `${width} × ${height}`, bg, fg);

  const exportPng = async () => {
    setBusy(true);
    setError('');
    try {
      downloadBlobImmediate(await canvasToBlob(await rasterizeSvg(svg, width, height), 'png'), `placeholder-${width}x${height}.png`, 'image/png');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not render that PNG.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,340px)]">
      <div className="space-y-4">
        <Panel title="Preview">
          <div className="flex min-h-56 items-center justify-center overflow-hidden rounded-xl border border-[var(--border-subtle)] p-4" style={{ background: bg }}>
            <img src={svgToDataUri(svg)} alt="Placeholder preview" className="max-h-64 max-w-full" />
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <PrimaryButton onClick={() => void exportPng()} busy={busy} busyLabel="Rendering…" icon={<Download className="h-3.5 w-3.5" />}>Download PNG</PrimaryButton>
            <span className="text-[11px] text-[var(--text-muted)]">{width} × {height}</span>
          </div>
        </Panel>
        <CodeBlock code={svg} label="Inline SVG" maxHeight={200} />
      </div>
      <Panel title="Dimensions">
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <NumberField label="Width" value={width} onChange={setWidth} min={16} max={4000} unit="px" />
            <NumberField label="Height" value={height} onChange={setHeight} min={16} max={4000} unit="px" />
          </div>
          <TextField label="Label" value={label} onChange={setLabel} placeholder={`${width} × ${height}`} hint="Empty falls back to the pixel dimensions." />
          <div className="grid grid-cols-2 gap-3">
            <ColorField label="Background" value={bg} onChange={setBg} />
            <ColorField label="Text" value={fg} onChange={setFg} />
          </div>
          <div className="flex flex-wrap gap-1.5">
            {[[1200, 800], [800, 800], [1920, 1080], [600, 400]].map(([w, h]) => (
              <button key={`${w}x${h}`} type="button" onClick={() => { setWidth(w); setHeight(h); }} className={BTN}>{w}×{h}</button>
            ))}
          </div>
          {error && <ErrorCallout message={error} />}
        </div>
      </Panel>
    </div>
  );
};

/* ---------------------------- Favicons ---------------------------- */

const ICON_SIZES = [16, 32, 48, 180, 192, 512];

const HEAD_SNIPPET = [
  '<link rel="icon" href="/favicon.ico" sizes="any">',
  '<link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png">',
  '<link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png">',
  '<link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">',
  '<link rel="manifest" href="/site.webmanifest">',
].join('\n');

const MANIFEST = JSON.stringify(
  {
    name: 'My app',
    short_name: 'App',
    icons: [
      { src: '/favicon-192x192.png', sizes: '192x192', type: 'image/png' },
      { src: '/favicon-512x512.png', sizes: '512x512', type: 'image/png' },
      { src: '/maskable-icon-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    theme_color: '#111318',
    background_color: '#111318',
    display: 'standalone',
    start_url: '/',
  },
  null,
  2
);

function textLogoSvg(chars: string, bg: string, fg: string, shape: 'square' | 'rounded' | 'circle', maskable: boolean): string {
  const glyphs = escapeXml(chars.slice(0, 3) || 'L');
  const radius = maskable ? 0 : shape === 'circle' ? 256 : shape === 'rounded' ? 96 : 0;
  const fontSize = glyphs.length >= 3 ? 168 : glyphs.length === 2 ? 232 : 300;
  const scaled = maskable ? Math.round(fontSize * 0.62) : fontSize;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" rx="${radius}" fill="${bg}"/><text x="256" y="268" text-anchor="middle" dominant-baseline="middle" font-family="ui-sans-serif, system-ui, -apple-system, sans-serif" font-size="${scaled}" font-weight="700" fill="${fg}">${glyphs}</text></svg>`;
}

const FaviconTool: React.FC<{ variant: 'image' | 'text' }> = ({ variant }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [chars, setChars] = useState('LK');
  const [bg, setBg] = useState('#111318');
  const [fg, setFg] = useState('#ffffff');
  const [shape, setShape] = useState<'square' | 'rounded' | 'circle'>('rounded');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [previews, setPreviews] = useState<{ size: number; url: string }[]>([]);
  const sourceUrl = useObjectUrl(files[0] ?? null);

  const buildBase = async (maskable: boolean): Promise<string> => {
    const file = files[0];
    if (variant === 'text' || !file) {
      if (variant === 'image') throw new Error('Drop a PNG or SVG source first.');
      return textLogoSvg(chars, bg, fg, shape, maskable);
    }
    const dataUrl = await blobToDataUrl(file);
    const pad = maskable ? 96 : 0;
    return `<svg xmlns="http://www.w3.org/2000/svg" width="512" height="512" viewBox="0 0 512 512"><rect width="512" height="512" fill="${bg}"/><image href="${dataUrl}" x="${pad}" y="${pad}" width="${512 - pad * 2}" height="${512 - pad * 2}" preserveAspectRatio="xMidYMid meet"/></svg>`;
  };

  const generate = async () => {
    setBusy(true);
    setError('');
    try {
      const base = await buildBase(false);
      const maskable = await buildBase(true);
      const pngs = new Map<number, Uint8Array>();
      const next: { size: number; url: string }[] = [];
      for (const iconSize of ICON_SIZES) {
        const canvas = await rasterizeSvg(base, iconSize, iconSize);
        pngs.set(iconSize, await canvasToBytes(canvas, 'png'));
        if (iconSize <= 192) next.push({ size: iconSize, url: canvas.toDataURL('image/png') });
      }
      const maskBytes = await canvasToBytes(await rasterizeSvg(maskable, 512, 512), 'png');
      const ico = encodeIco([16, 32, 48].map((iconSize) => ({ size: iconSize, png: pngs.get(iconSize) ?? new Uint8Array() })));
      const entries: { name: string; data: Uint8Array | Blob | string }[] = [
        { name: 'favicon.ico', data: ico },
        { name: 'site.webmanifest', data: MANIFEST },
        { name: 'head-snippet.html', data: HEAD_SNIPPET },
        { name: 'maskable-icon-512x512.png', data: maskBytes },
        ...ICON_SIZES.map((iconSize) => ({
          name: iconSize === 180 ? 'apple-touch-icon.png' : `favicon-${iconSize}x${iconSize}.png`,
          data: pngs.get(iconSize) ?? new Uint8Array(),
        })),
      ];
      await bundleAndDownloadZip(entries, 'localkit-favicons.zip');
      setPreviews(next);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build the icon set.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={SPLIT}>
      <div className="space-y-4">
        <Panel title="Generated icons" description="Real pixel sizes, drawn from a 512px source.">
          {previews.length === 0 ? (
            <div className={`${STAGE} h-40 text-xs text-[var(--text-muted)]`}>Generate the set to preview every size.</div>
          ) : (
            <div className="flex flex-wrap items-end gap-5">
              {previews.map((preview) => (
                <div key={preview.size} className="text-center">
                  <div className="flex h-20 items-end justify-center">
                    <img src={preview.url} alt={`${preview.size} pixel icon`} style={{ width: Math.min(preview.size, 64), height: Math.min(preview.size, 64) }} className="rounded" />
                  </div>
                  <p className="mt-1.5 font-mono text-[10px] text-[var(--text-muted)]">{preview.size}px</p>
                </div>
              ))}
            </div>
          )}
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <PrimaryButton onClick={() => void generate()} busy={busy} busyLabel="Rendering…" icon={<Download className="h-3.5 w-3.5" />}>Generate &amp; download ZIP</PrimaryButton>
            <span className="text-[11px] text-[var(--text-muted)]">favicon.ico + PNGs + manifest + head snippet</span>
          </div>
          {error && <div className="mt-3"><ErrorCallout message={error} /></div>}
        </Panel>
        <div className="grid gap-2 sm:grid-cols-2">
          <CodeBlock code={HEAD_SNIPPET} label="HTML head" language="html" maxHeight={140} />
          <CodeBlock code={MANIFEST} label="site.webmanifest" language="json" maxHeight={140} />
        </div>
      </div>
      <div className="space-y-4">
        {variant === 'image' ? (
          <Panel title="Source">
            <div className="space-y-3">
              <FileDropzone files={files} onFilesChange={setFiles} accept="image/png,image/svg+xml,image/webp" label="Drop a square logo" hint="Rasterised at 512px before downscaling." />
              {sourceUrl && <img src={sourceUrl} alt="Uploaded source" className="h-24 w-24 rounded-xl border border-[var(--border-subtle)] object-contain" />}
              <ColorField label="Background behind the logo" value={bg} onChange={setBg} />
            </div>
          </Panel>
        ) : (
          <Panel title="Mark">
            <div className="space-y-3">
              <TextField label="Characters" value={chars} onChange={(next) => setChars(next.slice(0, 3))} hint="One to three characters." />
              <div className="grid grid-cols-2 gap-3">
                <ColorField label="Background" value={bg} onChange={setBg} />
                <ColorField label="Glyph" value={fg} onChange={setFg} />
              </div>
              <Segmented value={shape} onChange={setShape} options={[{ id: 'square', label: 'Square' }, { id: 'rounded', label: 'Rounded' }, { id: 'circle', label: 'Circle' }]} />
            </div>
          </Panel>
        )}
        <Panel title="Sizes">
          <p className="text-[11px] leading-relaxed text-[var(--text-muted)]">
            {ICON_SIZES.join(', ')} plus a 512px maskable icon with 96px of safe-area padding. The ICO bundles
            16, 32 and 48px PNG payloads.
          </p>
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Entry ---------------------------- */

export const DesignSvgTools: React.FC<{ mode: DesignSvgMode }> = ({ mode }) => {
  if (mode === 'svg-optimizer') return <Optimizer />;
  if (mode === 'svg-tools') return <SvgConversion />;
  if (mode === 'svg-to-png') return <SvgToPng />;
  if (mode === 'sprite-sheet-generator') return <SpriteSheet />;
  if (mode === 'code-to-image') return <CodeToImage />;
  if (mode === 'placeholder-image') return <PlaceholderImage />;
  if (mode === 'favicon-generator') return <FaviconTool variant="image" />;
  if (mode === 'text-favicon') return <FaviconTool variant="text" />;
  if (mode === 'svg-inspector') return <Inspector />;
  return <Callout tone="warn">Unknown SVG mode {mode}.</Callout>;
};
