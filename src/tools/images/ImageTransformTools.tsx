import React, { useEffect, useRef, useState } from 'react';
import { Crop } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import { ColorField, ErrorCallout, Field, Grid2, NumberField, Panel, PrimaryButton, Segmented, Slider, Toggle, useObjectUrl } from '../../components/ui/Controls';
import {
  addBorder, canvasFromImage, canvasToBlob, circleCropCanvas, createCanvas, cropCanvas, decodeImage,
  dimensionsLabel, fileBaseName, flattenOnto, flipCanvas, resizeCanvas, rotateCanvas, roundedCornersCanvas,
  splitCanvas, type DecodedImage,
} from '../../engines/image';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type TransformMode =
  | 'image-resize'
  | 'batch-resize'
  | 'image-crop'
  | 'batch-crop'
  | 'image-rotate'
  | 'batch-rotate'
  | 'image-flip'
  | 'image-transform'
  | 'circle-crop'
  | 'rounded-corners'
  | 'image-border'
  | 'image-split';

type Fit = 'contain' | 'cover' | 'fill' | 'inside';
type FlipAxis = 'horizontal' | 'vertical' | 'both';
type FlipChoice = 'none' | FlipAxis;
type Size = { width: number; height: number };

interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

interface RenderedOutput {
  canvas: HTMLCanvasElement;
  name: string;
}

const BATCH_MODES: readonly TransformMode[] = ['batch-resize', 'batch-crop', 'batch-rotate'];
const PREVIEW_MODES: readonly TransformMode[] = ['circle-crop', 'rounded-corners', 'image-border'];
const META: Partial<Record<TransformMode, { suffix: string; action: string }>> = {
  'circle-crop': { suffix: 'circle', action: 'Export circle PNG' },
  'rounded-corners': { suffix: 'rounded', action: 'Export rounded PNG' },
  'image-border': { suffix: 'bordered', action: 'Export bordered PNG' },
  'image-transform': { suffix: 'transformed', action: 'Transform & export' },
};

const FIT_OPTIONS: { id: Fit; label: string; hint: string }[] = [
  { id: 'contain', label: 'Contain', hint: 'Letterbox inside the box' },
  { id: 'cover', label: 'Cover', hint: 'Fill the box and crop' },
  { id: 'fill', label: 'Fill', hint: 'Scale to fit, may enlarge' },
  { id: 'inside', label: 'Inside', hint: 'Fit inside, never upscale' },
];
const FIT_HINT: Record<Fit, string> = {
  contain: 'Exact target canvas, image centred on the background colour.',
  cover: 'Exact target canvas, overflow cropped — no background needed.',
  fill: 'Keeps aspect ratio and scales to fit the box, so it can enlarge.',
  inside: 'Inside never upscales — images smaller than the box stay original size.',
};
const FLIP_OPTIONS: { id: FlipAxis; label: string }[] = [
  { id: 'horizontal', label: 'Horizontal' },
  { id: 'vertical', label: 'Vertical' },
  { id: 'both', label: 'Both' },
];
const FLIP_CHOICES: { id: FlipChoice; label: string }[] = [{ id: 'none', label: 'None' }, ...FLIP_OPTIONS];
const ANGLE_OPTIONS = [{ id: '90', label: '90°' }, { id: '180', label: '180°' }, { id: '270', label: '270°' }];
const DIRECTION_OPTIONS: { id: 'horizontal' | 'vertical'; label: string }[] = [
  { id: 'horizontal', label: 'Horizontal' },
  { id: 'vertical', label: 'Vertical' },
];
const GHOST = 'lk-interactive rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]';

function clampRect(rect: Rect, width: number, height: number): Rect {
  const x = Math.min(Math.max(0, Math.round(rect.x || 0)), Math.max(0, width - 1));
  const y = Math.min(Math.max(0, Math.round(rect.y || 0)), Math.max(0, height - 1));
  return { x, y, width: Math.min(Math.max(1, Math.round(rect.width || 1)), width - x), height: Math.min(Math.max(1, Math.round(rect.height || 1)), height - y) };
}

function percentRect(width: number, height: number, left: number, top: number, right: number, bottom: number): Rect {
  const x = Math.round((width * left) / 100);
  const y = Math.round((height * top) / 100);
  return clampRect({ x, y, width: width - x - Math.round((width * right) / 100), height: height - y - Math.round((height * bottom) / 100) }, width, height);
}

/** Free-angle rotation: rotateCanvas snaps to quarter turns, so compose its canvas plumbing. */
function rotateFree(source: HTMLCanvasElement, degrees: number): HTMLCanvasElement {
  const radians = (degrees * Math.PI) / 180;
  const cos = Math.abs(Math.cos(radians));
  const sin = Math.abs(Math.sin(radians));
  const width = Math.max(1, Math.round(source.width * cos + source.height * sin));
  const height = Math.max(1, Math.round(source.width * sin + source.height * cos));
  const { canvas, ctx } = createCanvas(width, height, true);
  ctx.translate(width / 2, height / 2);
  ctx.rotate(radians);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return canvas;
}

/** One decode per selected file: exact dimensions plus, when needed, a 720px preview copy. */
function useDecodedSource(file: File | null, wantBase: boolean) {
  const [state, setState] = useState<{ size: Size | null; base: HTMLCanvasElement | null; scale: number }>({ size: null, base: null, scale: 1 });
  useEffect(() => {
    setState({ size: null, base: null, scale: 1 });
    if (!file) return;
    let cancelled = false;
    void (async () => {
      try {
        const decoded = await decodeImage(file);
        try {
          if (cancelled) return;
          const factor = wantBase ? Math.min(1, 720 / Math.max(decoded.width, decoded.height)) : 1;
          setState({
            size: { width: decoded.width, height: decoded.height },
            base: wantBase ? canvasFromImage(decoded, decoded.width * factor, decoded.height * factor).canvas : null,
            scale: factor,
          });
        } finally {
          decoded.close();
        }
      } catch {
        if (!cancelled) setState({ size: null, base: null, scale: 1 });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [file, wantBase]);
  return state;
}

export const ImageTransformTools: React.FC<{ mode: TransformMode }> = ({ mode }) => {
  const isBatch = BATCH_MODES.includes(mode);
  const usesResize = mode === 'image-resize' || mode === 'batch-resize';
  const isCrop = mode === 'image-crop';
  const isRotate = mode === 'image-rotate' || mode === 'batch-rotate';
  const isDecorate = mode === 'circle-crop' || mode === 'rounded-corners' || mode === 'image-border';
  const showsResultPreview = PREVIEW_MODES.includes(mode);

  const [files, setFiles] = useState<File[]>([]);
  const [results, setResults] = useState<DownloadItem[]>([]);
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState(false);

  const [width, setWidth] = useState(1080);
  const [height, setHeight] = useState(1080);
  const [lockAspect, setLockAspect] = useState(true);
  const [fit, setFit] = useState<Fit>('contain');
  const [background, setBackground] = useState('#ffffff');
  const [crop, setCrop] = useState<Rect>({ x: 0, y: 0, width: 1, height: 1 });
  const [draft, setDraft] = useState<Rect | null>(null);
  const [pLeft, setPLeft] = useState(5);
  const [pTop, setPTop] = useState(5);
  const [pRight, setPRight] = useState(5);
  const [pBottom, setPBottom] = useState(5);
  const [angle, setAngle] = useState(90);
  const [flip, setFlip] = useState<FlipAxis>('horizontal');
  const [freeAngle, setFreeAngle] = useState(0);
  const [flipChoice, setFlipChoice] = useState<FlipChoice>('none');
  const [scale, setScale] = useState(100);
  const [whiteCircle, setWhiteCircle] = useState(false);
  const [radius, setRadius] = useState(24);
  const [borderWidth, setBorderWidth] = useState(16);
  const [borderColor, setBorderColor] = useState('#ffffff');
  const [borderRadius, setBorderRadius] = useState(0);
  const [splitDirection, setSplitDirection] = useState<'horizontal' | 'vertical'>('horizontal');
  const [pieces, setPieces] = useState(4);

  const previewUrl = useObjectUrl(isBatch ? null : files[0] ?? null);
  const { size: sourceSize, base: previewBase, scale: previewScale } = useDecodedSource(files[0] ?? null, showsResultPreview);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const cropBoxRef = useRef<HTMLDivElement>(null);
  const dragStart = useRef<{ x: number; y: number } | null>(null);
  const draftRef = useRef<Rect | null>(null);

  useEffect(() => {
    return () => revokeDownloadItems(results);
  }, [results]);

  useEffect(() => {
    if (!sourceSize) return;
    setWidth(sourceSize.width);
    setHeight(sourceSize.height);
    setCrop({ x: 0, y: 0, width: sourceSize.width, height: sourceSize.height });
    setRadius(Math.round(Math.min(sourceSize.width, sourceSize.height) * 0.06));
  }, [sourceSize]);

  useEffect(() => {
    const canvas = previewRef.current;
    if (!canvas || !previewBase) return;
    let rendered: HTMLCanvasElement;
    if (mode === 'rounded-corners') {
      rendered = roundedCornersCanvas(previewBase, radius * previewScale).canvas;
    } else if (mode === 'image-border') {
      rendered = addBorder(previewBase, borderWidth * previewScale, borderColor, borderRadius * previewScale).canvas;
    } else {
      const circled = circleCropCanvas(previewBase).canvas;
      rendered = whiteCircle ? flattenOnto(circled, '#ffffff').canvas : circled;
    }
    canvas.width = rendered.width;
    canvas.height = rendered.height;
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.drawImage(rendered, 0, 0);
  }, [mode, previewBase, previewScale, radius, borderWidth, borderColor, borderRadius, whiteCircle]);

  const aspect = sourceSize && sourceSize.height > 0 ? sourceSize.width / sourceSize.height : 1;
  const changeWidth = (next: number) => {
    setWidth(next);
    if (lockAspect) setHeight(Math.max(1, Math.round(next / aspect)));
  };
  const changeHeight = (next: number) => {
    setHeight(next);
    if (lockAspect) setWidth(Math.max(1, Math.round(next * aspect)));
  };

  let predicted: Size | null = null;
  if (sourceSize) {
    const boxW = Math.max(1, Math.round(width));
    const boxH = Math.max(1, Math.round(height));
    if (fit === 'contain' || fit === 'cover') {
      predicted = { width: boxW, height: boxH };
    } else {
      const ratio = Math.min(boxW / sourceSize.width, boxH / sourceSize.height);
      const used = fit === 'inside' ? Math.min(1, ratio) : ratio;
      predicted = { width: Math.max(1, Math.round(sourceSize.width * used)), height: Math.max(1, Math.round(sourceSize.height * used)) };
    }
  }

  const wholeImage: Rect | null = sourceSize ? { x: 0, y: 0, width: sourceSize.width, height: sourceSize.height } : null;
  const shownCrop = draft ?? crop;
  const shortEdge = sourceSize ? Math.min(sourceSize.width, sourceSize.height) : 0;
  const radiusMax = shortEdge ? Math.max(1, Math.floor(shortEdge / 2)) : 512;
  const percent = (value: number, total: number) => `${Math.max(0, Math.min(100, (value / Math.max(1, total)) * 100))}%`;

  const setDraftRect = (rect: Rect | null) => {
    draftRef.current = rect;
    setDraft(rect);
  };
  const pointFromEvent = (event: React.PointerEvent<HTMLDivElement>) => {
    const box = cropBoxRef.current;
    if (!box || !sourceSize) return { x: 0, y: 0 };
    const rect = box.getBoundingClientRect();
    return {
      x: Math.min(sourceSize.width, Math.max(0, ((event.clientX - rect.left) / Math.max(1, rect.width)) * sourceSize.width)),
      y: Math.min(sourceSize.height, Math.max(0, ((event.clientY - rect.top) / Math.max(1, rect.height)) * sourceSize.height)),
    };
  };
  const startDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!sourceSize) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    const point = pointFromEvent(event);
    dragStart.current = point;
    setDraftRect({ x: point.x, y: point.y, width: 0, height: 0 });
  };
  const moveDrag = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStart.current;
    if (!start) return;
    const point = pointFromEvent(event);
    setDraftRect({ x: Math.min(start.x, point.x), y: Math.min(start.y, point.y), width: Math.abs(point.x - start.x), height: Math.abs(point.y - start.y) });
  };
  const endDrag = () => {
    if (!dragStart.current || !sourceSize) return;
    dragStart.current = null;
    const finished = draftRef.current;
    if (finished && finished.width >= 4 && finished.height >= 4) setCrop(clampRect(finished, sourceSize.width, sourceSize.height));
    setDraftRect(null);
  };
  const resetCrop = () => {
    setDraftRect(null);
    if (wholeImage) setCrop(wholeImage);
  };

  const verb = mode.includes('crop') ? 'crop' : mode.includes('rotate') ? 'rotate' : mode.includes('resize')
    ? 'resize' : mode.includes('split') ? 'split' : mode.includes('flip') ? 'flip' : 'edit';
  const suffix = META[mode]?.suffix ?? (verb === 'split' ? 'part' : verb === 'crop' ? 'cropped' : `${verb}d`);
  const action = META[mode]?.action ?? `${verb[0].toUpperCase()}${verb.slice(1)} & export`;

  const renderOutputs = (decoded: DecodedImage, file: File): RenderedOutput[] => {
    const base = canvasFromImage(decoded, decoded.width, decoded.height).canvas;
    let out = base;
    switch (mode) {
      case 'image-resize':
      case 'batch-resize':
        out = resizeCanvas(decoded, {
          width: Math.max(1, Math.round(width)),
          height: Math.max(1, Math.round(height)),
          fit,
          background: fit === 'contain' ? background : undefined,
        }).canvas;
        break;
      case 'image-crop': {
        const rect = clampRect(crop, decoded.width, decoded.height);
        out = cropCanvas(base, rect.x, rect.y, rect.width, rect.height).canvas;
        break;
      }
      case 'batch-crop': {
        const rect = percentRect(decoded.width, decoded.height, pLeft, pTop, pRight, pBottom);
        out = cropCanvas(base, rect.x, rect.y, rect.width, rect.height).canvas;
        break;
      }
      case 'image-rotate':
      case 'batch-rotate':
        out = rotateCanvas(base, angle).canvas;
        break;
      case 'image-flip':
        out = flipCanvas(base, flip).canvas;
        break;
      case 'image-transform': {
        let step = base;
        if (flipChoice !== 'none') step = flipCanvas(step, flipChoice).canvas;
        if (freeAngle !== 0) step = rotateFree(step, freeAngle);
        if (scale !== 100) step = canvasFromImage(step, (step.width * scale) / 100, (step.height * scale) / 100).canvas;
        out = step;
        break;
      }
      case 'circle-crop': {
        const circled = circleCropCanvas(base).canvas;
        out = whiteCircle ? flattenOnto(circled, '#ffffff').canvas : circled;
        break;
      }
      case 'rounded-corners':
        out = roundedCornersCanvas(base, radius).canvas;
        break;
      case 'image-border':
        out = addBorder(base, borderWidth, borderColor, borderRadius).canvas;
        break;
      case 'image-split':
        return splitCanvas(base, pieces, splitDirection).map((canvas, index) => ({
          canvas,
          name: `${fileBaseName(file.name)}-part-${index + 1}.png`,
        }));
    }
    return [{ canvas: out, name: `${fileBaseName(file.name)}-${suffix}.png` }];
  };

  const run = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError('');
    revokeDownloadItems(results);
    setResults([]);
    const next: DownloadItem[] = [];
    try {
      // Sequential: a batch never holds more than one decoded bitmap at a time.
      for (const file of files) {
        const decoded = await decodeImage(file);
        try {
          const outputs = renderOutputs(decoded, file);
          if (outputs.length === 0) throw new Error('This image produced no output pieces.');
          for (const output of outputs) next.push(createDownloadItem(await canvasToBlob(output.canvas, 'png', 1), output.name, 'image/png'));
        } finally {
          decoded.close();
        }
      }
      setResults(next);
    } catch (e) {
      revokeDownloadItems(next);
      setError(e instanceof Error ? e.message : 'Export failed.');
    } finally {
      setProcessing(false);
    }
  };

  const image = (className: string) =>
    previewUrl ? <img src={previewUrl} alt={files[0]?.name ?? 'preview'} draggable={false} className={className} /> : <p className="p-8 text-xs text-[var(--text-muted)]">Building preview…</p>;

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
        multiple={isBatch}
        label={`Drop ${isBatch ? 'images' : 'an image'} to ${verb}`}
        hint={isBatch ? 'One PNG per file, processed one at a time to protect memory.' : 'PNG output at full resolution — previews are downscaled for speed.'}
      />

      {files.length > 0 && (
        <>
          {!isBatch && (
            <Panel
              title="Preview"
              description={sourceSize ? dimensionsLabel(sourceSize.width, sourceSize.height) : 'Reading image…'}
              actions={isCrop ? <span className="text-[11px] text-[var(--text-muted)]">Drag on the image to set the crop</span> : undefined}
            >
              {isCrop ? (
                <div
                  ref={cropBoxRef}
                  onPointerDown={startDrag}
                  onPointerMove={moveDrag}
                  onPointerUp={endDrag}
                  onPointerCancel={endDrag}
                  className="relative inline-block max-w-full cursor-crosshair touch-none select-none overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]"
                >
                  {image('block max-h-72 w-auto max-w-full')}
                  {sourceSize && (
                    <div
                      className="pointer-events-none absolute border-2 border-[var(--accent)]"
                      style={{
                        left: percent(shownCrop.x, sourceSize.width),
                        top: percent(shownCrop.y, sourceSize.height),
                        width: percent(shownCrop.width, sourceSize.width),
                        height: percent(shownCrop.height, sourceSize.height),
                        boxShadow: '0 0 0 9999px color-mix(in srgb, var(--bg-canvas) 72%, transparent)',
                      }}
                    >
                      <span className="absolute left-1 top-1 rounded bg-[var(--bg-canvas)] px-1 py-0.5 font-mono text-[10px] text-[var(--text-primary)]">
                        {Math.round(shownCrop.width)} × {Math.round(shownCrop.height)}
                      </span>
                    </div>
                  )}
                </div>
              ) : showsResultPreview ? (
                <div className="flex flex-col items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
                  {previewBase ? <canvas ref={previewRef} className="block max-h-64 max-w-full" /> : image('block max-h-64 w-auto max-w-full rounded object-contain')}
                  <p className="text-[10px] text-[var(--text-muted)]">Live preview at {Math.round(previewScale * 100)}% · export renders full resolution</p>
                </div>
              ) : (
                <div className="flex items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
                  {image('max-h-64 w-auto max-w-full rounded object-contain')}
                </div>
              )}
            </Panel>
          )}

          <div className="grid gap-4 lg:grid-cols-2">
            {usesResize && (
              <Panel title="Size & fit" description={isBatch ? 'Fixed pixel size applied to every image.' : 'Exact output canvas size.'}>
                <div className="space-y-3">
                  <Grid2>
                    <NumberField label="Width" value={width} onChange={changeWidth} min={1} max={20000} unit="px" />
                    <NumberField label="Height" value={height} onChange={changeHeight} min={1} max={20000} unit="px" />
                  </Grid2>
                  <Toggle label="Lock aspect ratio" checked={lockAspect} onChange={setLockAspect} hint={sourceSize ? `Following ${sourceSize.width} × ${sourceSize.height} px.` : 'Ratio comes from the first file.'} />
                  <Segmented value={fit} onChange={setFit} options={FIT_OPTIONS} ariaLabel="Fit mode" />
                  <p className="text-[11px] text-[var(--text-muted)]">{FIT_HINT[fit]}</p>
                  {fit === 'contain' && <ColorField label="Background" value={background} onChange={setBackground} />}
                  {predicted && <p className="font-mono text-[11px] text-[var(--text-primary)]">Output {dimensionsLabel(predicted.width, predicted.height)}</p>}
                </div>
              </Panel>
            )}

            {(isCrop || mode === 'batch-crop') && (
              <Panel
                title={isCrop ? 'Crop rectangle' : 'Crop by percentage'}
                description={isCrop ? 'Drag on the preview or type exact pixels.' : 'Applied to each file relative to its own size.'}
              >
                {isCrop ? (
                  <div className="space-y-3">
                    <Grid2>
                      <NumberField label="X" value={crop.x} onChange={(v) => setCrop((c) => ({ ...c, x: v }))} min={0} unit="px" />
                      <NumberField label="Y" value={crop.y} onChange={(v) => setCrop((c) => ({ ...c, y: v }))} min={0} unit="px" />
                      <NumberField label="Width" value={crop.width} onChange={(v) => setCrop((c) => ({ ...c, width: v }))} min={1} unit="px" />
                      <NumberField label="Height" value={crop.height} onChange={(v) => setCrop((c) => ({ ...c, height: v }))} min={1} unit="px" />
                    </Grid2>
                    <div className="flex flex-wrap items-center gap-2">
                      <button type="button" className={GHOST} onClick={() => wholeImage && setCrop(wholeImage)}>Select whole image</button>
                      <button type="button" className={GHOST} onClick={resetCrop}>Reset</button>
                    </div>
                    <p className="text-[11px] text-[var(--text-muted)]">Output {Math.round(crop.width)} × {Math.round(crop.height)} px · values clamped on export.</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <Grid2>
                      <NumberField label="Left" value={pLeft} onChange={setPLeft} min={0} max={45} unit="%" />
                      <NumberField label="Top" value={pTop} onChange={setPTop} min={0} max={45} unit="%" />
                      <NumberField label="Right" value={pRight} onChange={setPRight} min={0} max={45} unit="%" />
                      <NumberField label="Bottom" value={pBottom} onChange={setPBottom} min={0} max={45} unit="%" />
                    </Grid2>
                    <p className="text-[11px] text-[var(--text-muted)]">Each file keeps the rectangle between these insets.</p>
                  </div>
                )}
              </Panel>
            )}

            {(isRotate || mode === 'image-flip' || mode === 'image-transform') && (
              <Panel
                title={mode === 'image-flip' ? 'Flip axis' : mode === 'image-transform' ? 'Transform' : 'Rotation'}
                description={mode === 'image-transform' ? 'Flip, rotate and scale into one PNG.' : isBatch ? 'The same quarter turn is applied to every file.' : 'Quarter turns keep every pixel.'}
              >
                <div className="space-y-3">
                  {isRotate && (
                    <>
                      <Segmented value={String(angle)} onChange={(value) => setAngle(Number(value))} options={ANGLE_OPTIONS} ariaLabel="Rotation angle" />
                      <p className="text-[11px] text-[var(--text-muted)]">90° and 270° swap width and height; 180° keeps the canvas size.</p>
                    </>
                  )}
                  {mode === 'image-flip' && <Segmented value={flip} onChange={setFlip} options={FLIP_OPTIONS} ariaLabel="Flip axis" />}
                  {mode === 'image-transform' && (
                    <>
                      <Slider label="Rotation" min={-180} max={180} value={freeAngle} onChange={setFreeAngle} unit="°" hint="The canvas grows to fit the whole rotated image." />
                      <Field label="Flip">
                        <Segmented value={flipChoice} onChange={setFlipChoice} options={FLIP_CHOICES} ariaLabel="Flip" />
                      </Field>
                      <Slider label="Scale" min={10} max={200} step={5} value={scale} onChange={setScale} unit="%" />
                    </>
                  )}
                </div>
              </Panel>
            )}

            {isDecorate && (
              <Panel
                title={mode === 'circle-crop' ? 'Circle mask' : mode === 'rounded-corners' ? 'Corner radius' : 'Border'}
                description={mode === 'circle-crop' ? 'Crops to the largest centred circle.' : mode === 'rounded-corners' ? 'Rounds all four corners with transparent cut-outs.' : 'Adds an even border on every side.'}
              >
                <div className="space-y-3">
                  {mode === 'circle-crop' && (
                    <>
                      <Toggle label="Fill corners white" checked={whiteCircle} onChange={setWhiteCircle} hint="Off keeps the corners transparent in the PNG." />
                      {sourceSize && <p className="text-[11px] text-[var(--text-muted)]">Output is {shortEdge} × {shortEdge} px.</p>}
                    </>
                  )}
                  {mode === 'rounded-corners' && (
                    <Slider label="Radius" min={0} max={radiusMax} value={radius} onChange={setRadius} unit="px" hint={`Capped at half the short edge (${radiusMax} px).`} />
                  )}
                  {mode === 'image-border' && (
                    <>
                      <Grid2>
                        <NumberField label="Width" value={borderWidth} onChange={setBorderWidth} min={0} max={2000} unit="px" />
                        <NumberField label="Corner radius" value={borderRadius} onChange={setBorderRadius} min={0} max={2000} unit="px" hint="The outer edge inherits radius + width." />
                      </Grid2>
                      <ColorField label="Border colour" value={borderColor} onChange={setBorderColor} />
                      <p className="text-[11px] text-[var(--text-muted)]">Output grows by twice the border width.</p>
                    </>
                  )}
                </div>
              </Panel>
            )}

            {mode === 'image-split' && (
              <Panel title="Split" description="Exports each slice as its own PNG.">
                <div className="space-y-3">
                  <Field label="Direction">
                    <Segmented value={splitDirection} onChange={setSplitDirection} options={DIRECTION_OPTIONS} ariaLabel="Split direction" />
                  </Field>
                  <Slider label="Pieces" min={2} max={12} value={pieces} onChange={setPieces} unit="" />
                  {sourceSize && (
                    <p className="text-[11px] text-[var(--text-muted)]">
                      {pieces} PNGs · each about{' '}
                      {splitDirection === 'horizontal'
                        ? `${Math.ceil(sourceSize.width / pieces)} × ${sourceSize.height}`
                        : `${sourceSize.width} × ${Math.ceil(sourceSize.height / pieces)}`}{' '}
                      px · the last piece takes the remainder.
                    </p>
                  )}
                </div>
              </Panel>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <PrimaryButton onClick={run} busy={processing} busyLabel="Rendering PNG…" icon={<Crop className="h-3.5 w-3.5" />}>
              {action}
            </PrimaryButton>
            <p className="text-[11px] text-[var(--text-muted)]">
              {files.length} {files.length === 1 ? 'file' : 'files'} · {isBatch ? 'one PNG per input, sequential' : 'PNG · transparency preserved'}
            </p>
          </div>
        </>
      )}

      <ErrorCallout message={error} />

      <ResultBar
        items={results}
        sourceBytes={isBatch ? files.reduce((sum, file) => sum + file.size, 0) : files[0]?.size}
        zipName={`${mode}-export.zip`}
        summary={isBatch ? 'One PNG per input file.' : undefined}
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }}
      />
    </div>
  );
};
