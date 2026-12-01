import React, { useEffect, useState } from 'react';
import { Scissors } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  extractOddEven,
  getPdfLib,
  parsePageRange,
  splitPdf,
  transformPageSequence,
} from '../../engines/pdfCore';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

interface PdfSplitExtractToolProps {
  mode: 'split' | 'extract' | 'odd-even';
}

export const PdfSplitExtractTool: React.FC<PdfSplitExtractToolProps> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [pageCount, setPageCount] = useState(0);
  const [splitMethod, setSplitMethod] = useState<'every-page' | 'fixed-chunk' | 'ranges'>('every-page');
  const [chunkSize, setChunkSize] = useState(2);
  const [ranges, setRanges] = useState('1-2; 3-4');
  const [extractExpr, setExtractExpr] = useState('1');
  const [extractSeparate, setExtractSeparate] = useState(false);
  const [oddEvenMode, setOddEvenMode] = useState<'odd' | 'even' | 'both'>('both');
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
    setPageCount(0);
    setError('');
    if (next.length === 0) return;
    try {
      const { PDFDocument } = await getPdfLib();
      const bytes = new Uint8Array(await next[0].arrayBuffer());
      const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
      const total = doc.getPageCount();
      setPageCount(total);
      setExtractExpr(total > 1 ? `1-${Math.min(3, total)}` : '1');
      setRanges(total >= 4 ? `1-2; 3-${total}` : `1; ${total}`);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to read PDF.');
    }
  };

  const run = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError('');
    try {
      const bytes = new Uint8Array(await files[0].arrayBuffer());
      const baseName = files[0].name.replace(/\.pdf$/i, '');
      let outItems: DownloadItem[] = [];

      if (mode === 'split') {
        const parts = await splitPdf(bytes, splitMethod, { chunkSize, ranges, baseName: files[0].name });
        outItems = parts.map((p) => createDownloadItem(p.bytes, p.name, 'application/pdf'));
      } else if (mode === 'extract') {
        const indices = parsePageRange(extractExpr, pageCount);
        if (indices.length === 0) throw new Error('No valid pages matched that range.');
        if (extractSeparate) {
          for (const idx of indices) {
            const single = await transformPageSequence(bytes, [{ index: idx }]);
            outItems.push(createDownloadItem(single, `${baseName}-p${idx + 1}.pdf`, 'application/pdf'));
          }
        } else {
          const combined = await transformPageSequence(
            bytes,
            indices.map((index) => ({ index }))
          );
          outItems = [createDownloadItem(combined, `${baseName}-extracted.pdf`, 'application/pdf')];
        }
      } else {
        const parts = await extractOddEven(bytes, oddEvenMode, baseName);
        outItems = parts.map((p) => createDownloadItem(p.bytes, p.name, 'application/pdf'));
      }

      revokeDownloadItems(results);
      setResults(outItems);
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

      {pageCount > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4">
          <p className="text-xs font-medium text-[var(--text-secondary)] tabular-nums">
            Loaded {pageCount} {pageCount === 1 ? 'page' : 'pages'}
          </p>

          {mode === 'split' && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap gap-2">
                {(
                  [
                    ['every-page', 'Split every page'],
                    ['fixed-chunk', 'Every N pages'],
                    ['ranges', 'Custom ranges'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSplitMethod(id)}
                    className={[
                      'rounded-lg border px-3 py-1.5 font-medium',
                      splitMethod === id
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]',
                    ].join(' ')}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {splitMethod === 'fixed-chunk' && (
                <label className="flex items-center gap-2">
                  <span>Pages per output file:</span>
                  <input
                    type="number"
                    min={1}
                    max={pageCount}
                    value={chunkSize}
                    onChange={(e) => setChunkSize(Math.max(1, Number(e.target.value)))}
                    className="w-20 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono"
                  />
                </label>
              )}

              {splitMethod === 'ranges' && (
                <label className="block space-y-1">
                  <span className="text-[var(--text-secondary)]">
                    Semicolon-separated ranges (e.g. <code className="font-mono">1-3; 4-6; 7</code>):
                  </span>
                  <input
                    type="text"
                    value={ranges}
                    onChange={(e) => setRanges(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-xs"
                  />
                </label>
              )}
            </div>
          )}

          {mode === 'extract' && (
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-[var(--text-secondary)]">
                  Pages to extract (e.g. <code className="font-mono">1, 3-5, {pageCount}</code>):
                </span>
                <input
                  type="text"
                  value={extractExpr}
                  onChange={(e) => setExtractExpr(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono text-xs"
                />
              </label>
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={extractSeparate}
                  onChange={(e) => setExtractSeparate(e.target.checked)}
                />
                Save each extracted page as a separate PDF
              </label>
            </div>
          )}

          {mode === 'odd-even' && (
            <div className="flex flex-wrap gap-2 text-xs">
              {(
                [
                  ['both', 'Both (odd.pdf + even.pdf)'],
                  ['odd', 'Odd pages only (1, 3, 5…)'],
                  ['even', 'Even pages only (2, 4, 6…)'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setOddEvenMode(id)}
                  className={[
                    'rounded-lg border px-3 py-1.5 font-medium',
                    oddEvenMode === id
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]',
                  ].join(' ')}
                >
                  {label}
                </button>
              ))}
            </div>
          )}

          <button
            type="button"
            disabled={processing}
            onClick={run}
            className="lk-interactive inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] disabled:opacity-40"
          >
            <Scissors className="h-3.5 w-3.5" />
            {processing ? 'Processing…' : 'Export PDF'}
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
        zipName={`${(files[0]?.name ?? 'split').replace(/\.pdf$/i, '')}-pages.zip`}
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }}
      />
    </div>
  );
};
