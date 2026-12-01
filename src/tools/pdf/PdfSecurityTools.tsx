import React, { useEffect, useState } from 'react';
import { EyeOff, KeyRound, Lock, ShieldCheck, Unlock } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import { inspectPdfDeep, removePdfMetadata, type PdfInspectionReport } from '../../engines/pdfCore';
import {
  changePdfPassword,
  protectPdfWithPassword,
  unlockPdfWithPassword,
  type PdfPermissionFlags,
} from '../../engines/pdfSecurity';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';

export type SecurityMode =
  | 'protect'
  | 'restrict'
  | 'unlock'
  | 'change-password'
  | 'remove-metadata';

export const PdfSecurityTools: React.FC<{ mode: SecurityMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [userPassword, setUserPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [currentPassword, setCurrentPassword] = useState('');
  const [perms, setPerms] = useState<PdfPermissionFlags>({
    allowPrinting: true,
    allowModifying: false,
    allowCopying: false,
    allowAnnotating: false,
    allowFillingForms: true,
    allowExtraction: false,
    allowAssembly: false,
    allowHighQualityPrint: false,
  });
  const [metaPreview, setMetaPreview] = useState<PdfInspectionReport['metadata'] | null>(null);
  const [processing, setProcessing] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [results, setResults] = useState<DownloadItem[]>([]);

  useEffect(() => {
    return () => revokeDownloadItems(results);
  }, [results]);

  const handleFiles = async (next: File[]) => {
    revokeDownloadItems(results);
    setResults([]);
    setFiles(next);
    setError('');
    setNote('');
    setMetaPreview(null);
    if (next.length > 0 && mode === 'remove-metadata') {
      try {
        const bytes = new Uint8Array(await next[0].arrayBuffer());
        const info = await inspectPdfDeep(bytes);
        setMetaPreview(info.metadata);
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Unable to read metadata.');
      }
    }
  };

  const run = async () => {
    if (files.length === 0) return;
    setProcessing(true);
    setError('');
    setNote('');
    try {
      const bytes = new Uint8Array(await files[0].arrayBuffer());
      const base = files[0].name.replace(/\.pdf$/i, '');
      let out: Uint8Array;

      if (mode === 'protect') {
        if (!userPassword) throw new Error('Enter a password to protect this PDF.');
        out = await protectPdfWithPassword(bytes, userPassword, ownerPassword || userPassword);
      } else if (mode === 'restrict') {
        if (!ownerPassword) throw new Error('Enter an owner password to lock permissions.');
        out = await protectPdfWithPassword(bytes, '', ownerPassword, perms);
      } else if (mode === 'unlock') {
        const unlocked = await unlockPdfWithPassword(bytes, currentPassword);
        out = unlocked.bytes;
        if (unlocked.method === 'rasterized') {
          setNote('Decrypted via local page rendering so all encrypted streams are removed.');
        }
      } else if (mode === 'change-password') {
        if (!userPassword) throw new Error('Enter a new password.');
        out = await changePdfPassword(bytes, currentPassword, userPassword, ownerPassword);
      } else {
        out = await removePdfMetadata(bytes);
        setNote('Cleared Title, Author, Subject, Keywords, Creator, Producer, and XMP Metadata stream.');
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
          {(mode === 'protect' || mode === 'change-password') && (
            <div className="grid gap-3 sm:grid-cols-2">
              {mode === 'change-password' && (
                <label className="space-y-1 sm:col-span-2">
                  <span className="block font-medium text-[var(--text-secondary)]">
                    Current password (leave blank if only owner-restricted)
                  </span>
                  <input
                    type="password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                  />
                </label>
              )}
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">
                  {mode === 'change-password' ? 'New open password' : 'Open password (required to view)'}
                </span>
                <input
                  type="password"
                  value={userPassword}
                  onChange={(e) => setUserPassword(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">
                  Owner password (optional)
                </span>
                <input
                  type="password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  placeholder="Defaults to open password"
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                />
              </label>
            </div>
          )}

          {mode === 'restrict' && (
            <div className="space-y-3">
              <label className="block space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">
                  Owner password (locks permission changes)
                </span>
                <input
                  type="password"
                  value={ownerPassword}
                  onChange={(e) => setOwnerPassword(e.target.value)}
                  className="w-full max-w-sm rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                />
              </label>
              <div className="grid gap-2 sm:grid-cols-2">
                {(
                  [
                    ['allowPrinting', 'Allow printing'],
                    ['allowHighQualityPrint', 'Allow high-resolution printing'],
                    ['allowCopying', 'Allow copying text and images'],
                    ['allowModifying', 'Allow editing document'],
                    ['allowAnnotating', 'Allow annotations and comments'],
                    ['allowFillingForms', 'Allow filling form fields'],
                    ['allowExtraction', 'Allow accessibility text extraction'],
                    ['allowAssembly', 'Allow inserting/rotating/deleting pages'],
                  ] as [keyof PdfPermissionFlags, string][]
                ).map(([key, label]) => (
                  <label key={key} className="flex items-center gap-2">
                    <input
                      type="checkbox"
                      checked={perms[key]}
                      onChange={(e) =>
                        setPerms((prev) => ({ ...prev, [key]: e.target.checked }))
                      }
                    />
                    {label}
                  </label>
                ))}
              </div>
            </div>
          )}

          {mode === 'unlock' && (
            <label className="block space-y-1 max-w-sm">
              <span className="block font-medium text-[var(--text-secondary)]">
                PDF password (leave blank if only owner-restricted)
              </span>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
              />
            </label>
          )}

          {mode === 'remove-metadata' && metaPreview && (
            <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 space-y-1">
              <p className="font-medium text-[var(--text-primary)]">Detected metadata fields:</p>
              <div className="grid gap-1 sm:grid-cols-2 font-mono text-[11px] text-[var(--text-secondary)]">
                <div>Title: {metaPreview.title || '(none)'}</div>
                <div>Author: {metaPreview.author || '(none)'}</div>
                <div>Creator: {metaPreview.creator || '(none)'}</div>
                <div>Producer: {metaPreview.producer || '(none)'}</div>
              </div>
            </div>
          )}

          <button
            type="button"
            disabled={processing}
            onClick={run}
            className="lk-interactive inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] disabled:opacity-40"
          >
            {mode === 'protect' && <Lock className="h-3.5 w-3.5" />}
            {mode === 'restrict' && <ShieldCheck className="h-3.5 w-3.5" />}
            {mode === 'unlock' && <Unlock className="h-3.5 w-3.5" />}
            {mode === 'change-password' && <KeyRound className="h-3.5 w-3.5" />}
            {mode === 'remove-metadata' && <EyeOff className="h-3.5 w-3.5" />}
            {processing ? 'Processing…' : 'Process & Export PDF'}
          </button>
        </div>
      )}

      {note && (
        <div className="rounded-lg border border-[var(--success)]/30 bg-[var(--success-soft)] px-3.5 py-2 text-xs text-[var(--success)]">
          {note}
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
