import React, { useId, useRef, useState } from 'react';
import { FolderOpen, Upload, X, File as FileIcon } from 'lucide-react';
import { formatBytes } from '../utils/format';

interface FileDropzoneProps {
  files: File[];
  onFilesChange: (files: File[]) => void;
  accept?: string;
  multiple?: boolean;
  allowFolder?: boolean;
  label?: string;
  hint?: string;
  maxPreviewList?: number;
}

export const FileDropzone: React.FC<FileDropzoneProps> = ({
  files,
  onFilesChange,
  accept,
  multiple = false,
  allowFolder = false,
  label,
  hint,
  maxPreviewList = 12,
}) => {
  const inputId = useId();
  const folderInputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleIncoming = (incomingList: FileList | null) => {
    if (!incomingList || incomingList.length === 0) return;
    const incoming = Array.from(incomingList);
    if (multiple) {
      onFilesChange([...files, ...incoming]);
    } else {
      onFilesChange([incoming[0]]);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragging(false);
    handleIncoming(e.dataTransfer.files);
  };

  const removeAt = (idx: number) => {
    onFilesChange(files.filter((_, i) => i !== idx));
  };

  const defaultLabel = multiple ? 'Drop files here or browse' : 'Drop a file here or browse';

  return (
    <div className="space-y-3">
      <div
        role="button"
        tabIndex={0}
        aria-label={label ?? defaultLabel}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            inputRef.current?.click();
          }
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          setDragging(false);
        }}
        onDrop={handleDrop}
        className={[
          'lk-interactive flex flex-col items-center justify-center rounded-xl border border-dashed px-6 py-7 text-center cursor-pointer select-none',
          dragging
            ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
            : 'border-[var(--border-strong)] bg-[var(--bg-surface)] hover:border-[var(--accent)] hover:bg-[var(--bg-muted)]/40',
        ].join(' ')}
      >
        <input
          id={inputId}
          ref={inputRef}
          type="file"
          accept={accept}
          multiple={multiple}
          className="hidden"
          onChange={(e) => {
            handleIncoming(e.target.files);
            e.target.value = '';
          }}
        />
        {allowFolder && (
          <input
            id={folderInputId}
            ref={folderRef}
            type="file"
            multiple
            {...({ webkitdirectory: '' } as React.InputHTMLAttributes<HTMLInputElement>)}
            className="hidden"
            onChange={(e) => {
              handleIncoming(e.target.files);
              e.target.value = '';
            }}
          />
        )}

        <div className="mb-2.5 flex h-10 w-10 items-center justify-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--accent)]">
          <Upload className="h-4.5 w-4.5" strokeWidth={1.75} />
        </div>
        <p className="text-sm font-medium text-[var(--text-primary)]">{label ?? defaultLabel}</p>
        <p className="mt-1 text-xs text-[var(--text-muted)]">
          {hint ?? 'Processed 100% locally in your browser — nothing leaves your device.'}
        </p>

        {allowFolder && (
          <div className="mt-3 flex items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                folderRef.current?.click();
              }}
              className="lk-interactive inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              Select folder
            </button>
          </div>
        )}
      </div>

      {files.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
          <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3.5 py-2 text-xs text-[var(--text-secondary)]">
            <span className="font-medium tabular-nums">
              {files.length} {files.length === 1 ? 'file' : 'files'} selected (
              {formatBytes(files.reduce((sum, f) => sum + f.size, 0))})
            </span>
            <button
              type="button"
              onClick={() => onFilesChange([])}
              className="text-xs font-medium text-[var(--text-muted)] hover:text-[var(--danger)]"
            >
              Clear all
            </button>
          </div>
          <ul className="divide-y divide-[var(--border-subtle)] max-h-56 overflow-y-auto">
            {files.slice(0, maxPreviewList).map((f, idx) => {
              const rel = (f as File & { webkitRelativePath?: string }).webkitRelativePath;
              return (
                <li
                  key={`${f.name}-${f.size}-${f.lastModified}-${idx}`}
                  className="flex items-center justify-between gap-3 px-3.5 py-2 text-xs"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <FileIcon className="h-3.5 w-3.5 shrink-0 text-[var(--text-muted)]" />
                    <span className="truncate font-medium text-[var(--text-primary)]">
                      {rel && rel.length > 0 ? rel : f.name}
                    </span>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                      {formatBytes(f.size)}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeAt(idx)}
                      aria-label={`Remove ${f.name}`}
                      className="rounded p-0.5 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </li>
              );
            })}
            {files.length > maxPreviewList && (
              <li className="px-3.5 py-2 text-xs text-[var(--text-muted)]">
                +{files.length - maxPreviewList} more files…
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
};
