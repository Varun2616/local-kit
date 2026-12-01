import React, { useEffect, useRef, useState } from 'react';
import { MonitorSmartphone } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  Callout,
  ColorField,
  ErrorCallout,
  Panel,
  PrimaryButton,
  Segmented,
  StatGrid,
  Toggle,
} from '../../components/ui/Controls';
import {
  canvasToBlob,
  createCanvas,
  decodeImage,
  dimensionsLabel,
  fileBaseName,
  frameInMockup,
  type MockupDevice,
} from '../../engines/image';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type MockupMode =
  | 'browser-mockup'
  | 'laptop-mockup'
  | 'phone-mockup'
  | 'macos-window-frame'
  | 'windows-window-frame';

const DEVICES: Record<MockupMode, { device: MockupDevice; label: string; hint: string }> = {
  'browser-mockup': {
    device: 'browser',
    label: 'Browser window',
    hint: 'Traffic-light dots and a URL bar — good for product shots of a website.',
  },
  'laptop-mockup': {
    device: 'laptop',
    label: 'Laptop',
    hint: 'Lid plus a keyboard base deck, best on a landscape screenshot.',
  },
  'phone-mockup': {
    device: 'phone',
    label: 'Phone',
    hint: 'Bezel, rounded screen corners and a notch — best on a portrait screenshot.',
  },
  'macos-window-frame': {
    device: 'macos',
    label: 'macOS window',
    hint: 'Window chrome with traffic lights, no address bar.',
  },
  'windows-window-frame': {
    device: 'windows',
    label: 'Windows window',
    hint: 'Flat title bar with an app title; the screenshot sits under it.',
  },
};

const CanvasPreview: React.FC<{ canvas: HTMLCanvasElement | null }> = ({ canvas }) => {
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
      className="mx-auto h-auto w-auto max-w-full rounded-lg border border-[var(--border-subtle)]"
      style={{ maxHeight: 460 }}
    />
  );
};

function upscale(source: HTMLCanvasElement, factor: number): HTMLCanvasElement {
  const { canvas, ctx } = createCanvas(source.width * factor, source.height * factor, true);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  return canvas;
}

export const ImageMockupTools: React.FC<{ mode: MockupMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [decoding, setDecoding] = useState(false);
  const [scale, setScale] = useState<'1' | '2'>('1');
  const [shadow, setShadow] = useState(true);
  const [backdrop, setBackdrop] = useState(false);
  const [backdropColor, setBackdropColor] = useState('#eef1f6');
  const [output, setOutput] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [results, setResults] = useState<DownloadItem[]>([]);

  const info = DEVICES[mode];

  useEffect(() => () => revokeDownloadItems(results), [results]);

  useEffect(() => {
    setSource(null);
    setError('');
    setResults([]);
    setDecoding(false);
    if (files.length === 0) return;
    let cancelled = false;
    setDecoding(true);
    void (async () => {
      try {
        const decoded = await decodeImage(files[0]);
        try {
          const { canvas, ctx } = createCanvas(decoded.width, decoded.height, true);
          ctx.drawImage(decoded.source, 0, 0);
          if (!cancelled) setSource(canvas);
        } finally {
          decoded.close();
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not decode that image.');
      } finally {
        if (!cancelled) setDecoding(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [files]);

  useEffect(() => {
    setOutput(null);
    setResults([]);
    if (!source) return;
    try {
      const framed = frameInMockup(scale === '2' ? upscale(source, 2) : source, info.device).canvas;
      const pad = Math.round(Math.min(framed.width, framed.height) * 0.06) + 24;
      const { canvas, ctx } = createCanvas(framed.width + pad * 2, framed.height + pad * 2, true);
      if (backdrop) {
        ctx.fillStyle = backdropColor;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      if (shadow) {
        ctx.shadowColor = 'rgba(11, 16, 32, 0.38)';
        ctx.shadowBlur = Math.max(16, pad * 0.9);
        ctx.shadowOffsetY = Math.max(6, pad * 0.3);
      }
      ctx.drawImage(framed, pad, pad);
      setOutput(canvas);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not render the frame.');
    }
  }, [source, info.device, scale, shadow, backdrop, backdropColor]);

  const exportPng = async () => {
    if (!output) return;
    setBusy(true);
    setError('');
    try {
      const blob = await canvasToBlob(output, 'png');
      const base = files[0] ? fileBaseName(files[0].name) : 'screenshot';
      setResults([createDownloadItem(blob, `${base}-${mode}.png`, 'image/png')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PNG export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Panel title={info.label} description={info.hint}>
        <FileDropzone
          files={files}
          onFilesChange={setFiles}
          accept="image/*"
          label="Drop a screenshot to frame"
          hint="A flat screenshot works best. The device chrome is drawn around it, never over it."
        />
        {decoding && <p className="mt-3 text-xs text-[var(--text-muted)]">Decoding the screenshot…</p>}
      </Panel>

      <Panel title="Frame options" description="Output scale, separation and backdrop are applied before export.">
        <div className="space-y-4">
          <Segmented
            ariaLabel="Output scale"
            value={scale}
            onChange={setScale}
            options={[
              { id: '1', label: '1× (original pixels)' },
              { id: '2', label: '2× (double pixels)' },
            ]}
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-3">
              <Toggle
                label="Soft drop shadow"
                checked={shadow}
                onChange={setShadow}
                hint="A blurred canvas shadow behind the device."
              />
              <Toggle
                label="Colour backdrop"
                checked={backdrop}
                onChange={setBackdrop}
                hint="Fills the padded area with a flat swatch instead of transparency."
              />
            </div>
            <ColorField label="Backdrop colour" value={backdropColor} onChange={setBackdropColor} />
          </div>
          <Callout>
            These frames are drawn locally with plain canvas paths — crisp schematic chrome, not photographic device
            renders. No 3D model, no stock mockup photo.
          </Callout>
        </div>
      </Panel>

      <Panel
        title="Preview & export"
        description={output ? dimensionsLabel(output.width, output.height) : 'Add a screenshot to see the framed result.'}
        actions={
          <PrimaryButton onClick={exportPng} disabled={!output} busy={busy} busyLabel="Encoding…">
            Export PNG
          </PrimaryButton>
        }
      >
        <div className="space-y-3">
          {output ? (
            <CanvasPreview canvas={output} />
          ) : (
            <div className="flex min-h-40 items-center justify-center rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 text-center text-xs text-[var(--text-muted)]">
              <span className="inline-flex items-center gap-2">
                <MonitorSmartphone className="h-4 w-4 text-[var(--accent)]" />
                Drop a screenshot — {info.label.toLowerCase()} preview appears here.
              </span>
            </div>
          )}
          {output && (
            <StatGrid
              columns={3}
              items={[
                { label: 'Frame', value: info.label },
                { label: 'Output', value: `${output.width} × ${output.height} px` },
                { label: 'Scale', value: `${scale}×`, hint: source ? `Source ${source.width} × ${source.height}` : '' },
              ]}
            />
          )}
        </div>
      </Panel>

      <ErrorCallout message={error} />

      <ResultBar
        items={results}
        sourceBytes={files[0]?.size}
        onClear={() => setResults([])}
        summary={`${info.label} · PNG`}
        zipName="localkit-mockups.zip"
      />
    </div>
  );
};
