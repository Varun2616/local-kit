import React, { useEffect, useMemo, useState } from 'react';
import { Eye } from 'lucide-react';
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
  useObjectUrl,
} from '../../components/ui/Controls';
import {
  canvasFromImage,
  canvasToBlob,
  createCanvas,
  decodeImage,
  dimensionsLabel,
  fileBaseName,
} from '../../engines/image';
import { BLINDNESS_TYPES, blindnessMatrix, type BlindnessType } from '../../engines/color';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';
import { formatBytes } from '../../utils/format';

type Mode = 'image-color-blindness';

interface Simulated {
  type: BlindnessType;
  canvas: HTMLCanvasElement;
  url: string;
}

/**
 * Applies the CVD matrix to a downscaled copy for the comparison strip, so
 * seven previews of a 40 MP photo do not allocate seven full canvases.
 */
function simulateCanvas(source: HTMLCanvasElement, type: BlindnessType, maxEdge: number): HTMLCanvasElement {
  const scale = Math.min(1, maxEdge / Math.max(source.width, source.height));
  const { canvas, ctx } = createCanvas(
    Math.max(1, Math.round(source.width * scale)),
    Math.max(1, Math.round(source.height * scale)),
    true
  );
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
  const data = imageData.data;
  const m = blindnessMatrix(type);
  for (let i = 0; i < data.length; i += 4) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    data[i] = Math.min(255, Math.max(0, m[0] * r + m[1] * g + m[2] * b));
    data[i + 1] = Math.min(255, Math.max(0, m[3] * r + m[4] * g + m[5] * b));
    data[i + 2] = Math.min(255, Math.max(0, m[6] * r + m[7] * g + m[8] * b));
  }
  ctx.putImageData(imageData, 0, 0);
  return canvas;
}

export const ImagePaletteTools: React.FC<{ mode: Mode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [selected, setSelected] = useState<BlindnessType>('deuteranopia');
  const [previewEdge, setPreviewEdge] = useState(520);
  const [backdrop, setBackdrop] = useState('#ffffff');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);

  useEffect(() => {
    return () => revokeDownloadItems(results);
  }, [results]);

  useEffect(() => {
    let cancelled = false;
    const handle = async () => {
      if (files.length === 0) {
        setSource(null);
        return;
      }
      try {
        const decoded = await decodeImage(files[0]);
        const drawn = canvasFromImage(
          decoded,
          Math.min(decoded.width, 1400),
          Math.round(
            Math.min(decoded.width, 1400) * (decoded.height / decoded.width)
          ),
          backdrop
        );
        decoded.close();
        if (!cancelled) setSource(drawn.canvas);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not decode that image.');
      }
    };
    void handle();
    return () => {
      cancelled = true;
    };
  }, [files, backdrop]);

  const previews = useMemo<Simulated[]>(() => {
    if (!source) return [];
    return BLINDNESS_TYPES.map((entry) => {
      const canvas = simulateCanvas(source, entry.id, previewEdge);
      return { type: entry.id, canvas, url: canvas.toDataURL('image/png') };
    });
  }, [source, previewEdge]);

  const selectedPreview = previews.find((p) => p.type === selected);
  const selectedUrl = useObjectUrl(
    useMemo(() => (selectedPreview ? dataUrlToBlob(selectedPreview.url) : null), [selectedPreview])
  );

  const run = async () => {
    if (!source || !files[0]) return;
    setBusy(true);
    setError('');
    try {
      const full = simulateCanvas(source, selected, 4096);
      const blob = await canvasToBlob(full, 'png');
      revokeDownloadItems(results);
      setResults([
        createDownloadItem(
          blob,
          `${fileBaseName(files[0].name)}-${selected}.png`,
          'image/png'
        ),
      ]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Simulation failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={setFiles}
        accept="image/*"
        label="Drop an image to test for colour-vision deficiency"
        hint="Seven CVD simulations are generated locally from a 3×3 channel matrix."
      />

      {source && (
        <>
          <Panel
            title="Simulation"
            description="Every preview below is the real matrix applied to your pixels — not a CSS filter approximation."
            actions={
              <PrimaryButton
                onClick={run}
                busy={busy}
                icon={<Eye className="h-3.5 w-3.5" />}
                busyLabel="Simulating…"
              >
                Export selected
              </PrimaryButton>
            }
          >
            <div className="space-y-3">
              <Segmented
                value={selected}
                onChange={(v) => setSelected(v)}
                options={BLINDNESS_TYPES.map((t) => ({ id: t.id, label: t.label }))}
                ariaLabel="Colour-vision deficiency type"
                size="sm"
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <Slider
                  label="Preview size"
                  value={previewEdge}
                  onChange={setPreviewEdge}
                  min={240}
                  max={900}
                  step={20}
                  unit="px"
                  hint="Only affects the comparison strip, never the export."
                />
                <ColorField label="Backdrop behind transparency" value={backdrop} onChange={setBackdrop} />
              </div>

              <div className="flex flex-wrap items-start gap-4">
                <figure className="min-w-0 flex-1">
                  <div
                    className="overflow-hidden rounded-lg border border-[var(--border-subtle)]"
                    style={{ background: backdrop }}
                  >
                    {selectedUrl ? (
                      <img src={selectedUrl} alt={`${selected} simulation`} className="block max-h-72 w-full object-contain" />
                    ) : (
                      <div className="h-40" />
                    )}
                  </div>
                  <figcaption className="mt-1.5 text-[11px] text-[var(--text-muted)]">
                    As seen with {BLINDNESS_TYPES.find((t) => t.id === selected)?.label.toLowerCase()} ·{' '}
                    {BLINDNESS_TYPES.find((t) => t.id === selected)?.prevalence}
                  </figcaption>
                </figure>
                <div className="grid w-full grid-cols-2 gap-2 sm:w-56">
                  {previews.map((preview) => {
                    const active = preview.type === selected;
                    return (
                      <button
                        key={preview.type}
                        type="button"
                        onClick={() => setSelected(preview.type)}
                        className={[
                          'lk-interactive overflow-hidden rounded-lg border text-left',
                          active
                            ? 'border-[var(--accent)] ring-1 ring-[var(--accent)]'
                            : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]',
                        ].join(' ')}
                      >
                        <img src={preview.url} alt="" className="block h-16 w-full object-cover" />
                        <span className="block truncate px-1.5 py-1 text-[10px] text-[var(--text-secondary)]">
                          {BLINDNESS_TYPES.find((t) => t.id === preview.type)?.label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </Panel>

          <StatGrid
            columns={4}
            items={[
              { label: 'Source', value: files[0]?.name ?? '—', hint: formatBytes(files[0]?.size ?? 0) },
              { label: 'Dimensions', value: dimensionsLabel(source.width, source.height) },
              { label: 'Simulations', value: String(previews.length) },
              { label: 'Export', value: selected },
            ]}
          />
        </>
      )}

      {mode === 'image-color-blindness' && (
        <Callout tone="info">
          Roughly 1 in 12 men and 1 in 200 women have some form of colour-vision deficiency. Check any
          chart, status colour, or map against the two most common types (deuteranopia and protanopia)
          before shipping.
        </Callout>
      )}

      <ErrorCallout message={error} />

      {previews.length > 0 && (
        <Panel title="Also worth checking" description="These pair well with the simulation.">
          <p className="text-xs text-[var(--text-secondary)]">
            The contrast checker in <span className="font-mono">/design/contrast-checker</span> verifies
            luminance contrast, which is the one axis CVD does not affect. Use both: contrast for
            legibility, this tool for colour-vs-colour confusion.
          </p>
        </Panel>
      )}

      <ResultBar
        items={results}
        sourceBytes={files[0]?.size}
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }}
      />
    </div>
  );
};

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, payload] = dataUrl.split(',');
  const mime = header.match(/:(.*?);/)?.[1] ?? 'image/png';
  const binary = atob(payload);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
