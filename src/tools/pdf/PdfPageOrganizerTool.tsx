import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  CopyPlus,
  Download,
  RotateCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  closePdfJsDocument,
  detectBlankPages,
  disposeCanvas,
  openPdfJsDocument,
  renderPdfPageToCanvas,
  transformPageSequence,
} from '../../engines/pdfCore';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type OrganizerMode =
  | 'organizer'
  | 'studio'
  | 'delete-pages'
  | 'reorder'
  | 'rotate'
  | 'duplicate'
  | 'reverse'
  | 'delete-blank';

interface PageTile {
  uid: string;
  origIndex: number;
  rotateDeg: number;
  thumbUrl: string;
  isBlank?: boolean;
}

interface PdfPageOrganizerToolProps {
  mode: OrganizerMode;
}

export const PdfPageOrganizerTool: React.FC<PdfPageOrganizerToolProps> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [tiles, setTiles] = useState<PageTile[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);
  const [blankInfo, setBlankInfo] = useState<string>('');

  useEffect(() => {
    return () => {
      revokeDownloadItems(results);
    };
  }, [results]);

  useEffect(() => {
    return () => {
      for (const t of tiles) {
        if (t.thumbUrl.startsWith('blob:')) URL.revokeObjectURL(t.thumbUrl);
      }
    };
  }, [tiles]);

  const loadPdf = async (next: File[]) => {
    revokeDownloadItems(results);
    setResults([]);
    setFiles(next);
    setTiles([]);
    setSelected(new Set());
    setBlankInfo('');
    setError('');
    if (next.length === 0) return;

    setLoading(true);
    try {
      const bytes = new Uint8Array(await next[0].arrayBuffer());
      const doc = await openPdfJsDocument(bytes);
      const loadedTiles: PageTile[] = [];
      let blankSet = new Set<number>();

      if (mode === 'delete-blank') {
        const detected = await detectBlankPages(bytes);
        blankSet = new Set(detected.blankPages1Based);
        setBlankInfo(
          detected.blankPages1Based.length > 0
            ? `Detected ${detected.blankPages1Based.length} blank page(s): ${detected.blankPages1Based.join(', ')}`
            : 'No blank pages detected.'
        );
      }

      try {
        const renderLimit = Math.min(doc.numPages, 60);
        for (let p = 1; p <= renderLimit; p++) {
          const { canvas } = await renderPdfPageToCanvas(doc, p, 0.35);
          const blob = await new Promise<Blob | null>((res) =>
            canvas.toBlob((b) => res(b), 'image/jpeg', 0.72)
          );
          disposeCanvas(canvas);
          const url = blob ? URL.createObjectURL(blob) : '';
          loadedTiles.push({
            uid: `p-${p}-${Math.random().toString(36).slice(2, 7)}`,
            origIndex: p - 1,
            rotateDeg: 0,
            thumbUrl: url,
            isBlank: blankSet.has(p),
          });
        }
        for (let p = renderLimit + 1; p <= doc.numPages; p++) {
          loadedTiles.push({
            uid: `p-${p}-${Math.random().toString(36).slice(2, 7)}`,
            origIndex: p - 1,
            rotateDeg: 0,
            thumbUrl: '',
            isBlank: blankSet.has(p),
          });
        }
      } finally {
        await closePdfJsDocument(doc);
      }

      if (mode === 'reverse') {
        loadedTiles.reverse();
      }
      if (mode === 'delete-blank') {
        setSelected(new Set(loadedTiles.filter((t) => t.isBlank).map((t) => t.uid)));
      }
      setTiles(loadedTiles);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load PDF pages.');
    } finally {
      setLoading(false);
    }
  };

  const toggleSelect = (uid: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(uid)) next.delete(uid);
      else next.add(uid);
      return next;
    });
  };

  const applyToTargets = (fn: (list: PageTile[], targetSet: Set<string>) => PageTile[]) => {
    const targetSet =
      selected.size > 0 ? selected : new Set(tiles.map((t) => t.uid));
    setTiles((prev) => fn(prev, targetSet));
  };

  const rotateSelected = (deg: number) => {
    applyToTargets((prev, targets) =>
      prev.map((t) => (targets.has(t.uid) ? { ...t, rotateDeg: (t.rotateDeg + deg + 360) % 360 } : t))
    );
  };

  const duplicateSelected = () => {
    applyToTargets((prev, targets) => {
      const out: PageTile[] = [];
      for (const t of prev) {
        out.push(t);
        if (targets.has(t.uid)) {
          out.push({
            ...t,
            uid: `${t.uid}-dup-${Math.random().toString(36).slice(2, 6)}`,
          });
        }
      }
      return out;
    });
  };

  const deleteSelected = () => {
    if (selected.size === 0) return;
    setTiles((prev) => prev.filter((t) => !selected.has(t.uid)));
    setSelected(new Set());
  };

  const moveTile = (idx: number, dir: -1 | 1) => {
    setTiles((prev) => {
      const next = [...prev];
      const target = idx + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const reverseAll = () => {
    setTiles((prev) => [...prev].reverse());
  };

  const exportPdf = async () => {
    if (files.length === 0 || tiles.length === 0) return;
    setProcessing(true);
    setError('');
    try {
      const bytes = new Uint8Array(await files[0].arrayBuffer());
      const remaining =
        mode === 'delete-pages' || mode === 'delete-blank'
          ? tiles.filter((t) => !selected.has(t.uid))
          : tiles;
      if (remaining.length === 0) {
        throw new Error('Cannot export an empty PDF (all pages were deleted).');
      }
      const outBytes = await transformPageSequence(
        bytes,
        remaining.map((t) => ({ index: t.origIndex, rotateDeg: t.rotateDeg }))
      );
      const base = files[0].name.replace(/\.pdf$/i, '');
      revokeDownloadItems(results);
      setResults([createDownloadItem(outBytes, `${base}-edited.pdf`, 'application/pdf')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Export failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={loadPdf}
        accept="application/pdf,.pdf"
        label="Drop a PDF to organize pages"
      />

      {loading && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
          Rendering page thumbnails locally…
        </div>
      )}

      {blankInfo && (
        <div className="rounded-lg border border-[var(--accent)]/30 bg-[var(--accent-soft)] px-3.5 py-2 text-xs text-[var(--text-primary)]">
          {blankInfo}
        </div>
      )}

      {tiles.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-rail)] px-3.5 py-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => rotateSelected(90)}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-medium hover:border-[var(--accent)]"
              >
                <RotateCw className="h-3.5 w-3.5" />
                Rotate +90°
              </button>
              <button
                type="button"
                onClick={duplicateSelected}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-medium hover:border-[var(--accent)]"
              >
                <CopyPlus className="h-3.5 w-3.5" />
                Duplicate
              </button>
              <button
                type="button"
                onClick={reverseAll}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-medium hover:border-[var(--accent)]"
              >
                <ArrowUpDown className="h-3.5 w-3.5" />
                Reverse order
              </button>
              <button
                type="button"
                disabled={selected.size === 0}
                onClick={deleteSelected}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-medium text-[var(--danger)] disabled:opacity-40"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove selected ({selected.size})
              </button>
              {mode === 'delete-blank' && (
                <button
                  type="button"
                  onClick={() =>
                    setSelected(new Set(tiles.filter((t) => t.isBlank).map((t) => t.uid)))
                  }
                  className="inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1.5 font-medium"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Select blank pages
                </button>
              )}
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setSelected(
                    selected.size === tiles.length ? new Set() : new Set(tiles.map((t) => t.uid))
                  )
                }
                className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                {selected.size === tiles.length ? 'Deselect all' : 'Select all'}
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={exportPdf}
                className="lk-interactive inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-contrast)] disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                {processing
                  ? 'Building PDF…'
                  : mode === 'delete-pages' || mode === 'delete-blank'
                    ? `Export without ${selected.size} selected`
                    : `Export (${tiles.length} pages)`}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 p-4">
            {tiles.map((tile, idx) => {
              const isSel = selected.has(tile.uid);
              return (
                <div
                  key={tile.uid}
                  onClick={() => toggleSelect(tile.uid)}
                  className={[
                    'lk-interactive group cursor-pointer rounded-xl border p-2 transition-colors',
                    isSel
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] hover:border-[var(--border-strong)]',
                  ].join(' ')}
                >
                  <div className="relative flex h-36 items-center justify-center overflow-hidden rounded-lg bg-white border border-[var(--border-subtle)]">
                    {tile.thumbUrl ? (
                      <img
                        src={tile.thumbUrl}
                        alt={`Page ${tile.origIndex + 1}`}
                        className="max-h-full max-w-full object-contain"
                        style={{ transform: `rotate(${tile.rotateDeg}deg)` }}
                      />
                    ) : (
                      <span className="font-mono text-xs text-slate-500">
                        Page {tile.origIndex + 1}
                      </span>
                    )}
                    {tile.isBlank && (
                      <span className="absolute left-1.5 top-1.5 rounded bg-amber-600 px-1.5 py-0.5 text-[10px] font-medium text-white">
                        Blank
                      </span>
                    )}
                    {tile.rotateDeg !== 0 && (
                      <span className="absolute right-1.5 top-1.5 rounded bg-slate-900/80 px-1.5 py-0.5 font-mono text-[10px] text-white">
                        {tile.rotateDeg}°
                      </span>
                    )}
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px]">
                    <span className="font-mono text-[var(--text-secondary)] tabular-nums">
                      #{idx + 1} (orig {tile.origIndex + 1})
                    </span>
                    <div
                      className="flex items-center gap-0.5"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveTile(idx, -1)}
                        className="rounded p-1 hover:bg-[var(--bg-muted)] disabled:opacity-30"
                        aria-label="Move page earlier"
                      >
                        <ArrowLeft className="h-3 w-3" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === tiles.length - 1}
                        onClick={() => moveTile(idx, 1)}
                        className="rounded p-1 hover:bg-[var(--bg-muted)] disabled:opacity-30"
                        aria-label="Move page later"
                      >
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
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
