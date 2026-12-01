import React, { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Layers, Trash2 } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import { getPdfLib, interleavePdfs, mergePdfs } from '../../engines/pdfCore';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';
import { formatBytes } from '../../utils/format';

interface PdfMergeInterleaveToolProps {
  mode: 'merge' | 'interleave';
}

interface QueuedPdf {
  file: File;
  bytes: Uint8Array;
  pageCount: number;
  pageRange: string;
}

export const PdfMergeInterleaveTool: React.FC<PdfMergeInterleaveToolProps> = ({ mode }) => {
  const [items, setItems] = useState<QueuedPdf[]>([]);
  const [fileA, setFileA] = useState<File[]>([]);
  const [fileB, setFileB] = useState<File[]>([]);
  const [reverseSecond, setReverseSecond] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);

  useEffect(() => {
    return () => revokeDownloadItems(results);
  }, [results]);

  const handleIncomingMerge = async (newFiles: File[]) => {
    setError('');
    if (newFiles.length === 0) {
      setItems([]);
      return;
    }
    try {
      const { PDFDocument } = await getPdfLib();
      const loaded: QueuedPdf[] = [];
      for (const f of newFiles) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        const doc = await PDFDocument.load(bytes, { ignoreEncryption: true });
        loaded.push({
          file: f,
          bytes,
          pageCount: doc.getPageCount(),
          pageRange: `1-${doc.getPageCount()}`,
        });
      }
      setItems(loaded);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to inspect one of the PDFs.');
    }
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const next = [...items];
    const target = idx + dir;
    if (target < 0 || target >= next.length) return;
    [next[idx], next[target]] = [next[target], next[idx]];
    setItems(next);
  };

  const runMerge = async () => {
    if (items.length < 2) return;
    setProcessing(true);
    setError('');
    try {
      const outBytes = await mergePdfs(
        items.map((it) => ({ bytes: it.bytes, pageRange: it.pageRange }))
      );
      revokeDownloadItems(results);
      setResults([createDownloadItem(outBytes, 'merged.pdf', 'application/pdf')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to merge PDFs.');
    } finally {
      setProcessing(false);
    }
  };

  const runInterleave = async () => {
    if (fileA.length === 0 || fileB.length === 0) return;
    setProcessing(true);
    setError('');
    try {
      const [bA, bB] = await Promise.all([
        fileA[0].arrayBuffer().then((b) => new Uint8Array(b)),
        fileB[0].arrayBuffer().then((b) => new Uint8Array(b)),
      ]);
      const outBytes = await interleavePdfs(bA, bB, reverseSecond);
      revokeDownloadItems(results);
      setResults([createDownloadItem(outBytes, 'interleaved.pdf', 'application/pdf')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to interleave PDFs.');
    } finally {
      setProcessing(false);
    }
  };

  if (mode === 'interleave') {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <FileDropzone
            files={fileA}
            onFilesChange={setFileA}
            accept="application/pdf,.pdf"
            label="Odd / Front Pages PDF (A)"
          />
          <FileDropzone
            files={fileB}
            onFilesChange={setFileB}
            accept="application/pdf,.pdf"
            label="Even / Back Pages PDF (B)"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <label className="flex items-center gap-2 text-xs text-[var(--text-primary)]">
            <input
              type="checkbox"
              checked={reverseSecond}
              onChange={(e) => setReverseSecond(e.target.checked)}
              className="rounded border-[var(--border-strong)]"
            />
            Reverse second PDF order (common for simplex duplex-stack scans)
          </label>
          <button
            type="button"
            disabled={processing || fileA.length === 0 || fileB.length === 0}
            onClick={runInterleave}
            className="lk-interactive inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] disabled:opacity-40"
          >
            <Layers className="h-3.5 w-3.5" />
            {processing ? 'Interleaving…' : 'Interleave PDFs'}
          </button>
        </div>

        {error && (
          <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--danger)]">
            {error}
          </div>
        )}

        <ResultBar
          items={results}
          sourceBytes={(fileA[0]?.size ?? 0) + (fileB[0]?.size ?? 0)}
          onClear={() => {
            revokeDownloadItems(results);
            setResults([]);
          }}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <FileDropzone
        files={items.map((i) => i.file)}
        onFilesChange={handleIncomingMerge}
        accept="application/pdf,.pdf"
        multiple
        label="Drop multiple PDFs to merge"
        hint="Reorder documents and customize per-file page ranges below."
      />

      {items.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 text-xs">
            <span className="font-medium text-[var(--text-primary)]">
              Merge queue ({items.length} files,{' '}
              {items.reduce((s, i) => s + i.pageCount, 0)} total pages)
            </span>
            <button
              type="button"
              disabled={processing || items.length < 2}
              onClick={runMerge}
              className="lk-interactive inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-contrast)] disabled:opacity-40"
            >
              <Layers className="h-3.5 w-3.5" />
              {processing ? 'Merging…' : 'Merge PDFs'}
            </button>
          </div>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {items.map((item, idx) => (
              <li
                key={`${item.file.name}-${idx}`}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-[var(--text-primary)]">
                    {idx + 1}. {item.file.name}
                  </p>
                  <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                    {item.pageCount} pages · {formatBytes(item.file.size)}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] text-[var(--text-secondary)]">
                    Pages:
                    <input
                      type="text"
                      value={item.pageRange}
                      onChange={(e) => {
                        const val = e.target.value;
                        setItems((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, pageRange: val } : x))
                        );
                      }}
                      className="w-24 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-[11px]"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveItem(idx, -1)}
                    className="rounded border border-[var(--border-subtle)] p-1 disabled:opacity-30"
                    aria-label="Move up"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => moveItem(idx, 1)}
                    className="rounded border border-[var(--border-subtle)] p-1 disabled:opacity-30"
                    aria-label="Move down"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setItems((prev) => prev.filter((_, i) => i !== idx))}
                    className="rounded border border-[var(--border-subtle)] p-1 text-[var(--text-muted)] hover:text-[var(--danger)]"
                    aria-label="Remove file"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {error && (
        <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--danger)]">
          {error}
        </div>
      )}

      <ResultBar
        items={results}
        sourceBytes={items.reduce((s, i) => s + i.file.size, 0)}
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }}
      />
    </div>
  );
};
