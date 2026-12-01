import React, { useState } from 'react';
import { Archive, Check, Download, Trash2 } from 'lucide-react';
import {
  bundleAndDownloadZip,
  triggerDownload,
  type DownloadItem,
} from '../utils/download';
import { formatBytes, formatDelta } from '../utils/format';

interface ResultBarProps {
  items: DownloadItem[];
  sourceBytes?: number;
  zipName?: string;
  onClear?: () => void;
  summary?: string;
}

export const ResultBar: React.FC<ResultBarProps> = ({
  items,
  sourceBytes,
  zipName = 'localkit-export.zip',
  onClear,
  summary,
}) => {
  const [zipping, setZipping] = useState(false);
  const [downloadedIdx, setDownloadedIdx] = useState<number | null>(null);

  if (items.length === 0) return null;

  const totalOut = items.reduce((s, item) => s + item.size, 0);
  const delta = sourceBytes ? formatDelta(sourceBytes, totalOut) : '';

  const handleZipAll = async () => {
    setZipping(true);
    try {
      await bundleAndDownloadZip(
        items.map((item) => ({ name: item.name, data: item.blob })),
        zipName
      );
    } finally {
      setZipping(false);
    }
  };

  return (
    <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <span>Ready to download</span>
            <span className="rounded-md bg-[var(--success-soft)] px-2 py-0.5 font-mono text-xs font-medium text-[var(--success)] tabular-nums">
              {formatBytes(totalOut)}
              {delta ? ` (${delta})` : ''}
            </span>
          </div>
          {summary && <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{summary}</p>}
        </div>

        <div className="flex items-center gap-2">
          {items.length > 1 && (
            <button
              type="button"
              disabled={zipping}
              onClick={handleZipAll}
              className="lk-interactive inline-flex items-center gap-1.5 rounded-lg bg-[var(--accent)] px-3.5 py-2 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:opacity-50"
            >
              <Archive className="h-3.5 w-3.5" />
              {zipping ? 'Packing ZIP…' : `Download all (${items.length}) as ZIP`}
            </button>
          )}
          {onClear && (
            <button
              type="button"
              onClick={onClear}
              className="lk-interactive inline-flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-2 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--danger)]"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Clear
            </button>
          )}
        </div>
      </div>

      <ul className="divide-y divide-[var(--border-subtle)] rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] max-h-60 overflow-y-auto">
        {items.map((item, idx) => (
          <li
            key={`${item.name}-${idx}`}
            className="flex items-center justify-between gap-3 px-3 py-2 text-xs"
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-[var(--text-primary)]">{item.name}</p>
              <p className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                {formatBytes(item.size)} · {item.mimeType || 'application/octet-stream'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                triggerDownload(item);
                setDownloadedIdx(idx);
                setTimeout(() => setDownloadedIdx(null), 1500);
              }}
              className={[
                'lk-interactive inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium',
                items.length === 1
                  ? 'bg-[var(--accent)] text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)]'
                  : 'border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--accent)]',
              ].join(' ')}
            >
              {downloadedIdx === idx ? (
                <>
                  <Check className="h-3.5 w-3.5" />
                  Saved
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  Download
                </>
              )}
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
