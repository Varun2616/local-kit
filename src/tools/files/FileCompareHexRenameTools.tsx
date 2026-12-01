import React, { useEffect, useMemo, useState } from 'react';
import { Archive, GitCompare, Search } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import { computeSha256 } from '../../engines/filesEngine';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';
import { formatBytes } from '../../utils/format';

export type CompareHexRenameMode = 'file-compare' | 'hex-viewer' | 'batch-rename';

export const FileCompareHexRenameTools: React.FC<{ mode: CompareHexRenameMode }> = ({ mode }) => {
  // file-compare state
  const [fileA, setFileA] = useState<File[]>([]);
  const [fileB, setFileB] = useState<File[]>([]);
  const [compareInfo, setCompareInfo] = useState<{
    identical: boolean;
    shaA: string;
    shaB: string;
    byteDiffCount: number;
    firstDiffs: { offset: number; a: number | null; b: number | null }[];
    lineDiffs: { kind: 'same' | 'del' | 'add'; text: string }[];
  } | null>(null);

  // hex-viewer state
  const [hexFile, setHexFile] = useState<File[]>([]);
  const [hexBytes, setHexBytes] = useState<Uint8Array | null>(null);
  const [hexPage, setHexPage] = useState(0);
  const [hexSearch, setHexSearch] = useState('');
  const [selectedOffset, setSelectedOffset] = useState<number | null>(null);

  // batch-rename state
  const [renameFiles, setRenameFiles] = useState<File[]>([]);
  const [findStr, setFindStr] = useState('');
  const [replaceStr, setReplaceStr] = useState('');
  const [useRegex, setUseRegex] = useState(false);
  const [prefix, setPrefix] = useState('');
  const [suffix, setSuffix] = useState('');
  const [caseMode, setCaseMode] = useState<'keep' | 'lower' | 'upper'>('keep');
  const [addCounter, setAddCounter] = useState(false);
  const [results, setResults] = useState<DownloadItem[]>([]);

  useEffect(() => {
    return () => revokeDownloadItems(results);
  }, [results]);

  // Run file comparison automatically when both files present
  useEffect(() => {
    if (mode !== 'file-compare' || fileA.length === 0 || fileB.length === 0) {
      setCompareInfo(null);
      return;
    }
    let cancelled = false;
    (async () => {
      const [bA, bB] = await Promise.all([
        fileA[0].arrayBuffer().then((b) => new Uint8Array(b)),
        fileB[0].arrayBuffer().then((b) => new Uint8Array(b)),
      ]);
      const [shaA, shaB] = await Promise.all([computeSha256(bA), computeSha256(bB)]);
      const maxLen = Math.max(bA.length, bB.length);
      let byteDiffCount = 0;
      const firstDiffs: { offset: number; a: number | null; b: number | null }[] = [];
      for (let i = 0; i < maxLen; i++) {
        const va = i < bA.length ? bA[i] : null;
        const vb = i < bB.length ? bB[i] : null;
        if (va !== vb) {
          byteDiffCount++;
          if (firstDiffs.length < 40) firstDiffs.push({ offset: i, a: va, b: vb });
        }
      }

      const isText = (buf: Uint8Array) => {
        const sample = buf.slice(0, 512);
        let ok = 0;
        for (const c of sample) {
          if ((c >= 32 && c <= 126) || c === 9 || c === 10 || c === 13) ok++;
        }
        return sample.length === 0 || ok / sample.length > 0.88;
      };

      const lineDiffs: { kind: 'same' | 'del' | 'add'; text: string }[] = [];
      if (isText(bA) && isText(bB) && maxLen < 512 * 1024) {
        const linesA = new TextDecoder().decode(bA).split(/\r?\n/);
        const linesB = new TextDecoder().decode(bB).split(/\r?\n/);
        const setA = new Set(linesA);
        const setB = new Set(linesB);
        for (const l of linesA.slice(0, 200)) {
          lineDiffs.push({ kind: setB.has(l) ? 'same' : 'del', text: l });
        }
        for (const l of linesB.slice(0, 200)) {
          if (!setA.has(l)) lineDiffs.push({ kind: 'add', text: l });
        }
      }

      if (!cancelled) {
        setCompareInfo({
          identical: shaA === shaB,
          shaA,
          shaB,
          byteDiffCount,
          firstDiffs,
          lineDiffs,
        });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [mode, fileA, fileB]);

  const PAGE_SIZE = 512;
  const loadHex = async (next: File[]) => {
    setHexFile(next);
    setHexPage(0);
    setSelectedOffset(null);
    if (next.length === 0) {
      setHexBytes(null);
      return;
    }
    setHexBytes(new Uint8Array(await next[0].arrayBuffer()));
  };

  const jumpToSearch = () => {
    if (!hexBytes || !hexSearch.trim()) return;
    const q = hexSearch.trim();
    const hexMatch = /^[0-9a-fA-F\s]+$/.test(q) && q.replace(/\s+/g, '').length % 2 === 0;
    let needle: Uint8Array;
    if (hexMatch && q.includes(' ')) {
      const pairs = q.replace(/\s+/g, '').match(/.{2}/g) ?? [];
      needle = new Uint8Array(pairs.map((p) => parseInt(p, 16)));
    } else {
      needle = new TextEncoder().encode(q);
    }
    if (needle.length === 0) return;
    for (let i = 0; i <= hexBytes.length - needle.length; i++) {
      let ok = true;
      for (let j = 0; j < needle.length; j++) {
        if (hexBytes[i + j] !== needle[j]) {
          ok = false;
          break;
        }
      }
      if (ok) {
        setHexPage(Math.floor(i / PAGE_SIZE));
        setSelectedOffset(i);
        return;
      }
    }
  };

  const renamePreviews = useMemo(() => {
    return renameFiles.map((file, idx) => {
      const dot = file.name.lastIndexOf('.');
      const stem = dot > 0 ? file.name.slice(0, dot) : file.name;
      const ext = dot > 0 ? file.name.slice(dot) : '';
      let nextStem = stem;
      if (findStr) {
        if (useRegex) {
          try {
            nextStem = nextStem.replace(new RegExp(findStr, 'g'), replaceStr);
          } catch {
            // ignore invalid regex while typing
          }
        } else {
          nextStem = nextStem.split(findStr).join(replaceStr);
        }
      }
      nextStem = `${prefix}${nextStem}${suffix}`;
      if (addCounter) nextStem = `${nextStem}-${String(idx + 1).padStart(3, '0')}`;
      let nextName = `${nextStem}${ext}`;
      if (caseMode === 'lower') nextName = nextName.toLowerCase();
      if (caseMode === 'upper') nextName = nextName.toUpperCase();
      return { file, orig: file.name, nextName };
    });
  }, [renameFiles, findStr, replaceStr, useRegex, prefix, suffix, caseMode, addCounter]);

  const exportRenamedZip = async () => {
    if (renamePreviews.length === 0) return;
    const { default: JSZip } = await import('jszip');
    const zip = new JSZip();
    for (const row of renamePreviews) {
      zip.file(row.nextName, await row.file.arrayBuffer());
    }
    const out = await zip.generateAsync({ type: 'uint8array', compression: 'DEFLATE' });
    revokeDownloadItems(results);
    setResults([createDownloadItem(out, 'renamed-files.zip', 'application/zip')]);
  };

  if (mode === 'file-compare') {
    return (
      <div className="space-y-4">
        <div className="grid gap-4 md:grid-cols-2">
          <FileDropzone files={fileA} onFilesChange={setFileA} label="Original File (A)" />
          <FileDropzone files={fileB} onFilesChange={setFileB} label="Comparison File (B)" />
        </div>
        {compareInfo && (
          <div className="space-y-4 text-xs">
            <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-2">
              <div className="flex items-center gap-2 font-semibold">
                <GitCompare className="h-4 w-4 text-[var(--accent)]" />
                <span>
                  {compareInfo.identical
                    ? 'Files are byte-for-byte identical'
                    : `${compareInfo.byteDiffCount.toLocaleString()} differing byte positions`}
                </span>
              </div>
              <div className="grid gap-1 font-mono text-[11px] text-[var(--text-muted)]">
                <div>A: {formatBytes(fileA[0].size)} · SHA-256 {compareInfo.shaA}</div>
                <div>B: {formatBytes(fileB[0].size)} · SHA-256 {compareInfo.shaB}</div>
              </div>
            </div>

            {compareInfo.lineDiffs.length > 0 ? (
              <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 max-h-80 overflow-y-auto font-mono text-[11px] space-y-0.5">
                {compareInfo.lineDiffs.map((d, i) => (
                  <div
                    key={i}
                    className={
                      d.kind === 'del'
                        ? 'bg-[var(--danger-soft)] text-[var(--danger)] px-2'
                        : d.kind === 'add'
                          ? 'bg-[var(--success-soft)] text-[var(--success)] px-2'
                          : 'text-[var(--text-muted)] px-2'
                    }
                  >
                    {d.kind === 'del' ? '- ' : d.kind === 'add' ? '+ ' : '  '}
                    {d.text}
                  </div>
                ))}
              </div>
            ) : (
              compareInfo.firstDiffs.length > 0 && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
                  <p className="mb-2 font-semibold">First differing byte offsets</p>
                  <div className="grid gap-1 sm:grid-cols-2 font-mono text-[11px]">
                    {compareInfo.firstDiffs.map((d) => (
                      <div key={d.offset}>
                        0x{d.offset.toString(16).padStart(6, '0')}:{' '}
                        {d.a === null ? 'EOF' : d.a.toString(16).padStart(2, '0')} →{' '}
                        {d.b === null ? 'EOF' : d.b.toString(16).padStart(2, '0')}
                      </div>
                    ))}
                  </div>
                </div>
              )
            )}
          </div>
        )}
      </div>
    );
  }

  if (mode === 'hex-viewer') {
    const start = hexPage * PAGE_SIZE;
    const slice = hexBytes ? hexBytes.slice(start, start + PAGE_SIZE) : null;
    const totalPages = hexBytes ? Math.ceil(hexBytes.length / PAGE_SIZE) : 0;
    const rows: number[] = [];
    if (slice) {
      for (let i = 0; i < slice.length; i += 16) rows.push(i);
    }

    return (
      <div className="space-y-4">
        <FileDropzone files={hexFile} onFilesChange={loadHex} label="Drop any file to inspect hex bytes" />

        {hexBytes && slice && (
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-rail)] px-3.5 py-2">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={hexSearch}
                  onChange={(e) => setHexSearch(e.target.value)}
                  onKeyDown={(e) => e.key === 'Enter' && jumpToSearch()}
                  placeholder="Find ASCII or hex (e.g. 25 50 44)…"
                  className="w-52 rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2.5 py-1 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={jumpToSearch}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-1"
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
              </div>
              <div className="flex items-center gap-2 font-mono tabular-nums">
                <button
                  type="button"
                  disabled={hexPage <= 0}
                  onClick={() => setHexPage((p) => Math.max(0, p - 1))}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 disabled:opacity-40"
                >
                  Prev
                </button>
                <span>
                  Page {hexPage + 1}/{Math.max(1, totalPages)} ({formatBytes(hexBytes.length)})
                </span>
                <button
                  type="button"
                  disabled={hexPage + 1 >= totalPages}
                  onClick={() => setHexPage((p) => p + 1)}
                  className="rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-2 py-1 disabled:opacity-40"
                >
                  Next
                </button>
              </div>
            </div>

            <div className="overflow-x-auto p-3 font-mono text-[11px] leading-relaxed">
              {rows.map((rowOffset) => {
                const absRow = start + rowOffset;
                const rowBytes = Array.from(slice.slice(rowOffset, rowOffset + 16));
                return (
                  <div key={absRow} className="flex gap-4 whitespace-pre hover:bg-[var(--bg-muted)]/40 px-1 rounded">
                    <span className="text-[var(--text-muted)]">
                      {absRow.toString(16).padStart(8, '0')}
                    </span>
                    <span className="flex-1">
                      {rowBytes.map((b, i) => {
                        const off = absRow + i;
                        const active = selectedOffset === off;
                        return (
                          <button
                            key={off}
                            type="button"
                            onClick={() => setSelectedOffset(off)}
                            className={[
                              'mr-1.5 rounded px-0.5',
                              active ? 'bg-[var(--accent)] text-[var(--accent-contrast)]' : '',
                            ].join(' ')}
                          >
                            {b.toString(16).padStart(2, '0')}
                          </button>
                        );
                      })}
                    </span>
                    <span className="text-[var(--text-secondary)]">
                      {rowBytes
                        .map((b) => (b >= 32 && b <= 126 ? String.fromCharCode(b) : '.'))
                        .join('')}
                    </span>
                  </div>
                );
              })}
            </div>

            {selectedOffset !== null && selectedOffset < hexBytes.length && (
              <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-2 font-mono text-[11px] text-[var(--text-secondary)]">
                Offset 0x{selectedOffset.toString(16)} ({selectedOffset}) · uint8:{' '}
                {hexBytes[selectedOffset]} · binary:{' '}
                {hexBytes[selectedOffset].toString(2).padStart(8, '0')}
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // batch-rename
  return (
    <div className="space-y-4">
      <FileDropzone
        files={renameFiles}
        onFilesChange={(f) => {
          revokeDownloadItems(results);
          setResults([]);
          setRenameFiles(f);
        }}
        multiple
        label="Drop files to batch rename"
      />

      {renameFiles.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-4">
            <input
              value={findStr}
              onChange={(e) => setFindStr(e.target.value)}
              placeholder="Find text or regex"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
            />
            <input
              value={replaceStr}
              onChange={(e) => setReplaceStr(e.target.value)}
              placeholder="Replace with"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
            />
            <input
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              placeholder="Prefix"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
            />
            <input
              value={suffix}
              onChange={(e) => setSuffix(e.target.value)}
              placeholder="Suffix"
              className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-1.5 font-mono"
            />
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={useRegex}
                onChange={(e) => setUseRegex(e.target.checked)}
              />
              Regex find
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="checkbox"
                checked={addCounter}
                onChange={(e) => setAddCounter(e.target.checked)}
              />
              Append sequence (-001)
            </label>
            <select
              value={caseMode}
              onChange={(e) => setCaseMode(e.target.value as typeof caseMode)}
              className="rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1"
            >
              <option value="keep">Keep case</option>
              <option value="lower">lowercase</option>
              <option value="upper">UPPERCASE</option>
            </select>
            <button
              type="button"
              onClick={exportRenamedZip}
              className="ml-auto inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-1.5 font-medium text-[var(--accent-contrast)]"
            >
              <Archive className="h-3.5 w-3.5" />
              Export Renamed ZIP
            </button>
          </div>

          <div className="max-h-56 overflow-y-auto rounded-lg border border-[var(--border-subtle)] divide-y divide-[var(--border-subtle)] font-mono text-[11px]">
            {renamePreviews.map((row, idx) => (
              <div key={idx} className="grid grid-cols-2 gap-3 px-3 py-1.5">
                <span className="truncate text-[var(--text-muted)]">{row.orig}</span>
                <span className="truncate font-semibold text-[var(--accent)]">{row.nextName}</span>
              </div>
            ))}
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
