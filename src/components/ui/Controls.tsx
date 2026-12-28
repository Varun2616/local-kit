import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Clipboard, Copy, TriangleAlert } from 'lucide-react';

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

export const Panel: React.FC<{
  title?: string;
  description?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}> = ({ title, description, actions, children, className = '' }) => (
  <section
    className={`lk-card rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 ${className}`}
  >
    {(title || actions) && (
      <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
        <div>
          {title && (
            <h2 className="text-sm font-semibold tracking-tight text-[var(--text-primary)]">
              {title}
            </h2>
          )}
          {description && (
            <p className="mt-0.5 text-xs text-[var(--text-secondary)]">{description}</p>
          )}
        </div>
        {actions}
      </div>
    )}
    {children}
  </section>
);

export const Grid2: React.FC<{ children: React.ReactNode; className?: string }> = ({
  children,
  className = '',
}) => <div className={`grid gap-3 sm:grid-cols-2 ${className}`}>{children}</div>;

export const Field: React.FC<{
  label: string;
  hint?: string;
  children: React.ReactNode;
  className?: string;
}> = ({ label, hint, children, className = '' }) => (
  <div className={`space-y-1.5 ${className}`}>
    <span className="block text-xs font-medium text-[var(--text-secondary)]">{label}</span>
    {children}
    {hint && <p className="text-[11px] leading-snug text-[var(--text-muted)]">{hint}</p>}
  </div>
);

/* ------------------------------------------------------------------ */
/* Inputs                                                              */
/* ------------------------------------------------------------------ */

export interface Option<T extends string = string> {
  id: T;
  label: string;
  hint?: string;
}

export function Segmented<T extends string>({
  value,
  onChange,
  options,
  ariaLabel,
  size = 'md',
}: {
  value: T;
  onChange: (value: T) => void;
  options: Option<T>[];
  ariaLabel?: string;
  size?: 'sm' | 'md';
}) {
  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      className="flex flex-wrap gap-1.5"
    >
      {options.map((option) => {
        const active = option.id === value;
        return (
          <button
            key={option.id}
            type="button"
            role="radio"
            aria-checked={active}
            title={option.hint}
            onClick={() => onChange(option.id)}
            className={[
              'lk-interactive rounded-lg border font-medium',
              size === 'sm' ? 'px-2.5 py-1 text-[11px]' : 'px-3 py-1.5 text-xs',
              active
                ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]',
            ].join(' ')}
          >
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function Slider({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit = '',
  hint,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  hint?: string;
}) {
  return (
    <label className="block space-y-1">
      <span className="flex items-baseline justify-between text-xs font-medium text-[var(--text-secondary)]">
        <span>{label}</span>
        <span className="font-mono text-[11px] tabular-nums text-[var(--text-primary)]">
          {value}
          {unit}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[var(--accent)]"
      />
      {hint && <span className="block text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </label>
  );
}

export function NumberField({
  label,
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
  hint,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number | 'any';
  unit?: string;
  hint?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium text-[var(--text-secondary)]">{label}</span>
      <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 focus-within:border-[var(--accent)]">
        <input
          type="number"
          value={value}
          min={min}
          max={max}
          step={step}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full bg-transparent text-sm text-[var(--text-primary)] outline-none tabular-nums"
        />
        {unit && <span className="shrink-0 font-mono text-[11px] text-[var(--text-muted)]">{unit}</span>}
      </div>
      {hint && <span className="block text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </label>
  );
}

export function TextField({
  label,
  value,
  onChange,
  placeholder,
  hint,
  multiline = false,
  rows = 4,
  mono = false,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  multiline?: boolean;
  rows?: number;
  mono?: boolean;
}) {
  const shared = `w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)] ${
    mono ? 'font-mono text-xs' : ''
  }`;
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium text-[var(--text-secondary)]">{label}</span>
      {multiline ? (
        <textarea
          value={value}
          rows={rows}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={`${shared} resize-y leading-relaxed`}
        />
      ) : (
        <input
          type="text"
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          className={shared}
        />
      )}
      {hint && <span className="block text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </label>
  );
}

export function ColorField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium text-[var(--text-secondary)]">{label}</span>
      <div className="flex items-center gap-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1.5">
        <input
          type="color"
          value={/^#[0-9a-f]{6}$/i.test(value) ? value : '#000000'}
          onChange={(e) => onChange(e.target.value)}
          className="h-6 w-8 cursor-pointer rounded border border-[var(--border-subtle)] bg-transparent p-0"
          aria-label={`${label} color picker`}
        />
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          className="w-full bg-transparent font-mono text-xs uppercase text-[var(--text-primary)] outline-none"
          spellCheck={false}
        />
      </div>
    </label>
  );
}

export function Toggle({
  label,
  checked,
  onChange,
  hint,
}: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  hint?: string;
}) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-xs text-[var(--text-secondary)]">
      <input
        type="checkbox"
        checked={checked}
        onChange={(e) => onChange(e.target.checked)}
        className="mt-0.5 h-3.5 w-3.5 accent-[var(--accent)]"
      />
      <span>
        <span className="font-medium text-[var(--text-primary)]">{label}</span>
        {hint && <span className="mt-0.5 block text-[11px] text-[var(--text-muted)]">{hint}</span>}
      </span>
    </label>
  );
}

export function SelectField<T extends string>({
  label,
  value,
  onChange,
  options,
  hint,
}: {
  label: string;
  value: T;
  onChange: (value: T) => void;
  options: { id: T; label: string }[];
  hint?: string;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="block text-xs font-medium text-[var(--text-secondary)]">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--accent)]"
      >
        {options.map((option) => (
          <option key={option.id} value={option.id}>
            {option.label}
          </option>
        ))}
      </select>
      {hint && <span className="block text-[11px] text-[var(--text-muted)]">{hint}</span>}
    </label>
  );
}

/* ------------------------------------------------------------------ */
/* Feedback                                                            */
/* ------------------------------------------------------------------ */

export const StatGrid: React.FC<{
  items: { label: string; value: string; hint?: string }[];
  columns?: 2 | 3 | 4;
}> = ({ items, columns = 3 }) => (
  <div
    className={`grid gap-2 ${
      columns === 2 ? 'sm:grid-cols-2' : columns === 4 ? 'sm:grid-cols-4' : 'sm:grid-cols-3'
    }`}
  >
    {items.map((item) => (
      <div
        key={item.label}
        className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
      >
        <p className="text-[11px] text-[var(--text-muted)]">{item.label}</p>
        <p className="mt-0.5 truncate font-mono text-sm font-semibold text-[var(--text-primary)] tabular-nums">
          {item.value}
        </p>
        {item.hint && <p className="mt-0.5 text-[10px] text-[var(--text-muted)]">{item.hint}</p>}
      </div>
    ))}
  </div>
);

export function copyToClipboard(text: string): Promise<void> {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text);
  }
  return new Promise((resolve, reject) => {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    try {
      document.execCommand('copy');
      resolve();
    } catch {
      reject(new Error('Copy failed.'));
    } finally {
      document.body.removeChild(area);
    }
  });
}

export const CopyButton: React.FC<{ text: string; label?: string; className?: string }> = ({
  text,
  label = 'Copy',
  className = '',
}) => {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await copyToClipboard(text);
          setCopied(true);
          if (timer.current) window.clearTimeout(timer.current);
          timer.current = window.setTimeout(() => setCopied(false), 1600);
        } catch {
          setCopied(false);
        }
      }}
      className={`lk-interactive inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] ${className}`}
    >
      {copied ? <Check className="h-3 w-3 text-[var(--success)]" /> : <Copy className="h-3 w-3" />}
      {copied ? 'Copied' : label}
    </button>
  );
};

export const CodeBlock: React.FC<{
  code: string;
  label?: string;
  maxHeight?: number;
  language?: string;
}> = ({ code, label, maxHeight = 260, language = 'text' }) => (
  <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
    <div className="flex items-center justify-between border-b border-[var(--border-subtle)] px-3 py-1.5">
      <span className="font-mono text-[11px] uppercase tracking-wide text-[var(--text-muted)]">
        {label ?? language}
      </span>
      <CopyButton text={code} />
    </div>
    <pre
      className="overflow-auto p-3 font-mono text-[11.5px] leading-relaxed text-[var(--text-primary)]"
      style={{ maxHeight }}
    >
      <code>{code}</code>
    </pre>
  </div>
);

export const Callout: React.FC<{
  tone?: 'info' | 'warn' | 'danger';
  children: React.ReactNode;
}> = ({ tone = 'info', children }) => {
  const styles =
    tone === 'danger'
      ? 'border-[var(--danger)]/40 bg-[var(--danger-soft)] text-[var(--danger)]'
      : tone === 'warn'
        ? 'border-[var(--warning)]/40 bg-[var(--warning-soft)] text-[var(--warning)]'
        : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]';
  return (
    <div className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${styles}`}>
      <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
};

export const ErrorCallout: React.FC<{ message: string }> = ({ message }) =>
  message ? (
    <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--danger)]">
      {message}
    </div>
  ) : null;

export const PrimaryButton: React.FC<{
  onClick: () => void;
  disabled?: boolean;
  busy?: boolean;
  busyLabel?: string;
  children: React.ReactNode;
  icon?: React.ReactNode;
}> = ({ onClick, disabled, busy, busyLabel = 'Processing…', children, icon }) => (
  <button
    type="button"
    onClick={onClick}
    disabled={disabled || busy}
    className="lk-interactive inline-flex items-center gap-2 rounded-lg bg-[var(--accent)] px-4 py-2 text-xs font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-40"
  >
    {icon}
    {busy ? busyLabel : children}
  </button>
);

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */

/** Object URL that is always revoked when the source blob changes or unmounts. */
export function useObjectUrl(blob: Blob | null): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!blob) {
      setUrl(null);
      return;
    }
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url;
}

export function useDebounced<T>(value: T, delay = 220): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const id = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(id);
  }, [value, delay]);
  return debounced;
}

/** Stable element list for previews without re-instantiating react nodes. */
export function useRows<T>(items: T[]): T[] {
  return useMemo(() => items, [items]);
}

export const ClipboardIcon = Clipboard;
