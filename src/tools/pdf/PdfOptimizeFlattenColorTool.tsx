import React, { useEffect, useState } from 'react';
import { Minimize2 } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  colorSpaceTransformPdf,
  compressPdf,
  flattenPdf,
  getPdfLib,
  inspectPdfDeep,
} from '../../engines/pdfCore';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type OptimizeMode = 'compress' | 'flatten' | 'color-space' | 'version';

export const PdfOptimizeFlattenColorTool: React.FC<{ mode: OptimizeMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [compressPreset, setCompressPreset] = useState<'lossless' | 'balanced' | 'compact'>('balanced');
  const [dpi, setDpi] = useState(144);
  const [jpegQuality, setJpegQuality] = useState(0.75);
  const [flattenMode, setFlattenMode] = useState<'forms' | 'rasterize'>('forms');
  const [colorMode, setColorMode] = useState<'grayscale' | 'bw' | 'sepia' | 'invert'>('grayscale');
  const [versionInfo, setVersionInfo] = useState<{ version: string; encrypted: boolean; objects: number } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);

  useEffect(() => {
    return () => revokeDownloadItems(results);
  }, [results]);

  const handleFiles = async (next: File[]) => {
    revokeDownloadItems(results);
    setResults([]);
    setFiles(next);
    setVersionInfo(null);
    setError('');
    if (next.length > 0 && mode === 'version') {
      try {
        const bytes = new Uint8Array(await next[0].arrayBuffer());
        const report = await inspectPdfDeep(bytes);
        setVersionInfo({
          version: report.headerVersion,
          encrypted: report.encrypted,
          objects: report.sizeBreakdown.indirectObjectCount,
        });
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Unable to inspect PDF header.');
      }
    }
  };

  const run = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError('');
    try {
      const bytes = new Uint8Array(await files[0].arrayBuffer());
      const base = files[0].name.replace(/\.pdf$/i, '');
      let out: Uint8Array;

      if (mode === 'compress') {
        out = await compressPdf(bytes, compressPreset, { dpi, jpegQuality });
      } else if (mode === 'flatten') {
        out = await flattenPdf(bytes, flattenMode, 150);
      } else if (mode === 'color-space') {
        out = await colorSpaceTransformPdf(bytes, colorMode, 150);
      } else {
        const { PDFDocument } = await getPdfLib();
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        out = await doc.save({ useObjectStreams: true });
      }

      revokeDownloadItems(results);
      setResults([createDownloadItem(out, `${base}-${mode}.pdf`, 'application/pdf')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Operation failed.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={handleFiles}
        accept="application/pdf,.pdf"
        label="Drop a PDF file"
      />

      {files.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4 text-xs">
          {mode === 'compress' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['lossless', 'Lossless (object stream compaction + metadata strip)'],
                    ['balanced', 'Balanced (144 DPI · 75% JPEG)'],
                    ['compact', 'Maximum Savings (96 DPI · 52% JPEG)'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => {
                      setCompressPreset(id);
                      if (id === 'balanced') {
                        setDpi(144);
                        setJpegQuality(0.75);
                      } else if (id === 'compact') {
                        setDpi(96);
                        setJpegQuality(0.52);
                      }
                    }}
                    className={[
                      'rounded-lg border px-3 py-1.5 font-medium',
                      compressPreset === id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]',
                    ].join(' ')}
                  >
                    {label}
                  </button>
                ))}
              </div>
              {compressPreset !== 'lossless' && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="space-y-1">
                    <span className="block font-medium text-[var(--text-secondary)]">
                      Render DPI: <span className="font-mono">{dpi}</span>
                    </span>
                    <input
                      type="range"
                      min={72}
                      max={240}
                      step={12}
                      value={dpi}
                      onChange={(e) => setDpi(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="block font-medium text-[var(--text-secondary)]">
                      JPEG Quality: <span className="font-mono">{Math.round(jpegQuality * 100)}%</span>
                    </span>
                    <input
                      type="range"
                      min={0.3}
                      max={0.95}
                      step={0.05}
                      value={jpegQuality}
                      onChange={(e) => setJpegQuality(Number(e.target.value))}
                      className="w-full"
                    />
                  </label>
                </div>
              )}
            </div>
          )}

          {mode === 'flatten' && (
            <div className="flex flex-wrap gap-3">
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={flattenMode === 'forms'}
                  onChange={() => setFlattenMode('forms')}
                />
                Flatten AcroForm fields (keeps vector text selectable)
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="radio"
                  checked={flattenMode === 'rasterize'}
                  onChange={() => setFlattenMode('rasterize')}
                />
                Flatten everything (rasterize pages + annotations at 150 DPI)
              </label>
            </div>
          )}

          {mode === 'color-space' && (
            <div className="flex flex-wrap gap-2">
              {(
                [
                  ['grayscale', 'Grayscale'],
                  ['bw', 'High-Contrast B&W'],
                  ['sepia', 'Warm Sepia'],
                  ['invert', 'Invert Colors (Dark Print)'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setColorMode(id)}
                  className={[
                    'rounded-lg border px-3 py-1.5 font-medium',
                    colorMode === id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]',
                  ].join(' ')}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          {mode === 'version' && versionInfo && (
            <div className="grid gap-3 sm:grid-cols-3">
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                <p className="text-[var(--text-muted)]">Detected Header</p>
                <p className="mt-0.5 font-mono text-sm font-semibold">PDF {versionInfo.version}</p>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                <p className="text-[var(--text-muted)]">Indirect Objects</p>
                <p className="mt-0.5 font-mono text-sm font-semibold tabular-nums">
                  {versionInfo.objects}
                </p>
              </div>
              <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
                <p className="text-[var(--text-muted)]">Target Output</p>
                <p className="mt-0.5 font-mono text-sm font-semibold">PDF 1.7 (Object Streams)</p>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={processing}
            onClick={run}
            className="lk-interactive inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] disabled:opacity-40"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            {processing
              ? 'Processing…'
              : mode === 'version'
                ? 'Normalize & Save as PDF 1.7'
                : 'Process & Export PDF'}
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
