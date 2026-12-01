import React, { useEffect, useRef, useState } from 'react';
import { Download, Trash2, Undo2, X } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  Callout,
  ErrorCallout,
  Field,
  Grid2,
  Panel,
  PrimaryButton,
  Segmented,
  Slider,
  StatGrid,
  Toggle,
  useDebounced,
} from '../../components/ui/Controls';
import {
  applyFilters,
  canvasFromImage,
  canvasToBytes,
  cropCanvas,
  decodeImage,
  dimensionsLabel,
  extractInk,
  fileBaseName,
  readPixels,
  removeBackground,
  type DecodedImage,
} from '../../engines/image';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type CutoutMode =
  | 'green-screen-remover'
  | 'remove-white-background'
  | 'remove-background'
  | 'signature-extractor'
  | 'image-redact';

type BgMode = 'green-screen-remover' | 'remove-white-background' | 'remove-background';
type BgKey = 'green' | 'white' | 'auto';
type RegionMode = 'black' | 'pixelate' | 'blur';

interface Region {
  id: number; x: number; y: number; w: number; h: number; mode: RegionMode;
}

const PREVIEW_MAX = 900;

const BG_ENGINE: Record<BgMode, BgKey> = {
  'green-screen-remover': 'green', 'remove-white-background': 'white', 'remove-background': 'auto',
};

const META: Record<CutoutMode, { title: string; blurb: string }> = {
  'green-screen-remover': {
    title: 'Green screen remover',
    blurb: 'Key out a chroma-green backdrop. The wipe starts at the edges and follows connected background pixels.',
  },
  'remove-white-background': {
    title: 'Remove white background',
    blurb: 'Flood-fills connected white paper from the borders, so white details inside the subject stay put.',
  },
  'remove-background': {
    title: 'Remove background',
    blurb: 'Samples the four corners to learn the real backdrop colour, then keys it out with your tolerance.',
  },
  'signature-extractor': {
    title: 'Signature extractor',
    blurb: 'Keeps dark ink and drops the paper. Optionally crops the result to the ink bounding box.',
  },
  'image-redact': {
    title: 'Image redact',
    blurb: 'Drag rectangles over the preview, give each one a treatment, then bake them into the export.',
  },
};

const REGION_OPTIONS: { id: RegionMode; label: string }[] = [
  { id: 'black', label: 'Black' }, { id: 'pixelate', label: 'Pixelate' }, { id: 'blur', label: 'Blur' },
];

const isBgMode = (mode: CutoutMode): mode is BgMode =>
  mode === 'green-screen-remover' || mode === 'remove-white-background' || mode === 'remove-background';

const CHECKER: React.CSSProperties = {
  backgroundColor: 'var(--bg-surface)',
  backgroundImage:
    'linear-gradient(45deg, var(--bg-muted) 25%, transparent 25%), linear-gradient(-45deg, var(--bg-muted) 25%, transparent 25%), linear-gradient(45deg, transparent 75%, var(--bg-muted) 75%), linear-gradient(-45deg, transparent 75%, var(--bg-muted) 75%)',
  backgroundSize: '16px 16px',
  backgroundPosition: '0 0, 0 8px, 8px -8px, -8px 0',
};

const ICON_BTN =
  'lk-interactive inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30';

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

/** Crops fully transparent margins using the alpha bounding box. */
function trimInk(source: HTMLCanvasElement): HTMLCanvasElement {
  const { width, height, data } = readPixels(source);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 8) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < minX || maxY < minY) return source;
  return cropCanvas(source, minX, minY, maxX - minX + 1, maxY - minY + 1).canvas;
}

/** Bakes every normalized redaction region into the canvas it is given. */
function paintRegions(canvas: HTMLCanvasElement, regions: Region[]): void {
  if (regions.length === 0) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const block = Math.max(4, Math.round(canvas.width * 0.014));
  const blur = Math.max(2, Math.round(canvas.width * 0.008));

  for (const region of regions) {
    const x = Math.max(0, Math.min(canvas.width - 1, Math.round(region.x * canvas.width)));
    const y = Math.max(0, Math.min(canvas.height - 1, Math.round(region.y * canvas.height)));
    const w = Math.max(1, Math.min(canvas.width - x, Math.round(region.w * canvas.width)));
    const h = Math.max(1, Math.min(canvas.height - y, Math.round(region.h * canvas.height)));

    if (region.mode === 'black') {
      ctx.fillStyle = '#000000';
      ctx.fillRect(x, y, w, h);
      continue;
    }
    const patch = cropCanvas(canvas, x, y, w, h);
    applyFilters(patch.canvas, [
      {
        id: region.mode === 'pixelate' ? 'pixelate' : 'blur',
        amount: region.mode === 'pixelate' ? block : blur,
      },
    ]);
    ctx.drawImage(patch.canvas, x, y);
  }
}

const CutoutWorkbench: React.FC<{ mode: CutoutMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState('');
  const { decodedRef, meta: source } = useDecoded(files, setError);
  const previewRef = useRef<HTMLCanvasElement | null>(null);

  const [tolerance, setTolerance] = useState(32);
  const [feather, setFeather] = useState(false);
  const [threshold, setThreshold] = useState(45);
  const [keepColor, setKeepColor] = useState(false);
  const [trim, setTrim] = useState(true);

  const [regionMode, setRegionMode] = useState<RegionMode>('black');
  const [regions, setRegions] = useState<Region[]>([]);
  const [draft, setDraft] = useState<Region | null>(null);
  const draftRef = useRef<Region | null>(null);
  const dragRef = useRef<{ x: number; y: number } | null>(null);
  const idRef = useRef(1);

  const [processing, setProcessing] = useState(false);
  const [results, setResults] = useState<DownloadItem[]>([]);

  const debounced = useDebounced(JSON.stringify({ tolerance, feather, threshold, keepColor, trim }), 180);

  useEffect(() => {
    const canvas = previewRef.current;
    const decoded = decodedRef.current;
    if (!canvas || !decoded || !source) return;
    const settings = JSON.parse(debounced) as {
      tolerance: number; feather: boolean; threshold: number; keepColor: boolean; trim: boolean;
    };
    const scale = Math.min(1, PREVIEW_MAX / source.width);
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);

    if (mode === 'image-redact') {
      ctx.drawImage(decoded.source, 0, 0, width, height);
      paintRegions(canvas, regions);
      return;
    }

    const base = canvasFromImage(decoded, width, height);
    let out: HTMLCanvasElement;
    if (isBgMode(mode)) {
      out = removeBackground(base.canvas, BG_ENGINE[mode], settings.tolerance, settings.feather).canvas;
    } else {
      const ink = extractInk(base.canvas, settings.threshold, settings.keepColor);
      out = settings.trim ? trimInk(ink.canvas) : ink.canvas;
    }
    if (out.width !== width || out.height !== height) {
      canvas.width = out.width;
      canvas.height = out.height;
    }
    ctx.drawImage(out, 0, 0);
  }, [debounced, mode, regions, source]);

  useEffect(() => () => revokeDownloadItems(results), [results]);

  const locate = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(1, Math.max(0, (event.clientX - rect.left) / rect.width)),
      y: Math.min(1, Math.max(0, (event.clientY - rect.top) / rect.height)),
    };
  };

  const startDrag = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = locate(event);
    dragRef.current = point;
    const next: Region = { id: -1, x: point.x, y: point.y, w: 0, h: 0, mode: regionMode };
    draftRef.current = next;
    setDraft(next);
  };

  const moveDrag = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const start = dragRef.current;
    if (!start) return;
    const point = locate(event);
    const next: Region = {
      id: -1, x: Math.min(start.x, point.x), y: Math.min(start.y, point.y),
      w: Math.abs(point.x - start.x), h: Math.abs(point.y - start.y), mode: regionMode,
    };
    draftRef.current = next;
    setDraft(next);
  };

  const endDrag = () => {
    const finished = draftRef.current;
    dragRef.current = null;
    draftRef.current = null;
    setDraft(null);
    if (finished && finished.w > 0.01 && finished.h > 0.01) {
      setRegions((prev) => [...prev, { ...finished, id: idRef.current++ }]);
    }
  };

  const exportPng = async () => {
    const decoded = decodedRef.current;
    if (!decoded || !source) return;
    setProcessing(true);
    setError('');
    try {
      const full = canvasFromImage(decoded, source.width, source.height).canvas;
      let out: HTMLCanvasElement;
      if (mode === 'image-redact') {
        paintRegions(full, regions);
        out = full;
      } else if (isBgMode(mode)) {
        out = removeBackground(full, BG_ENGINE[mode], tolerance, feather).canvas;
      } else {
        const ink = extractInk(full, threshold, keepColor);
        out = trim ? trimInk(ink.canvas) : ink.canvas;
      }
      const bytes = await canvasToBytes(out, 'png');
      revokeDownloadItems(results);
      setResults([createDownloadItem(bytes, `${fileBaseName(files[0].name)}-${mode}.png`, 'image/png')]);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Could not export this image.');
    } finally {
      setProcessing(false);
    }
  };

  const showRedact = mode === 'image-redact';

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
        label="Drop an image"
      />

      {source && (
        <Panel title={META[mode].title} description={META[mode].blurb}>
          <div className="space-y-4">
            <StatGrid
              columns={3}
              items={[
                { label: 'Source', value: dimensionsLabel(source.width, source.height) },
                {
                  label: showRedact ? 'Regions' : isBgMode(mode) ? 'Tolerance' : 'Ink threshold',
                  value: showRedact ? String(regions.length) : String(isBgMode(mode) ? tolerance : threshold),
                },
                { label: 'Export', value: 'PNG · full res' },
              ]}
            />

            {isBgMode(mode) && (
              <div className="space-y-3">
                <Slider label="Colour tolerance" min={5} max={120} value={tolerance} onChange={setTolerance}
                  hint="Raise it until the backdrop disappears, then stop before the subject edges go." />
                <Toggle label="Feather the cut edge" checked={feather} onChange={setFeather}
                  hint="Keeps keyed pixels at 50% alpha instead of fully transparent." />
              </div>
            )}

            {mode === 'signature-extractor' && (
              <Grid2>
                <Slider label="Ink threshold" min={5} max={120} value={threshold} onChange={setThreshold}
                  hint="Higher values keep only the darkest strokes." />
                <div className="space-y-3 pt-1">
                  <Toggle label="Keep original ink colour" checked={keepColor} onChange={setKeepColor} />
                  <Toggle label="Trim to ink" checked={trim} onChange={setTrim} hint="Crops away fully transparent margins." />
                </div>
              </Grid2>
            )}

            {showRedact && (
              <div className="space-y-3">
                <Callout tone="danger">
                  Redaction is destructive on the exported file — the original pixels under each region are gone.
                  Keep the source image if you might need the unredacted version.
                </Callout>
                <Field label="Region treatment for new rectangles" hint="Drag on the preview below to draw one.">
                  <Segmented value={regionMode} onChange={setRegionMode} options={REGION_OPTIONS} ariaLabel="Region treatment" />
                </Field>
                <div className="flex flex-wrap items-center gap-2">
                  <button type="button" onClick={() => setRegions((prev) => prev.slice(0, -1))} disabled={regions.length === 0} className={ICON_BTN}>
                    <Undo2 className="h-3.5 w-3.5" /> Undo
                  </button>
                  <button type="button" onClick={() => setRegions([])} disabled={regions.length === 0} className={ICON_BTN}>
                    <Trash2 className="h-3.5 w-3.5" /> Clear all
                  </button>
                </div>
                {regions.length === 0 ? (
                  <p className="text-[11px] text-[var(--text-muted)]">
                    No regions yet. Every rectangle starts as a black bar and can be switched to pixelate or blur.
                  </p>
                ) : (
                  <ul className="space-y-2">
                    {regions.map((region, index) => (
                      <li key={region.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5">
                        <span className="font-mono text-[11px] text-[var(--text-muted)]">
                          #{index + 1} · {Math.round(region.w * 100)}% × {Math.round(region.h * 100)}%
                        </span>
                        <div className="flex items-center gap-2">
                          <Segmented
                            size="sm"
                            value={region.mode}
                            onChange={(next) => setRegions((prev) => prev.map((item) => (item.id === region.id ? { ...item, mode: next } : item)))}
                            options={REGION_OPTIONS}
                            ariaLabel={`Region ${index + 1} treatment`}
                          />
                          <button type="button" aria-label={`Remove region ${index + 1}`}
                            onClick={() => setRegions((prev) => prev.filter((item) => item.id !== region.id))}
                            className="lk-interactive rounded p-1 text-[var(--text-muted)] hover:bg-[var(--bg-hover)] hover:text-[var(--danger)]">
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>
        </Panel>
      )}

      {source && (
        <Panel
          title="Live preview"
          description={showRedact
            ? 'Drag to draw a region. The canvas updates when you release the pointer.'
            : 'Transparency is shown over a checkerboard, exactly as the PNG will export.'}
          actions={<span className="font-mono text-[11px] text-[var(--text-muted)]">sRGB alpha</span>}
        >
          <div className="rounded-lg border border-[var(--border-subtle)] p-2 text-center" style={CHECKER}>
            <div className="relative inline-block max-w-full">
              <canvas
                ref={previewRef}
                role="img"
                aria-label="Cutout preview"
                className={`block h-auto max-w-full rounded-md ${showRedact ? 'cursor-crosshair' : ''}`}
                style={showRedact ? { touchAction: 'none' } : undefined}
                onPointerDown={showRedact ? startDrag : undefined}
                onPointerMove={showRedact ? moveDrag : undefined}
                onPointerUp={showRedact ? endDrag : undefined}
                onPointerCancel={showRedact ? endDrag : undefined}
              />
              {showRedact && draft && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute border-2 border-[var(--accent)] bg-[var(--accent-soft)]"
                  style={{
                    left: `${draft.x * 100}%`, top: `${draft.y * 100}%`,
                    width: `${draft.w * 100}%`, height: `${draft.h * 100}%`,
                  }}
                />
              )}
            </div>
          </div>
        </Panel>
      )}

      {source && (
        <PrimaryButton onClick={exportPng} busy={processing} icon={<Download className="h-3.5 w-3.5" />} busyLabel="Encoding PNG…">
          Export PNG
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

export const ImageCutoutTools: React.FC<{ mode: CutoutMode }> = ({ mode }) => (
  <CutoutWorkbench key={mode} mode={mode} />
);
