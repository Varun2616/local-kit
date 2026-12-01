import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  Highlighter,
  PenTool,
  ShieldAlert,
  Square,
  Type,
  Undo2,
} from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  applyOverlaysToPdf,
  canvasToUint8Array,
  closePdfJsDocument,
  disposeCanvas,
  openPdfJsDocument,
  renderPdfPageToCanvas,
  type PageOverlayItem,
} from '../../engines/pdfCore';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type CanvasMode = 'annotate' | 'editor' | 'sign' | 'redact';
type ActiveBrush = 'freehand' | 'highlight' | 'rect' | 'text' | 'redact' | 'signature';

export const PdfCanvasAnnotateTool: React.FC<{ mode: CanvasMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [brush, setBrush] = useState<ActiveBrush>(
    mode === 'redact' ? 'redact' : mode === 'sign' ? 'signature' : mode === 'editor' ? 'text' : 'freehand'
  );
  const [colorHex, setColorHex] = useState(mode === 'redact' ? '#000000' : '#2563eb');
  const [textInput, setTextInput] = useState('Approved');
  const [fontSize, setFontSize] = useState(16);
  const [overlays, setOverlays] = useState<PageOverlayItem[]>([]);
  const [rasterizeRedacted, setRasterizeRedacted] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);

  // Signature pad state
  const [sigMode, setSigMode] = useState<'draw' | 'type' | 'upload'>('draw');
  const [typedSig, setTypedSig] = useState('A. Signer');
  const [sigBytes, setSigBytes] = useState<Uint8Array | null>(null);
  const sigCanvasRef = useRef<HTMLCanvasElement>(null);
  const sigDrawingRef = useRef(false);

  const pageCanvasRef = useRef<HTMLCanvasElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const pdfDocRef = useRef<Awaited<ReturnType<typeof openPdfJsDocument>> | null>(null);

  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const freehandPtsRef = useRef<{ x: number; y: number }[]>([]);

  useEffect(() => {
    return () => revokeDownloadItems(results);
  }, [results]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (pdfDocRef.current) {
        await closePdfJsDocument(pdfDocRef.current);
        pdfDocRef.current = null;
      }
      setPageCount(0);
      setCurrentPage(1);
      setOverlays([]);
      setError('');
      if (files.length === 0) return;

      try {
        const bytes = new Uint8Array(await files[0].arrayBuffer());
        const doc = await openPdfJsDocument(bytes);
        if (cancelled) {
          await closePdfJsDocument(doc);
          return;
        }
        pdfDocRef.current = doc;
        setPageCount(doc.numPages);
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Unable to load PDF.');
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [files]);

  const drawOverlayPreview = (
    draft?: { x0: number; y0: number; x1: number; y1: number }
  ) => {
    const ovCanvas = overlayCanvasRef.current;
    if (!ovCanvas) return;
    const ctx = ovCanvas.getContext('2d');
    if (!ctx) return;
    const w = ovCanvas.width;
    const h = ovCanvas.height;
    ctx.clearRect(0, 0, w, h);

    for (const item of overlays.filter((o) => o.page1Based === currentPage)) {
      if (item.kind === 'redact') {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.92)';
        ctx.fillRect(item.xNorm * w, item.yNorm * h, item.wNorm * w, item.hNorm * h);
      } else if (item.kind === 'highlight') {
        ctx.fillStyle = 'rgba(250, 204, 21, 0.38)';
        ctx.fillRect(item.xNorm * w, item.yNorm * h, item.wNorm * w, item.hNorm * h);
      } else if (item.kind === 'rect') {
        ctx.strokeStyle = item.colorHex ?? '#2563eb';
        ctx.lineWidth = 2;
        ctx.strokeRect(item.xNorm * w, item.yNorm * h, item.wNorm * w, item.hNorm * h);
      } else if (item.kind === 'text' && item.text) {
        ctx.fillStyle = item.colorHex ?? '#111827';
        ctx.font = `600 ${(item.fontSize ?? 16) * 1.25}px sans-serif`;
        ctx.fillText(item.text, item.xNorm * w, item.yNorm * h + (item.fontSize ?? 16));
      } else if (item.kind === 'freehand' && item.pointsNorm && item.pointsNorm.length > 1) {
        ctx.strokeStyle = item.colorHex ?? '#2563eb';
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(item.pointsNorm[0].x * w, item.pointsNorm[0].y * h);
        for (let i = 1; i < item.pointsNorm.length; i++) {
          ctx.lineTo(item.pointsNorm[i].x * w, item.pointsNorm[i].y * h);
        }
        ctx.stroke();
      } else if (item.kind === 'image') {
        ctx.strokeStyle = '#0d9488';
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(item.xNorm * w, item.yNorm * h, item.wNorm * w, item.hNorm * h);
        ctx.setLineDash([]);
        ctx.fillStyle = '#0d9488';
        ctx.font = '600 12px sans-serif';
        ctx.fillText('Signature placed', item.xNorm * w + 4, item.yNorm * h + 14);
      }
    }

    if (draft) {
      const rx = Math.min(draft.x0, draft.x1) * w;
      const ry = Math.min(draft.y0, draft.y1) * h;
      const rw = Math.abs(draft.x1 - draft.x0) * w;
      const rh = Math.abs(draft.y1 - draft.y0) * h;
      ctx.fillStyle =
        brush === 'redact'
          ? 'rgba(0,0,0,0.7)'
          : brush === 'highlight'
            ? 'rgba(250,204,21,0.4)'
            : 'rgba(37,99,235,0.18)';
      ctx.fillRect(rx, ry, rw, rh);
    }
  };

  useEffect(() => {
    let cancelled = false;
    const renderPage = async () => {
      const doc = pdfDocRef.current;
      const base = pageCanvasRef.current;
      const ov = overlayCanvasRef.current;
      if (!doc || !base || !ov || currentPage < 1 || currentPage > doc.numPages) return;
      const { canvas } = await renderPdfPageToCanvas(doc, currentPage, 1.3);
      if (cancelled) {
        disposeCanvas(canvas);
        return;
      }
      base.width = canvas.width;
      base.height = canvas.height;
      ov.width = canvas.width;
      ov.height = canvas.height;
      base.getContext('2d')?.drawImage(canvas, 0, 0);
      disposeCanvas(canvas);
      drawOverlayPreview();
    };
    renderPage();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPage, pageCount]);

  useEffect(() => {
    drawOverlayPreview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [overlays, currentPage]);

  const getNormPos = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const captureDrawnSignature = async () => {
    if (sigMode === 'draw' && sigCanvasRef.current) {
      const bytes = await canvasToUint8Array(sigCanvasRef.current, 'image/png');
      setSigBytes(bytes);
      return bytes;
    }
    if (sigMode === 'type') {
      const c = document.createElement('canvas');
      c.width = 420;
      c.height = 120;
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#0f172a';
      ctx.font = 'italic 44px Georgia, serif';
      ctx.fillText(typedSig || 'Signature', 20, 76);
      const bytes = await canvasToUint8Array(c, 'image/png');
      disposeCanvas(c);
      setSigBytes(bytes);
      return bytes;
    }
    return sigBytes;
  };

  const handleMouseDown = async (e: React.MouseEvent<HTMLCanvasElement>) => {
    const pos = getNormPos(e);
    if (brush === 'text') {
      if (!textInput.trim()) return;
      setOverlays((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          page1Based: currentPage,
          kind: 'text',
          xNorm: pos.x,
          yNorm: pos.y,
          wNorm: 0.2,
          hNorm: 0.05,
          text: textInput,
          fontSize,
          colorHex,
        },
      ]);
      return;
    }
    if (brush === 'signature') {
      const sig = await captureDrawnSignature();
      if (!sig) {
        setError('Draw, type, or upload a signature first.');
        return;
      }
      setOverlays((prev) => [
        ...prev,
        {
          id: `${Date.now()}`,
          page1Based: currentPage,
          kind: 'image',
          xNorm: Math.max(0, pos.x - 0.12),
          yNorm: Math.max(0, pos.y - 0.04),
          wNorm: 0.24,
          hNorm: 0.08,
          imageBytes: sig,
          imageMime: 'image/png',
        },
      ]);
      return;
    }
    dragStartRef.current = pos;
    if (brush === 'freehand') {
      freehandPtsRef.current = [pos];
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current) return;
    const pos = getNormPos(e);
    if (brush === 'freehand') {
      freehandPtsRef.current.push(pos);
      const ctx = overlayCanvasRef.current?.getContext('2d');
      if (ctx && overlayCanvasRef.current) {
        const pts = freehandPtsRef.current;
        const p0 = pts[pts.length - 2];
        const p1 = pts[pts.length - 1];
        ctx.strokeStyle = colorHex;
        ctx.lineWidth = 2.5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p0.x * overlayCanvasRef.current.width, p0.y * overlayCanvasRef.current.height);
        ctx.lineTo(p1.x * overlayCanvasRef.current.width, p1.y * overlayCanvasRef.current.height);
        ctx.stroke();
      }
    } else {
      drawOverlayPreview({ x0: dragStartRef.current.x, y0: dragStartRef.current.y, x1: pos.x, y1: pos.y });
    }
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current) return;
    const start = dragStartRef.current;
    const end = getNormPos(e);
    dragStartRef.current = null;

    if (brush === 'freehand') {
      if (freehandPtsRef.current.length > 1) {
        setOverlays((prev) => [
          ...prev,
          {
            id: `${Date.now()}`,
            page1Based: currentPage,
            kind: 'freehand',
            xNorm: 0,
            yNorm: 0,
            wNorm: 1,
            hNorm: 1,
            colorHex,
            pointsNorm: [...freehandPtsRef.current],
          },
        ]);
      }
      freehandPtsRef.current = [];
      return;
    }

    const xNorm = Math.min(start.x, end.x);
    const yNorm = Math.min(start.y, end.y);
    const wNorm = Math.abs(end.x - start.x);
    const hNorm = Math.abs(end.y - start.y);
    if (wNorm < 0.01 || hNorm < 0.01) return;

    setOverlays((prev) => [
      ...prev,
      {
        id: `${Date.now()}`,
        page1Based: currentPage,
        kind: brush === 'redact' ? 'redact' : brush === 'highlight' ? 'highlight' : 'rect',
        xNorm,
        yNorm,
        wNorm,
        hNorm,
        colorHex,
      },
    ]);
  };

  const exportPdf = async () => {
    if (files.length === 0 || overlays.length === 0) return;
    setProcessing(true);
    setError('');
    try {
      const bytes = new Uint8Array(await files[0].arrayBuffer());
      const outBytes = await applyOverlaysToPdf(bytes, overlays, rasterizeRedacted);
      const base = files[0].name.replace(/\.pdf$/i, '');
      revokeDownloadItems(results);
      setResults([createDownloadItem(outBytes, `${base}-${mode}.pdf`, 'application/pdf')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to apply annotations.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={(f) => {
          revokeDownloadItems(results);
          setResults([]);
          setFiles(f);
        }}
        accept="application/pdf,.pdf"
        label="Drop a PDF file"
      />

      {mode === 'sign' && pageCount > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-[var(--text-primary)]">
              Create your signature, then click on the PDF page below to place it
            </span>
            <div className="flex gap-1.5">
              {(['draw', 'type', 'upload'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setSigMode(m)}
                  className={[
                    'rounded-md border px-2.5 py-1 capitalize',
                    sigMode === m
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)]',
                  ].join(' ')}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          {sigMode === 'draw' && (
            <div className="space-y-2">
              <canvas
                ref={sigCanvasRef}
                width={420}
                height={110}
                onMouseDown={(e) => {
                  sigDrawingRef.current = true;
                  const r = e.currentTarget.getBoundingClientRect();
                  const ctx = e.currentTarget.getContext('2d')!;
                  ctx.strokeStyle = '#0f172a';
                  ctx.lineWidth = 2.5;
                  ctx.lineCap = 'round';
                  ctx.beginPath();
                  ctx.moveTo(e.clientX - r.left, e.clientY - r.top);
                }}
                onMouseMove={(e) => {
                  if (!sigDrawingRef.current) return;
                  const r = e.currentTarget.getBoundingClientRect();
                  const ctx = e.currentTarget.getContext('2d')!;
                  ctx.lineTo(e.clientX - r.left, e.clientY - r.top);
                  ctx.stroke();
                }}
                onMouseUp={() => {
                  sigDrawingRef.current = false;
                }}
                className="rounded-lg border border-[var(--border-strong)] bg-white cursor-crosshair max-w-full"
              />
              <button
                type="button"
                onClick={() => {
                  const c = sigCanvasRef.current;
                  c?.getContext('2d')?.clearRect(0, 0, c.width, c.height);
                  setSigBytes(null);
                }}
                className="text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Clear signature pad
              </button>
            </div>
          )}

          {sigMode === 'type' && (
            <input
              type="text"
              value={typedSig}
              onChange={(e) => setTypedSig(e.target.value)}
              placeholder="Type your signature…"
              className="w-full max-w-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 text-base italic font-serif"
            />
          )}

          {sigMode === 'upload' && (
            <input
              type="file"
              accept="image/png"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (f) setSigBytes(new Uint8Array(await f.arrayBuffer()));
              }}
            />
          )}
        </div>
      )}

      {pageCount > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-rail)] px-3 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['freehand', 'Draw', PenTool],
                  ['highlight', 'Highlight', Highlighter],
                  ['rect', 'Box', Square],
                  ['text', 'Text', Type],
                  ['redact', 'Redact', ShieldAlert],
                  ['signature', 'Place Sig', PenTool],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setBrush(id)}
                  className={[
                    'inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-medium',
                    brush === id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
                  ].join(' ')}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {label}
                </button>
              ))}

              {brush === 'text' && (
                <div className="flex items-center gap-1.5 ml-1">
                  <input
                    type="text"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder="Text to place…"
                    className="w-36 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1"
                  />
                  <input
                    type="number"
                    min={8}
                    max={48}
                    value={fontSize}
                    onChange={(e) => setFontSize(Number(e.target.value))}
                    className="w-14 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono"
                  />
                </div>
              )}

              {brush !== 'redact' && brush !== 'highlight' && (
                <input
                  type="color"
                  value={colorHex}
                  onChange={(e) => setColorHex(e.target.value)}
                  className="h-7 w-7 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-0.5"
                />
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={pageCount <= 1 || currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 disabled:opacity-40"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono tabular-nums">
                {currentPage}/{pageCount}
              </span>
              <button
                type="button"
                disabled={currentPage >= pageCount}
                onClick={() => setCurrentPage((p) => Math.min(pageCount, p + 1))}
                className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1 disabled:opacity-40"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                disabled={overlays.length === 0}
                onClick={() => setOverlays((prev) => prev.slice(0, -1))}
                className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 disabled:opacity-40"
              >
                <Undo2 className="h-3.5 w-3.5" />
                Undo
              </button>
              <button
                type="button"
                disabled={overlays.length === 0}
                onClick={() => setOverlays([])}
                className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 disabled:opacity-40"
              >
                <Eraser className="h-3.5 w-3.5" />
                Clear
              </button>
              <button
                type="button"
                disabled={processing || overlays.length === 0}
                onClick={exportPdf}
                className="lk-interactive inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3 py-1.5 font-medium text-[var(--accent-contrast)] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                {processing ? 'Saving…' : `Save PDF (${overlays.length})`}
              </button>
            </div>
          </div>

          {mode === 'redact' && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--warning-soft)] px-3.5 py-2 text-xs text-[var(--warning)]">
              <span>
                Drag black boxes over sensitive text. Redacted pages are rasterized on export so hidden text cannot be copied.
              </span>
              <label className="flex items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={rasterizeRedacted}
                  onChange={(e) => setRasterizeRedacted(e.target.checked)}
                />
                Rasterize redacted pages (recommended)
              </label>
            </div>
          )}

          <div className="flex justify-center overflow-auto bg-[var(--bg-muted)]/60 p-4 max-h-[70vh]">
            <div className="relative inline-block shadow-sm">
              <canvas ref={pageCanvasRef} className="block bg-white" />
              <canvas
                ref={overlayCanvasRef}
                onMouseDown={handleMouseDown}
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                className="absolute inset-0 cursor-crosshair"
              />
            </div>
          </div>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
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
