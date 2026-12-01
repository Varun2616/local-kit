import React, { useEffect, useState } from 'react';
import { FileOutput } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  Callout,
  ErrorCallout,
  Field,
  Grid2,
  NumberField,
  Panel,
  PrimaryButton,
  Slider,
  StatGrid,
  Toggle,
  useObjectUrl,
} from '../../components/ui/Controls';
import {
  FORMAT_EXT,
  FORMAT_MIME,
  canvasFromImage,
  canvasToBlob,
  decodeImage,
  dimensionsLabel,
  fileBaseName,
  flattenOnto,
  resizeCanvas,
  supportsFormat,
  type RasterFormat,
} from '../../engines/image';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';
import { formatBytes, formatDelta } from '../../utils/format';

export type ConvertMode =
  | 'image-convert'
  | 'image-optimizer'
  | 'image-compress'
  | 'batch-compress'
  | 'batch-convert'
  | 'jpg-to-png'
  | 'png-to-jpg'
  | 'png-to-webp'
  | 'webp-to-png'
  | 'webp-to-jpg'
  | 'jpg-to-webp'
  | 'avif-to-png'
  | 'avif-to-jpg'
  | 'bmp-to-png';

const FORMAT_ORDER: RasterFormat[] = ['png', 'jpeg', 'webp', 'avif'];
const FORMAT_LABEL: Record<RasterFormat, string> = { png: 'PNG', jpeg: 'JPEG', webp: 'WebP', avif: 'AVIF' };

const FIXED_TARGET: Partial<Record<ConvertMode, RasterFormat>> = {
  'jpg-to-png': 'png',
  'png-to-jpg': 'jpeg',
  'png-to-webp': 'webp',
  'webp-to-png': 'png',
  'webp-to-jpg': 'jpeg',
  'jpg-to-webp': 'webp',
  'avif-to-png': 'png',
  'avif-to-jpg': 'jpeg',
  'bmp-to-png': 'png',
};

const BATCH_MODES: readonly ConvertMode[] = ['image-compress', 'batch-compress', 'batch-convert'];
const RESIZE_MODES: readonly ConvertMode[] = ['image-compress', 'batch-compress', 'image-optimizer'];

interface ConvertRow {
  name: string;
  outName: string;
  before: number;
  after: number;
  width: number;
  height: number;
}

interface ResizeConfig {
  maxWidth: number;
  maxHeight: number;
  onlyShrink: boolean;
}

function defaultFormat(mode: ConvertMode): RasterFormat {
  const fixed = FIXED_TARGET[mode];
  if (fixed) return fixed;
  return mode === 'image-compress' || mode === 'batch-compress' || mode === 'image-optimizer' ? 'webp' : 'png';
}

function sourceLabel(mode: ConvertMode): string {
  if (!FIXED_TARGET[mode]) return 'Any image';
  const from = mode.split('-to-')[0];
  if (from === 'jpg') return 'JPG';
  if (from === 'webp') return 'WebP';
  return from.toUpperCase();
}

function acceptFor(mode: ConvertMode): string {
  switch (mode.split('-to-')[0]) {
    case 'jpg':
      return 'image/jpeg,.jpg,.jpeg';
    case 'png':
      return 'image/png,.png';
    case 'webp':
      return 'image/webp,.webp';
    case 'avif':
      return 'image/avif,.avif';
    case 'bmp':
      return 'image/bmp,.bmp';
    default:
      return 'image/*';
  }
}

function scaledSize(width: number, height: number, config: ResizeConfig): { width: number; height: number } {
  const ratio = Math.min(config.maxWidth / width, config.maxHeight / height);
  const scale = config.onlyShrink ? Math.min(1, ratio) : ratio;
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

async function convertOne(
  file: File,
  target: RasterFormat,
  quality: number,
  resize: ResizeConfig | null
): Promise<{ item: DownloadItem; row: ConvertRow }> {
  const decoded = await decodeImage(file);
  try {
    const size = resize ? scaledSize(decoded.width, decoded.height, resize) : { width: decoded.width, height: decoded.height };
    const scaled = resize
      ? resizeCanvas(decoded, { width: size.width, height: size.height, fit: 'fill' }).canvas
      : canvasFromImage(decoded, size.width, size.height).canvas;
    // JPEG has no alpha channel — composite onto white instead of letting the encoder pick black.
    const canvas = target === 'jpeg' ? flattenOnto(scaled, '#ffffff').canvas : scaled;
    const blob = await canvasToBlob(canvas, target, quality);
    const outName = `${fileBaseName(file.name)}-${target}.${FORMAT_EXT[target]}`;
    const item = createDownloadItem(blob, outName, FORMAT_MIME[target]);
    return {
      item,
      row: { name: file.name, outName, before: file.size, after: item.size, width: canvas.width, height: canvas.height },
    };
  } finally {
    decoded.close();
  }
}

export const ImageConvertTools: React.FC<{ mode: ConvertMode }> = ({ mode }) => {
  const fixedTarget = FIXED_TARGET[mode];
  const isBatch = BATCH_MODES.includes(mode);
  const showResize = RESIZE_MODES.includes(mode);
  const isOptimizer = mode === 'image-optimizer';

  const [support] = useState(() => ({
    png: supportsFormat('png'),
    jpeg: supportsFormat('jpeg'),
    webp: supportsFormat('webp'),
    avif: supportsFormat('avif'),
  }));
  const [format, setFormat] = useState<RasterFormat>(() => defaultFormat(mode));
  const [quality, setQuality] = useState(0.85);
  const [resizeEnabled, setResizeEnabled] = useState(false);
  const [maxWidth, setMaxWidth] = useState(1920);
  const [maxHeight, setMaxHeight] = useState(1920);
  const [onlyShrink, setOnlyShrink] = useState(true);

  const [files, setFiles] = useState<File[]>([]);
  const [size, setSize] = useState<{ width: number; height: number } | null>(null);
  const [rows, setRows] = useState<ConvertRow[]>([]);
  const [results, setResults] = useState<DownloadItem[]>([]);
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);

  const previewUrl = useObjectUrl(isBatch ? null : files[0] ?? null);
  const target = fixedTarget ?? format;
  const targetSupported = support[target];
  const showPicker = !fixedTarget;
  const showQuality = target !== 'png';

  useEffect(() => {
    setFormat(defaultFormat(mode));
  }, [mode]);

  useEffect(() => {
    return () => revokeDownloadItems(results);
  }, [results]);

  useEffect(() => {
    // Dimensions of the first file also drive the batch resize prediction.
    const file = files[0];
    setSize(null);
    if (!file) return;
    let cancelled = false;
    void (async () => {
      try {
        const decoded = await decodeImage(file);
        try {
          if (!cancelled) setSize({ width: decoded.width, height: decoded.height });
        } finally {
          decoded.close();
        }
      } catch {
        if (!cancelled) setSize(null);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [files, isBatch]);

  const handleFiles = (next: File[]) => {
    revokeDownloadItems(results);
    setResults([]);
    setRows([]);
    setError('');
    setFiles(next);
  };

  const resizedPreview =
    showResize && resizeEnabled && size ? scaledSize(size.width, size.height, { maxWidth, maxHeight, onlyShrink }) : null;

  const run = async () => {
    if (files.length === 0 || !targetSupported) return;
    setProcessing(true);
    setError('');
    setRows([]);
    revokeDownloadItems(results);
    setResults([]);
    setProgress({ done: 0, total: files.length });
    const next: DownloadItem[] = [];
    const nextRows: ConvertRow[] = [];
    const resize: ResizeConfig | null = showResize && resizeEnabled ? { maxWidth, maxHeight, onlyShrink } : null;
    try {
      // Sequential on purpose: one decode + one encode alive at a time.
      for (const file of files) {
        const { item, row } = await convertOne(file, target, quality, resize);
        next.push(item);
        nextRows.push(row);
        setProgress({ done: nextRows.length, total: files.length });
      }
      setRows(nextRows);
      setResults(next);
    } catch (e) {
      revokeDownloadItems(next);
      setError(e instanceof Error ? e.message : 'Conversion failed.');
    } finally {
      setProcessing(false);
      setProgress(null);
    }
  };

  const actionLabel = isOptimizer
    ? 'Optimize & export'
    : mode === 'image-compress' || mode === 'batch-compress'
      ? 'Compress & export'
      : `Convert to ${FORMAT_LABEL[target]}`;
  const avifUnavailable = showPicker && !support.avif;

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={handleFiles}
        accept={acceptFor(mode)}
        multiple={isBatch}
        label={
          isBatch
            ? mode === 'batch-convert' ? 'Drop images to convert' : 'Drop images to compress'
            : fixedTarget ? `Drop a ${sourceLabel(mode)} image` : isOptimizer ? 'Drop an image to optimize' : 'Drop an image to convert'
        }
        hint={isBatch
          ? `Each file gets its own ${FORMAT_LABEL[target]} output — processed one at a time to keep RAM low.`
          : 'PNG, JPEG, WebP, AVIF and BMP are decoded locally in your browser.'}
      />

      {files.length > 0 && (
        <>
          {!isBatch && (
            <Panel
              title="Source preview"
              description={size ? dimensionsLabel(size.width, size.height) : 'Reading image dimensions…'}
              actions={
                <span className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">
                  {sourceLabel(mode)} → {FORMAT_LABEL[target]}
                </span>
              }
            >
              <div className="flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
                {previewUrl ? (
                  <img src={previewUrl} alt={files[0].name} className="max-h-64 w-auto max-w-full rounded object-contain" />
                ) : (
                  <p className="py-8 text-xs text-[var(--text-muted)]">Building preview…</p>
                )}
              </div>
            </Panel>
          )}

          <div className={`grid gap-4 ${showResize ? 'lg:grid-cols-2' : ''}`}>
            <Panel
              title="Output format"
              description={fixedTarget
                ? 'This tool only converts one direction.'
                : isBatch ? `${files.length} files → one ${FORMAT_LABEL[target]} each` : `Encode as ${FORMAT_LABEL[target]}`}
            >
              <div className="space-y-3">
                {showPicker ? (
                  <Field label="Format" hint="Greyed-out formats cannot be encoded by this browser — no silent fallback is used.">
                    <div className="flex flex-wrap gap-1.5">
                      {FORMAT_ORDER.map((id) => {
                        const active = target === id;
                        const available = support[id];
                        return (
                          <button
                            key={id}
                            type="button"
                            disabled={!available}
                            aria-pressed={active}
                            title={available ? undefined : `${FORMAT_LABEL[id]} encoding is not available in this browser.`}
                            onClick={() => setFormat(id)}
                            className={[
                              'lk-interactive rounded-lg border px-3 py-1.5 text-xs font-medium',
                              active
                                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
                              available ? '' : 'cursor-not-allowed opacity-40',
                            ].join(' ')}
                          >
                            {FORMAT_LABEL[id]}
                          </button>
                        );
                      })}
                    </div>
                  </Field>
                ) : (
                  <Field label="Format" hint="Locked by this tool — pick another converter to change direction.">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-1.5 text-xs font-medium text-[var(--accent)]">
                        {FORMAT_LABEL[target]}
                      </span>
                      <span className="font-mono text-[11px] text-[var(--text-muted)]">{sourceLabel(mode)} in · {FORMAT_LABEL[target]} out</span>
                    </div>
                  </Field>
                )}

                {showQuality ? (
                  <Slider
                    label={`${FORMAT_LABEL[target]} quality`}
                    value={Math.round(quality * 100)}
                    onChange={(value) => setQuality(value / 100)}
                    min={50}
                    max={100}
                    step={1}
                    unit="%"
                    hint={target === 'avif' ? 'AVIF keeps detail at lower quality than JPEG, but encoding is slower.' : 'Lower quality means smaller files.'}
                  />
                ) : (
                  <p className="text-[11px] text-[var(--text-muted)]">PNG is lossless — the quality slider does not apply.</p>
                )}

                {target === 'jpeg' && <p className="text-[11px] text-[var(--text-muted)]">Transparent areas are flattened onto white for JPEG.</p>}

                {(!targetSupported || avifUnavailable) && (
                  <Callout tone={targetSupported ? 'info' : 'warn'}>
                    {targetSupported
                      ? 'AVIF encoding is unavailable in this browser, so AVIF is greyed out above. LocalKit never substitutes PNG behind your back.'
                      : `This browser cannot encode ${FORMAT_LABEL[target]}. Choose an available format — LocalKit will not quietly substitute PNG.`}
                  </Callout>
                )}
              </div>
            </Panel>

            {showResize && (
              <Panel title="Resize before encoding" description="Shrinking pixels first is the cheapest way to cut bytes.">
                <div className="space-y-3">
                  <Toggle
                    label="Resize before encoding"
                    checked={resizeEnabled}
                    onChange={setResizeEnabled}
                    hint="Applied to every file in this run."
                  />
                  {resizeEnabled ? (
                    <>
                      <Grid2>
                        <NumberField label="Max width" value={maxWidth} onChange={setMaxWidth} min={16} max={20000} unit="px" />
                        <NumberField label="Max height" value={maxHeight} onChange={setMaxHeight} min={16} max={20000} unit="px" />
                      </Grid2>
                      <Toggle
                        label="Only shrink"
                        checked={onlyShrink}
                        onChange={setOnlyShrink}
                        hint="Off: images smaller than the box are enlarged."
                      />
                      {resizedPreview && (
                        <p className="text-[11px] text-[var(--text-muted)]">
                          {isBatch ? 'First file' : 'This image'} becomes {resizedPreview.width} × {resizedPreview.height} px.
                        </p>
                      )}
                    </>
                  ) : (
                    <p className="text-[11px] text-[var(--text-muted)]">Original pixel size is encoded unchanged.</p>
                  )}
                </div>
              </Panel>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <PrimaryButton
              onClick={run}
              disabled={files.length === 0 || !targetSupported}
              busy={processing}
              busyLabel={progress ? `Processing ${progress.done}/${progress.total}…` : 'Processing…'}
              icon={<FileOutput className="h-3.5 w-3.5" />}
            >
              {actionLabel}
            </PrimaryButton>
            <p className="text-[11px] text-[var(--text-muted)]">
              {files.length} {files.length === 1 ? 'file' : 'files'} · {FORMAT_LABEL[target]} output · files processed sequentially
            </p>
          </div>

          {isOptimizer && rows.length === 1 && (
            <Panel title="Optimization report" description="Measured on the encoded output, not estimated.">
              <StatGrid
                columns={4}
                items={[
                  { label: 'Original', value: formatBytes(rows[0].before) },
                  { label: 'Optimized', value: formatBytes(rows[0].after) },
                  { label: 'Change', value: formatDelta(rows[0].before, rows[0].after), hint: 'negative = smaller' },
                  { label: 'Output', value: `${rows[0].width}×${rows[0].height}` },
                ]}
              />
            </Panel>
          )}

          {isBatch && rows.length > 0 && (
            <Panel title="Batch report" description={`${rows.length} ${rows.length === 1 ? 'output' : 'outputs'} encoded one after another.`}>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
                    <tr>
                      <th className="py-1.5 pr-3 font-medium">Input</th>
                      <th className="py-1.5 pr-3 font-medium">Output</th>
                      <th className="py-1.5 pr-3 font-medium">Before</th>
                      <th className="py-1.5 pr-3 font-medium">After</th>
                      <th className="py-1.5 font-medium">Change</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {rows.map((row, index) => (
                      <tr key={`${row.outName}-${index}`}>
                        <td className="max-w-[200px] truncate py-1.5 pr-3 text-[var(--text-primary)]">{row.name}</td>
                        <td className="max-w-[200px] truncate py-1.5 pr-3 font-mono text-[11px] text-[var(--text-secondary)]">{row.outName}</td>
                        <td className="py-1.5 pr-3 font-mono tabular-nums text-[var(--text-secondary)]">{formatBytes(row.before)}</td>
                        <td className="py-1.5 pr-3 font-mono tabular-nums text-[var(--text-primary)]">{formatBytes(row.after)}</td>
                        <td className="py-1.5 font-mono tabular-nums text-[var(--text-secondary)]">{formatDelta(row.before, row.after)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>
          )}
        </>
      )}

      <ErrorCallout message={error} />

      <ResultBar
        items={results}
        sourceBytes={isBatch ? files.reduce((sum, file) => sum + file.size, 0) : files[0]?.size}
        zipName={`${mode}-export.zip`}
        summary={isBatch ? `One ${FORMAT_LABEL[target]} file per input.` : undefined}
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }}
      />
    </div>
  );
};
