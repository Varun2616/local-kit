import React, { useEffect, useState } from 'react';
import { Check, Copy, Lock, ShieldCheck, Unlock } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import { ResultBar } from '../../components/ResultBar';
import {
  computeAllHashes,
  decryptFileAesGcm,
  encryptFileAesGcm,
  type FileHashes,
} from '../../engines/filesEngine';
import { createDownloadItem, revokeDownloadItems, type DownloadItem } from '../../utils/download';
import { formatBytes } from '../../utils/format';

export type FileSecMode = 'hash' | 'encrypt' | 'decrypt';

export const FileSecurityHashTools: React.FC<{ mode: FileSecMode }> = ({ mode }) => {
  const [files, setFiles] = useState<File[]>([]);
  const [hashRows, setHashRows] = useState<{ file: File; hashes: FileHashes }[]>([]);
  const [expectedHash, setExpectedHash] = useState('');
  const [copiedKey, setCopiedKey] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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
    setHashRows([]);
    setError('');
    if (next.length === 0 || mode !== 'hash') return;

    setProcessing(true);
    try {
      const rows: { file: File; hashes: FileHashes }[] = [];
      for (const f of next) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        rows.push({ file: f, hashes: await computeAllHashes(bytes) });
      }
      setHashRows(rows);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Hashing failed.');
    } finally {
      setProcessing(false);
    }
  };

  const runCrypto = async () => {
    if (files.length === 0) return;
    if (!password) {
      setError('Enter a passphrase.');
      return;
    }
    if (mode === 'encrypt' && password !== confirmPassword) {
      setError('Passphrases do not match.');
      return;
    }
    setProcessing(true);
    setError('');
    try {
      const outItems: DownloadItem[] = [];
      for (const f of files) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        if (mode === 'encrypt') {
          const enc = await encryptFileAesGcm(bytes, password);
          outItems.push(createDownloadItem(enc, `${f.name}.lkenc`, 'application/octet-stream'));
        } else {
          const dec = await decryptFileAesGcm(bytes, password);
          const restored = f.name.replace(/\.lkenc$/i, '') || `${f.name}.decrypted`;
          outItems.push(createDownloadItem(dec, restored, 'application/octet-stream'));
        }
      }
      revokeDownloadItems(results);
      setResults(outItems);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Crypto operation failed.');
    } finally {
      setProcessing(false);
    }
  };

  const normalizedExpected = expectedHash.trim().toLowerCase();

  return (
    <div className="space-y-4">
      <FileDropzone
        files={files}
        onFilesChange={handleFiles}
        multiple={mode === 'hash' || mode === 'encrypt'}
        accept={mode === 'decrypt' ? '.lkenc,application/octet-stream' : undefined}
        label={
          mode === 'hash'
            ? 'Drop files to compute MD5, SHA-1, SHA-256, SHA-384, SHA-512, and CRC32'
            : mode === 'encrypt'
              ? 'Drop file(s) to encrypt with AES-256-GCM + PBKDF2'
              : 'Drop a .lkenc file to decrypt'
        }
      />

      {mode === 'hash' && hashRows.length > 0 && (
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-xs space-y-1.5">
            <label className="block font-medium text-[var(--text-secondary)]">
              Verify against expected checksum (optional):
            </label>
            <input
              type="text"
              value={expectedHash}
              onChange={(e) => setExpectedHash(e.target.value)}
              placeholder="Paste an MD5, SHA-1, SHA-256, SHA-512, or CRC32 digest…"
              className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2 font-mono text-xs"
            />
          </div>

          {hashRows.map(({ file, hashes }, idx) => {
            const matchedAlgo = normalizedExpected
              ? (Object.entries(hashes).find(([, v]) => v.toLowerCase() === normalizedExpected)?.[0] ?? null)
              : null;

            return (
              <div
                key={`${file.name}-${idx}`}
                className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] overflow-hidden text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-rail)] px-4 py-2.5">
                  <span className="font-semibold">
                    {file.name}{' '}
                    <span className="font-mono font-normal text-[var(--text-muted)]">
                      ({formatBytes(file.size)})
                    </span>
                  </span>
                  {normalizedExpected && (
                    <span
                      className={[
                        'inline-flex items-center gap-1 rounded px-2 py-0.5 font-mono text-[11px] font-medium',
                        matchedAlgo
                          ? 'bg-[var(--success-soft)] text-[var(--success)]'
                          : 'bg-[var(--danger-soft)] text-[var(--danger)]',
                      ].join(' ')}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {matchedAlgo ? `MATCH (${matchedAlgo.toUpperCase()})` : 'MISMATCH'}
                    </span>
                  )}
                </div>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {(Object.entries(hashes) as [keyof FileHashes, string][]).map(([algo, val]) => {
                    const key = `${idx}-${algo}`;
                    const isHit = normalizedExpected && val.toLowerCase() === normalizedExpected;
                    return (
                      <div
                        key={algo}
                        className={[
                          'flex items-center justify-between gap-3 px-4 py-2',
                          isHit ? 'bg-[var(--success-soft)]' : '',
                        ].join(' ')}
                      >
                        <span className="w-16 shrink-0 font-mono font-semibold uppercase text-[var(--text-secondary)]">
                          {algo}
                        </span>
                        <code className="min-w-0 flex-1 break-all font-mono text-[11px] text-[var(--text-primary)]">
                          {val}
                        </code>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard?.writeText(val);
                            setCopiedKey(key);
                            setTimeout(() => setCopiedKey(''), 1400);
                          }}
                          className="shrink-0 rounded border border-[var(--border-subtle)] p-1 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          aria-label={`Copy ${algo}`}
                        >
                          {copiedKey === key ? (
                            <Check className="h-3.5 w-3.5 text-[var(--success)]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {(mode === 'encrypt' || mode === 'decrypt') && files.length > 0 && (
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 space-y-3 text-xs">
          <p className="text-[var(--text-secondary)]">
            Uses native browser <code className="font-mono">SubtleCrypto</code> PBKDF2 (200,000 SHA-256 rounds) + AES-256-GCM authenticated encryption.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1">
              <span className="block font-medium text-[var(--text-secondary)]">Passphrase</span>
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
              />
            </label>
            {mode === 'encrypt' && (
              <label className="space-y-1">
                <span className="block font-medium text-[var(--text-secondary)]">Confirm passphrase</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
                />
              </label>
            )}
          </div>
          <button
            type="button"
            disabled={processing}
            onClick={runCrypto}
            className="lk-interactive inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 font-medium text-[var(--accent-contrast)] disabled:opacity-40"
          >
            {mode === 'encrypt' ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
            {processing
              ? 'Working…'
              : mode === 'encrypt'
                ? 'Encrypt & Download .lkenc'
                : 'Decrypt & Download File'}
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
        zipName="encrypted-files.zip"
        onClear={() => {
          revokeDownloadItems(results);
          setResults([]);
        }}
      />
    </div>
  );
};
