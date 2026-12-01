import React, { useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Crosshair, Eraser, FlipHorizontal, FlipVertical, RotateCcw, RotateCw, ScanLine, Undo2 } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { Callout, ColorField, ErrorCallout, Panel, PrimaryButton, Segmented, SelectField, Slider, TextField, Toggle } from '../../components/ui/Controls';
import { applyFilters, canvasToBlob, cloneCanvas, createCanvas, cropCanvas, decodeImage, extractPalette, fileBaseName, flipCanvas, rotateCanvas, type FilterStep } from '../../engines/image';
import { rgbToHex } from '../../engines/color';
import { downloadBlobImmediate } from '../../utils/download';

export type CaptureMode = 'webcam-photo' | 'screenshot-studio' | 'photo-editor' | 'image-viewer';

const CanvasPreview: React.FC<{ canvas: HTMLCanvasElement | null; maxHeight?: number }> = ({ canvas, maxHeight = 420 }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const target = ref.current;
    if (!target || !canvas) return;
    target.width = canvas.width; target.height = canvas.height;
    const ctx = target.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, target.width, target.height);
    ctx.drawImage(canvas, 0, 0);
  }, [canvas]);
  return canvas ? <canvas ref={ref} className="mx-auto h-auto w-auto max-w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]" style={{ maxHeight }} /> : null;
};

const ToolButton: React.FC<{ onClick: () => void; children: React.ReactNode; active?: boolean; disabled?: boolean }> = ({ onClick, children, active = false, disabled = false }) => (
  <button type="button" onClick={onClick} disabled={disabled} className={`lk-interactive inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] font-medium disabled:opacity-30 ${active ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]' : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]'}`}>{children}</button>
);

function useSource() {
  const [files, setFiles] = useState<File[]>([]);
  const [source, setSource] = useState<HTMLCanvasElement | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    setSource(null);
    setError('');
    if (!files[0]) return;
    let cancelled = false;
    void (async () => {
      try {
        const decoded = await decodeImage(files[0]);
        try {
          const { canvas, ctx } = createCanvas(decoded.width, decoded.height, true);
          ctx.drawImage(decoded.source, 0, 0);
          if (!cancelled) setSource(canvas);
        } finally { decoded.close(); }
      } catch (e) { if (!cancelled) setError(e instanceof Error ? e.message : 'Could not decode that image.'); }
    })();
    return () => { cancelled = true; };
  }, [files]);
  return { files, setFiles, source, error, setError };
}

function cameraMessage(e: unknown): string {
  const name = e instanceof DOMException ? e.name : '';
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Camera permission was denied. Allow camera access in the browser site settings, then start the camera again.';
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return 'No usable camera was found on this device.';
  if (name === 'NotReadableError') return 'The camera is already in use by another app or tab.';
  return e instanceof Error ? e.message : 'Camera access failed.';
}

const WebcamTool: React.FC = () => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const mountedRef = useRef(true);
  const requestRef = useRef(0);
  const [stream, setStream] = useState<MediaStream | null>(null); const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [deviceId, setDeviceId] = useState(''); const [mirror, setMirror] = useState(true);
  const [countdown, setCountdown] = useState<'0' | '3' | '5'>('0'); const [left, setLeft] = useState<number | null>(null);
  const [shot, setShot] = useState<HTMLCanvasElement | null>(null); const [error, setError] = useState('');
  const stop = () => { streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null; setStream(null); setLeft(null); };
  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false; streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null;
    };
  }, []);
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.srcObject = stream;
    if (stream) void video.play().catch(() => setError('The camera stream could not start playing.'));
    return () => { if (video.srcObject === stream) video.srcObject = null; };
  }, [stream]);
  const start = async (id: string) => {
    const request = requestRef.current + 1;
    requestRef.current = request;
    stop(); setError(''); setShot(null);
    if (!navigator.mediaDevices?.getUserMedia) { setError('Camera access is unavailable in this browser (no getUserMedia). Use a current browser over HTTPS or localhost.'); return; }
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: id ? { deviceId: { exact: id } } : true, audio: false });
      if (!mountedRef.current || request !== requestRef.current) { next.getTracks().forEach((track) => track.stop()); return; }
      streamRef.current = next; setStream(next); setDeviceId(id);
      const all = await navigator.mediaDevices.enumerateDevices();
      if (mountedRef.current && request === requestRef.current) setDevices(all.filter((device) => device.kind === 'videoinput'));
    } catch (e) { setError(cameraMessage(e)); stop(); }
  };
  const captureNow = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0) return;
    const { canvas, ctx } = createCanvas(video.videoWidth, video.videoHeight, true);
    if (mirror) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(video, 0, 0); setShot(canvas); stop();
  };
  useEffect(() => {
    if (left === null) return;
    if (left <= 0) { setLeft(null); captureNow(); return; }
    const id = window.setTimeout(() => setLeft((value) => (value === null ? null : value - 1)), 1000);
    return () => window.clearTimeout(id);
  }, [left]);
  const download = async () => {
    if (!shot) return;
    try { downloadBlobImmediate(await canvasToBlob(shot, 'png'), `webcam-${Date.now()}.png`, 'image/png'); }
    catch (e) { setError(e instanceof Error ? e.message : 'PNG export failed.'); }
  };
  return (
    <div className="space-y-4">
      <Panel title="Webcam photo" description="Live preview, countdown and a canvas still. Leaving this tool stops every camera track.">
        <div className="space-y-3">
          <div className="relative overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
            <video ref={videoRef} muted playsInline className={`mx-auto max-h-[420px] w-full object-contain ${stream ? 'block' : 'hidden'}`} style={{ transform: mirror ? 'scaleX(-1)' : undefined }} />
            {!stream && shot && <CanvasPreview canvas={shot} maxHeight={420} />}
            {!stream && !shot && <div className="flex min-h-52 flex-col items-center justify-center gap-2 px-4 text-center text-xs text-[var(--text-muted)]"><Camera className="h-5 w-5 text-[var(--accent)]" />Camera is off. Start it when you are ready — the browser asks for permission.</div>}
            {left !== null && <span className="absolute inset-0 flex items-center justify-center bg-[var(--bg-canvas)]/60 font-mono text-6xl font-semibold text-[var(--text-primary)]">{Math.max(1, left)}</span>}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!stream ? (
              <PrimaryButton onClick={() => void start(deviceId)} busy={left !== null} busyLabel={`Capturing in ${left ?? 0}…`}>{shot ? 'Retake photo' : 'Start camera'}</PrimaryButton>
            ) : (
              <>
                <PrimaryButton disabled={left !== null} onClick={() => (countdown === '0' ? captureNow() : setLeft(Number(countdown)))}>Capture photo</PrimaryButton>
                <ToolButton onClick={stop}><CameraOff className="h-3.5 w-3.5" />Stop camera</ToolButton>
              </>
            )}
            {shot && !stream && <PrimaryButton onClick={() => void download()}>Download PNG</PrimaryButton>}
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Segmented ariaLabel="Countdown" value={countdown} onChange={setCountdown} options={[{ id: '0', label: 'No countdown' }, { id: '3', label: '3 seconds' }, { id: '5', label: '5 seconds' }]} />
            <Toggle label="Mirror preview and capture" checked={mirror} onChange={setMirror} hint="Matches how you see yourself in a mirror." />
          </div>
          <SelectField label="Camera device" value={deviceId} onChange={(value) => void start(value)} options={[{ id: '', label: 'Default camera' }, ...devices.map((device, index) => ({ id: device.deviceId, label: device.label || `Camera ${index + 1}` }))]} hint="Device names appear after permission is granted." />
        </div>
        {error && <div className="mt-3"><Callout tone="danger">{error}</Callout></div>}
      </Panel>
    </div>
  );
};

type StudioTool = 'rect' | 'arrow' | 'ellipse' | 'pen' | 'text' | 'blur';

interface Shape {
  tool: StudioTool;
  color: string;
  width: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  points?: { x: number; y: number }[];
  text?: string;
}

function paintShape(ctx: CanvasRenderingContext2D, shape: Shape, base: HTMLCanvasElement): void {
  const x = Math.min(shape.x1, shape.x2), y = Math.min(shape.y1, shape.y2);
  const w = Math.abs(shape.x2 - shape.x1), h = Math.abs(shape.y2 - shape.y1);
  ctx.save();
  ctx.strokeStyle = shape.color; ctx.fillStyle = shape.color; ctx.lineWidth = shape.width; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  if (shape.tool === 'rect') ctx.strokeRect(x, y, w, h);
  else if (shape.tool === 'ellipse') { ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, Math.max(0.5, w / 2), Math.max(0.5, h / 2), 0, 0, Math.PI * 2); ctx.stroke(); }
  else if (shape.tool === 'pen') { ctx.beginPath(); (shape.points ?? []).forEach((point, index) => (index === 0 ? ctx.moveTo(point.x, point.y) : ctx.lineTo(point.x, point.y))); ctx.stroke(); }
  else if (shape.tool === 'arrow') {
    const angle = Math.atan2(shape.y2 - shape.y1, shape.x2 - shape.x1), head = Math.max(10, shape.width * 4);
    ctx.beginPath(); ctx.moveTo(shape.x1, shape.y1); ctx.lineTo(shape.x2, shape.y2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(shape.x2, shape.y2);
    ctx.lineTo(shape.x2 - head * Math.cos(angle - Math.PI / 6), shape.y2 - head * Math.sin(angle - Math.PI / 6));
    ctx.lineTo(shape.x2 - head * Math.cos(angle + Math.PI / 6), shape.y2 - head * Math.sin(angle + Math.PI / 6));
    ctx.closePath(); ctx.fill();
  } else if (shape.tool === 'text') {
    ctx.font = `600 ${Math.max(14, shape.width * 6)}px "Geist Sans", system-ui, sans-serif`; ctx.textBaseline = 'middle';
    ctx.fillText(shape.text ?? 'Label', shape.x1, shape.y1);
  } else {
    ctx.beginPath(); ctx.rect(x, y, Math.max(1, w), Math.max(1, h)); ctx.clip();
    ctx.filter = `blur(${Math.max(3, shape.width * 1.5)}px)`; ctx.drawImage(base, 0, 0);
  }
  ctx.restore();
}

const ScreenshotStudio: React.FC = () => {
  const { files, setFiles, source, error, setError } = useSource();
  const viewRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<StudioTool>('rect'); const [color, setColor] = useState('#ff3b30'); const [width, setWidth] = useState(4);
  const [label, setLabel] = useState('Note'); const [shapes, setShapes] = useState<Shape[]>([]); const [draft, setDraft] = useState<Shape | null>(null);
  useEffect(() => { setShapes([]); setDraft(null); }, [source]);
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const items = event.clipboardData?.items;
      if (!items) return;
      for (let i = 0; i < items.length; i++) {
        const item = items[i];
        if (item.kind !== 'file' || !item.type.startsWith('image/')) continue;
        const file = item.getAsFile();
        if (!file) continue;
        event.preventDefault(); setFiles([file]); setShapes([]);
        break;
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [setFiles]);
  useEffect(() => {
    const canvas = viewRef.current;
    if (!canvas || !source) return;
    canvas.width = source.width; canvas.height = source.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(source, 0, 0);
    shapes.forEach((shape) => paintShape(ctx, shape, source));
    if (draft) paintShape(ctx, draft, source);
  }, [source, shapes, draft]);
  const point = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    return { x: Math.round(((event.clientX - rect.left) / rect.width) * (source?.width ?? 1)), y: Math.round(((event.clientY - rect.top) / rect.height) * (source?.height ?? 1)) };
  };
  const onDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!source) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const p = point(event);
    if (tool === 'text') {
      setShapes((prev) => [...prev, { tool, color, width, x1: p.x, y1: p.y, x2: p.x, y2: p.y, text: label || 'Label' }]);
      return;
    }
    setDraft({ tool, color, width, x1: p.x, y1: p.y, x2: p.x, y2: p.y, points: tool === 'pen' ? [p] : undefined });
  };
  const onMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draft) return;
    const p = point(event);
    setDraft((prev) => (prev ? { ...prev, x2: p.x, y2: p.y, points: prev.tool === 'pen' ? [...(prev.points ?? []), p] : prev.points } : prev));
  };
  const onUp = () => {
    if (!draft) return;
    const moved = Math.abs(draft.x2 - draft.x1) > 2 || Math.abs(draft.y2 - draft.y1) > 2;
    if (draft.tool === 'pen' ? (draft.points?.length ?? 0) > 1 : moved) setShapes((prev) => [...prev, draft]);
    setDraft(null);
  };
  const exportPng = async () => {
    const canvas = viewRef.current;
    if (!canvas) return;
    setError('');
    try { downloadBlobImmediate(await canvasToBlob(canvas, 'png'), `${files[0] ? fileBaseName(files[0].name) : 'screenshot'}-annotated.png`, 'image/png'); }
    catch (e) { setError(e instanceof Error ? e.message : 'PNG export failed.'); }
  };
  return (
    <div className="space-y-4">
      <Panel title="Screenshot studio" description="Paste with Ctrl+V or drop a screenshot, then annotate a canvas copy. The original file never changes.">
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" label="Drop a screenshot" hint="Or focus this page and press Ctrl+V / ⌘V to paste from the clipboard." />
      </Panel>
      {source ? (
        <Panel title="Annotate" description={`${source.width} × ${source.height} px · ${shapes.length} mark${shapes.length === 1 ? '' : 's'}`}>
          <div className="space-y-3">
            <Segmented ariaLabel="Annotation tool" value={tool} onChange={setTool} options={[{ id: 'rect', label: 'Rectangle' }, { id: 'arrow', label: 'Arrow' }, { id: 'ellipse', label: 'Ellipse' }, { id: 'pen', label: 'Pen' }, { id: 'text', label: 'Text' }, { id: 'blur', label: 'Blur' }]} />
            <div className="grid gap-3 sm:grid-cols-2">
              <ColorField label="Colour" value={color} onChange={setColor} />
              <Slider label="Line width" value={width} onChange={setWidth} min={1} max={24} unit=" px" />
            </div>
            {tool === 'text' && <TextField label="Label text" value={label} onChange={setLabel} placeholder="Note" />}
            <div className="flex flex-wrap items-center gap-2">
              <ToolButton onClick={() => setShapes((prev) => prev.slice(0, -1))} disabled={shapes.length === 0}><Undo2 className="h-3.5 w-3.5" />Undo</ToolButton>
              <ToolButton onClick={() => setShapes([])} disabled={shapes.length === 0}><Eraser className="h-3.5 w-3.5" />Clear</ToolButton>
              <PrimaryButton onClick={() => void exportPng()}>Export annotated PNG</PrimaryButton>
            </div>
            <canvas ref={viewRef} onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} className="mx-auto block h-auto w-auto max-w-full touch-none cursor-crosshair rounded-lg border border-[var(--border-subtle)]" style={{ maxHeight: 520 }} />
            <Callout>Drag to draw, click to place text. Blur regions and marks are baked into the exported pixels only.</Callout>
          </div>
        </Panel>
      ) : (
        <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 text-center text-xs text-[var(--text-muted)]"><ScanLine className="h-5 w-5 text-[var(--accent)]" />Paste or drop a screenshot — the annotation canvas appears here.</div>
      )}
      <ErrorCallout message={error} />
    </div>
  );
};

const ASPECTS = [{ id: 'original', label: 'Original' }, { id: '1:1', label: '1:1' }, { id: '4:3', label: '4:3' }, { id: '16:9', label: '16:9' }, { id: '3:2', label: '3:2' }] as const;
type AspectId = (typeof ASPECTS)[number]['id'];

const PhotoEditor: React.FC = () => {
  const { files, setFiles, source, error, setError } = useSource();
  const [rotation, setRotation] = useState(0); const [flipH, setFlipH] = useState(false); const [flipV, setFlipV] = useState(false); const [aspect, setAspect] = useState<AspectId>('original');
  const [brightness, setBrightness] = useState(0); const [contrast, setContrast] = useState(0);
  const [saturation, setSaturation] = useState(100); const [vignette, setVignette] = useState(0);
  const [windowPct, setWindowPct] = useState(100); const [edited, setEdited] = useState<HTMLCanvasElement | null>(null);
  useEffect(() => {
    setEdited(null);
    if (!source) return;
    try {
      let current: HTMLCanvasElement = source;
      if (rotation !== 0) current = rotateCanvas(current, rotation).canvas;
      if (flipH || flipV) current = flipCanvas(current, flipH && flipV ? 'both' : flipH ? 'horizontal' : 'vertical').canvas;
      if (aspect !== 'original') {
        const [aw, ah] = aspect.split(':').map(Number);
        const ratio = aw / ah;
        const cw = current.width / current.height > ratio ? Math.round(current.height * ratio) : current.width;
        const ch = current.width / current.height > ratio ? current.height : Math.round(current.width / ratio);
        current = cropCanvas(current, Math.round((current.width - cw) / 2), Math.round((current.height - ch) / 2), cw, ch).canvas;
      }
      const steps: FilterStep[] = [];
      if (brightness !== 0 || contrast !== 0) steps.push({ id: 'brightness-contrast', amount: brightness, size: contrast });
      if (saturation !== 100) steps.push({ id: 'saturate', amount: saturation });
      if (vignette > 0) steps.push({ id: 'vignette', amount: vignette });
      setEdited(applyFilters(cloneCanvas(current).canvas, steps));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not apply the edit stack.');
    }
  }, [source, rotation, flipH, flipV, aspect, brightness, contrast, saturation, vignette, setError]);
  const reset = () => {
    setRotation(0); setFlipH(false); setFlipV(false); setAspect('original'); setBrightness(0);
    setContrast(0); setSaturation(100); setVignette(0); setWindowPct(100);
  };
  const outW = edited ? Math.max(1, Math.round((edited.width * windowPct) / 100)) : 0;
  const outH = edited ? Math.max(1, Math.round((edited.height * windowPct) / 100)) : 0;
  const exportPng = async () => {
    if (!edited) return;
    setError('');
    try {
      const { canvas } = cropCanvas(edited, Math.round((edited.width - outW) / 2), Math.round((edited.height - outH) / 2), outW, outH);
      downloadBlobImmediate(await canvasToBlob(canvas, 'png'), `${files[0] ? fileBaseName(files[0].name) : 'photo'}-edited.png`, 'image/png');
    } catch (e) { setError(e instanceof Error ? e.message : 'PNG export failed.'); }
  };
  return (
    <div className="space-y-4">
      <Panel title="Photo editor" description="Stack transforms and tone edits. The pipeline is recomputed from the original each time — nothing is baked until export.">
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" label="Drop a photo to edit" />
      </Panel>
      {source && (
        <>
          <Panel title="Transform" description="Rotate, flip, then crop to an aspect preset.">
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                <ToolButton onClick={() => setRotation((prev) => (prev + 270) % 360)}><RotateCcw className="h-3.5 w-3.5" />Rotate left</ToolButton>
                <ToolButton onClick={() => setRotation((prev) => (prev + 90) % 360)}><RotateCw className="h-3.5 w-3.5" />Rotate right</ToolButton>
                <ToolButton onClick={() => setFlipH((prev) => !prev)} active={flipH}><FlipHorizontal className="h-3.5 w-3.5" />Flip H</ToolButton>
                <ToolButton onClick={() => setFlipV((prev) => !prev)} active={flipV}><FlipVertical className="h-3.5 w-3.5" />Flip V</ToolButton>
                <ToolButton onClick={reset}><Undo2 className="h-3.5 w-3.5" />Reset</ToolButton>
              </div>
              <Segmented ariaLabel="Crop aspect" value={aspect} onChange={setAspect} options={ASPECTS.map((item) => ({ id: item.id, label: item.label }))} />
            </div>
          </Panel>
          <Panel title="Tone" description="Brightness, contrast and saturation run through the shared filter engine; vignette is optional.">
            <div className="grid gap-4 sm:grid-cols-2">
              <Slider label="Brightness" value={brightness} onChange={setBrightness} min={-100} max={100} /><Slider label="Contrast" value={contrast} onChange={setContrast} min={-100} max={100} />
              <Slider label="Saturation" value={saturation} onChange={setSaturation} min={0} max={200} unit="%" /><Slider label="Vignette" value={vignette} onChange={setVignette} min={0} max={100} unit="%" hint="0 leaves the corners alone." />
            </div>
          </Panel>
          <Panel title="Preview & windowed export" description={edited ? `Edit ${edited.width} × ${edited.height} px · export window ${outW} × ${outH} px` : 'Building the preview…'} actions={<PrimaryButton onClick={() => void exportPng()} disabled={!edited}>Export window PNG</PrimaryButton>}>
            <div className="space-y-3">
              {edited && (
                <div className="relative mx-auto w-fit max-w-full">
                  <CanvasPreview canvas={edited} maxHeight={420} />
                  {windowPct < 100 && <div className="pointer-events-none absolute border-2 border-dashed border-[var(--accent)]" style={{ left: `${(100 - windowPct) / 2}%`, top: `${(100 - windowPct) / 2}%`, width: `${windowPct}%`, height: `${windowPct}%` }} />}
                </div>
              )}
              <Slider label="Export window" value={windowPct} onChange={setWindowPct} min={25} max={100} unit="%" hint="A centred crop of the edited result. 100% exports everything." />
            </div>
          </Panel>
        </>
      )}
      <ErrorCallout message={error} />
    </div>
  );
};

interface Pixel {
  x: number;
  y: number;
  r: number;
  g: number;
  b: number;
  a: number;
}

const ImageViewer: React.FC = () => {
  const { files, setFiles, source, error } = useSource();
  const viewportRef = useRef<HTMLDivElement>(null);
  const viewRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{ x: number; y: number; panX: number; panY: number } | null>(null);
  const [zoom, setZoom] = useState(100); const [pan, setPan] = useState({ x: 0, y: 0 });
  const [pixel, setPixel] = useState<Pixel | null>(null); const [palette, setPalette] = useState<string[]>([]);
  useEffect(() => {
    setZoom(100); setPan({ x: 0, y: 0 }); setPixel(null);
    if (!source) { setPalette([]); return; }
    try { setPalette([...new Set(extractPalette(source, 6, Math.max(4, Math.ceil(Math.max(source.width, source.height) / 400))).map((color) => color.hex))]); }
    catch { setPalette([]); }
  }, [source]);
  useEffect(() => {
    const canvas = viewRef.current;
    if (!canvas || !source) return;
    canvas.width = source.width; canvas.height = source.height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height); ctx.drawImage(source, 0, 0);
  }, [source]);

  const fit = () => {
    const viewport = viewportRef.current;
    if (!viewport || !source) return;
    const next = Math.round(Math.min((viewport.clientWidth - 24) / source.width, (viewport.clientHeight - 24) / source.height) * 100);
    setZoom(Math.max(10, Math.min(800, next)));
    setPan({ x: 0, y: 0 });
  };

  const onDown = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = { x: event.clientX, y: event.clientY, panX: pan.x, panY: pan.y };
  };

  const onMove = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (dragRef.current) setPan({ x: dragRef.current.panX + (event.clientX - dragRef.current.x), y: dragRef.current.panY + (event.clientY - dragRef.current.y) });
    if (!source) return;
    const rect = event.currentTarget.getBoundingClientRect();
    const px = Math.floor(((event.clientX - rect.left) / rect.width) * source.width);
    const py = Math.floor(((event.clientY - rect.top) / rect.height) * source.height);
    if (px < 0 || py < 0 || px >= source.width || py >= source.height) { setPixel(null); return; }
    const ctx = source.getContext('2d');
    if (!ctx) return;
    const data = ctx.getImageData(px, py, 1, 1).data;
    setPixel({ x: px, y: py, r: data[0], g: data[1], b: data[2], a: data[3] });
  };

  return (
    <div className="space-y-4">
      <Panel title="Image viewer" description="Zoom, pan over a checkerboard, and read the exact pixel under the cursor.">
        <FileDropzone files={files} onFilesChange={setFiles} accept="image/*" label="Drop an image to inspect" />
      </Panel>
      {source ? (
        <Panel title="Viewport" description={`${source.width} × ${source.height} px · zoom ${zoom}%`} actions={<div className="flex flex-wrap items-center gap-2"><ToolButton onClick={() => { setZoom(100); setPan({ x: 0, y: 0 }); }}>100%</ToolButton><ToolButton onClick={fit}>Fit</ToolButton></div>}>
          <div className="space-y-3">
            <div ref={viewportRef} className="relative h-[420px] overflow-hidden rounded-lg border border-[var(--border-subtle)]" style={{ backgroundImage: 'repeating-conic-gradient(var(--bg-muted) 0% 25%, var(--bg-surface) 0% 50%)', backgroundSize: '20px 20px' }}>
              <canvas
                ref={viewRef}
                onPointerDown={onDown}
                onPointerMove={onMove}
                onPointerUp={() => { dragRef.current = null; }}
                onPointerCancel={() => { dragRef.current = null; }}
                className="absolute left-1/2 top-1/2 touch-none cursor-crosshair border border-[var(--border-strong)]"
                style={{ width: (source.width * zoom) / 100, height: (source.height * zoom) / 100, transform: `translate(-50%, -50%) translate(${pan.x}px, ${pan.y}px)`, imageRendering: zoom >= 300 ? 'pixelated' : 'auto' }}
              />
            </div>
            <Slider label="Zoom" value={zoom} onChange={setZoom} min={10} max={800} unit="%" hint="Drag the image to pan. Pixel readout is exact at every zoom." />
            <div className="flex items-start gap-2">
              <Crosshair className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent)]" />
              {pixel ? <p className="font-mono text-[11px] leading-relaxed text-[var(--text-secondary)]">x {pixel.x} · y {pixel.y} · {rgbToHex(pixel)} · rgb({pixel.r}, {pixel.g}, {pixel.b}) · alpha {(pixel.a / 255).toFixed(2)}</p> : <p className="text-[11px] text-[var(--text-muted)]">Hover the image to read a pixel.</p>}
            </div>
          </div>
        </Panel>
      ) : (
        <div className="flex min-h-40 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--border-strong)] bg-[var(--bg-canvas)] px-4 text-center text-xs text-[var(--text-muted)]"><ScanLine className="h-5 w-5 text-[var(--accent)]" />Drop an image to inspect its pixels.</div>
      )}
      {palette.length > 0 && (
        <Panel title="Dominant palette" description="Six-colour median cut, alpha-aware, sampled from the decoded pixels.">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {palette.map((hex) => (
              <div key={hex} className="overflow-hidden rounded-lg border border-[var(--border-subtle)]">
                <div className="h-14" style={{ background: hex }} />
                <p className="bg-[var(--bg-canvas)] px-2 py-1 text-center font-mono text-[10px] uppercase text-[var(--text-secondary)]">{hex}</p>
              </div>
            ))}
          </div>
        </Panel>
      )}
      <ErrorCallout message={error} />
    </div>
  );
};

export const ImageCaptureTools: React.FC<{ mode: CaptureMode }> = ({ mode }) => {
  if (mode === 'webcam-photo') return <WebcamTool />;
  if (mode === 'screenshot-studio') return <ScreenshotStudio />;
  if (mode === 'photo-editor') return <PhotoEditor />;
  return <ImageViewer />;
};
