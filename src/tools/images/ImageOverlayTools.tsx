import React, { useEffect, useRef, useState } from 'react';
import { Download } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  ColorField, ErrorCallout, Field, Grid2, Panel, PrimaryButton, Segmented, SelectField, Slider,
  StatGrid, TextField, Toggle, useDebounced,
} from '../../components/ui/Controls';
import {
  canvasFromImage, canvasToBytes, createCanvas, decodeImage, dimensionsLabel, drawTextOverlay,
  drawWatermark, fileBaseName, type DecodedImage, type TextOverlayOptions,
} from '../../engines/image';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type OverlayMode = 'add-text-to-image' | 'add-caption' | 'image-watermark' | 'meme-generator';

const PREVIEW_MAX = 900;

type FontKey = 'sans' | 'mono' | 'serif' | 'system';
type WeightKey = '400' | '500' | '600' | '700' | '800';
type Align = 'left' | 'center' | 'right';
type Position = TextOverlayOptions['position'];

interface OverlayParams {
  text: string; font: FontKey; weight: WeightKey; size: number; color: string; align: Align;
  position: Position; padding: number; plate: boolean; plateColor: string; plateOpacity: number;
  shadow: boolean; maxRatio: number; topText: string; bottomText: string; captionSize: number;
  stroke: number; barOpacity: number; wmKind: 'text' | 'image'; wmText: string; wmOpacity: number;
  wmAngle: number; wmScale: number; wmColor: string; wmTiled: boolean; wmGap: number; wmImageScale: number;
}

const FONTS: Record<FontKey, string> = {
  sans: '"Geist Sans", system-ui, sans-serif',
  mono: '"Geist Mono", ui-monospace, monospace',
  serif: 'Georgia, "Times New Roman", serif',
  system: 'system-ui, -apple-system, "Segoe UI", sans-serif',
};
const FONT_OPTIONS: { id: FontKey; label: string }[] = [
  { id: 'sans', label: 'Geist Sans' }, { id: 'mono', label: 'Geist Mono' },
  { id: 'serif', label: 'Serif' }, { id: 'system', label: 'System sans' },
];
const WEIGHT_OPTIONS: { id: WeightKey; label: string }[] = [
  { id: '400', label: 'Regular' }, { id: '500', label: 'Medium' }, { id: '600', label: 'Semibold' },
  { id: '700', label: 'Bold' }, { id: '800', label: 'Heavy' },
];
const ALIGN_OPTIONS: { id: Align; label: string }[] = [
  { id: 'left', label: 'Left' }, { id: 'center', label: 'Centre' }, { id: 'right', label: 'Right' },
];
const POSITION_OPTIONS: { id: Position; label: string }[] = [
  { id: 'top-left', label: 'Top left' }, { id: 'top-center', label: 'Top centre' }, { id: 'top-right', label: 'Top right' },
  { id: 'center', label: 'Centre' },
  { id: 'bottom-left', label: 'Bottom left' }, { id: 'bottom-center', label: 'Bottom centre' },
  { id: 'bottom-right', label: 'Bottom right' },
];

/** Percentages are stored as whole numbers so every slider can share one value path. */
const DEFAULT_PARAMS: OverlayParams = {
  text: 'LocalKit', font: 'sans', weight: '700', size: 96, color: '#ffffff', align: 'center',
  position: 'bottom-center', padding: 48, plate: true, plateColor: '#111318', plateOpacity: 55,
  shadow: true, maxRatio: 80, topText: 'When the offline tool finally works',
  bottomText: 'But the export ignores every setting', captionSize: 64, stroke: 6, barOpacity: 85,
  wmKind: 'text', wmText: 'LocalKit', wmOpacity: 22, wmAngle: -30, wmScale: 12, wmColor: '#ffffff',
  wmTiled: true, wmGap: 140, wmImageScale: 14,
};

const TITLES: Record<OverlayMode, string> = {
  'add-text-to-image': 'Text overlay', 'add-caption': 'Caption bars',
  'image-watermark': 'Watermark', 'meme-generator': 'Meme template',
};

function useDecoded(files: File[], onError: (message: string) => void) {
  const decodedRef = useRef<DecodedImage | null>(null);
  const [meta, setMeta] = useState<{ width: number; height: number } | null>(null);
  useEffect(() => {
    const file = files[0];
    decodedRef.current?.close();
    decodedRef.current = null;
    setMeta(null);
    if (!file) return;
    let cancelled = false;
    decodeImage(file)
      .then((decoded) => {
        if (cancelled) {
          decoded.close();
          return;
        }
        decodedRef.current = decoded;
        setMeta({ width: decoded.width, height: decoded.height });
      })
      .catch((issue: unknown) => {
        if (!cancelled) onError(issue instanceof Error ? issue.message : 'That image could not be decoded.');
      });
    return () => {
      cancelled = true;
    };
  }, [files, onError]);
  useEffect(() => () => {
    decodedRef.current?.close();
    decodedRef.current = null;
  }, []);
  return { decodedRef, meta };
}

function scaledCanvas(decoded: DecodedImage, scale: number): HTMLCanvasElement {
  const width = Math.max(1, Math.round(decoded.width * scale));
  const height = Math.max(1, Math.round(decoded.height * scale));
  return canvasFromImage(decoded, width, height).canvas;
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (line && ctx.measureText(candidate).width > maxWidth) {
      lines.push(line);
      line = word;
    } else line = candidate;
  }
  lines.push(line);
  return lines;
}

function composeText(base: HTMLCanvasElement, p: OverlayParams, scale: number): HTMLCanvasElement {
  return drawTextOverlay(base, {
    text: p.text, fontFamily: FONTS[p.font], fontSize: Math.max(8, Math.round(p.size * scale)),
    weight: Number(p.weight), color: p.color, align: p.align, position: p.position,
    padding: Math.round(p.padding * scale), background: p.plate ? p.plateColor : undefined,
    backgroundOpacity: p.plateOpacity / 100, shadow: p.shadow, maxWidthRatio: p.maxRatio / 100,
  }).canvas;
}

function composeCaptions(base: HTMLCanvasElement, p: OverlayParams, scale: number): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(base.width, base.height, true);
  ctx.drawImage(base, 0, 0);
  const size = Math.max(12, Math.round(p.captionSize * scale));
  const lineHeight = size * 1.12;
  ctx.font = `800 ${size}px "Geist Sans", Impact, system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(1, p.stroke * scale);
  ctx.strokeStyle = '#000000';

  const drawBar = (text: string, atTop: boolean) => {
    const lines = wrapLines(ctx, text.toUpperCase(), canvas.width * 0.9);
    if (lines.length === 0) return;
    const pad = Math.round(size * 0.34);
    const barHeight = lines.length * lineHeight + pad * 2;
    ctx.save();
    ctx.globalAlpha = p.barOpacity / 100;
    ctx.fillStyle = '#000000';
    ctx.fillRect(0, atTop ? 0 : canvas.height - barHeight, canvas.width, barHeight);
    ctx.restore();
    lines.forEach((line, index) => {
      const y = (atTop ? pad : canvas.height - barHeight + pad) + lineHeight * (index + 0.5);
      ctx.strokeText(line, canvas.width / 2, y);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(line, canvas.width / 2, y);
    });
  };

  drawBar(p.topText, true);
  drawBar(p.bottomText, false);
  return canvas;
}

function composeWatermark(base: HTMLCanvasElement, p: OverlayParams, scale: number, tile: HTMLCanvasElement | null): HTMLCanvasElement {
  if (p.wmKind === 'text') {
    return drawWatermark(base, p.wmText, {
      opacity: p.wmOpacity / 100, angle: p.wmAngle, scale: p.wmScale / 100, color: p.wmColor,
      tiled: p.wmTiled, tileGap: Math.round(p.wmGap * scale),
    }).canvas;
  }
  if (!tile) return base;

  const { canvas, ctx } = createCanvas(base.width, base.height, true);
  ctx.drawImage(base, 0, 0);
  const gap = Math.max(8, Math.round(p.wmGap * scale));
  const tileW = Math.max(16, Math.round(Math.min(canvas.width, canvas.height) * (p.wmImageScale / 100)));
  const tileH = Math.max(16, Math.round((tile.height / tile.width) * tileW));
  const radians = (p.wmAngle * Math.PI) / 180;
  ctx.globalAlpha = p.wmOpacity / 100;

  let row = 0;
  for (let y = -tileH - gap; y < canvas.height + tileH; y += tileH + gap, row++) {
    for (let x = -tileW - gap + (row % 2 ? (tileW + gap) / 2 : 0); x < canvas.width + tileW; x += tileW + gap) {
      ctx.save();
      ctx.translate(x + tileW / 2, y + tileH / 2);
      ctx.rotate(radians);
      ctx.drawImage(tile, -tileW / 2, -tileH / 2, tileW, tileH);
      ctx.restore();
    }
  }
  return canvas;
}

function composeMeme(left: HTMLCanvasElement, right: HTMLCanvasElement | null, p: OverlayParams, scale: number): HTMLCanvasElement {
  if (!right) return composeCaptions(left, p, scale);
  const panelHeight = Math.max(left.height, right.height);
  const widths = [left, right].map((image) => Math.max(1, Math.round((image.width * panelHeight) / image.height)));
  const gap = Math.max(4, Math.round(14 * scale));
  const size = Math.max(12, Math.round(p.captionSize * scale));
  const lineHeight = size * 1.12;
  const font = `800 ${size}px "Geist Sans", Impact, system-ui, sans-serif`;
  const measure = createCanvas(1, 1).ctx;
  measure.font = font;
  const lines = [
    wrapLines(measure, p.topText.toUpperCase(), widths[0] * 0.92),
    wrapLines(measure, p.bottomText.toUpperCase(), widths[1] * 0.92),
  ];
  const strip = Math.max(lines[0].length, lines[1].length, 1) * lineHeight + Math.round(size * 0.4) * 2;
  const { canvas, ctx } = createCanvas(widths[0] + widths[1] + gap * 3, panelHeight + strip + gap * 2, true);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#000000';

  [left, right].forEach((image, index) => {
    const x = gap + index * (widths[index] + gap);
    const top = gap + (strip - lines[index].length * lineHeight) / 2;
    lines[index].forEach((line, lineIndex) =>
      ctx.fillText(line, x + widths[index] / 2, top + lineHeight * (lineIndex + 0.5), widths[index] * 0.92)
    );
    ctx.drawImage(image, x, gap + strip, widths[index], panelHeight);
  });
  return canvas;
}

function compose(
  decoded: DecodedImage, overlay: DecodedImage | null, mode: OverlayMode, p: OverlayParams, scale: number
): HTMLCanvasElement {
  const base = scaledCanvas(decoded, scale);
  if (mode === 'add-text-to-image') return composeText(base, p, scale);
  if (mode === 'add-caption') return composeCaptions(base, p, scale);
  if (mode === 'image-watermark') return composeWatermark(base, p, scale, overlay ? scaledCanvas(overlay, scale) : null);
  return composeMeme(base, overlay ? scaledCanvas(overlay, scale) : null, p, scale);
}

type NumericKey =
  | 'size' | 'padding' | 'maxRatio' | 'captionSize' | 'stroke' | 'barOpacity' | 'plateOpacity'
  | 'wmOpacity' | 'wmAngle' | 'wmScale' | 'wmGap' | 'wmImageScale';

const OverlayWorkbench: React.FC<{ mode: OverlayMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [overlayFiles, setOverlayFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const [p, setP] = useState<OverlayParams>(DEFAULT_PARAMS);
  const [processing, setProcessing] = useState(false);
  const [results, setResults] = useState<DownloadItem[]>([]);
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const { decodedRef, meta: source } = useDecoded(files, setError);
  const { decodedRef: overlayRef, meta: overlaySource } = useDecoded(overlayFiles, setError);
  const patch = (next: Partial<OverlayParams>) => setP((prev) => ({ ...prev, ...next }));
  const debounced = useDebounced(JSON.stringify(p), 180);

  useEffect(() => {
    const canvas = previewRef.current;
    const decoded = decodedRef.current;
    if (!canvas || !decoded || !source) return;
    const params = JSON.parse(debounced) as OverlayParams;
    const overlay = overlayRef.current;
    const combined = mode === 'meme-generator' && overlay ? source.width + overlay.width : source.width;
    const out = compose(decoded, overlay, mode, params, Math.min(1, PREVIEW_MAX / Math.max(1, combined)));
    const fit = Math.min(1, PREVIEW_MAX / out.width);
    canvas.width = Math.max(1, Math.round(out.width * fit));
    canvas.height = Math.max(1, Math.round(out.height * fit));
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(out, 0, 0, canvas.width, canvas.height);
  }, [debounced, mode, source, overlaySource]);

  useEffect(() => () => revokeDownloadItems(results), [results]);

  const needsTile = mode === 'image-watermark' && p.wmKind === 'image' && !overlaySource;

  const exportPng = async () => {
    const decoded = decodedRef.current;
    if (!decoded || !source) return;
    if (needsTile) {
      setError('Upload a second image to tile as the watermark.');
      return;
    }
    setProcessing(true);
    setError('');
    try {
      const out = compose(decoded, overlayRef.current, mode, p, 1);
      const bytes = await canvasToBytes(out, 'png');
      revokeDownloadItems(results);
      setResults([createDownloadItem(bytes, `${fileBaseName(files[0].name)}-${mode}.png`, 'image/png')]);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Could not export this image.');
    } finally {
      setProcessing(false);
    }
  };

  const assign = <K extends keyof OverlayParams>(key: K, value: OverlayParams[K]) =>
    setP((prev) => {
      const next: OverlayParams = { ...prev };
      next[key] = value;
      return next;
    });

  const num = (label: string, key: NumericKey, min: number, max: number, unit = '', step = 1) => (
    <Slider label={label} min={min} max={max} step={step} unit={unit} value={p[key]}
      onChange={(value) => assign(key, value)} />
  );
  const txt = (label: string, key: 'text' | 'topText' | 'bottomText' | 'wmText') => (
    <TextField label={label} value={p[key]} multiline rows={2}
      onChange={(value) => assign(key, value)} />
  );
  const colour = (label: string, key: 'color' | 'plateColor' | 'wmColor') => (
    <ColorField label={label} value={p[key]} onChange={(value) => assign(key, value)} />
  );

  const controls = () => {
    if (mode === 'add-text-to-image') {
      return (
        <div className="space-y-3">
          {txt('Text', 'text')}
          <Grid2>
            <SelectField label="Font" value={p.font} onChange={(font) => patch({ font })} options={FONT_OPTIONS} />
            <SelectField label="Weight" value={p.weight} onChange={(weight) => patch({ weight })} options={WEIGHT_OPTIONS} />
            {num('Size', 'size', 8, 240, ' px')}
            {colour('Colour', 'color')}
            <SelectField label="Alignment" value={p.align} onChange={(align) => patch({ align })} options={ALIGN_OPTIONS} />
            {num('Padding', 'padding', 0, 200, ' px')}
            {num('Max width', 'maxRatio', 20, 100, '%')}
          </Grid2>
          <Field label="Position">
            <Segmented value={p.position} onChange={(position) => patch({ position })} options={POSITION_OPTIONS} ariaLabel="Text position" />
          </Field>
          <div className="flex flex-wrap gap-4">
            <Toggle label="Backing plate" checked={p.plate} onChange={(plate) => patch({ plate })} />
            <Toggle label="Soft shadow" checked={p.shadow} onChange={(shadow) => patch({ shadow })} />
          </div>
          {p.plate && <Grid2>{colour('Plate colour', 'plateColor')}{num('Plate opacity', 'plateOpacity', 0, 100, '%')}</Grid2>}
        </div>
      );
    }

    if (mode === 'add-caption') {
      return (
        <div className="space-y-3">
          <Grid2>{txt('Top text', 'topText')}{txt('Bottom text', 'bottomText')}</Grid2>
          <Grid2>
            {num('Caption size', 'captionSize', 16, 200, ' px')}
            {num('Stroke width', 'stroke', 0, 20, ' px', 0.5)}
            {num('Bar opacity', 'barOpacity', 0, 100, '%')}
          </Grid2>
          <p className="text-[11px] text-[var(--text-muted)]">
            Uppercase white text with a black stroke. The bar grows with the number of wrapped lines.
          </p>
        </div>
      );
    }

    if (mode === 'image-watermark') {
      return (
        <div className="space-y-3">
          <Field label="Watermark source">
            <Segmented value={p.wmKind} onChange={(wmKind) => patch({ wmKind })}
              options={[{ id: 'text', label: 'Text' }, { id: 'image', label: 'Tiled image' }]} ariaLabel="Watermark source" />
          </Field>
          {p.wmKind === 'text' ? (
            <div className="space-y-3">
              {txt('Watermark text', 'wmText')}
              <Grid2>
                {colour('Colour', 'wmColor')}
                {num('Scale', 'wmScale', 4, 40, '%')}
                {num('Opacity', 'wmOpacity', 0, 100, '%')}
                {num('Angle', 'wmAngle', -90, 90, '°')}
              </Grid2>
              <Toggle label="Tile across the image" checked={p.wmTiled} onChange={(wmTiled) => patch({ wmTiled })} />
              {p.wmTiled && num('Tile gap', 'wmGap', 20, 320, ' px')}
            </div>
          ) : (
            <div className="space-y-3">
              <Grid2>
                {num('Tile scale', 'wmImageScale', 4, 60, '%')}
                {num('Opacity', 'wmOpacity', 0, 100, '%')}
                {num('Angle', 'wmAngle', -90, 90, '°')}
                {num('Tile gap', 'wmGap', 8, 240, ' px')}
              </Grid2>
              <p className="text-[11px] text-[var(--text-muted)]">
                Upload a second PNG with transparency below — it repeats across the image at this scale and angle.
              </p>
            </div>
          )}
        </div>
      );
    }

    return (
      <div className="space-y-3">
        <Grid2>{txt('Top caption (left panel)', 'topText')}{txt('Bottom caption (right panel)', 'bottomText')}</Grid2>
        {num('Caption size', 'captionSize', 16, 200, ' px')}
        <p className="text-[11px] text-[var(--text-muted)]">
          Add a second image for the two-panel template. Without it the captions bake onto the single image.
        </p>
      </div>
    );
  };

  const showSecond = mode === 'meme-generator' || (mode === 'image-watermark' && p.wmKind === 'image');

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={(next) => {
          revokeDownloadItems(results);
          setResults([]);
          setError('');
          setFiles(next);
        }}
        accept="image/*"
        label="Drop the base image"
      />

      {source && (
        <Panel title={TITLES[mode]} description="The preview is a live canvas composition; export re-renders it at the original pixel size.">
          <div className="space-y-4">
            <StatGrid
              columns={3}
              items={[
                { label: 'Base', value: dimensionsLabel(source.width, source.height) },
                {
                  label: 'Overlay layer',
                  value: overlaySource ? dimensionsLabel(overlaySource.width, overlaySource.height) : 'None',
                  hint: overlaySource ? undefined : 'Single-image layout',
                },
                { label: 'Export', value: 'PNG · full res' },
              ]}
            />
            {controls()}
          </div>
        </Panel>
      )}

      {showSecond && (
        <FileDropzone
          files={overlayFiles}
          onFilesChange={(next) => {
            revokeDownloadItems(results);
            setResults([]);
            setError('');
            setOverlayFiles(next);
          }}
          accept="image/*"
          label={mode === 'meme-generator' ? 'Drop the second panel (optional)' : 'Drop the watermark tile'}
          hint={mode === 'meme-generator'
            ? 'Left panel = base image, right panel = this one. Captions bake in above each.'
            : 'A transparent PNG works best; it is tiled across the base image.'}
        />
      )}

      {source && (
        <Panel title="Live preview" description="Re-rendered 180 ms after the last change."
          actions={<span className="font-mono text-[11px] text-[var(--text-muted)]">PNG export</span>}>
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
            <canvas ref={previewRef} role="img" aria-label="Overlay preview" className="mx-auto block h-auto max-w-full rounded-md" />
          </div>
        </Panel>
      )}

      {source && (
        <PrimaryButton onClick={exportPng} disabled={needsTile} busy={processing}
          icon={<Download className="h-3.5 w-3.5" />} busyLabel="Encoding PNG…">
          {needsTile ? 'Add a watermark tile to export' : 'Export PNG'}
        </PrimaryButton>
      )}

      <ErrorCallout message={error} />

      <ResultBar items={results} sourceBytes={files[0]?.size} summary={mode.replace(/-/g, ' ')}
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }} />
    </div>
  );
};

export const ImageOverlayTools: React.FC<{ mode: OverlayMode }> = ({ mode }) => (
  <OverlayWorkbench key={mode} mode={mode} />
);
