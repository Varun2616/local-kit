import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, GitCompare } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import {
  closePdfJsDocument,
  disposeCanvas,
  openPdfJsDocument,
  renderPdfPageToCanvas,
} from '../../engines/pdfCore';

export const PdfCompareTool: React.FC = () => {
  const [fileA, setFileA] = useState<File[]>([]);
  const [fileB, setFileB] = useState<File[]>([]);
  const [page, setPage] = useState(1);
  const [maxPages, setMaxPages] = useState(0);
  const [diffPct, setDiffPct] = useState<number | null>(null);
  const [textDiffLines, setTextDiffLines] = useState<{ kind: 'same' | 'a' | 'b'; text: string }[]>([]);
  const [error, setError] = useState('');
  const [comparing, setComparing] = useState(false);

  const canvasARef = useRef<HTMLCanvasElement>(null);
  const canvasBRef = useRef<HTMLCanvasElement>(null);
  const canvasDiffRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    let cancelled = false;
    const runCompare = async () => {
      if (fileA.length === 0 || fileB.length === 0) {
        setMaxPages(0);
        setDiffPct(null);
        setTextDiffLines([]);
        return;
      }
      setComparing(true);
      setError('');
      try {
        const [bytesA, bytesB] = await Promise.all([
          fileA[0].arrayBuffer().then((b) => new Uint8Array(b)),
          fileB[0].arrayBuffer().then((b) => new Uint8Array(b)),
        ]);
        const [docA, docB] = await Promise.all([
          openPdfJsDocument(bytesA),
          openPdfJsDocument(bytesB),
        ]);
        try {
          const total = Math.max(docA.numPages, docB.numPages);
          if (cancelled) return;
          setMaxPages(total);
          const p = Math.min(page, total);

          const renderOrBlank = async (
            doc: typeof docA,
            target: HTMLCanvasElement | null
          ): Promise<ImageData | null> => {
            if (!target) return null;
            if (p > doc.numPages) {
              target.width = 400;
              target.height = 520;
              const ctx = target.getContext('2d')!;
              ctx.fillStyle = '#ffffff';
              ctx.fillRect(0, 0, target.width, target.height);
              return ctx.getImageData(0, 0, target.width, target.height);
            }
            const { canvas } = await renderPdfPageToCanvas(doc, p, 1.1);
            target.width = canvas.width;
            target.height = canvas.height;
            const ctx = target.getContext('2d')!;
            ctx.drawImage(canvas, 0, 0);
            const img = ctx.getImageData(0, 0, canvas.width, canvas.height);
            disposeCanvas(canvas);
            return img;
          };

          const [imgA, imgB] = await Promise.all([
            renderOrBlank(docA, canvasARef.current),
            renderOrBlank(docB, canvasBRef.current),
          ]);

          if (imgA && imgB && canvasDiffRef.current) {
            const w = Math.max(imgA.width, imgB.width);
            const h = Math.max(imgA.height, imgB.height);
            const diffCanvas = canvasDiffRef.current;
            diffCanvas.width = w;
            diffCanvas.height = h;
            const dCtx = diffCanvas.getContext('2d')!;
            const out = dCtx.createImageData(w, h);
            let changed = 0;

            for (let y = 0; y < h; y++) {
              for (let x = 0; x < w; x++) {
                const idx = (y * w + x) * 4;
                const inA = x < imgA.width && y < imgA.height;
                const inB = x < imgB.width && y < imgB.height;
                const iA = (y * imgA.width + x) * 4;
                const iB = (y * imgB.width + x) * 4;
                const rA = inA ? imgA.data[iA] : 255;
                const gA = inA ? imgA.data[iA + 1] : 255;
                const bA = inA ? imgA.data[iA + 2] : 255;
                const rB = inB ? imgB.data[iB] : 255;
                const gB = inB ? imgB.data[iB + 1] : 255;
                const bB = inB ? imgB.data[iB + 2] : 255;

                const delta = Math.abs(rA - rB) + Math.abs(gA - gB) + Math.abs(bA - bB);
                if (delta > 30) {
                  changed++;
                  out.data[idx] = 225;
                  out.data[idx + 1] = 29;
                  out.data[idx + 2] = 72;
                  out.data[idx + 3] = 255;
                } else {
                  const gray = Math.round((rA + gA + bA) / 3);
                  const faded = Math.round(255 - (255 - gray) * 0.25);
                  out.data[idx] = faded;
                  out.data[idx + 1] = faded;
                  out.data[idx + 2] = faded;
                  out.data[idx + 3] = 255;
                }
              }
            }
            dCtx.putImageData(out, 0, 0);
            setDiffPct(Math.round((changed / Math.max(1, w * h)) * 10000) / 100);
          }

          const getLines = async (doc: typeof docA) => {
            if (p > doc.numPages) return [];
            const pg = await doc.getPage(p);
            const tc = await pg.getTextContent();
            const txt = tc.items.map((it) => ('str' in it ? it.str : '')).join(' ');
            pg.cleanup();
            return txt
              .split(/(?<=[.!?])\s+/)
              .map((s) => s.trim())
              .filter(Boolean);
          };

          const [linesA, linesB] = await Promise.all([getLines(docA), getLines(docB)]);
          const setA = new Set(linesA);
          const setB = new Set(linesB);
          const diffRows: { kind: 'same' | 'a' | 'b'; text: string }[] = [];
          for (const l of linesA) {
            if (!setB.has(l)) diffRows.push({ kind: 'a', text: l });
          }
          for (const l of linesB) {
            if (!setA.has(l)) diffRows.push({ kind: 'b', text: l });
            else diffRows.push({ kind: 'same', text: l });
          }
          setTextDiffLines(diffRows.slice(0, 60));
        } finally {
          await Promise.all([closePdfJsDocument(docA), closePdfJsDocument(docB)]);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'Comparison failed.');
      } finally {
        if (!cancelled) setComparing(false);
      }
    };
    runCompare();
    return () => {
      cancelled = true;
    };
  }, [fileA, fileB, page]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <FileDropzone
          files={fileA}
          onFilesChange={(f) => {
            setPage(1);
            setFileA(f);
          }}
          accept="application/pdf,.pdf"
          label="Original PDF (Document A)"
        />
        <FileDropzone
          files={fileB}
          onFilesChange={(f) => {
            setPage(1);
            setFileB(f);
          }}
          accept="application/pdf,.pdf"
          label="Modified PDF (Document B)"
        />
      </div>

      {error && (
        <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      {maxPages > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-2.5">
            <div className="flex items-center gap-2 text-xs">
              <GitCompare className="h-4 w-4 text-[var(--accent)]" />
              <span className="font-medium">
                {comparing ? 'Comparing pages…' : `Pixel delta on page ${page}:`}
              </span>
              {diffPct !== null && (
                <span className="rounded bg-[var(--accent-soft)] px-2 py-0.5 font-mono font-medium text-[var(--accent)] tabular-nums">
                  {diffPct}% changed
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="rounded border border-[var(--border-subtle)] p-1 disabled:opacity-40"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <span className="font-mono text-xs tabular-nums">
                Page {page} / {maxPages}
              </span>
              <button
                type="button"
                disabled={page >= maxPages}
                onClick={() => setPage((p) => Math.min(maxPages, p + 1))}
                className="rounded border border-[var(--border-subtle)] p-1 disabled:opacity-40"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>

          <div className="grid gap-3 lg:grid-cols-3">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">Document A</p>
              <div className="max-h-96 overflow-auto rounded bg-[var(--bg-muted)] p-2">
                <canvas ref={canvasARef} className="mx-auto max-w-full bg-white" />
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <p className="mb-2 text-xs font-medium text-[var(--text-secondary)]">Document B</p>
              <div className="max-h-96 overflow-auto rounded bg-[var(--bg-muted)] p-2">
                <canvas ref={canvasBRef} className="mx-auto max-w-full bg-white" />
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
              <p className="mb-2 text-xs font-medium text-[var(--danger)]">Visual Pixel Diff</p>
              <div className="max-h-96 overflow-auto rounded bg-[var(--bg-muted)] p-2">
                <canvas ref={canvasDiffRef} className="mx-auto max-w-full bg-white" />
              </div>
            </div>
          </div>

          {textDiffLines.length > 0 && (
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
              <h3 className="mb-2 text-xs font-semibold text-[var(--text-primary)]">
                Text differences on page {page}
              </h3>
              <div className="max-h-56 overflow-y-auto space-y-1 font-mono text-xs">
                {textDiffLines.map((row, idx) => (
                  <div
                    key={idx}
                    className={[
                      'rounded px-2 py-1',
                      row.kind === 'a'
                        ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                        : row.kind === 'b'
                          ? 'bg-[var(--success-soft)] text-[var(--success)]'
                          : 'text-[var(--text-muted)]',
                    ].join(' ')}
                  >
                    {row.kind === 'a' ? '- ' : row.kind === 'b' ? '+ ' : '  '}
                    {row.text}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
