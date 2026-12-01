import React, { useEffect, useMemo, useState } from 'react';
import { Archive, Search } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import {
  computeSha256,
  computeShannonEntropy,
  detectFileSignature,
  MIME_DATABASE,
  type DetectedSignature,
} from '../../engines/filesEngine';
import { bundleAndDownloadZip, downloadBlobImmediate } from '../../utils/download';
import { formatBytes } from '../../utils/format';

export type InspectorFileMode =
  | 'file-inspector'
  | 'file-type-detector'
  | 'file-size-analyzer'
  | 'folder-inspector'
  | 'duplicate-files'
  | 'mime-lookup';

export const FileInspectorSuite: React.FC<{ mode: InspectorFileMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [inspectSingle, setInspectSingle] = useState<{
    file: File;
    sig: DetectedSignature;
    sha256: string;
    entropy: number;
    hexPreview: string;
    asciiPreview: string;
  } | null>(null);
  const [sigRows, setSigRows] = useState<{ file: File; sig: DetectedSignature }[]>([]);
  const [dupGroups, setDupGroups] = useState<{ hash: string; files: File[] }[]>([]);
  const [uniqueFiles, setUniqueFiles] = useState<File[]>([]);
  const [mimeQuery, setMimeQuery] = useState('');
  const [folderFilter, setFolderFilter] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setFiles([]);
    setInspectSingle(null);
    setSigRows([]);
    setDupGroups([]);
    setUniqueFiles([]);
  }, [mode]);

  const handleFiles = async (next: File[]) => {
    setFiles(next);
    setInspectSingle(null);
    setSigRows([]);
    setDupGroups([]);
    setUniqueFiles([]);
    if (next.length === 0) return;

    setLoading(true);
    try {
      if (mode === 'file-inspector' || mode === 'mime-lookup') {
        const f = next[0];
        const bytes = new Uint8Array(await f.arrayBuffer());
        const sig = detectFileSignature(bytes, f.name);
        const sha256 = await computeSha256(bytes);
        const entropy = computeShannonEntropy(bytes);
        const head = bytes.slice(0, 128);
        const hexPreview = Array.from(head)
          .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
          .join(' ');
        const asciiPreview = Array.from(head)
          .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
          .join('');
        setInspectSingle({ file: f, sig, sha256, entropy, hexPreview, asciiPreview });
      } else if (mode === 'file-type-detector') {
        const rows = await Promise.all(
          next.map(async (f) => {
            const slice = new Uint8Array(await f.slice(0, 4096).arrayBuffer());
            return { file: f, sig: detectFileSignature(slice, f.name) };
          })
        );
        setSigRows(rows);
      } else if (mode === 'duplicate-files') {
        const map = new Map<string, File[]>();
        for (const f of next) {
          const bytes = new Uint8Array(await f.arrayBuffer());
          const h = await computeSha256(bytes);
          const arr = map.get(h) ?? [];
          arr.push(f);
          map.set(h, arr);
        }
        const dups: { hash: string; files: File[] }[] = [];
        const uniq: File[] = [];
        for (const [hash, group] of map.entries()) {
          uniq.push(group[0]);
          if (group.length > 1) dups.push({ hash, files: group });
        }
        setDupGroups(dups);
        setUniqueFiles(uniq);
      }
    } finally {
      setLoading(false);
    }
  };

  const sizeBreakdown = useMemo(() => {
    const extMap = new Map<string, { ext: string; count: number; bytes: number }>();
    let total = 0;
    for (const f of files) {
      total += f.size;
      const ext = f.name.includes('.') ? f.name.split('.').pop()!.toLowerCase() : '(none)';
      const row = extMap.get(ext) ?? { ext, count: 0, bytes: 0 };
      row.count++;
      row.bytes += f.size;
      extMap.set(ext, row);
    }
    return {
      total,
      byExt: Array.from(extMap.values()).sort((a, b) => b.bytes - a.bytes),
      largest: [...files].sort((a, b) => b.size - a.size).slice(0, 25),
    };
  }, [files]);

  const filteredFolderFiles = useMemo(() => {
    const q = folderFilter.trim().toLowerCase();
    return files.filter((f) => {
      const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
      return !q || rel.toLowerCase().includes(q);
    });
  }, [files, folderFilter]);

  const filteredMime = useMemo(() => {
    const q = mimeQuery.trim().toLowerCase();
    if (!q) return MIME_DATABASE;
    return MIME_DATABASE.filter(
      (m) =>
        m.ext.includes(q) ||
        m.mime.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
    );
  }, [mimeQuery]);

  if (mode === 'mime-lookup') {
    return (
      <div className="space-y-4">
        <FileDropzone
          files={files}
          onFilesChange={handleFiles}
          label="Optional: drop any file to detect its MIME type via magic bytes"
        />
        {inspectSingle && (
          <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] p-4 text-xs space-y-1">
            <p className="font-semibold text-[var(--text-primary)]">
              Detected: <span className="font-mono">{inspectSingle.sig.mimeType}</span> ({inspectSingle.sig.format})
            </p>
            <p className="text-[var(--text-secondary)]">
              Browser reported: <span className="font-mono">{inspectSingle.file.type || '(empty)'}</span> · Confidence: {inspectSingle.sig.confidence}
            </p>
          </div>
        )}
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] px-3.5 py-2.5">
            <Search className="h-4 w-4 text-[var(--text-muted)]" />
            <input
              type="text"
              value={mimeQuery}
              onChange={(e) => setMimeQuery(e.target.value)}
              placeholder="Filter MIME database by extension, type, or description…"
              className="w-full bg-transparent text-xs focus:outline-none"
            />
          </div>
          <div className="max-h-96 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-rail)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-4 py-2">Ext</th>
                  <th className="px-4 py-2">MIME Type</th>
                  <th className="px-4 py-2">Description</th>
                  <th className="px-4 py-2">Category</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {filteredMime.map((entry) => (
                  <tr key={entry.ext}>
                    <td className="px-4 py-1.5 font-mono font-semibold">.{entry.ext}</td>
                    <td className="px-4 py-1.5 font-mono text-[var(--accent)]">{entry.mime}</td>
                    <td className="px-4 py-1.5">{entry.description}</td>
                    <td className="px-4 py-1.5 text-[var(--text-muted)]">{entry.category}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={handleFiles}
        multiple={mode !== 'file-inspector'}
        allowFolder={
          mode === 'file-size-analyzer' || mode === 'folder-inspector' || mode === 'duplicate-files'
        }
        label={
          mode === 'folder-inspector'
            ? 'Select a folder or drop multiple files'
            : mode === 'file-inspector'
              ? 'Drop any file for deep inspection'
              : 'Drop multiple files or select a folder'
        }
      />

      {loading && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-4 py-6 text-center text-xs text-[var(--text-secondary)]">
          Inspecting files locally…
        </div>
      )}

      {mode === 'file-inspector' && inspectSingle && (
        <div className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              ['Detected Format', inspectSingle.sig.format],
              ['True MIME Type', inspectSingle.sig.mimeType],
              ['File Size', `${formatBytes(inspectSingle.file.size)} (${inspectSingle.file.size.toLocaleString()} B)`],
              ['Shannon Entropy', `${inspectSingle.entropy} bits/byte`],
            ].map(([k, v]) => (
              <div key={k} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5">
                <p className="text-[var(--text-muted)]">{k}</p>
                <p className="mt-1 font-mono font-semibold break-all">{v}</p>
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
            <p className="font-semibold">Metadata & Cryptographic Identity</p>
            <div className="grid gap-2 sm:grid-cols-2 font-mono text-[11px]">
              <div>Filename: {inspectSingle.file.name}</div>
              <div>Browser MIME: {inspectSingle.file.type || '(unspecified)'}</div>
              <div>Signature confidence: {inspectSingle.sig.confidence}</div>
              <div>Modified: {new Date(inspectSingle.file.lastModified).toLocaleString()}</div>
              <div className="sm:col-span-2 break-all">SHA-256: {inspectSingle.sha256}</div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
            <p className="font-semibold">First 128 Bytes (Hex & ASCII)</p>
            <pre className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-[11px]">
              {inspectSingle.hexPreview}
            </pre>
            <pre className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-[11px]">
              {inspectSingle.asciiPreview}
            </pre>
          </div>
        </div>
      )}

      {mode === 'file-type-detector' && sigRows.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[var(--bg-rail)] text-[var(--text-secondary)]">
              <tr>
                <th className="px-4 py-2">Filename</th>
                <th className="px-4 py-2">Detected Format</th>
                <th className="px-4 py-2">MIME Type</th>
                <th className="px-4 py-2">Magic Bytes</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {sigRows.map(({ file, sig }, idx) => (
                <tr key={idx}>
                  <td className="px-4 py-2 font-medium">{file.name}</td>
                  <td className="px-4 py-2">{sig.format}</td>
                  <td className="px-4 py-2 font-mono text-[11px]">{sig.mimeType}</td>
                  <td className="px-4 py-2 font-mono text-[11px] text-[var(--text-muted)]">
                    {sig.signatureHex}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {mode === 'file-size-analyzer' && files.length > 0 && (
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-semibold">
                By Extension ({files.length} files · {formatBytes(sizeBreakdown.total)})
              </span>
              <button
                type="button"
                onClick={() => {
                  const csv = [
                    'Extension,Count,Bytes',
                    ...sizeBreakdown.byExt.map((r) => `${r.ext},${r.count},${r.bytes}`),
                  ].join('\n');
                  downloadBlobImmediate(csv, 'file-size-breakdown.csv', 'text/csv');
                }}
                className="rounded border border-[var(--border-subtle)] px-2.5 py-1"
              >
                Export CSV
              </button>
            </div>
            {sizeBreakdown.byExt.map((row) => {
              const pct = Math.round((row.bytes / Math.max(1, sizeBreakdown.total)) * 100);
              return (
                <div key={row.ext} className="space-y-1">
                  <div className="flex justify-between font-mono">
                    <span>
                      .{row.ext} ({row.count} files)
                    </span>
                    <span className="tabular-nums">
                      {formatBytes(row.bytes)} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-[var(--bg-muted)] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[var(--accent)]"
                      style={{ width: `${Math.max(2, pct)}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {mode === 'folder-inspector' && files.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] px-4 py-2.5">
            <input
              type="text"
              value={folderFilter}
              onChange={(e) => setFolderFilter(e.target.value)}
              placeholder="Filter paths…"
              className="w-56 rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1"
            />
            <button
              type="button"
              onClick={() => {
                const lines = filteredFolderFiles.map((f) => {
                  const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
                  return `${rel}\t${f.size}`;
                });
                downloadBlobImmediate(lines.join('\n'), 'folder-tree.txt', 'text/plain');
              }}
              className="rounded border border-[var(--border-subtle)] px-2.5 py-1"
            >
              Export tree (.txt)
            </button>
          </div>
          <div className="max-h-96 overflow-y-auto divide-y divide-[var(--border-subtle)] font-mono text-[11px]">
            {filteredFolderFiles.slice(0, 300).map((f, i) => {
              const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name;
              return (
                <div key={i} className="flex justify-between gap-3 px-4 py-1.5">
                  <span className="truncate">{rel}</span>
                  <span className="shrink-0 text-[var(--text-muted)] tabular-nums">
                    {formatBytes(f.size)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {mode === 'duplicate-files' && files.length > 0 && !loading && (
        <div className="space-y-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <div>
              <p className="font-semibold">
                {dupGroups.length === 0
                  ? 'No exact duplicates found.'
                  : `${dupGroups.length} duplicate group(s) found`}
              </p>
              <p className="text-[var(--text-muted)]">
                {uniqueFiles.length} unique files out of {files.length} scanned.
              </p>
            </div>
            {uniqueFiles.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  bundleAndDownloadZip(
                    uniqueFiles.map((f) => ({ name: f.name, data: f })),
                    'deduplicated.zip'
                  )
                }
                className="inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 font-medium text-[var(--accent-contrast)]"
              >
                <Archive className="h-3.5 w-3.5" />
                Export deduplicated ZIP ({uniqueFiles.length})
              </button>
            )}
          </div>

          {dupGroups.map((g) => (
            <div
              key={g.hash}
              className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 space-y-1.5"
            >
              <p className="font-mono text-[11px] text-[var(--text-muted)]">
                SHA-256: {g.hash.slice(0, 20)}… · {formatBytes(g.files[0].size)} each
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {g.files.map((f, i) => (
                  <li key={i} className="font-mono text-[11px]">
                    {(f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
