import React, { useEffect, useState } from 'react';
import { Maximize } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  addMarginsPdf,
  bookletPdf,
  cropPdf,
  nUpPdf,
  resizePdf,
} from '../../engines/pdfCore';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type GeometryMode = 'resize' | 'crop' | 'margins' | 'n-up' | 'booklet';

const PAGE_SIZES: Record<string, [number, number]> = {
  A4: [595.28, 841.89],
  A3: [841.89, 1190.55],
  A5: [419.53, 595.28],
  Letter: [612, 792],
  Legal: [612, 1008],
  Tabloid: [792, 1224],
};

export const PdfLayoutGeometryTool: React.FC<{ mode: GeometryMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [preset, setPreset] = useState('A4');
  const [landscape, setLandscape] = useState(false);
  const [fit, setFit] = useState<'contain' | 'cover' | 'stretch'>('contain');
  const [top, setTop] = useState(24);
  const [right, setRight] = useState(24);
  const [bottom, setBottom] = useState(24);
  const [left, setLeft] = useState(24);
  const [marginMode, setMarginMode] = useState<'expand' | 'scale'>('expand');
  const [perSheet, setPerSheet] = useState<2 | 4 | 6 | 9 | 16>(4);
  const [nUpGap, setNUpGap] = useState(12);
  const [nUpBorder, setNUpBorder] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);

  useEffect(() => {
    return () => revokeDownloadItems(results);
  }, [results]);

  const run = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError('');
    try {
      const bytes = new Uint8Array(await files[0].arrayBuffer());
      const base = files[0].name.replace(/\.pdf$/i, '');
      let out: Uint8Array;

      if (mode === 'resize') {
        const [w, h] = PAGE_SIZES[preset];
        out = await resizePdf(bytes, landscape ? h : w, landscape ? w : h, fit);
      } else if (mode === 'crop') {
        out = await cropPdf(bytes, { top, right, bottom, left });
      } else if (mode === 'margins') {
        out = await addMarginsPdf(bytes, { top, right, bottom, left }, marginMode);
      } else if (mode === 'n-up') {
        out = await nUpPdf(bytes, perSheet, {
          landscape,
          gapPt: nUpGap,
          drawBorder: nUpBorder,
        });
      } else {
        out = await bookletPdf(bytes);
      }

      revokeDownloadItems(results);
      setResults([createDownloadItem(out, `${base}-${mode}.pdf`, 'application/pdf')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'PDF geometry transform failed.');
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

      {files.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4 text-xs">
          {mode === 'resize' && (
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Target size</span>
                <select
                  value={preset}
                  onChange={(e) => setPreset(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5"
                >
                  {Object.keys(PAGE_SIZES).map((k) => (
                    <option key={k} value={k}>
                      {k}
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Fit mode</span>
                <select
                  value={fit}
                  onChange={(e) => setFit(e.target.value as 'contain' | 'cover' | 'stretch')}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5"
                >
                  <option value="contain">Contain (preserve aspect)</option>
                  <option value="cover">Cover (fill page)</option>
                  <option value="stretch">Stretch to fit</option>
                </select>
              </label>
              <label className="flex items-end gap-2 pb-1.5">
                <input
                  type="checkbox"
                  checked={landscape}
                  onChange={(e) => setLandscape(e.target.checked)}
                />
                Landscape orientation
              </label>
            </div>
          )}

          {(mode === 'crop' || mode === 'margins') && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {[
                  ['Top (pt)', top, setTop],
                  ['Right (pt)', right, setRight],
                  ['Bottom (pt)', bottom, setBottom],
                  ['Left (pt)', left, setLeft],
                ].map(([label, val, setter]) => (
                  <label key={String(label)} className="space-y-1">
                    <span className="block font-medium text-[var(--text-secondary)]">{label as string}</span>
                    <input
                      type="number"
                      min={0}
                      max={400}
                      value={val as number}
                      onChange={(e) => (setter as (n: number) => void)(Math.max(0, Number(e.target.value)))}
                      className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                    />
                  </label>
                ))}
              </div>
              {mode === 'margins' && (
                <div className="flex flex-wrap gap-3">
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      checked={marginMode === 'expand'}
                      onChange={() => setMarginMode('expand')}
                    />
                    Expand page canvas
                  </label>
                  <label className="flex items-center gap-2">
                    <input
                      type="radio"
                      checked={marginMode === 'scale'}
                      onChange={() => setMarginMode('scale')}
                    />
                    Keep page size and scale content inward
                  </label>
                </div>
              )}
            </div>
          )}

          {mode === 'n-up' && (
            <div className="grid gap-3 sm:grid-cols-4">
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Pages per sheet</span>
                <select
                  value={perSheet}
                  onChange={(e) => setPerSheet(Number(e.target.value) as 2 | 4 | 6 | 9 | 16)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                >
                  {[2, 4, 6, 9, 16].map((n) => (
                    <option key={n} value={n}>
                      {n}-Up
                    </option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Gap (pt)</span>
                <input
                  type="number"
                  min={0}
                  max={60}
                  value={nUpGap}
                  onChange={(e) => setNUpGap(Math.max(0, Number(e.target.value)))}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
                />
              </label>
              <label className="flex items-end gap-2 pb-1.5">
                <input
                  type="checkbox"
                  checked={landscape}
                  onChange={(e) => setLandscape(e.target.checked)}
                />
                Landscape sheet
              </label>
              <label className="flex items-end gap-2 pb-1.5">
                <input
                  type="checkbox"
                  checked={nUpBorder}
                  onChange={(e) => setNUpBorder(e.target.checked)}
                />
                Draw cell borders
              </label>
            </div>
          )}

          {mode === 'booklet' && (
            <p className="text-[var(--text-secondary)]">
              Arranges pages into saddle-stitch 2-up landscape A4 signatures (padded to a multiple of 4 pages). Print double-sided flipping on the short edge.
            </p>
          )}

          <button
            type="button"
            disabled={processing}
            onClick={run}
            className="lk-interactive inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] disabled:opacity-40"
          >
            <Maximize className="h-3.5 w-3.5" />
            {processing ? 'Processing…' : 'Apply & Export PDF'}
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
        sourceBytes={files[0]?.size}
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }}
      />
    </div>
  );
};
