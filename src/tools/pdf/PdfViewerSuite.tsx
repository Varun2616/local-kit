import React, { useEffect, useRef, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Copy,
  Maximize2,
  Minimize2,
  Search,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  canvasToUint8Array,
  closePdfJsDocument,
  disposeCanvas,
  openPdfJsDocument,
  renderPdfPageToCanvas,
} from '../../engines/pdfCore';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

interface PdfViewerSuiteProps {
  mode: 'viewer' | 'presentation' | 'screenshot';
}

export const PdfViewerSuite: React.FC<PdfViewerSuiteProps> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoom, setZoom] = useState(mode === 'presentation' ? 1.4 : 1.25);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchHits, setSearchHits] = useState<number[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [laserEnabled, setLaserEnabled] = useState(false);
  const [laserPos, setLaserPos] = useState<{ x: number; y: number } | null>(null);
  const [screenshotDpi, setScreenshotDpi] = useState(200);
  const [results, setResults] = useState<DownloadItem[]>([]);
  const [copiedMsg, setCopiedMsg] = useState('');

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const pdfDocRef = useRef<Awaited<ReturnType<typeof openPdfJsDocument>> | null>(null);
  const pageTextsRef = useRef<string[]>([]);

  useEffect(() => {
    return () => {
      revokeDownloadItems(results);
    };
  }, [results]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      if (pdfDocRef.current) {
        await closePdfJsDocument(pdfDocRef.current);
        pdfDocRef.current = null;
      }
      pageTextsRef.current = [];
      setSearchHits([]);
      setPageCount(0);
      setCurrentPage(1);
      setError('');
      if (files.length === 0) return;

      setLoading(true);
      try {
        const bytes = new Uint8Array(await files[0].arrayBuffer());
        const doc = await openPdfJsDocument(bytes);
        if (cancelled) {
          await closePdfJsDocument(doc);
          return;
        }
        pdfDocRef.current = doc;
        setPageCount(doc.numPages);
        setCurrentPage(1);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Unable to open PDF file.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [files]);

  useEffect(() => {
    let cancelled = false;
    const renderCurrent = async () => {
      const doc = pdfDocRef.current;
      const target = canvasRef.current;
      if (!doc || !target || currentPage < 1 || currentPage > doc.numPages) return;
      try {
        const { canvas } = await renderPdfPageToCanvas(doc, currentPage, zoom);
        if (cancelled) {
          disposeCanvas(canvas);
          return;
        }
        target.width = canvas.width;
        target.height = canvas.height;
        const ctx = target.getContext('2d');
        ctx?.drawImage(canvas, 0, 0);
        disposeCanvas(canvas);
      } catch (e) {
        if (!cancelled) {
          setError(e instanceof Error ? e.message : 'Failed to render page.');
        }
      }
    };
    renderCurrent();
    return () => {
      cancelled = true;
    };
  }, [currentPage, zoom, pageCount]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (pageCount === 0) return;
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      if (e.key === 'ArrowRight' || (mode === 'presentation' && e.key === ' ')) {
        e.preventDefault();
        setCurrentPage((p) => Math.min(pageCount, p + 1));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setCurrentPage((p) => Math.max(1, p - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [pageCount, mode]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const handleSearch = async () => {
    const doc = pdfDocRef.current;
    const q = searchQuery.trim().toLowerCase();
    if (!doc || !q) {
      setSearchHits([]);
      return;
    }
    if (pageTextsRef.current.length === 0) {
      const texts: string[] = [];
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const tc = await page.getTextContent();
        texts.push(tc.items.map((it) => ('str' in it ? it.str : '')).join(' ').toLowerCase());
        page.cleanup();
      }
      pageTextsRef.current = texts;
    }
    const hits: number[] = [];
    pageTextsRef.current.forEach((txt, idx) => {
      if (txt.includes(q)) hits.push(idx + 1);
    });
    setSearchHits(hits);
    if (hits.length > 0) setCurrentPage(hits[0]);
  };

  const toggleFullscreen = async () => {
    if (!stageRef.current) return;
    if (!document.fullscreenElement) {
      await stageRef.current.requestFullscreen?.();
    } else {
      await document.exitFullscreen?.();
    }
  };

  const captureScreenshot = async (copyClipboard: boolean) => {
    const doc = pdfDocRef.current;
    if (!doc) return;
    setLoading(true);
    setError('');
    try {
      const { canvas } = await renderPdfPageToCanvas(doc, currentPage, screenshotDpi / 72);
      const pngBytes = await canvasToUint8Array(canvas, 'image/png');
      disposeCanvas(canvas);
      const base = (files[0]?.name ?? 'page').replace(/\.pdf$/i, '');
      const item = createDownloadItem(
        pngBytes,
        `${base}-page-${currentPage}-${screenshotDpi}dpi.png`,
        'image/png'
      );
      if (copyClipboard && navigator.clipboard && 'write' in navigator.clipboard) {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': item.blob })]);
        setCopiedMsg(`Page ${currentPage} copied to clipboard`);
        setTimeout(() => setCopiedMsg(''), 2000);
      }
      revokeDownloadItems(results);
      setResults([item]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Screenshot export failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={(next) => {
          revokeDownloadItems(results);
          setResults([]);
          setFiles(next);
        }}
        accept="application/pdf,.pdf"
        label="Drop a PDF file to open"
      />

      {error && (
        <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2.5 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {pageCount > 0 && (
        <div
          ref={stageRef}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-rail)] px-3 py-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={currentPage <= 1}
                onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] disabled:opacity-40"
                aria-label="Previous page"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-1.5 text-xs tabular-nums">
                <input
                  type="number"
                  min={1}
                  max={pageCount}
                  value={currentPage}
                  onChange={(e) => {
                    const n = parseInt(e.target.value, 10);
                    if (n >= 1 && n <= pageCount) setCurrentPage(n);
                  }}
                  className="w-12 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-1 text-center font-mono text-xs"
                />
                <span className="text-[var(--text-muted)]">/ {pageCount}</span>
              </div>
              <button
                type="button"
                disabled={currentPage >= pageCount}
                onClick={() => setCurrentPage((p) => Math.min(pageCount, p + 1))}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-primary)] disabled:opacity-40"
                aria-label="Next page"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {mode === 'viewer' && (
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && handleSearch()}
                  placeholder="Find in PDF…"
                  className="w-36 sm:w-48 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs"
                />
                <button
                  type="button"
                  onClick={handleSearch}
                  className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  aria-label="Search text"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
                {searchHits.length > 0 && (
                  <div className="flex items-center gap-1">
                    {searchHits.slice(0, 6).map((p) => (
                      <button
                        key={p}
                        type="button"
                        onClick={() => setCurrentPage(p)}
                        className={[
                          'rounded px-1.5 py-0.5 font-mono text-[10px]',
                          p === currentPage
                            ? 'bg-[var(--accent)] text-[var(--accent-contrast)]'
                            : 'bg-[var(--bg-muted)] text-[var(--text-secondary)]',
                        ].join(' ')}
                      >
                        p.{p}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Math.round((z - 0.2) * 100) / 100))}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5"
                aria-label="Zoom out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="w-11 text-center font-mono text-xs tabular-nums">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Math.round((z + 0.2) * 100) / 100))}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5"
                aria-label="Zoom in"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>

              {mode === 'presentation' && (
                <>
                  <button
                    type="button"
                    onClick={() => setLaserEnabled((v) => !v)}
                    className={[
                      'rounded-md border px-2.5 py-1 text-xs font-medium',
                      laserEnabled
                        ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-secondary)]',
                    ].join(' ')}
                  >
                    Laser
                  </button>
                  <button
                    type="button"
                    onClick={toggleFullscreen}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1.5"
                    aria-label="Toggle fullscreen"
                  >
                    {isFullscreen ? (
                      <Minimize2 className="h-3.5 w-3.5" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                </>
              )}

              {mode === 'screenshot' && (
                <>
                  <select
                    value={screenshotDpi}
                    onChange={(e) => setScreenshotDpi(Number(e.target.value))}
                    className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-xs"
                  >
                    <option value={96}>96 DPI</option>
                    <option value={150}>150 DPI</option>
                    <option value={200}>200 DPI</option>
                    <option value={300}>300 DPI</option>
                  </select>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => captureScreenshot(false)}
                    className="inline-flex items-center gap-1 rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-[var(--accent-contrast)]"
                  >
                    <Camera className="h-3.5 w-3.5" />
                    Capture PNG
                  </button>
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => captureScreenshot(true)}
                    className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs font-medium"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    Copy
                  </button>
                </>
              )}
            </div>
          </div>

          {copiedMsg && (
            <div className="border-b border-[var(--border-subtle)] bg-[var(--success-soft)] px-3 py-1.5 text-xs text-[var(--success)]">
              {copiedMsg}
            </div>
          )}

          <div
            onMouseMove={(e) => {
              if (!laserEnabled) return;
              const rect = e.currentTarget.getBoundingClientRect();
              setLaserPos({ x: e.clientX - rect.left, y: e.clientY - rect.top });
            }}
            onMouseLeave={() => setLaserPos(null)}
            className={[
              'relative flex justify-center overflow-auto p-6',
              isFullscreen ? 'h-[calc(100vh-48px)] bg-black/95 items-center' : 'max-h-[72vh] bg-[var(--bg-muted)]/60',
            ].join(' ')}
          >
            <canvas
              ref={canvasRef}
              className="rounded border border-[var(--border-subtle)] bg-white shadow-sm max-w-none"
            />
            {laserEnabled && laserPos && (
              <div
                className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500"
                style={{ left: laserPos.x, top: laserPos.y }}
              />
            )}
          </div>
        </div>
      )}

      <ResultBar
        items={results}
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }}
      />
    </div>
  );
};
