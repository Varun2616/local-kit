import React, { useEffect, useState } from 'react';
import { Archive, Download, Eye, FileArchive, Trash2 } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  createDownloadItem,
  downloadBlobImmediate,
  revokeDownloadItems,
  type DownloadItem,
} from '../../utils/download';
import { formatBytes } from '../../utils/format';

export type ZipMode = 'browser' | 'create' | 'tool';

interface ZipEntryRow {
  name: string;
  dir: boolean;
  uncompressedSize: number;
  compressedSize: number;
}

export const ZipTools: React.FC<{ mode: ZipMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [entries, setEntries] = useState<ZipEntryRow[]>([]);
  const [previewName, setPreviewName] = useState('');
  const [previewText, setPreviewText] = useState<string | null>(null);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [compressionLevel, setCompressionLevel] = useState(6);
  const [archiveName, setArchiveName] = useState('archive.zip');
  const [excludedNames, setExcludedNames] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);

  useEffect(() => {
    return () => {
      revokeDownloadItems(results);
      if (previewImageUrl) URL.revokeObjectURL(previewImageUrl);
    };
  }, [results, previewImageUrl]);

  const inspectZipFiles = async (incoming: File[]) => {
    setFiles(incoming);
    setEntries([]);
    setExcludedNames(new Set());
    setPreviewText(null);
    if (previewImageUrl) {
      URL.revokeObjectURL(previewImageUrl);
      setPreviewImageUrl(null);
    }
    setError('');
    if (incoming.length === 0 || mode === 'create') return;

    const zipInputs = incoming.filter((f) => /\.(zip|docx|pptx|xlsx|epub|jar)$/i.test(f.name));
    if (zipInputs.length === 0) return;

    setLoading(true);
    try {
      const { default: JSZip } = await import('jszip');
      const rows: ZipEntryRow[] = [];
      for (const zf of zipInputs) {
        const zip = await JSZip.loadAsync(await zf.arrayBuffer());
        zip.forEach((relPath, obj) => {
          const internal = obj as unknown as {
            _data?: { uncompressedSize?: number; compressedSize?: number };
          };
          rows.push({
            name: zipInputs.length > 1 ? `${zf.name}/${relPath}` : relPath,
            dir: obj.dir,
            uncompressedSize: internal._data?.uncompressedSize ?? 0,
            compressedSize: internal._data?.compressedSize ?? 0,
          });
        });
      }
      setEntries(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unable to read ZIP archive.');
    } finally {
      setLoading(false);
    }
  };

  const extractOrPreviewEntry = async (entryName: string, action: 'download' | 'preview') => {
    if (files.length === 0) return;
    try {
      const { default: JSZip } = await import('jszip');
      const zip = await JSZip.loadAsync(await files[0].arrayBuffer());
      const obj = zip.file(entryName);
      if (!obj) return;
      const bytes = await obj.async('uint8array');
      const shortName = entryName.split('/').pop() || 'file';

      if (action === 'download') {
        downloadBlobImmediate(bytes, shortName, 'application/octet-stream');
        return;
      }

      if (previewImageUrl) {
        URL.revokeObjectURL(previewImageUrl);
        setPreviewImageUrl(null);
      }
      setPreviewName(entryName);
      if (/\.(png|jpe?g|webp|gif|svg)$/i.test(shortName)) {
        const mime = shortName.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
        const copy = new Uint8Array(bytes.byteLength);
        copy.set(bytes);
        setPreviewImageUrl(URL.createObjectURL(new Blob([copy], { type: mime })));
        setPreviewText(null);
      } else {
        const text = new TextDecoder('utf-8', { fatal: false }).decode(bytes.slice(0, 64_000));
        setPreviewText(text);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to extract entry.');
    }
  };

  const extractAllEntries = async () => {
    if (files.length === 0) return;
    setLoading(true);
    try {
      const { default: JSZip } = await import('jszip');
      const zip = await JSZip.loadAsync(await files[0].arrayBuffer());
      const out: DownloadItem[] = [];
      for (const [name, obj] of Object.entries(zip.files)) {
        if (obj.dir || excludedNames.has(name)) continue;
        const bytes = await obj.async('uint8array');
        out.push(createDownloadItem(bytes, name.split('/').pop() || name, 'application/octet-stream'));
      }
      revokeDownloadItems(results);
      setResults(out);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Extract all failed.');
    } finally {
      setLoading(false);
    }
  };

  const buildZip = async () => {
    if (files.length === 0) return;
    setLoading(true);
    setError('');
    try {
      const { default: JSZip } = await import('jszip');
      const outZip = new JSZip();

      const hasZipInputs =
        mode === 'tool' && files.every((f) => /\.(zip)$/i.test(f.name));

      if (hasZipInputs) {
        for (const f of files) {
          const srcZip = await JSZip.loadAsync(await f.arrayBuffer());
          for (const [name, obj] of Object.entries(srcZip.files)) {
            if (obj.dir) continue;
            const fullKey = files.length > 1 ? `${f.name}/${name}` : name;
            if (excludedNames.has(fullKey) || excludedNames.has(name)) continue;
            const bytes = await obj.async('uint8array');
            outZip.file(name, bytes);
          }
        }
      } else {
        for (const f of files) {
          const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath;
          const pathInZip = rel && rel.length > 0 ? rel : f.name;
          outZip.file(pathInZip, await f.arrayBuffer());
        }
      }

      const outBytes = await outZip.generateAsync({
        type: 'uint8array',
        compression: compressionLevel === 0 ? 'STORE' : 'DEFLATE',
        compressionOptions: { level: Math.max(1, compressionLevel) },
      });
      const outName = archiveName.trim().endsWith('.zip')
        ? archiveName.trim()
        : `${archiveName.trim() || 'archive'}.zip`;

      revokeDownloadItems(results);
      setResults([createDownloadItem(outBytes, outName, 'application/zip')]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'ZIP creation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={inspectZipFiles}
        accept={mode === 'browser' ? '.zip,.docx,.pptx,.xlsx,.epub,.jar' : undefined}
        multiple={mode !== 'browser'}
        allowFolder={mode === 'create' || mode === 'tool'}
        label={
          mode === 'browser'
            ? 'Drop a ZIP (or DOCX/PPTX/EPUB) archive to browse'
            : mode === 'create'
              ? 'Drop files or a folder to bundle into a ZIP'
              : 'Drop files to zip, or drop .zip archives to merge/recompress'
        }
      />

      {(mode === 'create' || mode === 'tool') && files.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="block font-medium text-[var(--text-secondary)]">Output archive name</span>
              <input
                type="text"
                value={archiveName}
                onChange={(e) => setArchiveName(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-medium text-[var(--text-secondary)]">
                Compression level: <span className="font-mono">{compressionLevel === 0 ? '0 (Store)' : `${compressionLevel} (Deflate)`}</span>
              </span>
              <input
                type="range"
                min={0}
                max={9}
                value={compressionLevel}
                onChange={(e) => setCompressionLevel(Number(e.target.value))}
                className="w-full"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loading}
              onClick={buildZip}
              className="lk-interactive inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 font-medium text-[var(--accent-contrast)] disabled:opacity-40"
            >
              <Archive className="h-3.5 w-3.5" />
              {loading ? 'Building ZIP…' : 'Build ZIP Archive'}
            </button>
            {mode === 'tool' && entries.length > 0 && (
              <button
                type="button"
                disabled={loading}
                onClick={extractAllEntries}
                className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 py-2 font-medium"
              >
                <FileArchive className="h-3.5 w-3.5" />
                Extract all entries
              </button>
            )}
          </div>
        </div>
      )}

      {entries.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 text-xs">
            <span className="font-semibold tabular-nums">
              {entries.filter((e) => !e.dir).length} files in archive
            </span>
            {mode === 'browser' && (
              <button
                type="button"
                onClick={extractAllEntries}
                className="rounded-md bg-[var(--accent)] px-3 py-1 font-medium text-[var(--accent-contrast)]"
              >
                Extract all
              </button>
            )}
          </div>
          <div className="max-h-72 overflow-y-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-[var(--bg-rail)] text-[var(--text-secondary)]">
                <tr>
                  <th className="px-3.5 py-2">Path</th>
                  <th className="px-3.5 py-2">Uncompressed</th>
                  <th className="px-3.5 py-2">Compressed</th>
                  <th className="px-3.5 py-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {entries
                  .filter((e) => !e.dir)
                  .map((row) => {
                    const excluded = excludedNames.has(row.name);
                    return (
                      <tr key={row.name} className={excluded ? 'opacity-40 line-through' : ''}>
                        <td className="px-3.5 py-1.5 font-mono text-[11px]">{row.name}</td>
                        <td className="px-3.5 py-1.5 font-mono tabular-nums">
                          {formatBytes(row.uncompressedSize)}
                        </td>
                        <td className="px-3.5 py-1.5 font-mono tabular-nums text-[var(--text-muted)]">
                          {formatBytes(row.compressedSize)}
                        </td>
                        <td className="px-3.5 py-1.5 text-right space-x-1">
                          {files.length === 1 && (
                            <>
                              <button
                                type="button"
                                onClick={() => extractOrPreviewEntry(row.name, 'preview')}
                                className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[11px]"
                              >
                                <Eye className="h-3 w-3" />
                                View
                              </button>
                              <button
                                type="button"
                                onClick={() => extractOrPreviewEntry(row.name, 'download')}
                                className="inline-flex items-center gap-1 rounded border border-[var(--border-subtle)] px-2 py-0.5 text-[11px]"
                              >
                                <Download className="h-3 w-3" />
                              </button>
                            </>
                          )}
                          {mode === 'tool' && (
                            <button
                              type="button"
                              onClick={() =>
                                setExcludedNames((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(row.name)) next.delete(row.name);
                                  else next.add(row.name);
                                  return next;
                                })
                              }
                              className="inline-flex items-center rounded border border-[var(--border-subtle)] px-1.5 py-0.5 text-[var(--danger)]"
                              title="Exclude/include entry"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {(previewText !== null || previewImageUrl !== null) && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2 text-xs">
          <p className="font-mono font-semibold">{previewName}</p>
          {previewImageUrl && (
            <img src={previewImageUrl} alt={previewName} className="max-h-64 rounded border border-[var(--border-subtle)]" />
          )}
          {previewText !== null && (
            <pre className="max-h-64 overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-[11px] whitespace-pre-wrap">
              {previewText}
            </pre>
          )}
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
        zipName="extracted-files.zip"
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }}
      />
    </div>
  );
};
