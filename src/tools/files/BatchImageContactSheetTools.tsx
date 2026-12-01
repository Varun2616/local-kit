import React, { useEffect, useState } from 'react';
import { Grid, Images } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import { canvasToUint8Array, disposeCanvas } from '../../engines/pdfCore';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export const BatchImageContactSheetTools: React.FC<{ mode: 'batch-images' | 'contact-sheet' }> = ({
  mode,
}) => {
  const [files, setFiles] = useState<File[]>([]);
  const [maxWidth, setMaxWidth] = useState(1600);
  const [format, setFormat] = useState<'png' | 'jpeg' | 'webp'>('webp');
  const [quality, setQuality] = useState(0.86);

  const [columns, setColumns] = useState(4);
  const [cellSize, setCellSize] = useState(280);
  const [gap, setGap] = useState(16);
  const [showLabels, setShowLabels] = useState(true);

  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);

  useEffect(() => {
    return () => revokeDownloadItems(results);
  }, [results]);

  const loadImage = (file: File): Promise<HTMLImageElement> =>
    new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        URL.revokeObjectURL(url);
        resolve(img);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`Could not decode ${file.name}`));
      };
      img.src = url;
    });

  const run = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError('');
    try {
      if (mode === 'batch-images') {
        const outItems: DownloadItem[] = [];
        const mime = `image/${format}` as 'image/png' | 'image/jpeg' | 'image/webp';
        const ext = format === 'jpeg' ? 'jpg' : format;

        for (const f of files) {
          const img = await loadImage(f);
          const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
          const w = Math.max(1, Math.round(img.naturalWidth * scale));
          const h = Math.max(1, Math.round(img.naturalHeight * scale));
          const canvas = document.createElement('canvas');
          canvas.width = w;
          canvas.height = h;
          canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
          const bytes = await canvasToUint8Array(canvas, mime, quality);
          disposeCanvas(canvas);
          const stem = f.name.replace(/\.[^.]+$/, '');
          outItems.push(createDownloadItem(bytes, `${stem}.${ext}`, mime));
        }
        revokeDownloadItems(results);
        setResults(outItems);
      } else {
        const cols = Math.max(1, columns);
        const rows = Math.ceil(files.length / cols);
        const labelH = showLabels ? 24 : 0;
        const sheetW = cols * cellSize + (cols + 1) * gap;
        const sheetH = rows * (cellSize + labelH) + (rows + 1) * gap;
        const canvas = document.createElement('canvas');
        canvas.width = sheetW;
        canvas.height = sheetH;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(0, 0, sheetW, sheetH);

        for (let i = 0; i < files.length; i++) {
          const img = await loadImage(files[i]);
          const col = i % cols;
          const row = Math.floor(i / cols);
          const x = gap + col * (cellSize + gap);
          const y = gap + row * (cellSize + labelH + gap);

          ctx.fillStyle = '#ffffff';
          ctx.fillRect(x, y, cellSize, cellSize);
          ctx.strokeStyle = '#e2e8f0';
          ctx.strokeRect(x, y, cellSize, cellSize);

          const scale = Math.min((cellSize - 12) / img.naturalWidth, (cellSize - 12) / img.naturalHeight);
          const dw = img.naturalWidth * scale;
          const dh = img.naturalHeight * scale;
          ctx.drawImage(img, x + (cellSize - dw) / 2, y + (cellSize - dh) / 2, dw, dh);

          if (showLabels) {
            ctx.fillStyle = '#334155';
            ctx.font = '12px sans-serif';
            ctx.fillText(files[i].name.slice(0, 30), x + 4, y + cellSize + 16, cellSize - 8);
          }
        }

        const pngBytes = await canvasToUint8Array(canvas, 'image/png');
        disposeCanvas(canvas);
        revokeDownloadItems(results);
        setResults([createDownloadItem(pngBytes, 'contact-sheet.png', 'image/png')]);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Image processing failed.');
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
        accept="image/*"
        multiple
        label="Drop multiple image files"
      />

      {files.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4 text-xs">
          {mode === 'batch-images' ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Output format</span>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as typeof format)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 uppercase"
                >
                  <option value="webp">WebP</option>
                  <option value="jpeg">JPG</option>
                  <option value="png">PNG</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Max width (px)</span>
                <input
                  type="number"
                  min={64}
                  max={8000}
                  value={maxWidth}
                  onChange={(e) => setMaxWidth(Math.max(64, Number(e.target.value)))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">
                  Quality ({Math.round(quality * 100)}%)
                </span>
                <input
                  type="range"
                  min={0.3}
                  max={1}
                  step={0.05}
                  value={quality}
                  onChange={(e) => setQuality(Number(e.target.value))}
                  className="w-full"
                />
              </label>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Columns</span>
                <input
                  type="number"
                  min={1}
                  max={10}
                  value={columns}
                  onChange={(e) => setColumns(Math.max(1, Number(e.target.value)))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Cell size (px)</span>
                <input
                  type="number"
                  min={80}
                  max={600}
                  value={cellSize}
                  onChange={(e) => setCellSize(Math.max(80, Number(e.target.value)))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Gap (px)</span>
                <input
                  type="number"
                  min={0}
                  max={64}
                  value={gap}
                  onChange={(e) => setGap(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                />
              </label>
              <label className="flex items-end gap-2 pb-1.5">
                <input
                  type="checkbox"
                  checked={showLabels}
                  onChange={(e) => setShowLabels(e.target.checked)}
                />
                Show filenames
              </label>
            </div>
          )}

          <button
            type="button"
            disabled={processing}
            onClick={run}
            className="lk-interactive inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 font-medium text-[var(--accent-contrast)] disabled:opacity-40"
          >
            {mode === 'batch-images' ? <Images className="h-3.5 w-3.5" /> : <Grid className="h-3.5 w-3.5" />}
            {processing
              ? 'Processing…'
              : mode === 'batch-images'
                ? `Process ${files.length} Images`
                : 'Generate Contact Sheet'}
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      <ResultBar
        items={results}
        sourceBytes={files.reduce((s, f) => s + f.size, 0)}
        zipName="batch-images.zip"
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }}
      />
    </div>
  );
};
