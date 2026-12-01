import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Download, Plus, Trash2 } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  ColorField,
  ErrorCallout,
  Grid2,
  Panel,
  PrimaryButton,
  SelectField,
  Slider,
  StatGrid,
  Toggle,
  useDebounced,
} from '../../components/ui/Controls';
import {
  applyFilters,
  canvasFromImage,
  canvasToBytes,
  decodeImage,
  dimensionsLabel,
  fileBaseName,
  type DecodedImage,
  type FilterId,
  type FilterStep,
} from '../../engines/image';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type FilterMode =
  | 'image-filters' | 'image-effects' | 'grayscale-image' | 'sepia-filter' | 'invert-image'
  | 'blur-image' | 'sharpen-image' | 'emboss-image' | 'edge-detection' | 'threshold-image'
  | 'posterize-image' | 'solarize-image' | 'halftone-generator' | 'hue-shift' | 'gamma-correction'
  | 'vignette-effect' | 'film-grain' | 'image-pixelate' | 'duotone-generator' | 'colorize-image'
  | 'photo-to-sketch';

const PREVIEW_MAX = 900;

type SingleMode = Exclude<FilterMode, 'image-filters' | 'image-effects'>;

const FILTER_LABEL: Record<FilterId, string> = {
  grayscale: 'Grayscale', sepia: 'Sepia', invert: 'Invert', threshold: 'Threshold',
  posterize: 'Posterize', solarize: 'Solarize', gamma: 'Gamma',
  'brightness-contrast': 'Brightness / Contrast', saturate: 'Saturate', 'hue-rotate': 'Hue Rotate',
  duotone: 'Duotone', vignette: 'Vignette', grain: 'Film Grain', blur: 'Blur',
  sharpen: 'Sharpen', emboss: 'Emboss', edge: 'Edge Detection', pixelate: 'Pixelate',
  halftone: 'Halftone', sketch: 'Photo to Sketch', tint: 'Tint', colorize: 'Colorize',
};

const FILTER_ADD_ORDER: FilterId[] = [
  'grayscale', 'sepia', 'invert', 'brightness-contrast', 'saturate', 'hue-rotate', 'gamma',
  'threshold', 'posterize', 'solarize', 'duotone', 'colorize', 'tint', 'vignette', 'grain',
  'blur', 'sharpen', 'emboss', 'edge', 'pixelate', 'halftone', 'sketch',
];

const SINGLE: Record<SingleMode, FilterId> = {
  'grayscale-image': 'grayscale', 'sepia-filter': 'sepia', 'invert-image': 'invert',
  'blur-image': 'blur', 'sharpen-image': 'sharpen', 'emboss-image': 'emboss',
  'edge-detection': 'edge', 'threshold-image': 'threshold', 'posterize-image': 'posterize',
  'solarize-image': 'solarize', 'halftone-generator': 'halftone', 'hue-shift': 'hue-rotate',
  'gamma-correction': 'gamma', 'vignette-effect': 'vignette', 'film-grain': 'grain',
  'image-pixelate': 'pixelate', 'duotone-generator': 'duotone', 'colorize-image': 'colorize',
  'photo-to-sketch': 'sketch',
};

const BASE = { amount: 50, color: '#1b2a4a', secondary: '#f4d58d', size: 0 };
const OVERRIDES: Partial<Record<FilterId, Partial<typeof BASE>>> = {
  blur: { amount: 8 }, sharpen: { amount: 60 }, threshold: { amount: 128 },
  posterize: { amount: 5 }, solarize: { amount: 128 }, gamma: { amount: 1 },
  'brightness-contrast': { amount: 0, size: 20 }, saturate: { amount: 110 },
  'hue-rotate': { amount: 30 }, duotone: { color: '#0b1020', secondary: '#f4d58d' },
  colorize: { color: '#e0a35c', secondary: '#1b2a4a' }, tint: { amount: 45, color: '#2563eb' },
  vignette: { amount: 60 }, grain: { amount: 25 }, pixelate: { amount: 12 }, halftone: { amount: 6 },
};
const defaultsFor = (id: FilterId) => {
  const override = OVERRIDES[id];
  return {
    amount: override?.amount ?? BASE.amount,
    color: override?.color ?? BASE.color,
    secondary: override?.secondary ?? BASE.secondary,
    size: override?.size ?? BASE.size,
  };
};

interface Draft {
  key: string; enabled: boolean; id: FilterId;
  amount: number; color: string; secondary: string; size: number;
}

let uid = 0;
const makeDraft = (id: FilterId): Draft => ({ key: `f${uid++}`, enabled: true, id, ...defaultsFor(id) });
const toStep = ({ id, amount, color, secondary, size }: Draft): FilterStep =>
  ({ id, amount, color, secondary, size });

const ICON_BTN =
  'lk-interactive rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-30';

const ADD_BTN =
  'lk-interactive inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]';

/** Renders exactly the controls a given filter reads from its FilterStep. */
const ParamFields: React.FC<{ draft: Draft; onChange: (patch: Partial<Draft>) => void }> = ({
  draft,
  onChange,
}) => {
  const amount = (label: string, min: number, max: number, step = 1, unit = '') => (
    <Slider label={label} min={min} max={max} step={step} unit={unit} value={draft.amount}
      onChange={(value) => onChange({ amount: value })} />
  );
  switch (draft.id) {
    case 'blur': return amount('Blur radius', 1, 30, 1, ' px');
    case 'sharpen': return amount('Sharpening amount', 0, 200, 5, '%');
    case 'threshold': return amount('Threshold', 5, 250);
    case 'posterize': return amount('Levels', 2, 16, 1, ' levels');
    case 'solarize': return amount('Solarize above', 10, 250);
    case 'gamma': return amount('Gamma', 0.2, 3, 0.05);
    case 'hue-rotate': return amount('Rotation', -180, 180, 1, '°');
    case 'pixelate': return amount('Block size', 2, 60, 1, ' px');
    case 'halftone': return amount('Dot cell size', 3, 24, 1, ' px');
    case 'vignette': return amount('Strength', 0, 100, 1, '%');
    case 'grain': return amount('Grain amount', 0, 100, 1, '%');
    case 'saturate': return amount('Saturation', 0, 250, 5, '%');
    case 'brightness-contrast':
      return (
        <Grid2>
          <Slider label="Brightness" min={-100} max={100} value={draft.amount}
            onChange={(value) => onChange({ amount: value })} />
          <Slider label="Contrast" min={-100} max={100} value={draft.size}
            onChange={(value) => onChange({ size: value })} />
        </Grid2>
      );
    case 'duotone':
      return (
        <Grid2>
          <ColorField label="Shadows" value={draft.color} onChange={(color) => onChange({ color })} />
          <ColorField label="Highlights" value={draft.secondary} onChange={(secondary) => onChange({ secondary })} />
        </Grid2>
      );
    case 'colorize':
      return (
        <Grid2>
          <ColorField label="Highlights" value={draft.color} onChange={(color) => onChange({ color })} />
          <ColorField label="Shadows" value={draft.secondary} onChange={(secondary) => onChange({ secondary })} />
        </Grid2>
      );
    case 'tint':
      return (
        <Grid2>
          <ColorField label="Tint colour" value={draft.color} onChange={(color) => onChange({ color })} />
          <Slider label="Tint strength" min={0} max={100} unit="%" value={draft.amount}
            onChange={(value) => onChange({ amount: value })} />
        </Grid2>
      );
    default:
      return (
        <p className="text-[11px] text-[var(--text-muted)]">
          {FILTER_LABEL[draft.id]} runs a fixed recipe — no parameters to tune.
        </p>
      );
  }
};

const FilterWorkbench: React.FC<{ mode: FilterMode; spec: FilterId | null }> = ({ mode, spec }) => {
  const isPipeline = spec === null;
  const [files, setFiles] = useState<File[]>([]);
  const [source, setSource] = useState<{ width: number; height: number } | null>(null);
  const decodedRef = useRef<DecodedImage | null>(null);
  const previewRef = useRef<HTMLCanvasElement | null>(null);
  const [steps, setSteps] = useState<Draft[]>(() =>
    mode === 'image-effects'
      ? [makeDraft('vignette'), makeDraft('grain')]
      : [makeDraft('saturate'), makeDraft('sharpen')]
  );
  const [single, setSingle] = useState<Draft>(() => makeDraft(spec ?? 'grayscale'));
  const [addId, setAddId] = useState<FilterId>('grayscale');
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);
  const [results, setResults] = useState<DownloadItem[]>([]);

  useEffect(() => {
    const file = files[0];
    decodedRef.current?.close();
    decodedRef.current = null;
    setSource(null);
    if (!file) return;
    let cancelled = false;
    decodeImage(file)
      .then((decoded) => {
        if (cancelled) {
          decoded.close();
          return;
        }
        decodedRef.current = decoded;
        setSource({ width: decoded.width, height: decoded.height });
      })
      .catch((issue: unknown) => {
        if (!cancelled) setError(issue instanceof Error ? issue.message : 'That image could not be decoded.');
      });
    return () => {
      cancelled = true;
    };
  }, [files]);

  useEffect(
    () => () => {
      decodedRef.current?.close();
      decodedRef.current = null;
    },
    []
  );
  useEffect(() => () => revokeDownloadItems(results), [results]);

  const active: FilterStep[] = isPipeline
    ? steps.filter((step) => step.enabled).map(toStep)
    : [toStep(single)];
  const chainLabel = active.length
    ? active.map((step) => FILTER_LABEL[step.id]).join(' → ')
    : 'No steps enabled';
  const debounced = useDebounced(JSON.stringify(active), 180);

  useEffect(() => {
    const canvas = previewRef.current;
    const decoded = decodedRef.current;
    if (!canvas || !decoded || !source) return;
    const scale = Math.min(1, PREVIEW_MAX / source.width);
    const width = Math.max(1, Math.round(source.width * scale));
    const height = Math.max(1, Math.round(source.height * scale));
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(decoded.source, 0, 0, width, height);
    const chain = JSON.parse(debounced) as FilterStep[];
    if (chain.length > 0) applyFilters(canvas, chain);
  }, [debounced, source]);

  const patchStep = (key: string, patch: Partial<Draft>) =>
    setSteps((prev) => prev.map((step) => (step.key === key ? { ...step, ...patch } : step)));

  const moveStep = (index: number, delta: number) =>
    setSteps((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const exportPng = async () => {
    const decoded = decodedRef.current;
    if (!decoded || !source) return;
    setProcessing(true);
    setError('');
    try {
      const full = canvasFromImage(decoded, source.width, source.height).canvas;
      applyFilters(full, active);
      const bytes = await canvasToBytes(full, 'png');
      revokeDownloadItems(results);
      setResults([
        createDownloadItem(bytes, `${fileBaseName(files[0]?.name ?? 'image')}-${mode}.png`, 'image/png'),
      ]);
    } catch (issue) {
      setError(issue instanceof Error ? issue.message : 'Could not export this image.');
    } finally {
      setProcessing(false);
    }
  };

  const title = isPipeline
    ? mode === 'image-effects'
      ? 'Effect stack'
      : 'Filter stack'
    : FILTER_LABEL[spec ?? 'grayscale'];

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
        label="Drop an image to filter"
      />

      {source && (
        <Panel
          title={title}
          description={
            isPipeline
              ? 'Every enabled step runs in order. The preview catches up once you pause.'
              : 'Only the parameters this filter actually reads are shown.'
          }
        >
          <div className="space-y-4">
            <StatGrid
              columns={3}
              items={[
                { label: 'Input', value: dimensionsLabel(source.width, source.height) },
                { label: 'Chain', value: `${active.length} step${active.length === 1 ? '' : 's'}`, hint: chainLabel },
                {
                  label: 'Preview width',
                  value: `${Math.max(1, Math.round(Math.min(1, PREVIEW_MAX / source.width) * source.width))} px`,
                },
              ]}
            />

            {isPipeline ? (
              <div className="space-y-3">
                {steps.length === 0 && (
                  <p className="text-xs text-[var(--text-muted)]">
                    The stack is empty — add a filter below.
                  </p>
                )}
                {steps.map((step, index) => (
                  <div
                    key={step.key}
                    className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3"
                  >
                    <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-[var(--text-primary)]">
                        {index + 1}. {FILTER_LABEL[step.id]}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <Toggle
                          label="Enabled"
                          checked={step.enabled}
                          onChange={(enabled) => patchStep(step.key, { enabled })}
                        />
                        <button
                          type="button"
                          aria-label={`Move ${FILTER_LABEL[step.id]} up`}
                          disabled={index === 0}
                          onClick={() => moveStep(index, -1)}
                          className={ICON_BTN}
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Move ${FILTER_LABEL[step.id]} down`}
                          disabled={index === steps.length - 1}
                          onClick={() => moveStep(index, 1)}
                          className={ICON_BTN}
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          aria-label={`Remove ${FILTER_LABEL[step.id]}`}
                          onClick={() => setSteps((prev) => prev.filter((item) => item.key !== step.key))}
                          className={ICON_BTN}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                    <div className={step.enabled ? '' : 'opacity-50'}>
                      <ParamFields draft={step} onChange={(patch) => patchStep(step.key, patch)} />
                    </div>
                  </div>
                ))}

                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-40 flex-1">
                    <SelectField
                      label="Add a filter"
                      value={addId}
                      onChange={setAddId}
                      options={FILTER_ADD_ORDER.map((id) => ({ id, label: FILTER_LABEL[id] }))}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSteps((prev) => [...prev, makeDraft(addId)])}
                    className={ADD_BTN}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add step
                  </button>
                </div>
              </div>
            ) : (
              <ParamFields draft={single} onChange={(patch) => setSingle((prev) => ({ ...prev, ...patch }))} />
            )}
          </div>
        </Panel>
      )}

      {source && (
        <Panel
          title="Live preview"
          description={`Re-rendered ${180} ms after the last change. Export always runs on the full-resolution bitmap.`}
          actions={
            <span className="max-w-full truncate font-mono text-[11px] text-[var(--text-muted)]">
              {chainLabel}
            </span>
          }
        >
          <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
            <canvas
              ref={previewRef}
              role="img"
              aria-label="Filtered image preview"
              className="mx-auto block h-auto max-w-full rounded-md"
            />
          </div>
        </Panel>
      )}

      {source && (
        <div className="flex flex-wrap items-center gap-3">
          <PrimaryButton
            onClick={exportPng}
            busy={processing}
            icon={<Download className="h-3.5 w-3.5" />}
            busyLabel="Encoding PNG…"
          >
            Export full-resolution PNG
          </PrimaryButton>
          <span className="text-xs text-[var(--text-secondary)]">
            {active.length ? chainLabel : 'No filters applied'}
          </span>
        </div>
      )}

      <ErrorCallout message={error} />

      <ResultBar
        items={results}
        sourceBytes={files[0]?.size}
        summary={chainLabel}
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }}
      />
    </div>
  );
};

export const ImageFilterTools: React.FC<{ mode: FilterMode }> = ({ mode }) => {
  if (mode === 'image-filters' || mode === 'image-effects') {
    return <FilterWorkbench key={mode} mode={mode} spec={null} />;
  }
  return <FilterWorkbench key={mode} mode={mode} spec={SINGLE[mode]} />;
};
