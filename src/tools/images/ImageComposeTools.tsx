import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Combine } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  Callout,
  ColorField,
  ErrorCallout,
  Panel,
  PrimaryButton,
  Segmented,
  Slider,
  StatGrid,
  Toggle,
} from '../../components/ui/Controls';
import {
  canvasToBlob,
  createCanvas,
  decodeImage,
  dimensionsLabel,
  fileBaseName,
  readPixels,
  stitchCanvases,
} from '../../engines/image';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type ComposeMode =
  | 'image-combine'
  | 'image-compare'
  | 'screenshot-stitch-horizontal'
  | 'screenshot-stitch-vertical';

interface Source {
  name: string;
  canvas: HTMLCanvasElement;
}

/** High-quality contain-fit of a source canvas onto a background. */
function fitCanvas(source: HTMLCanvasElement, width: number, height: number): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(width, height, true);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const scale = Math.min(width / source.width, height / source.height);
  const w = source.width * scale;
  const h = source.height * scale;
  ctx.drawImage(source, (width - w) / 2, (height - h) / 2, w, h);
  return canvas;
}

/** Cover-fit and centre-crop so two images of different shapes line up pixel-for-pixel. */
function coverCanvas(source: HTMLCanvasElement, width: number, height: number): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(width, height, true);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  const scale = Math.max(width / source.width, height / source.height);
  const w = source.width * scale;
  const h = source.height * scale;
  ctx.drawImage(source, (width - w) / 2, (height - h) / 2, w, h);
  return canvas;
}

const CanvasPreview: React.FC<{ canvas: HTMLCanvasElement | null; maxHeight?: number }> = ({
  canvas,
  maxHeight = 420,
}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = ref.current;
    if (!target || !canvas) return;
    target.width = canvas.width;
    target.height = canvas.height;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(canvas, 0, 0);
  }, [canvas]);
  if (!canvas) return null;
  return (
    <canvas
      ref={ref}
      className="mx-auto h-auto w-auto max-w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
      style={{ maxHeight }}
    />
  );
};

function diffSummary(a: HTMLCanvasElement, b: HTMLCanvasElement): { mean: number; pct: number } {
  const dataA = readPixels(a).data;
  const dataB = readPixels(b).data;
  const total = a.width * a.height;
  // Sample large images on a grid so a 20 MP compare does not stall the tab.
  const step = Math.max(1, Math.floor(Math.sqrt(total / 250_000)));
  let sum = 0;
  let count = 0;
  let differing = 0;
  for (let y = 0; y < a.height; y += step) {
    for (let x = 0; x < a.width; x += step) {
      const i = (y * a.width + x) * 4;
      const dr = Math.abs(dataA[i] - dataB[i]);
      const dg = Math.abs(dataA[i + 1] - dataB[i + 1]);
      const db = Math.abs(dataA[i + 2] - dataB[i + 2]);
      sum += dr + dg + db;
      count += 1;
      if (Math.max(dr, dg, db) > 16) differing += 1;
    }
  }
  return count === 0 ? { mean: 0, pct: 0 } : { mean: sum / (count * 3), pct: (differing / count) * 100 };
}

export const ImageComposeTools: React.FC<{ mode: ComposeMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [sources, setSources] = useState<Source[]>([]);
  const [decoding, setDecoding] = useState(false); const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]); const [busy, setBusy] = useState(false);

  const [direction, setDirection] = useState<'horizontal' | 'vertical'>(
    mode === 'screenshot-stitch-vertical' ? 'vertical' : 'horizontal'
  );
  const [gap, setGap] = useState(16); const [background, setBackground] = useState('#ffffff');
  const [equalise, setEqualise] = useState(false); const [wipe, setWipe] = useState(50);
  const [swapped, setSwapped] = useState(false);

  const [preview, setPreview] = useState<HTMLCanvasElement | null>(null);
  const [comparePair, setComparePair] = useState<{ top: HTMLCanvasElement; bottom: HTMLCanvasElement } | null>(null); const [comparePreview, setComparePreview] = useState<HTMLCanvasElement | null>(null);
  const [diff, setDiff] = useState<{ mean: number; pct: number } | null>(null);

  const isStitch = mode === 'screenshot-stitch-horizontal' || mode === 'screenshot-stitch-vertical';
  const shown = mode === 'image-compare' ? comparePreview : preview;
  const fileSetKey = files
    .map((file) => `${file.name}:${file.size}:${file.lastModified}`)
    .sort()
    .join('|');

  useEffect(() => () => revokeDownloadItems(results), [results]);

  useEffect(() => {
    if (mode === 'screenshot-stitch-vertical') setDirection('vertical');
    else if (mode === 'screenshot-stitch-horizontal') setDirection('horizontal');
    setResults([]);
  }, [mode]);

  const handleFiles = (next: File[]) => {
    setResults([]);
    setSources([]);
    setError('');
    const ordered = isStitch
      ? [...next].sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      : next;
    setFiles(mode === 'image-compare' ? ordered.slice(0, 2) : ordered);
  };

  useEffect(() => {
    let cancelled = false;
    setSources([]);
    setError('');
    if (files.length === 0) {
      setDecoding(false);
      return;
    }
    setDecoding(true);
    void (async () => {
      const next: Source[] = [];
      const failed: string[] = [];
      for (const file of files) {
        try {
          const decoded = await decodeImage(file);
          try {
            const { canvas, ctx } = createCanvas(decoded.width, decoded.height, true);
            ctx.drawImage(decoded.source, 0, 0);
            next.push({ name: file.name, canvas });
          } finally {
            decoded.close();
          }
        } catch {
          failed.push(file.name);
        }
      }
      if (cancelled) return;
      setSources(next);
      setDecoding(false);
      if (failed.length > 0) setError(`Could not decode: ${failed.join(', ')}`);
    })();
    return () => {
      cancelled = true;
    };
  }, [fileSetKey]);

  useEffect(() => {
    setPreview(null);
    if (sources.length < 2 || mode === 'image-compare') return;
    try {
      const dir = direction;
      const canvases = sources.map((source) => {
        if (!equalise) return source.canvas;
        if (dir === 'horizontal') {
          const height = Math.min(...sources.map((s) => s.canvas.height));
          return fitCanvas(source.canvas, Math.round((source.canvas.width * height) / source.canvas.height), height);
        }
        const width = Math.min(...sources.map((s) => s.canvas.width));
        return fitCanvas(source.canvas, width, Math.round((source.canvas.height * width) / source.canvas.width));
      });
      setPreview(stitchCanvases(canvases, dir, gap, background).canvas);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not compose the images.');
    }
  }, [sources, mode, direction, gap, background, equalise]);

  useEffect(() => {
    setComparePair(null);
    setDiff(null);
    if (mode !== 'image-compare' || sources.length < 2) return;
    try {
      const [first, second] = sources;
      const width = Math.min(first.canvas.width, second.canvas.width);
      const height = Math.min(first.canvas.height, second.canvas.height);
      const a = coverCanvas(first.canvas, width, height);
      const b = coverCanvas(second.canvas, width, height);
      setComparePair(swapped ? { top: b, bottom: a } : { top: a, bottom: b });
      setDiff(diffSummary(a, b));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not build the comparison.');
    }
  }, [sources, mode, swapped]);

  useEffect(() => {
    setComparePreview(null);
    if (!comparePair) return;
    const { top, bottom } = comparePair;
    const { canvas, ctx } = createCanvas(top.width, top.height, true);
    ctx.drawImage(bottom, 0, 0);
    const cut = Math.round((top.width * wipe) / 100);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, cut, top.height);
    ctx.clip();
    ctx.drawImage(top, 0, 0);
    ctx.restore();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
    ctx.fillRect(Math.max(0, cut - 1), 0, 2, top.height);
    setComparePreview(canvas);
  }, [comparePair, wipe]);

  const move = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= files.length) return;
    setFiles((prev) => {
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
    setSources((prev) => {
      if (prev.length !== files.length) return prev;
      const next = [...prev];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const exportPng = async () => {
    if (!shown) return;
    setBusy(true);
    setError('');
    try {
      const blob = await canvasToBlob(shown, 'png');
      const base = sources[0] ? fileBaseName(sources[0].name) : 'composition';
      setResults([createDownloadItem(blob, `${base}-${mode}.png`, 'image/png')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PNG export failed.');
    } finally {
      setBusy(false);
    }
  };

  const modeTitle =
    mode === 'image-combine'
      ? 'Combine images'
      : mode === 'image-compare'
        ? 'Compare images'
        : mode === 'screenshot-stitch-horizontal'
          ? 'Stitch screenshots horizontally'
          : 'Stitch screenshots vertically';

  return (
    <div className="space-y-4">
      <Panel
        title={modeTitle}
        description={
          isStitch
            ? 'Screenshots are stitched in filename order. Use the arrows to override that order.'
            : mode === 'image-compare'
              ? 'Both images are cover-fitted to a shared canvas so the pixels line up under the wipe.'
              : 'Two or more images are laid out side by side or stacked, with an optional uniform size.'
        }
      >
        <FileDropzone
          files={files}
          onFilesChange={handleFiles}
          accept="image/*"
          multiple
          label={mode === 'image-compare' ? 'Drop two images' : 'Drop images to compose'}
          hint={
            mode === 'image-compare'
              ? 'The first image is the "top" layer of the wipe. Everything stays on this device.'
              : 'PNG, JPEG, WebP, AVIF, GIF and SVG all decode locally.'
          }
        />
        {decoding && (
          <p className="mt-3 text-xs text-[var(--text-muted)]">
            Decoding {files.length} {files.length === 1 ? 'image' : 'images'}…
          </p>
        )}
        {files.length < 2 && files.length > 0 && (
          <div className="mt-3">
            <Callout tone="info">Add at least two images to build this composition.</Callout>
          </div>
        )}
        {files.length > 1 && (
          <ul className="mt-3 divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            {files.map((file, index) => (
              <li key={`${file.name}-${file.size}-${index}`} className="flex items-center gap-2 px-3 py-2 text-xs">
                <span className="w-5 shrink-0 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                  {index + 1}
                </span>
                <span className="min-w-0 flex-1 truncate font-medium text-[var(--text-primary)]">{file.name}</span>
                {isStitch && (
                  <span className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={`Move ${file.name} up`}
                      disabled={index === 0 || decoding}
                      onClick={() => move(index, -1)}
                      className="lk-interactive rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:border-[var(--border-strong)] disabled:opacity-30"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Move ${file.name} down`}
                      disabled={index === files.length - 1 || decoding}
                      onClick={() => move(index, 1)}
                      className="lk-interactive rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:border-[var(--border-strong)] disabled:opacity-30"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </span>
                )}
              </li>
            ))}
          </ul>
        )}
      </Panel>

      {mode !== 'image-compare' ? (
        <Panel title="Layout" description="Gap, background and alignment are applied to the stitched canvas.">
          <div className="space-y-4">
            {mode === 'image-combine' && (
              <Segmented
                ariaLabel="Composition direction"
                value={direction}
                onChange={setDirection}
                options={[
                  { id: 'horizontal', label: 'Side by side' },
                  { id: 'vertical', label: 'Stacked' },
                ]}
              />
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <Slider
                label="Gap between images"
                value={gap}
                onChange={setGap}
                min={0}
                max={96}
                unit=" px"
              />
              <ColorField label="Background" value={background} onChange={setBackground} />
            </div>
            <Toggle
              label={direction === 'horizontal' ? 'Equalise heights' : 'Equalise widths'}
              checked={equalise}
              onChange={setEqualise}
              hint={
                direction === 'horizontal'
                  ? 'Scales every image to the shortest height before stitching.'
                  : 'Scales every image to the narrowest width before stitching.'
              }
            />
          </div>
        </Panel>
      ) : (
        <Panel title="Wipe comparison" description="The top image is clipped by the slider; the summary is measured on the fitted pair.">
          <div className="space-y-4">
            <Slider label="Wipe position" value={wipe} onChange={setWipe} min={0} max={100} unit="%" />
            <Toggle
              label="Swap the top and bottom image"
              checked={swapped}
              onChange={setSwapped}
              hint="Useful when you want the changed version on the left."
            />
            {diff && sources.length >= 2 && (
              <StatGrid
                columns={3}
                items={[
                  { label: 'Mean channel difference', value: diff.mean.toFixed(1), hint: '0–255 per channel' },
                  { label: 'Pixels differing > 16', value: `${diff.pct.toFixed(1)}%`, hint: 'Any channel' },
                  {
                    label: 'Compared size',
                    value: comparePair ? `${comparePair.top.width} × ${comparePair.top.height}` : '—',
                    hint: 'Shared cover crop',
                  },
                ]}
              />
            )}
            <Callout>
              The diff is sampled on a coarse grid for large images; it is a visual signal, not a forensic image hash.
            </Callout>
          </div>
        </Panel>
      )}

      <Panel
        title="Preview & export"
        description={shown ? dimensionsLabel(shown.width, shown.height) : 'Build a composition to see the preview.'}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isStitch && (
              <button
                type="button"
                disabled={decoding}
                onClick={() => {
                  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name, undefined, { numeric: true });
                  setFiles((prev) => [...prev].sort(byName)); setSources((prev) => [...prev].sort(byName));
                }}
                className="lk-interactive inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:opacity-30"
              >
                <Combine className="h-3.5 w-3.5" />
                Sort by filename
              </button>
            )}
            <PrimaryButton onClick={exportPng} disabled={!shown} busy={busy} busyLabel="Encoding…">
              Export PNG
            </PrimaryButton>
          </div>
        }
      >
        <div className="space-y-3">
          {shown ? (
            <CanvasPreview canvas={shown} />
          ) : (
            <div className="flex min-h-40 items-center justify-center rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 text-center text-xs text-[var(--text-muted)]">
              {mode === 'image-compare'
                ? 'Add two images — the wipe preview appears here.'
                : 'Add two or more images — the stitched preview appears here.'}
            </div>
          )}
          {shown && (
            <StatGrid
              columns={2}
              items={[
                { label: 'Output', value: `${shown.width} × ${shown.height} px` },
                { label: 'Sources', value: `${sources.length}`, hint: `${gap}px gap · ${background}` },
              ]}
            />
          )}
        </div>
      </Panel>

      <ErrorCallout message={error} />

      <ResultBar
        items={results}
        onClear={() => setResults([])}
        summary={`${modeTitle} · PNG`}
        zipName="localkit-composed.zip"
      />
    </div>
  );
};
