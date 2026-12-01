import React, { useEffect, useRef, useState } from 'react';
import { Clapperboard, Film } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  Callout,
  ErrorCallout,
  Panel,
  PrimaryButton,
  Segmented,
  Slider,
  StatGrid,
  Toggle,
  useObjectUrl,
} from '../../components/ui/Controls';
import {
  canvasToBlob,
  createCanvas,
  decodeImage,
  decodeGifFrames,
  encodeGif,
  fileBaseName,
} from '../../engines/image';
import {
  bundleAndDownloadZip,
  createDownloadItem,
  revokeDownloadItems,
  type DownloadItem,
} from '../../utils/download';

export type AnimatedMode = 'gif-maker' | 'gif-frames' | 'gif-to-png';

interface Frame {
  canvas: HTMLCanvasElement;
  delay: number;
}

const CanvasPreview: React.FC<{ canvas: HTMLCanvasElement | null; maxHeight?: number }> = ({ canvas, maxHeight = 420 }) => {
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

const FrameThumb: React.FC<{ canvas: HTMLCanvasElement; label: string }> = ({ canvas, label }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = ref.current;
    if (!target) return;
    target.width = canvas.width;
    target.height = canvas.height;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(canvas, 0, 0);
  }, [canvas]);
  return (
    <figure className="w-24 shrink-0">
      <canvas
        ref={ref}
        className="h-16 w-24 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
        style={{ objectFit: 'contain' }}
      />
      <figcaption className="mt-1 truncate text-center font-mono text-[10px] text-[var(--text-muted)]">{label}</figcaption>
    </figure>
  );
};

/* ------------------------------------------------------------------ */
/* GIF maker                                                           */
/* ------------------------------------------------------------------ */

type OutputSize = '320' | '480' | '640' | '800' | 'original';

const GifMaker: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [frames, setFrames] = useState<{ name: string; canvas: HTMLCanvasElement }[]>([]);
  const [delays, setDelays] = useState<number[]>([]);
  const [decoding, setDecoding] = useState(false);
  const [loop, setLoop] = useState(true);
  const [colors, setColors] = useState(256);
  const [output, setOutput] = useState<OutputSize>('480');
  const [previewBlob, setPreviewBlob] = useState<Blob | null>(null);
  const previewUrl = useObjectUrl(previewBlob);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);

  useEffect(() => () => revokeDownloadItems(results), [results]);

  useEffect(() => {
    setFrames([]);
    setDelays([]);
    setPreviewBlob(null);
    setResults([]);
    setError('');
    setDecoding(false);
    if (files.length === 0) return;
    let cancelled = false;
    setDecoding(true);
    void (async () => {
      const next: { name: string; canvas: HTMLCanvasElement }[] = [];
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
      setFrames(next);
      setDelays(next.map(() => 200));
      setDecoding(false);
      if (failed.length > 0) setError(`Could not decode: ${failed.join(', ')}`);
    })();
    return () => {
      cancelled = true;
    };
  }, [files]);

  useEffect(() => {
    setPreviewBlob(null);
    setResults([]);
  }, [frames, delays, loop, colors, output]);

  const encodedDelays = frames.map((_, index) => Math.max(2, Math.round((delays[index] ?? 200) / 10)));
  const totalSeconds = encodedDelays.reduce((sum, value) => sum + value, 0) / 100;

  const build = async () => {
    if (frames.length < 2) return;
    setBusy(true);
    setError('');
    try {
      const first = frames[0].canvas;
      const targetW = output === 'original' ? first.width : Number(output);
      const targetH = Math.max(1, Math.round((targetW * first.height) / first.width));
      const inputs = frames.map((frame, index) => {
        const { canvas, ctx } = createCanvas(targetW, targetH, true);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        const scale = Math.min(targetW / frame.canvas.width, targetH / frame.canvas.height);
        const w = frame.canvas.width * scale;
        const h = frame.canvas.height * scale;
        ctx.drawImage(frame.canvas, (targetW - w) / 2, (targetH - h) / 2, w, h);
        return { canvas, delay: Math.max(2, Math.round((delays[index] ?? 200) / 10)) };
      });
      const bytes = await encodeGif(inputs, { loop, maxColors: colors });
      const blob = new Blob([new Uint8Array(bytes)], { type: 'image/gif' });
      setPreviewBlob(blob);
      const base = files[0] ? fileBaseName(files[0].name) : 'animation';
      setResults([createDownloadItem(blob, `${base}-${targetW}px.gif`, 'image/gif')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'GIF encoding failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4">
      <Panel
        title="GIF maker"
        description="Stills become GIF frames in drop order. Each frame gets its own delay; the GIF delay floor is 20 ms."
      >
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" multiple label="Drop two or more still images" />
        {decoding && <p className="mt-3 text-xs text-[var(--text-muted)]">Decoding {files.length} images…</p>}
        {frames.length > 0 && (
          <p className="mt-3 text-xs font-medium text-[var(--text-primary)]">
            {frames.length} frames · total duration {totalSeconds.toFixed(1)}s
          </p>
        )}
        {frames.length > 0 && (
          <ul className="mt-2 space-y-1.5">
            {frames.map((frame, index) => (
              <li
                key={`${frame.name}-${index}`}
                className="flex items-center gap-3 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5"
              >
                <FrameThumb canvas={frame.canvas} label={`#${index + 1}`} />
                <span className="min-w-0 flex-1 truncate text-xs text-[var(--text-secondary)]">{frame.name}</span>
                <label className="flex shrink-0 items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                  Delay
                  <input
                    type="number"
                    min={20}
                    step={10}
                    value={delays[index] ?? 200}
                    onChange={(e) =>
                      setDelays((prev) => {
                        const next = [...prev];
                        next[index] = Math.max(20, Number(e.target.value) || 20);
                        return next;
                      })
                    }
                    className="w-16 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 text-right font-mono text-[11px] text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
                  />
                  ms
                </label>
              </li>
            ))}
          </ul>
        )}
      </Panel>

      <Panel title="Encoding" description="Colours are quantised per frame; a larger palette means a larger file and slower encode.">
        <div className="space-y-4">
          <Segmented
            ariaLabel="Output size"
            value={output}
            onChange={setOutput}
            options={[
              { id: '320', label: '320 px' },
              { id: '480', label: '480 px' },
              { id: '640', label: '640 px' },
              { id: '800', label: '800 px' },
              { id: 'original', label: 'Original width' },
            ]}
          />
          <Slider label="Max colours" value={colors} onChange={setColors} min={2} max={256} unit=" colours" />
          <Toggle label="Loop forever" checked={loop} onChange={setLoop} hint="Turn off for a one-shot GIF." />
          <Callout>
            Frames are letterboxed onto a white canvas at one common size, so mixed-aspect stills keep their proportions
            instead of being stretched.
          </Callout>
          <PrimaryButton onClick={build} disabled={frames.length < 2} busy={busy} busyLabel="Encoding frames…">
            Build animated GIF
          </PrimaryButton>
        </div>
      </Panel>

      <Panel title="Animated preview" description={previewBlob ? `${(previewBlob.size / 1024).toFixed(1)} KB` : 'Build the GIF to see it play.'}>
        {previewUrl ? (
          <div className="space-y-3">
            <img
              src={previewUrl}
              alt="Animated GIF preview"
              className="mx-auto max-h-[420px] max-w-full rounded-lg border border-[var(--border-subtle)]"
            />
            <StatGrid
              columns={3}
              items={[
                { label: 'Frames', value: String(frames.length) },
                { label: 'Duration', value: `${totalSeconds.toFixed(1)}s` },
                { label: 'Palette', value: `${colors} colours` },
              ]}
            />
          </div>
        ) : (
          <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 text-center text-xs text-[var(--text-muted)]">
            <Clapperboard className="h-5 w-5 text-[var(--accent)]" />
            Add two or more stills, then build the GIF.
          </div>
        )}
      </Panel>

      <ErrorCallout message={error} />

      <ResultBar
        items={results}
        onClear={() => {
          setPreviewBlob(null);
          setResults([]);
        }}
        summary="Animated GIF"
      />
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* GIF decoding (frames + single PNG)                                  */
/* ------------------------------------------------------------------ */

const GifDecodeTool: React.FC<{ mode: 'gif-frames' | 'gif-to-png' }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [frames, setFrames] = useState<Frame[]>([]);
  const [decoding, setDecoding] = useState(false);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);

  useEffect(() => () => revokeDownloadItems(results), [results]);

  useEffect(() => {
    setFrames([]);
    setIndex(0);
    setResults([]);
    setError('');
    setDecoding(false);
    if (!files[0]) return;
    let cancelled = false;
    setDecoding(true);
    void (async () => {
      try {
        const decoded = await decodeGifFrames(files[0]);
        if (cancelled) return;
        if (decoded.length === 0) setError('No frames were decoded — this file does not look like an animated GIF.');
        setFrames(decoded);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Could not decode that GIF.');
      } finally {
        if (!cancelled) setDecoding(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [files]);

  useEffect(() => setResults([]), [index]);

  const totalSeconds = frames.reduce((sum, frame) => sum + frame.delay, 0) / 100;
  const chosen = frames[Math.min(index, Math.max(0, frames.length - 1))];
  const base = files[0] ? fileBaseName(files[0].name) : 'animation';

  const exportFrames = async () => {
    if (frames.length === 0) return;
    setBusy(true);
    setError('');
    try {
      const items: { name: string; data: Blob }[] = [];
      for (let i = 0; i < frames.length; i++) {
        items.push({
          name: `frame-${String(i + 1).padStart(3, '0')}.png`,
          data: await canvasToBlob(frames[i].canvas, 'png'),
        });
      }
      await bundleAndDownloadZip(items, `${base}-frames.zip`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not package the frames.');
    } finally {
      setBusy(false);
    }
  };

  const exportFrame = async () => {
    if (!chosen) return;
    setBusy(true);
    setError('');
    try {
      const blob = await canvasToBlob(chosen.canvas, 'png');
      setResults([createDownloadItem(blob, `${base}-frame-${index + 1}.png`, 'image/png')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PNG export failed.');
    } finally {
      setBusy(false);
    }
  };

  const title = mode === 'gif-frames' ? 'GIF frame extractor' : 'GIF to PNG';
  const description =
    mode === 'gif-frames'
      ? 'Every composited frame is decoded and shown with its own delay; export the set as numbered PNGs.'
      : 'Pick one composited frame and export it as a PNG.';

  return (
    <div className="space-y-4">
      <Panel title={title} description={description}>
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/gif,.gif" label="Drop an animated GIF" />
        {decoding && <p className="mt-3 text-xs text-[var(--text-muted)]">Decoding frames…</p>}
        {frames.length > 0 && (
          <div className="mt-3 space-y-2">
            <p className="text-xs font-medium text-[var(--text-primary)]">
              {frames.length} frames · total duration {totalSeconds.toFixed(1)}s
            </p>
            <StatGrid
              columns={3}
              items={[
                { label: 'Frame size', value: `${frames[0].canvas.width} × ${frames[0].canvas.height} px` },
                { label: 'Delays', value: `${Math.min(...frames.map((f) => f.delay)) * 10}–${Math.max(...frames.map((f) => f.delay)) * 10} ms` },
                { label: 'Source', value: files[0] ? `${(files[0].size / 1024).toFixed(0)} KB` : '—' },
              ]}
            />
          </div>
        )}
      </Panel>

      {frames.length > 0 && (
        <Panel
          title={mode === 'gif-frames' ? 'Frame strip' : 'Choose a frame'}
          description={mode === 'gif-frames' ? 'Thumbnails are drawn from the decoded canvases, delays are exact GIF centiseconds.' : 'The slider picks a composited frame; the preview updates immediately.'}
          actions={
            mode === 'gif-frames' ? (
              <PrimaryButton onClick={exportFrames} busy={busy} busyLabel="Packing ZIP…">
                Export all frames as ZIP
              </PrimaryButton>
            ) : (
              <PrimaryButton onClick={exportFrame} busy={busy} busyLabel="Encoding…">
                Export frame {index + 1} as PNG
              </PrimaryButton>
            )
          }
        >
          {mode === 'gif-frames' ? (
            <div className="flex gap-2 overflow-x-auto pb-2">
              {frames.map((frame, i) => (
                <FrameThumb key={i} canvas={frame.canvas} label={`#${i + 1} · ${frame.delay * 10}ms`} />
              ))}
            </div>
          ) : (
            <div className="space-y-4">
              <Slider label="Frame" value={index} onChange={setIndex} min={0} max={Math.max(0, frames.length - 1)} />
              <CanvasPreview canvas={chosen?.canvas ?? null} maxHeight={440} />
              {chosen && (
                <p className="text-center font-mono text-[11px] text-[var(--text-muted)]">
                  frame {index + 1} of {frames.length} · delay {chosen.delay * 10} ms
                </p>
              )}
            </div>
          )}
        </Panel>
      )}

      {!frames.length && !decoding && (
        <div className="flex min-h-32 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 text-center text-xs text-[var(--text-muted)]">
          <Film className="h-5 w-5 text-[var(--accent)]" />
          Drop an animated GIF to decode its frames.
        </div>
      )}

      <ErrorCallout message={error} />

      <ResultBar items={results} onClear={() => setResults([])} summary={mode === 'gif-frames' ? 'Frames · ZIP' : 'Single frame · PNG'} />
    </div>
  );
};

export const AnimatedImageTools: React.FC<{ mode: AnimatedMode }> = ({ mode }) => {
  if (mode === 'gif-maker') return <GifMaker />;
  return <GifDecodeTool mode={mode} />;
};
