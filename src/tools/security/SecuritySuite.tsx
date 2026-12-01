import React, { useEffect, useMemo, useState } from 'react';
import { Download, Eye, EyeOff, KeyRound, Play, RefreshCw } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import {
  Callout, CodeBlock, CopyButton, ErrorCallout, Field, Grid2, Panel, PrimaryButton,
  Segmented, SelectField, Slider, StatGrid, TextField, Toggle,
} from '../../components/ui/Controls';
import { computeAllHashes, type FileHashes } from '../../engines/filesEngine';
import {
  decodeJwt, decryptText, encryptText, fingerprintSha256, fromBase64Url, generateEcKeyPair,
  generatePassphrase, generatePasswords, generateRsaKeyPair, generateTotp, hashTextAll, hmac,
  jwtTiming, nanoid, PASSPHRASE_WORDS, passphraseEntropy, passwordStrength, pemToBytes, pinCode,
  randomBase64, randomHex, randomString, rsaPublicKeyToSsh, signJwtHs256, toBase64Url, uuidV4, uuidV7,
  type HashSet, type PasswordOptions, type RandomAlphabet, type TotpResult,
} from '../../engines/crypto';
import { downloadBlobImmediate } from '../../utils/download';
import { formatBytes } from '../../utils/format';
/* ----------------------------- Shared bits ----------------------------- */
const ACTION_BTN =
  'lk-interactive inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40';
const INPUT_CLASS =
  'w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]';
const MUTED = 'text-[11px] leading-snug text-[var(--text-muted)]';
type Choice<T extends string> = { id: T; label: string }[];
type StatItem = { label: string; value: string; hint?: string };
type HashRow = { label: string; bits: number; value: string; note?: string };
type RsaBits = '2048' | '3072' | '4096';
type EcCurve = 'P-256' | 'P-384' | 'P-521';
type SecretFormat = 'raw' | 'hex' | 'base64' | 'urlsafe';
type RandomMode = 'random-string' | 'random-hex' | 'random-base64' | 'uuid' | 'nanoid';
type JwtTone = 'success' | 'danger' | 'warn' | 'info';
const RSA_BITS: Choice<RsaBits> = [{ id: '2048', label: '2048-bit' }, { id: '3072', label: '3072-bit' }, { id: '4096', label: '4096-bit' }];
const EC_CURVES: Choice<EcCurve> = [{ id: 'P-256', label: 'P-256' }, { id: 'P-384', label: 'P-384' }, { id: 'P-521', label: 'P-521' }];
const SECRET_FORMATS: Choice<SecretFormat> = [{ id: 'raw', label: 'Raw' }, { id: 'hex', label: 'Hex' }, { id: 'base64', label: 'Base64' }, { id: 'urlsafe', label: 'Base64url' }];
const ALPHABETS: { id: RandomAlphabet; label: string; size: number }[] = [
  { id: 'alnum', label: 'Letters + digits (62)', size: 62 }, { id: 'alpha', label: 'Letters (52)', size: 52 },
  { id: 'numeric', label: 'Digits (10)', size: 10 }, { id: 'hex', label: 'Hex (16)', size: 16 },
  { id: 'urlsafe', label: 'URL-safe base64 (64)', size: 64 }, { id: 'ascii', label: 'Printable ASCII (94)', size: 94 },
];
const SYMBOLS = '!@#$%^&*()-_=+[]{};:,.?/<>~';
const AMBIGUOUS = new Set(['I', 'l', '1', 'O', '0', 'o', '|', '`', "'", '"', ';', ':', '.', ',', '~']);
const STRENGTH_BG = ['bg-[var(--danger)]', 'bg-[var(--danger)]', 'bg-[var(--warning)]', 'bg-[var(--success)]', 'bg-[var(--success)]'];
const STRENGTH_TEXT = ['text-[var(--danger)]', 'text-[var(--danger)]', 'text-[var(--warning)]', 'text-[var(--success)]', 'text-[var(--success)]'];
const PILL: Record<JwtTone, string> = {
  info: 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]', warn: 'border-[var(--warning)]/40 bg-[var(--warning-soft)] text-[var(--warning)]',
  danger: 'border-[var(--danger)]/40 bg-[var(--danger-soft)] text-[var(--danger)]', success: 'border-[var(--success)]/40 bg-[var(--success-soft)] text-[var(--success)]',
};
const msg = (error: unknown): string => (error instanceof Error ? error.message : 'That operation failed.');
const saveText = (name: string, text: string, mime = 'text/plain;charset=utf-8'): void => downloadBlobImmediate(text, name, mime);
const tryMake = (make: () => string[]): string[] => { try { return make(); } catch { return []; } };
const entropyLabel = (length: number, size: number): string => `${Math.round(length * (size > 1 ? Math.log2(size) : 0) * 10) / 10} bits`;
const alphabetSize = (alphabet: RandomAlphabet): number => ALPHABETS.find((entry) => entry.id === alphabet)?.size ?? 62;
const formatDate = (date?: Date): string => (date === undefined ? '—' : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'medium' }));
const claimText = (value: unknown): string => (typeof value === 'string' ? value : JSON.stringify(value) ?? String(value));
const strengthText = (value: string): string => { const strength = passwordStrength(value); return `${strength.label} · offline ${strength.crackTimes.offline}`; };
function formatSpan(seconds: number): string {
  const abs = Math.abs(Math.round(seconds));
  if (abs < 60) return `${abs}s`;
  if (abs < 3600) return `${Math.floor(abs / 60)}m ${abs % 60}s`;
  if (abs < 86_400) return `${Math.floor(abs / 3600)}h ${Math.floor((abs % 3600) / 60)}m`;
  return `${Math.floor(abs / 86_400)}d ${Math.floor((abs % 86_400) / 3600)}h`;
}
function encodeBase64(text: string, urlSafe: boolean): string {
  const bytes = new TextEncoder().encode(text);
  const standard = toBase64Url(bytes).replace(/-/g, '+').replace(/_/g, '/');
  return urlSafe ? toBase64Url(bytes) : standard + '='.repeat((4 - (standard.length % 4)) % 4);
}
function encodeSecret(value: string, format: SecretFormat): string {
  if (format === 'raw') return value;
  const bytes = new TextEncoder().encode(value);
  if (format === 'hex') return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  const standard = toBase64Url(bytes).replace(/-/g, '+').replace(/_/g, '/');
  return format === 'urlsafe' ? toBase64Url(bytes) : standard + '='.repeat((4 - (standard.length % 4)) % 4);
}
function passwordAlphabetSize(options: PasswordOptions): number {
  const pool = [
    options.lowercase ? 'abcdefghijklmnopqrstuvwxyz' : '', options.uppercase ? 'ABCDEFGHIJKLMNOPQRSTUVWXYZ' : '',
    options.numbers ? '0123456789' : '', options.symbols ? SYMBOLS : '',
  ].join('');
  return options.excludeAmbiguous ? [...pool].filter((char) => !AMBIGUOUS.has(char)).length : pool.length;
}
function makeRandom(mode: RandomMode, length: number, byteCount: number, alphabet: RandomAlphabet, count: number): string[] {
  if (mode === 'uuid') return Array.from({ length: count }, () => uuidV4());
  if (mode === 'nanoid') return Array.from({ length: count }, () => nanoid(length));
  return Array.from({ length: count }, () => {
    if (mode === 'random-string') return randomString(length, alphabet);
    if (mode === 'random-hex') return randomHex(length);
    return randomBase64(byteCount);
  });
}
const toBuffer = (bytes: Uint8Array): ArrayBuffer => { const copy = new Uint8Array(bytes.byteLength); copy.set(bytes); return copy.buffer; };
async function ecPublicJwk(pem: string, curve: EcCurve): Promise<JsonWebKey> {
  const key = await crypto.subtle.importKey('spki', toBuffer(pemToBytes(pem)), { name: 'ECDSA', namedCurve: curve }, true, ['verify']);
  return crypto.subtle.exportKey('jwk', key);
}
const EC_SSH_NAME: Record<EcCurve, string> = { 'P-256': 'nistp256', 'P-384': 'nistp384', 'P-521': 'nistp521' };
const EC_COORD_BYTES: Record<EcCurve, number> = { 'P-256': 32, 'P-384': 48, 'P-521': 66 };
function sshField(bytes: Uint8Array): Uint8Array {
  const out = new Uint8Array(4 + bytes.length);
  new DataView(out.buffer).setUint32(0, bytes.length, false);
  out.set(bytes, 4);
  return out;
}
function sshBlob(parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let offset = 0;
  for (const part of parts) { out.set(part, offset); offset += part.length; }
  return out;
}
/** The engine's `rsaPublicKeyToSsh` parses RSA only, so EC keys are encoded here in the same RFC 4253 wire format. */
function ecSshLine(jwk: JsonWebKey, curve: EcCurve, comment: string): string {
  const size = EC_COORD_BYTES[curve];
  const name = EC_SSH_NAME[curve];
  const point = new Uint8Array(1 + size * 2);
  point[0] = 0x04;
  point.set(fromBase64Url(jwk.x ?? ''), 1);
  point.set(fromBase64Url(jwk.y ?? ''), 1 + size);
  const encoder = new TextEncoder();
  const blob = sshBlob([sshField(encoder.encode(`ecdsa-sha2-${name}`)), sshField(encoder.encode(name)), sshField(point)]);
  let binary = '';
  for (const byte of blob) binary += String.fromCharCode(byte);
  return `ecdsa-sha2-${name} ${btoa(binary)}${comment.trim() === '' ? '' : ` ${comment.trim()}`}`;
}
/* ------------------------------ UI atoms ------------------------------- */
const ActionButton: React.FC<{ onClick: () => void; disabled?: boolean; children: React.ReactNode }> = ({ onClick, disabled, children }) => (
  <button type="button" onClick={onClick} disabled={disabled} className={ACTION_BTN}>{children}</button>
);
const SecretField: React.FC<{ label: string; value: string; onChange: (value: string) => void; placeholder?: string; hint?: string }> = ({ label, value, onChange, placeholder, hint }) => {
  const [visible, setVisible] = useState(false);
  return (
    <Field label={label} hint={hint}>
      <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 focus-within:border-[var(--accent)]">
        <input type={visible ? 'text' : 'password'} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={label} autoComplete="off" spellCheck={false} className="w-full bg-transparent font-mono text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none" />
        <button type="button" onClick={() => setVisible((next) => !next)} aria-label={visible ? 'Hide value' : 'Show value'} className="lk-interactive shrink-0 rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]">
          {visible ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
        </button>
      </div>
    </Field>
  );
};
const StrengthMeter: React.FC<{ value: string; warnWeak?: boolean; crackTimes?: boolean }> = ({ value, warnWeak = false, crackTimes = false }) => {
  const strength = useMemo(() => passwordStrength(value), [value]);
  if (value === '') return null;
  return (
    <div className="space-y-1.5">
      <div className="flex items-baseline justify-between gap-2 text-[11px]">
        <span className="font-medium text-[var(--text-secondary)]">Strength</span>
        <span className={`font-medium ${STRENGTH_TEXT[strength.score]}`}>{strength.label} · ≈{Math.round(strength.guessesLog10 * Math.log2(10))} bits of guessing</span>
      </div>
      <div className="flex gap-1" role="img" aria-label={`Strength: ${strength.label}`}>
        {[0, 1, 2, 3, 4].map((index) => <span key={index} className={`h-1.5 flex-1 rounded-full ${index <= strength.score ? STRENGTH_BG[strength.score] : 'bg-[var(--bg-muted)]'}`} />)}
      </div>
      {crackTimes
        ? <div className="grid gap-0.5 text-[11px] text-[var(--text-muted)] sm:grid-cols-3"><span>Online 10/s: {strength.crackTimes.online}</span><span>GPU 10¹⁰/s: {strength.crackTimes.fastHash}</span><span>Slow KDF 10⁴/s: {strength.crackTimes.offline}</span></div>
        : <p className={MUTED}>Offline at 10⁴ guesses/s: {strength.crackTimes.offline}. An estimate against the alphabet it sees, not a proof.</p>}
      {warnWeak && strength.score <= 1 && (
        <Callout tone="warn">Weak passphrase. PBKDF2 makes each guess slower, but a dictionary word or a short pattern still falls fast. Six random words or a generated password is the honest floor for anything you would mind losing.</Callout>
      )}
    </div>
  );
};
const CryptoErrorNotice: React.FC<{ message: string }> = ({ message }) => {
  if (message === '') return null;
  const secureContextIssue = !window.isSecureContext || /web crypto/i.test(message);
  return (
    <div className="space-y-2">
      <ErrorCallout message={message} />
      {secureContextIssue && (
        <Callout tone="warn">Web Crypto only exists in a secure context. Open this page over <code>https://</code> or <code>localhost</code> — on plain <code>http://</code> every hash, cipher, key and TOTP call fails.</Callout>
      )}
    </div>
  );
};
const HashRowList: React.FC<{ rows: HashRow[] }> = ({ rows }) => (
  <div className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
    {rows.map((row) => (
      <div key={row.label} className="px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[var(--text-secondary)]">{row.label} <span className="font-mono text-[var(--text-muted)]">· {row.bits} bits</span></span>
          <CopyButton text={row.value} />
        </div>
        <code className="mt-1 block break-all font-mono text-[11px] leading-relaxed text-[var(--text-primary)]">{row.value}</code>
        {row.note && <p className="mt-1 text-[10px] leading-snug text-[var(--text-muted)]">{row.note}</p>}
      </div>
    ))}
  </div>
);
const hashLines = (rows: HashRow[]): string => rows.map((row) => `${row.label} (${row.bits} bits): ${row.value}`).join('\n');
const GeneratedOutput: React.FC<{
  values: string[]; emptyHint: string; downloadName: string; stats?: StatItem[];
  strength?: boolean; note?: string; copyLabel?: string;
}> = ({ values, emptyHint, downloadName, stats, strength = false, note, copyLabel }) => {
  const joined = values.join('\n');
  return (
    <Panel
      title="Generated"
      description={note}
      actions={values.length === 0 ? undefined : (
        <div className="flex items-center gap-1.5"><CopyButton text={joined} label={copyLabel ?? `Copy all (${values.length})`} /><ActionButton onClick={() => saveText(downloadName, joined)}><Download className="h-3 w-3" />.txt</ActionButton></div>
      )}
    >
      {values.length === 0 ? <p className={MUTED}>{emptyHint}</p> : (
        <ul className="divide-y divide-[var(--border-subtle)] overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
          {values.map((value, index) => (
            <li key={`${index}-${value}`} className="flex items-center justify-between gap-2 px-2.5 py-1.5">
              <code className="min-w-0 flex-1 break-all font-mono text-xs text-[var(--text-primary)]">{value}</code>
              {strength && <span className="hidden shrink-0 text-[10px] text-[var(--text-muted)] sm:inline">{strengthText(value)}</span>}
              <CopyButton text={value} />
            </li>
          ))}
        </ul>
      )}
      {stats !== undefined && stats.length > 0 && <div className="mt-3"><StatGrid columns={3} items={stats} /></div>}
    </Panel>
  );
};
const GeneratorShell: React.FC<{
  settings: React.ReactNode; description?: string; onGenerate: () => void; generateLabel: string;
  values: string[]; downloadName: string; emptyHint: string; stats?: StatItem[]; note?: string;
  strength?: boolean; copyLabel?: string; error: string; below?: React.ReactNode;
}> = ({ settings, description, onGenerate, generateLabel, values, downloadName, emptyHint, stats, note, strength, copyLabel, error, below }) => (
  <div className="space-y-4">
    <Panel title="Settings" description={description}>
      {settings}
      <div className="mt-4"><PrimaryButton onClick={onGenerate} icon={<RefreshCw className="h-3.5 w-3.5" />}>{generateLabel}</PrimaryButton></div>
    </Panel>
    <CryptoErrorNotice message={error} />
    <GeneratedOutput values={values} emptyHint={emptyHint} downloadName={downloadName} stats={stats} note={note} strength={strength} copyLabel={copyLabel} />
    {below}
  </div>
);
const ClaimTable: React.FC<{ title: string; claims: Record<string, unknown> }> = ({ title, claims }) => (
  <Panel title={title}>
    {Object.keys(claims).length === 0 ? <p className={MUTED}>No claims.</p> : (
      <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)]">
        <table className="w-full text-left text-[11px]">
          <thead className="bg-[var(--bg-muted)] text-[var(--text-muted)]"><tr><th className="px-2 py-1 font-medium">Claim</th><th className="px-2 py-1 font-medium">Value</th><th className="px-2 py-1 text-right font-medium">Copy</th></tr></thead>
          <tbody className="divide-y divide-[var(--border-subtle)]">
            {Object.entries(claims).map(([claim, value]) => {
              const text = claimText(value);
              return <tr key={claim}><td className="px-2 py-1 font-mono text-[var(--text-secondary)]">{claim}</td><td className="break-all px-2 py-1 font-mono text-[var(--text-primary)]">{text}</td><td className="px-2 py-1 text-right"><CopyButton text={text} /></td></tr>;
            })}
          </tbody>
        </table>
      </div>
    )}
  </Panel>
);
/* --------------------------- Text encryption --------------------------- */
const EncryptTool: React.FC = () => {
  const [passphrase, setPassphrase] = useState(''), [plaintext, setPlaintext] = useState('');
  const [envelope, setEnvelope] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setError('');
    try { setEnvelope(await encryptText(plaintext, passphrase)); } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <Grid2>
        <Panel title="Passphrase" description="PBKDF2-SHA256 at 210,000 iterations derives the AES-256-GCM key.">
          <div className="space-y-3">
            <SecretField label="Passphrase" value={passphrase} onChange={(next) => { setPassphrase(next); setEnvelope(''); }} placeholder="Something long and random" hint="Kept in this tab only — never stored, sent, or written to disk by LocalKit." />
            <StrengthMeter value={passphrase} warnWeak />
          </div>
        </Panel>
        <Panel title="Plaintext" description="UTF-8 text, encrypted exactly as typed. Nothing is uploaded.">
          <textarea value={plaintext} onChange={(e) => { setPlaintext(e.target.value); setEnvelope(''); }} rows={8} spellCheck={false} placeholder="Type or paste the text to encrypt…" aria-label="Plaintext" className={`${INPUT_CLASS} resize-y`} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className={MUTED}>{formatBytes(new TextEncoder().encode(plaintext).length)} · UTF-8</span>
            <PrimaryButton onClick={run} busy={busy} disabled={plaintext === '' || passphrase === ''} busyLabel="Encrypting…" icon={<KeyRound className="h-3.5 w-3.5" />}>Encrypt</PrimaryButton>
          </div>
        </Panel>
      </Grid2>
      <CryptoErrorNotice message={error} />
      {envelope !== '' && (
        <Panel title="LK1 envelope" description="LK1.<salt>.<iv>.<ciphertext+tag>, every field base64. The PBKDF2 cost is fixed at 210,000 and is not stored in the envelope." actions={<ActionButton onClick={() => saveText('localkit-encrypted.lkenc.txt', envelope)}><Download className="h-3 w-3" />.lkenc.txt</ActionButton>}>
          <CodeBlock code={envelope} label="LK1 envelope" language="text" maxHeight={140} />
          <div className="mt-3"><Callout tone="warn">Store the passphrase somewhere safe before closing this tab. LocalKit never keeps a copy, and an LK1 payload cannot be decrypted without it: a lost passphrase means the ciphertext is unrecoverable, with no reset and no recovery key.</Callout></div>
        </Panel>
      )}
    </div>
  );
};
const DecryptTool: React.FC = () => {
  const [envelope, setEnvelope] = useState(''), [passphrase, setPassphrase] = useState('');
  const [plaintext, setPlaintext] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const run = async () => {
    setBusy(true); setError(''); setPlaintext('');
    try { setPlaintext(await decryptText(envelope, passphrase)); } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <Panel title="LK1 envelope" description="Paste the whole LK1.… string, including all four dot-separated parts.">
        <textarea value={envelope} onChange={(e) => setEnvelope(e.target.value)} rows={5} spellCheck={false} placeholder="LK1.…" aria-label="LK1 envelope" className={INPUT_CLASS} />
        <div className="mt-2"><PrimaryButton onClick={run} busy={busy} disabled={envelope.trim() === '' || passphrase === ''} busyLabel="Decrypting…" icon={<KeyRound className="h-3.5 w-3.5" />}>Decrypt</PrimaryButton></div>
      </Panel>
      <Grid2>
        <Panel title="Passphrase"><SecretField label="Passphrase" value={passphrase} onChange={setPassphrase} hint="The exact passphrase used to encrypt — case and spacing matter." /></Panel>
        <Panel title="How failure looks"><p className="text-xs leading-relaxed text-[var(--text-secondary)]">A wrong passphrase, a corrupted payload and a tampered ciphertext all fail the same GCM authentication check. The error cannot tell them apart, so it never leaks whether a guess was close.</p></Panel>
      </Grid2>
      <CryptoErrorNotice message={error} />
      {plaintext !== '' && (
        <Panel title="Recovered plaintext" actions={<div className="flex items-center gap-1.5"><CopyButton text={plaintext} /><ActionButton onClick={() => saveText('localkit-decrypted.txt', plaintext)}><Download className="h-3 w-3" />.txt</ActionButton></div>}>
          <CodeBlock code={plaintext} label="Plaintext (UTF-8)" language="text" maxHeight={320} />
        </Panel>
      )}
    </div>
  );
};
/* ------------------------------- Hashing ------------------------------- */
const HashTool: React.FC = () => {
  const [text, setText] = useState(''), [key, setKey] = useState('');
  const [textHashes, setTextHashes] = useState<HashSet | null>(null), [hmacValue, setHmacValue] = useState('');
  const [textBusy, setTextBusy] = useState(false), [error, setError] = useState('');
  const [files, setFiles] = useState<File[]>([]), [fileHashes, setFileHashes] = useState<FileHashes | null>(null), [fileBusy, setFileBusy] = useState(false);
  const runText = async () => {
    setTextBusy(true); setError('');
    try {
      const next = await hashTextAll(text);
      setTextHashes(next);
      setHmacValue(key === '' ? '' : await hmac('SHA-256', key, text));
    } catch (e) { setError(msg(e)); } finally { setTextBusy(false); }
  };
  const handleFiles = async (next: File[]) => {
    setFiles(next); setFileHashes(null); setError('');
    if (next.length === 0) return;
    setFileBusy(true);
    try {
      const bytes = new Uint8Array(await next[0].arrayBuffer());
      setFileHashes(await computeAllHashes(bytes));
    } catch (e) { setError(msg(e)); } finally { setFileBusy(false); }
  };
  const textRows: HashRow[] = textHashes ? [
    { label: 'MD5', bits: 128, value: textHashes.md5, note: 'Broken for security: practical collisions.' },
    { label: 'SHA-1', bits: 160, value: textHashes.sha1, note: 'Broken: chosen-prefix collisions are practical.' },
    { label: 'SHA-256', bits: 256, value: textHashes.sha256 },
    { label: 'SHA-512', bits: 512, value: textHashes.sha512 },
  ] : [];
  if (hmacValue !== '') textRows.push({ label: 'HMAC-SHA256', bits: 256, value: hmacValue, note: 'Keyed digest: reproducing it needs the exact key that was used.' });
  const fileRows: HashRow[] = fileHashes ? [
    { label: 'MD5', bits: 128, value: fileHashes.md5, note: 'Checksum compatibility only.' },
    { label: 'SHA-1', bits: 160, value: fileHashes.sha1, note: 'Deprecated for security use.' },
    { label: 'SHA-256', bits: 256, value: fileHashes.sha256 },
    { label: 'SHA-384', bits: 384, value: fileHashes.sha384 },
    { label: 'SHA-512', bits: 512, value: fileHashes.sha512 },
    { label: 'CRC32', bits: 32, value: fileHashes.crc32, note: 'Error-detection checksum, not a cryptographic hash.' },
  ] : [];
  return (
    <div className="space-y-4">
      <Grid2>
        <Panel title="Text to hash" description="UTF-8 bytes, exactly as typed.">
          <textarea value={text} onChange={(e) => { setText(e.target.value); setTextHashes(null); setHmacValue(''); }} rows={7} spellCheck={false} placeholder="Type or paste text…" aria-label="Text to hash" className={`${INPUT_CLASS} resize-y`} />
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <span className={MUTED}>{formatBytes(new TextEncoder().encode(text).length)}</span>
            <PrimaryButton onClick={runText} busy={textBusy} disabled={text === ''} busyLabel="Hashing…" icon={<Play className="h-3.5 w-3.5" />}>Hash text</PrimaryButton>
          </div>
        </Panel>
        <Panel title="HMAC key (optional)" description="A keyed digest authenticates as well as hashes, because the key is mixed into every block.">
          <SecretField label="Key" value={key} onChange={(next) => { setKey(next); setHmacValue(''); }} placeholder="Leave empty to skip HMAC" hint="HMAC-SHA256 over the same text. Short keys weaken the tag; press Hash text after editing." />
          <p className={MUTED}>A digest alone proves nothing about who made a message. Only HMAC (or a signature) ties the text to a secret the receiver also holds.</p>
        </Panel>
      </Grid2>
      <CryptoErrorNotice message={error} />
      <Panel title="Hash a file" description="Reads the raw bytes — the file never leaves this tab.">
        <FileDropzone files={files} onFilesChange={handleFiles} label="Drop a file to hash" hint="Any file type. The whole file is read into memory, so very large files need the RAM to match." />
        {fileBusy && <p className={`mt-2 ${MUTED}`}>Hashing {files[0]?.name ?? 'file'}…</p>}
      </Panel>
      {textRows.length > 0 && (
        <Panel title="Text digests" actions={<div className="flex items-center gap-1.5"><CopyButton text={hashLines(textRows)} label="Copy all" /><ActionButton onClick={() => saveText('localkit-text-hashes.txt', hashLines(textRows))}><Download className="h-3 w-3" />.txt</ActionButton></div>}>
          <HashRowList rows={textRows} />
        </Panel>
      )}
      {fileRows.length > 0 && (
        <Panel title={`File digests — ${files[0]?.name ?? 'file'}`} description={files[0] ? `${formatBytes(files[0].size)} read as raw bytes.` : undefined} actions={<div className="flex items-center gap-1.5"><CopyButton text={hashLines(fileRows)} label="Copy all" /><ActionButton onClick={() => saveText('localkit-file-hashes.txt', hashLines(fileRows))}><Download className="h-3 w-3" />.txt</ActionButton></div>}>
          <HashRowList rows={fileRows} />
        </Panel>
      )}
      <Callout tone="warn">MD5 and SHA-1 are broken for collision resistance; do not sign or authenticate anything an attacker can influence with them. Neither is a password hash: a fast digest lets a GPU try 10¹⁰ guesses per second, so use Argon2, scrypt or PBKDF2 for passwords.</Callout>
    </div>
  );
};
/* --------------------------------- JWT --------------------------------- */
const SAMPLE_JWT =
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkFkYSBMb3ZlbGFjZSIsImlhdCI6MTcwMDAwMDAwMCwiZXhwIjoyMDAwMDAwMDAwLCJzY29wZSI6InJlYWQ6dG9vbHMgd3JpdGU6bm90ZXMifQ.NsLHxz5HOmSwV2ZXE-UKbeZIgvT0h5No4ArCauK1iGg';
const JWT_PAYLOAD_SAMPLE = `{\n  "sub": "1234567890",\n  "name": "Ada Lovelace",\n  "iat": 1700000000,\n  "exp": 2000000000\n}`;
const JwtDecodeTool: React.FC<{ inspect: boolean }> = ({ inspect }) => {
  const [token, setToken] = useState('');
  const decoded = useMemo(() => (token.trim() === '' ? null : decodeJwt(token)), [token]);
  const timing = useMemo(() => (decoded === null ? null : jwtTiming(decoded.payload)), [decoded]);
  const parsed = decoded !== null && Object.keys(decoded.header).length > 0 && (Object.keys(decoded.payload).length > 0 || decoded.error === undefined);
  const secondsLeft = timing?.secondsLeft;
  let status: { text: string; tone: JwtTone } | null = null;
  if (timing !== null) {
    if (timing.expired) status = { text: `Expired ${formatSpan(Math.abs(secondsLeft ?? 0))} ago`, tone: 'danger' };
    else if (timing.notBefore !== undefined && timing.notBefore.getTime() > Date.now()) status = { text: `Not valid before ${formatDate(timing.notBefore)}`, tone: 'warn' };
    else if (secondsLeft !== undefined) status = { text: `Valid for ${formatSpan(secondsLeft)}`, tone: 'success' };
    else status = { text: 'No exp claim — it does not expire on its own', tone: 'info' };
  }
  const segments = token.trim().split('.');
  return (
    <div className="space-y-4">
      <Panel title="Token" description="A compact JWT is three base64url segments: header, payload, signature." actions={<div className="flex items-center gap-1.5"><ActionButton onClick={() => setToken(SAMPLE_JWT)}>Sample</ActionButton><ActionButton onClick={() => setToken('')}>Clear</ActionButton></div>}>
        <textarea value={token} onChange={(e) => setToken(e.target.value)} rows={4} spellCheck={false} placeholder="eyJhbGciOiJIUzI1NiIs…" aria-label="JWT" className={INPUT_CLASS} />
      </Panel>
      {decoded !== null && <ErrorCallout message={decoded.error ?? ''} />}
      {decoded !== null && parsed && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {status !== null && <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${PILL[status.tone]}`}>{status.text}</span>}
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">alg {String(decoded.header.alg ?? '—')}</span>
            <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-0.5 font-mono text-[11px] text-[var(--text-secondary)]">{decoded.signature === '' ? 'no signature' : `${decoded.signature.length} sig chars`}</span>
          </div>
          <Callout tone="warn">Decoding is not verification. Nothing on this page checks the signature, so a token can decode cleanly and still be forged, re-signed with another key, or edited in transit. Verify with the issuer's public key before you trust a single claim.</Callout>
          <Grid2>
            <Panel title="Header"><CodeBlock code={JSON.stringify(decoded.header, null, 2)} label="header" language="json" maxHeight={180} /></Panel>
            <Panel title="Payload"><CodeBlock code={JSON.stringify(decoded.payload, null, 2)} label="payload" language="json" maxHeight={260} /></Panel>
          </Grid2>
          <Panel title="Timing claims" description="Checked against this device's clock, which may itself be wrong.">
            <StatGrid columns={4} items={[
              { label: 'Issued at (iat)', value: formatDate(timing?.issuedAt) }, { label: 'Expires (exp)', value: formatDate(timing?.expiry) }, { label: 'Not before (nbf)', value: formatDate(timing?.notBefore) },
              { label: 'Seconds left', value: secondsLeft === undefined ? '—' : String(secondsLeft), hint: secondsLeft !== undefined && secondsLeft < 0 ? 'negative: already expired' : undefined },
            ]} />
          </Panel>
          <Panel title="Signature segment" description="Base64url bytes exactly as they appear in the token. Their meaning depends on the algorithm and key.">
            <CodeBlock code={decoded.signature === '' ? '(empty)' : decoded.signature} label="signature" language="text" maxHeight={90} />
          </Panel>
          {inspect && (
            <>
              <Grid2><ClaimTable title="Header claims" claims={decoded.header} /><ClaimTable title="Payload claims" claims={decoded.payload} /></Grid2>
              <Panel title="Raw segments" description="Copy a segment on its own, or the whole token above.">
                <div className="space-y-2">
                  <CodeBlock code={segments[0] ?? ''} label="header segment" language="text" maxHeight={70} />
                  <CodeBlock code={segments[1] ?? ''} label="payload segment" language="text" maxHeight={120} />
                  <CodeBlock code={segments[2] ?? ''} label="signature segment" language="text" maxHeight={70} />
                </div>
              </Panel>
            </>
          )}
        </>
      )}
    </div>
  );
};
const JwtGenerateTool: React.FC = () => {
  const [payloadText, setPayloadText] = useState(JWT_PAYLOAD_SAMPLE), [secret, setSecret] = useState('');
  const [token, setToken] = useState(''), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const parsed = useMemo(() => {
    try {
      const value: unknown = JSON.parse(payloadText);
      if (typeof value !== 'object' || value === null || Array.isArray(value)) return { payload: null, error: 'The payload must be one JSON object, not an array or a scalar.' };
      return { payload: value as Record<string, unknown>, error: '' };
    } catch (e) { return { payload: null, error: msg(e) }; }
  }, [payloadText]);
  const addTimeClaim = (claim: 'iat' | 'exp', offset: number) => {
    if (parsed.payload === null) return;
    setPayloadText(JSON.stringify({ ...parsed.payload, [claim]: Math.floor(Date.now() / 1000) + offset }, null, 2));
    setToken('');
  };
  const sign = async () => {
    if (parsed.payload === null) return;
    setBusy(true); setError(''); setToken('');
    try { setToken(await signJwtHs256(parsed.payload, secret)); } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Panel title="Payload (JSON)" description="Signed verbatim, so the JSON has to be valid.">
          <textarea value={payloadText} onChange={(e) => { setPayloadText(e.target.value); setToken(''); }} rows={14} spellCheck={false} aria-label="JWT payload JSON" className={`${INPUT_CLASS} resize-y`} />
          <div className="mt-2"><ErrorCallout message={parsed.error} /></div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            <ActionButton onClick={() => addTimeClaim('iat', 0)} disabled={parsed.payload === null}>iat = now</ActionButton>
            <ActionButton onClick={() => addTimeClaim('exp', 3600)} disabled={parsed.payload === null}>exp = now + 1 h</ActionButton>
            <ActionButton onClick={() => addTimeClaim('exp', 86_400)} disabled={parsed.payload === null}>exp = now + 24 h</ActionButton>
            <ActionButton onClick={() => addTimeClaim('exp', 604_800)} disabled={parsed.payload === null}>exp = now + 7 d</ActionButton>
          </div>
        </Panel>
        <Panel title="Signing">
          <div className="space-y-3">
            <SecretField label="HS256 secret" value={secret} onChange={(next) => { setSecret(next); setToken(''); }} hint="Symmetric: every verifier also holds the power to mint tokens." />
            <p className={MUTED}>Header is fixed to <code>{'{"alg":"HS256","typ":"JWT"}'}</code>. Times are Unix seconds, and a token without <code>exp</code> never expires on its own.</p>
            <PrimaryButton onClick={sign} busy={busy} disabled={parsed.payload === null || secret === ''} busyLabel="Signing…" icon={<KeyRound className="h-3.5 w-3.5" />}>Sign token</PrimaryButton>
          </div>
        </Panel>
      </div>
      <CryptoErrorNotice message={error} />
      {token !== '' && (
        <Panel title="Signed token" description="Copy it as-is; changing one character breaks the signature." actions={<ActionButton onClick={() => saveText('localkit-token.jwt.txt', token)}><Download className="h-3 w-3" />.jwt.txt</ActionButton>}>
          <CodeBlock code={token} label="HS256 JWT" language="text" maxHeight={140} />
        </Panel>
      )}
    </div>
  );
};
/* ----------------------------- Key pairs ------------------------------ */
type KeyResult = { publicPem: string; privatePem: string; fingerprint: string; jwk: JsonWebKey | null; sshLine: string };
const KeyTool: React.FC<{ variant: 'pair' | 'ssh'; allowEc: boolean }> = ({ variant, allowEc }) => {
  const [kind, setKind] = useState<'rsa' | 'ec'>('rsa'), [bits, setBits] = useState<RsaBits>(variant === 'ssh' ? '3072' : '2048'), [curve, setCurve] = useState<EcCurve>('P-256');
  const [comment, setComment] = useState('localkit@localhost');
  const [result, setResult] = useState<KeyResult | null>(null), [busy, setBusy] = useState(false), [error, setError] = useState('');
  const isSsh = variant === 'ssh';
  const run = async () => {
    setBusy(true); setError(''); setResult(null);
    try {
      if (kind === 'rsa') {
        const pair = await generateRsaKeyPair(Number(bits) as 2048 | 3072 | 4096);
        setResult({
          publicPem: pair.publicKeyPem, privatePem: pair.privateKeyPem, fingerprint: await fingerprintSha256(pair.publicKeyPem),
          jwk: isSsh ? null : pair.jwk, sshLine: isSsh ? await rsaPublicKeyToSsh(pair.publicKeyPem, comment) : '',
        });
      } else {
        const pair = await generateEcKeyPair(curve);
        const jwk = await ecPublicJwk(pair.publicKeyPem, curve);
        setResult({
          publicPem: pair.publicKeyPem, privatePem: pair.privateKeyPem, fingerprint: await fingerprintSha256(pair.publicKeyPem),
          jwk: isSsh ? null : jwk, sshLine: isSsh ? ecSshLine(jwk, curve, comment) : '',
        });
      }
    } catch (e) { setError(msg(e)); } finally { setBusy(false); }
  };
  return (
    <div className="space-y-4">
      <Panel title={isSsh ? 'SSH key' : 'Key type and size'} description={isSsh ? 'Creates a key pair and formats the public half as an OpenSSH authorized_keys line.' : 'Generated in this tab as an RSASSA-PKCS1-v1_5/SHA-256 signing key, never transmitted.'}>
        <div className="space-y-3">
          {(isSsh || allowEc) && <Segmented value={kind} onChange={setKind} ariaLabel="Key type" options={[{ id: 'rsa', label: isSsh ? 'RSA (ssh-rsa)' : 'RSA' }, { id: 'ec', label: isSsh ? 'ECDSA (ecdsa-sha2-nistp*)' : 'ECDSA' }]} />}
          {kind === 'rsa'
            ? <Segmented value={bits} onChange={setBits} ariaLabel="RSA key size" options={RSA_BITS} />
            : <Segmented value={curve} onChange={setCurve} ariaLabel="EC curve" options={EC_CURVES} />}
          {isSsh && <TextField label="Comment" value={comment} onChange={setComment} placeholder="user@host" hint="Appended after the key blob. It labels the key for you; it is not part of the key material." />}
          <PrimaryButton onClick={run} busy={busy} icon={<KeyRound className="h-3.5 w-3.5" />} busyLabel="Generating…">{isSsh ? 'Generate SSH key' : `Generate ${kind === 'rsa' ? `${bits}-bit RSA` : `${curve} ECDSA`} key pair`}</PrimaryButton>
          <p className={MUTED}>
            {isSsh ? 'The private key is shown once below so you can actually use the key; copy it before leaving the page.'
              : kind === 'rsa' ? 'RSA generation is CPU-heavy. 4096-bit can take a second or two and keeps this tab busy while it runs.'
                : 'EC generation is fast. P-256 is the common choice; P-521 is slower and rarely needed.'}
          </p>
        </div>
      </Panel>
      <CryptoErrorNotice message={error} />
      {result !== null && isSsh && (
        <div className="space-y-4">
          <Panel title="Public key line" description="One line. Append it to ~/.ssh/authorized_keys on the server you want to log into." actions={<ActionButton onClick={() => saveText('localkit_ssh.pub', result.sshLine)}><Download className="h-3 w-3" />.pub</ActionButton>}>
            <div className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5"><code className="min-w-0 flex-1 break-all font-mono text-[11px] leading-relaxed text-[var(--text-primary)]">{result.sshLine}</code><CopyButton text={result.sshLine} /></div>
          </Panel>
          <Panel title="SHA-256 fingerprint" description="Compare it with ssh-keygen -lf ~/.ssh/id_rsa.pub before trusting a copy."><div className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5"><code className="min-w-0 flex-1 break-all font-mono text-[11px] leading-relaxed text-[var(--text-primary)]">{result.fingerprint}</code><CopyButton text={result.fingerprint} /></div></Panel>
          <Panel title="Private key (PKCS#8 PEM)" description="Save it as ~/.ssh/id_rsa or ~/.ssh/id_ecdsa. This tool does not keep it after you close the tab." actions={<ActionButton onClick={() => saveText('localkit_ssh_private.pem', result.privatePem, 'application/x-pem-file')}><Download className="h-3 w-3" />.pem</ActionButton>}>
            <CodeBlock code={result.privatePem} label="private key" language="text" maxHeight={160} />
          </Panel>
          <Callout tone="warn">Set <code>chmod 600</code> on the private key; OpenSSH refuses keys other users can read. The public line can be shared freely. The private key cannot, and a leaked one lets anyone log in as you until you remove its line from <code>authorized_keys</code>.</Callout>
        </div>
      )}
      {result !== null && !isSsh && (
        <div className="space-y-4">
          <Grid2>
            <Panel title="Public key (SPKI PEM)" actions={<ActionButton onClick={() => saveText('localkit-public.pem', result.publicPem, 'application/x-pem-file')}><Download className="h-3 w-3" />.pem</ActionButton>}>
              <CodeBlock code={result.publicPem} label="public.pem" language="text" maxHeight={220} />
            </Panel>
            <Panel title="Private key (PKCS#8 PEM)" actions={<ActionButton onClick={() => saveText('localkit-private.pem', result.privatePem, 'application/x-pem-file')}><Download className="h-3 w-3" />.pem</ActionButton>}>
              <CodeBlock code={result.privatePem} label="private.pem" language="text" maxHeight={220} />
            </Panel>
          </Grid2>
          <Panel title="Public key JWK" description="The private JWK is deliberately not exported — the public half is all a verifier needs.">
            <CodeBlock code={JSON.stringify(result.jwk, null, 2)} label="jwk" language="json" maxHeight={220} />
          </Panel>
          <Panel title="SHA-256 fingerprint" description="OpenSSH-style fingerprint over the SSH wire blob, so it matches ssh-keygen -lf."><div className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5"><code className="min-w-0 flex-1 break-all font-mono text-[11px] leading-relaxed text-[var(--text-primary)]">{result.fingerprint}</code><CopyButton text={result.fingerprint} /></div></Panel>
          <Callout tone="warn">The private key now exists in this tab as plain text and is extractable by design. Generate production keys on a machine you control, never paste a real private key into a shared browser profile, and move the file into encrypted storage.</Callout>
        </div>
      )}
    </div>
  );
};
/* ---------------------------- Passwords ------------------------------- */
const DEFAULT_PASSWORD_OPTIONS: PasswordOptions = { length: 20, count: 5, lowercase: true, uppercase: true, numbers: true, symbols: true, excludeAmbiguous: false };
const PasswordTool: React.FC = () => {
  const [options, setOptions] = useState<PasswordOptions>(DEFAULT_PASSWORD_OPTIONS);
  const [values, setValues] = useState<string[]>(() => tryMake(() => generatePasswords(DEFAULT_PASSWORD_OPTIONS)));
  const [error, setError] = useState('');
  const update = (patch: Partial<PasswordOptions>) => setOptions((prev) => ({ ...prev, ...patch }));
  const generate = () => {
    try { setValues(generatePasswords(options)); setError(''); } catch (e) { setError(msg(e)); setValues([]); }
  };
  const size = passwordAlphabetSize(options);
  return (
    <GeneratorShell
      description="Changing a setting does not rewrite values already on screen — press Generate."
      onGenerate={generate} generateLabel="Generate" error={error} values={values} downloadName="localkit-passwords.txt"
      emptyHint="Select at least one character class, then press Generate." strength
      note="Entropy assumes each character is drawn uniformly; the one-per-class guarantee makes the real space slightly smaller."
      stats={[{ label: 'Values', value: String(values.length) }, { label: 'Alphabet', value: `${size} chars` }, { label: 'Entropy per value', value: `≈ ${entropyLabel(options.length, size)}`, hint: 'Raw length × log₂(alphabet), before any class guarantee.' }]}
      below={values.length === 0 ? undefined : <Panel title="Crack-time estimate for the first value"><StrengthMeter value={values[0]} crackTimes /></Panel>}
      settings={
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-3">
              <Slider label="Length" value={options.length} onChange={(next) => update({ length: next })} min={8} max={64} />
              <Slider label="Count" value={options.count} onChange={(next) => update({ count: next })} min={1} max={20} />
              <Toggle label="Exclude ambiguous characters" checked={options.excludeAmbiguous} onChange={(next) => update({ excludeAmbiguous: next })} hint="Drops I l 1 O 0 o and easy-to-mistype punctuation. A smaller alphabet means slightly less entropy." />
            </div>
            <div className="space-y-2">
              <Toggle label="Lowercase a–z" checked={options.lowercase} onChange={(next) => update({ lowercase: next })} />
              <Toggle label="Uppercase A–Z" checked={options.uppercase} onChange={(next) => update({ uppercase: next })} />
              <Toggle label="Digits 0–9" checked={options.numbers} onChange={(next) => update({ numbers: next })} />
              <Toggle label="Symbols" checked={options.symbols} onChange={(next) => update({ symbols: next })} />
            </div>
          </div>
          <p className={`mt-3 ${MUTED}`}>Alphabet {size} characters · ≈{entropyLabel(options.length, size)} per value</p>
        </>
      }
    />
  );
};
const PassphraseTool: React.FC = () => {
  const [words, setWords] = useState(5), [separator, setSeparator] = useState('-');
  const [capitalise, setCapitalise] = useState(false), [includeNumber, setIncludeNumber] = useState(true);
  const [values, setValues] = useState<string[]>(() => tryMake(() => [generatePassphrase(5, '-', false, true)]));
  const [error, setError] = useState('');
  const generate = () => {
    try { setValues([generatePassphrase(words, separator, capitalise, includeNumber)]); setError(''); } catch (e) { setError(msg(e)); setValues([]); }
  };
  const baseBits = passphraseEntropy(words, PASSPHRASE_WORDS.length);
  const totalBits = Math.round((baseBits + (includeNumber ? Math.log2(10) : 0)) * 10) / 10;
  return (
    <GeneratorShell
      description={`Built-in list: ${PASSPHRASE_WORDS.length} common English words, chosen uniformly.`}
      onGenerate={generate} generateLabel="Generate passphrase" error={error} values={values}
      downloadName="localkit-passphrase.txt" emptyHint="Press Generate passphrase." copyLabel="Copy"
      note="Word choice is uniform, so the entropy is exact for this list — but only if the list is public and the words are independent."
      stats={[{ label: 'Words', value: String(words) }, { label: 'Entropy', value: `≈ ${totalBits} bits` }, { label: 'Search space', value: `2^${Math.round(totalBits)}`, hint: 'An average attacker tries half of it.' }]}
      below={<Callout tone="warn">Bits are not a promise. A five-word phrase is about 50 bits with the digit, which holds up against a throttled login but not against an attacker running 10⁴–10¹² guesses per second on a stolen hash. Use six to eight words for anything valuable, and never reuse the phrase across sites.</Callout>}
      settings={
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3">
            <Slider label="Words" value={words} onChange={setWords} min={3} max={8} />
            <Field label="Separator"><Segmented value={separator} onChange={setSeparator} ariaLabel="Separator" options={[{ id: '-', label: 'hyphen' }, { id: '.', label: 'dot' }, { id: '_', label: 'underscore' }, { id: ' ', label: 'space' }]} /></Field>
          </div>
          <div className="space-y-2">
            <Toggle label="Capitalise each word" checked={capitalise} onChange={setCapitalise} />
            <Toggle label="Append one random digit" checked={includeNumber} onChange={setIncludeNumber} hint="Adds log₂(10) ≈ 3.32 bits." />
            <p className={MUTED}>{words} words × log₂({PASSPHRASE_WORDS.length}) ≈ {baseBits} bits{includeNumber ? ' + 3.32 for the digit' : ''}.</p>
          </div>
        </div>
      }
    />
  );
};
const PinTool: React.FC = () => {
  const [digits, setDigits] = useState(6), [leadingZero, setLeadingZero] = useState(true), [count, setCount] = useState(5);
  const [values, setValues] = useState<string[]>(() => tryMake(() => Array.from({ length: 5 }, () => pinCode(6, true))));
  const [error, setError] = useState('');
  const generate = () => {
    try { setValues(Array.from({ length: count }, () => pinCode(digits, leadingZero))); setError(''); } catch (e) { setError(msg(e)); setValues([]); }
  };
  const bits = leadingZero ? digits * Math.log2(10) : Math.log2(9) + (digits - 1) * Math.log2(10);
  return (
    <GeneratorShell
      onGenerate={generate} generateLabel="Generate PINs" error={error} values={values} downloadName="localkit-pins.txt"
      emptyHint="Press Generate PINs."
      stats={[{ label: 'Values', value: String(values.length) }, { label: 'Digits', value: String(digits) }, { label: 'Entropy per PIN', value: `≈ ${Math.round(bits * 10) / 10} bits` }]}
      note={`${leadingZero ? `10^${digits}` : `9 × 10^${digits - 1}`} combinations. A rate limit makes a ${digits}-digit PIN reasonable; an unthrottled endpoint or a stolen hash does not.`}
      settings={
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3">
            <Slider label="Digits" value={digits} onChange={setDigits} min={3} max={10} />
            <Slider label="Count" value={count} onChange={setCount} min={1} max={20} />
          </div>
          <div className="space-y-3">
            <Toggle label="Allow leading zero" checked={leadingZero} onChange={setLeadingZero} hint="Without it the first digit is 1–9, which removes about 0.15 bits." />
            <p className={MUTED}>Search space ≈ {Math.round(bits * 10) / 10} bits. PINs are low entropy by design — they are only as strong as the rate limit in front of them.</p>
          </div>
        </div>
      }
    />
  );
};
const SecretTool: React.FC = () => {
  const [length, setLength] = useState(32), [alphabet, setAlphabet] = useState<RandomAlphabet>('alnum'), [format, setFormat] = useState<SecretFormat>('raw');
  const [value, setValue] = useState(() => randomString(32, 'alnum'));
  const [error, setError] = useState('');
  useEffect(() => {
    try { setValue(randomString(length, alphabet)); setError(''); } catch (e) { setError(msg(e)); }
  }, [length, alphabet]);
  const regenerate = () => {
    try { setValue(randomString(length, alphabet)); setError(''); } catch (e) { setError(msg(e)); }
  };
  const output = encodeSecret(value, format);
  const size = alphabetSize(alphabet);
  return (
    <GeneratorShell
      description="Generated from the platform CSPRNG, one character at a time, with no modulo bias."
      onGenerate={regenerate} generateLabel="Regenerate" error={error} values={error === '' ? [output] : []}
      downloadName={`localkit-secret-${format}.txt`} emptyHint="Press Regenerate to create a secret." copyLabel="Copy"
      note={`Encoding changes the length, not the entropy: hex doubles it, base64 grows it by a third. All three forms carry the same ≈${entropyLabel(length, size)}. A 32-character alphanumeric secret is about 190 bits — length matters far more than exotic symbols.`}
      stats={[{ label: 'Entropy', value: `≈ ${entropyLabel(length, size)}` }, { label: 'Raw length', value: `${length} chars` }, { label: 'Output length', value: `${output.length} chars` }]}
      settings={
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3">
            <Slider label="Characters" value={length} onChange={setLength} min={16} max={64} />
            <SelectField label="Alphabet" value={alphabet} onChange={setAlphabet} options={ALPHABETS} hint="Entropy is computed from this pool and the length — nothing is inflated." />
          </div>
          <div className="space-y-3">
            <Field label="Output as"><Segmented value={format} onChange={setFormat} ariaLabel="Output format" options={SECRET_FORMATS} /></Field>
            <p className={MUTED}>Changing the length or alphabet regenerates immediately. The raw form is the generated string; hex and base64 encode its UTF-8 bytes.</p>
          </div>
        </div>
      }
    />
  );
};
const RandomTool: React.FC<{ mode: RandomMode }> = ({ mode }) => {
  const isUuid = mode === 'uuid', isNano = mode === 'nanoid', isString = mode === 'random-string';
  const [length, setLength] = useState(isNano ? 21 : isString ? 24 : 32);
  const [byteCount, setByteCount] = useState(24), [count, setCount] = useState(isUuid ? 10 : 5);
  const [alphabet, setAlphabet] = useState<RandomAlphabet>('alnum'), [version, setVersion] = useState<'v4' | 'v7'>('v4'), [uppercase, setUppercase] = useState(false);
  const [error, setError] = useState('');
  const make = (): string[] => {
    if (mode === 'uuid') {
      const next = Array.from({ length: count }, () => (version === 'v4' ? uuidV4() : uuidV7()));
      return uppercase ? next.map((value) => value.toUpperCase()) : next;
    }
    if (mode === 'nanoid') return Array.from({ length: count }, () => nanoid(length));
    return makeRandom(mode, length, byteCount, alphabet, count);
  };
  const [values, setValues] = useState<string[]>(() => tryMake(make));
  const generate = () => {
    try { setValues(make()); setError(''); } catch (e) { setError(msg(e)); setValues([]); }
  };
  const bits = mode === 'uuid' ? (version === 'v4' ? '122 bits' : '74 random bits')
    : mode === 'nanoid' ? entropyLabel(length, 64) : mode === 'random-hex' ? `${length * 4} bits`
      : mode === 'random-base64' ? `${byteCount * 8} bits` : entropyLabel(length, alphabetSize(alphabet));
  const note = mode === 'uuid'
    ? (version === 'v7' ? 'v7 starts with a 48-bit millisecond timestamp, so new IDs sort after old ones — useful for database keys and log ordering. The creation time is readable by anyone holding the ID, and 74 random bits remain.' : 'v4 is 122 random bits with no ordering. Use it when you do not want the creation time embedded.')
    : mode === 'nanoid' ? 'Uses a 64-character URL-safe alphabet, so each character is 6 bits. The 21-character default is about 126 bits; 8 characters is about 48 bits and only fits public identifiers.'
      : mode === 'random-hex' ? 'Hex output uses four bits per character, drawn from random bytes with rejection sampling.'
        : mode === 'random-base64' ? 'Base64 output is the standard padded encoding of random bytes; the byte count, not the encoded length, sets the entropy.'
          : `Each character is drawn independently from the selected alphabet (${alphabetSize(alphabet)} characters), so the entropy is exact: ${entropyLabel(length, alphabetSize(alphabet))}.`;
  return (
    <GeneratorShell
      onGenerate={generate} generateLabel={isUuid ? 'Generate UUIDs' : isNano ? 'Generate NanoIDs' : 'Generate'}
      error={error} values={values} downloadName={`localkit-${mode}.txt`} emptyHint="Press Generate." note={note}
      stats={[{ label: 'Values', value: String(values.length) }, { label: 'Entropy per value', value: `≈ ${bits}` }, { label: 'Source', value: mode === 'uuid' ? (version === 'v4' ? 'RFC 4122 v4' : 'RFC 9562 v7') : 'crypto.getRandomValues' }]}
      settings={
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-3">
            {isUuid && <Segmented value={version} onChange={setVersion} ariaLabel="UUID version" options={[{ id: 'v4', label: 'v4 (random)' }, { id: 'v7', label: 'v7 (time-ordered)' }]} />}
            {mode === 'random-base64'
              ? <Slider label="Bytes" value={byteCount} onChange={setByteCount} min={4} max={64} />
              : <Slider label="Length" value={length} onChange={setLength} min={isNano ? 8 : 4} max={isNano ? 64 : 128} />}
            <Slider label="Count" value={count} onChange={setCount} min={1} max={isUuid ? 50 : 20} />
            {isString && <SelectField label="Alphabet" value={alphabet} onChange={setAlphabet} options={ALPHABETS} hint={`≈ ${entropyLabel(length, alphabetSize(alphabet))} of character entropy.`} />}
          </div>
          <div className="space-y-3">
            {isUuid && <Toggle label="Uppercase output" checked={uppercase} onChange={setUppercase} />}
            <p className={MUTED}>Press Generate to apply a new length, count or alphabet.</p>
          </div>
        </div>
      }
    />
  );
};
/* -------------------------------- TOTP -------------------------------- */
const TOTP_SAMPLE = 'JBSWY3DPEHPK3PXP';
const TotpTool: React.FC = () => {
  const [secret, setSecret] = useState(''), [digits, setDigits] = useState<'6' | '8'>('6'), [period, setPeriod] = useState<'30' | '60'>('30');
  const [result, setResult] = useState<TotpResult | null>(null), [error, setError] = useState('');
  useEffect(() => {
    setResult(null); setError('');
    const trimmed = secret.trim();
    if (trimmed === '') return;
    let cancelled = false;
    let timer = 0;
    const update = async () => {
      try {
        const next = await generateTotp(trimmed, { digits: Number(digits) as 6 | 8, period: Number(period) });
        if (cancelled) return;
        setResult(next); setError('');
      } catch (e) {
        if (cancelled) return;
        setResult(null); setError(msg(e));
        window.clearInterval(timer);
      }
    };
    timer = window.setInterval(() => { void update(); }, 1000); void update();
    return () => { cancelled = true; window.clearInterval(timer); };
  }, [secret, digits, period]);
  const normalized = secret.replace(/[\s-]/g, '').toUpperCase();
  const otpauth = normalized === '' ? '' : `otpauth://totp/LocalKit:account?secret=${normalized}&issuer=LocalKit&algorithm=SHA1&digits=${digits}&period=${period}`;
  return (
    <div className="space-y-4">
      <Panel title="Secret" description="Paste the base32 seed from the authenticator setup. Spaces, dashes and lowercase are accepted.">
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_16rem]">
          <div className="space-y-3">
            <SecretField label="Base32 secret" value={secret} onChange={setSecret} placeholder="JBSWY3DPEHPK3PXP" hint="The seed is the long-term credential: anyone who reads it can mint codes forever." />
            <div className="flex flex-wrap gap-1.5"><ActionButton onClick={() => setSecret(TOTP_SAMPLE)}>Use test secret</ActionButton><ActionButton onClick={() => setSecret('')}>Clear</ActionButton></div>
            <p className={MUTED}>The sample is a public RFC test seed, not a real credential. Never paste a production secret into a browser profile you do not control.</p>
          </div>
          <div className="space-y-3">
            <Field label="Digits"><Segmented value={digits} onChange={setDigits} ariaLabel="TOTP digits" options={[{ id: '6', label: '6' }, { id: '8', label: '8' }]} /></Field>
            <Field label="Period"><Segmented value={period} onChange={setPeriod} ariaLabel="TOTP period" options={[{ id: '30', label: '30 s' }, { id: '60', label: '60 s' }]} /></Field>
          </div>
        </div>
      </Panel>
      <CryptoErrorNotice message={error} />
      <Panel
        title="Live code"
        description={result === null ? 'Updates every second while a secret is loaded.' : `${result.period}-second window · ${result.secondsRemaining}s remaining`}
        actions={result === null ? undefined : <CopyButton text={result.code} label="Copy code" />}
      >
        {result === null ? <p className={MUTED}>Paste a base32 secret to see the current code.</p> : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="font-mono text-3xl font-semibold tracking-[0.25em] tabular-nums text-[var(--text-primary)]">{result.code}</span>
              <span className="text-xs text-[var(--text-muted)]">expires in {result.secondsRemaining}s</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-[var(--bg-muted)]">
              <div className="h-full rounded-full bg-[var(--accent)] transition-[width] duration-500 ease-linear" style={{ width: `${(result.secondsRemaining / result.period) * 100}%` }} />
            </div>
          </div>
        )}
      </Panel>
      {otpauth !== '' && (
        <Panel title="otpauth:// URI" description="Import this into an authenticator app that accepts otpauth URIs. It contains the seed — treat it like the secret itself.">
          <CodeBlock code={otpauth} label="otpauth URI" language="text" maxHeight={90} />
        </Panel>
      )}
    </div>
  );
};
/* ------------------------------- Base64 ------------------------------- */
const Base64Tool: React.FC = () => {
  const [direction, setDirection] = useState<'encode' | 'decode'>('encode'), [text, setText] = useState(''), [urlSafe, setUrlSafe] = useState(false);
  const result = useMemo(() => {
    if (text === '') return { output: '', error: '', inputBytes: 0, outputBytes: 0 };
    if (direction === 'encode') {
      const bytes = new TextEncoder().encode(text);
      const output = encodeBase64(text, urlSafe);
      return { output, error: '', inputBytes: bytes.length, outputBytes: output.length };
    }
    let bytes: Uint8Array = new Uint8Array(0);
    try { bytes = fromBase64Url(text); } catch { return { output: '', error: 'That is not valid base64. Check for stray characters, truncation or missing padding.', inputBytes: 0, outputBytes: 0 }; }
    try {
      const output = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
      return { output, error: '', inputBytes: bytes.length, outputBytes: new TextEncoder().encode(output).length };
    } catch {
      return { output: '', error: 'Those bytes decode but are not valid UTF-8, so they are not text. Use the file tools for binary payloads.', inputBytes: bytes.length, outputBytes: 0 };
    }
  }, [text, direction, urlSafe]);
  return (
    <div className="space-y-4">
      <Panel title="Input" description="Encoding and decoding use TextEncoder/TextDecoder, so UTF-8 survives intact.">
        <div className="space-y-3">
          <Segmented value={direction} onChange={setDirection} ariaLabel="Direction" options={[{ id: 'encode', label: 'Text → Base64' }, { id: 'decode', label: 'Base64 → Text' }]} />
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={8} spellCheck={false} placeholder={direction === 'encode' ? 'Type any UTF-8 text…' : 'Paste standard or URL-safe base64…'} aria-label={direction === 'encode' ? 'Text to encode' : 'Base64 to decode'} className={`${INPUT_CLASS} resize-y`} />
          <Toggle label="URL-safe alphabet" checked={urlSafe} onChange={setUrlSafe} hint="Encoding uses - and _ and omits padding. Decoding accepts both alphabets regardless of this toggle." />
        </div>
      </Panel>
      <ErrorCallout message={result.error} />
      {result.output !== '' && (
        <Panel title={direction === 'encode' ? 'Base64 output' : 'Decoded text'} actions={<CopyButton text={result.output} />}>
          <CodeBlock code={result.output} label={direction === 'encode' ? (urlSafe ? 'base64url' : 'base64') : 'UTF-8 text'} language="text" maxHeight={320} />
        </Panel>
      )}
      <StatGrid columns={3} items={[{ label: direction === 'encode' ? 'Input bytes' : 'Decoded bytes', value: formatBytes(result.inputBytes) }, { label: direction === 'encode' ? 'Output bytes' : 'UTF-8 bytes', value: formatBytes(result.outputBytes) }, { label: 'Mode', value: direction === 'encode' ? (urlSafe ? 'base64url' : 'base64') : 'decode' }]} />
      <Callout>Base64 is an encoding, not encryption: anyone can reverse it. It also grows the data by about a third, and URL-safe base64 exists only so the result can sit in a URL or filename.</Callout>
    </div>
  );
};
/* ----------------------------- Dispatch ------------------------------- */
export type SecurityMode =
  | 'encrypt-text' | 'decrypt-text' | 'hash-generator' | 'jwt-decoder' | 'jwt-generator' | 'jwt-inspect'
  | 'rsa-key-generator' | 'key-pair-generator' | 'ssh-key-generator' | 'password-generator'
  | 'passphrase-generator' | 'pin-generator' | 'secret-generator' | 'random-string' | 'random-hex'
  | 'random-base64' | 'uuid-generator' | 'nanoid-generator' | 'totp-generator' | 'base64';
export const SecuritySuite: React.FC<{ mode: SecurityMode }> = ({ mode }) => {
  switch (mode) {
    case 'encrypt-text': return <EncryptTool />;
    case 'decrypt-text': return <DecryptTool />;
    case 'hash-generator': return <HashTool />;
    case 'jwt-decoder': return <JwtDecodeTool key="decoder" inspect={false} />;
    case 'jwt-inspect': return <JwtDecodeTool key="inspect" inspect />;
    case 'jwt-generator': return <JwtGenerateTool />;
    case 'rsa-key-generator': return <KeyTool key="rsa" variant="pair" allowEc={false} />;
    case 'key-pair-generator': return <KeyTool key="pair" variant="pair" allowEc />;
    case 'ssh-key-generator': return <KeyTool key="ssh" variant="ssh" allowEc />;
    case 'password-generator': return <PasswordTool />;
    case 'passphrase-generator': return <PassphraseTool />;
    case 'pin-generator': return <PinTool />;
    case 'secret-generator': return <SecretTool />;
    case 'random-string': return <RandomTool key="string" mode="random-string" />;
    case 'random-hex': return <RandomTool key="hex" mode="random-hex" />;
    case 'random-base64': return <RandomTool key="base64" mode="random-base64" />;
    case 'uuid-generator': return <RandomTool key="uuid" mode="uuid" />;
    case 'nanoid-generator': return <RandomTool key="nanoid" mode="nanoid" />;
    case 'totp-generator': return <TotpTool />;
    case 'base64': return <Base64Tool />;
    default: return <Callout tone="warn">No security tool is mapped to “{String(mode)}”.</Callout>;
  }
};
