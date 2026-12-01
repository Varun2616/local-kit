import React, { useMemo, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import {
  CodeBlock,
  CopyButton,
  ErrorCallout,
  NumberField,
  Panel,
  PrimaryButton,
  SelectField,
  StatGrid,
  TextField,
  Toggle,
} from '../../components/ui/Controls';
import { triggerDownload } from '../../utils/download';
import { formatBytes } from '../../utils/format';

export type CodeOption =
  | { id: string; label: string; kind: 'text'; value: string; hint?: string; placeholder?: string }
  | { id: string; label: string; kind: 'number'; value: number; min?: number; max?: number; unit?: string; hint?: string }
  | { id: string; label: string; kind: 'select'; value: string; options: { id: string; label: string }[]; hint?: string }
  | { id: string; label: string; kind: 'toggle'; value: boolean; hint?: string };

export type CodeOptions = Record<string, string | number | boolean>;

export interface CodeToolSpec {
  inputLabel: string;
  inputPlaceholder: string;
  inputLanguage?: string;
  outputLabel: string;
  outputLanguage?: string;
  sample?: string;
  options?: CodeOption[];
  /** Runs on demand (button), not on every keystroke. */
  run: (input: string, options: CodeOptions) => { output: string; error?: string; note?: string; stats?: { label: string; value: string }[] };
  downloadName?: string;
  extra?: React.ReactNode;
}

export function defaultCodeOptions(spec: CodeToolSpec): CodeOptions {
  const out: CodeOptions = {};
  for (const option of spec.options ?? []) out[option.id] = option.value;
  return out;
}

export const CodeTool: React.FC<{ spec: CodeToolSpec }> = ({ spec }) => {
  const [input, setInput] = useState('');
  const [options, setOptions] = useState<CodeOptions>(() => defaultCodeOptions(spec));
  const [result, setResult] = useState<{ output: string; error?: string; note?: string; stats?: { label: string; value: string }[] } | null>(null);
  const [busy, setBusy] = useState(false);

  const inputBytes = useMemo(() => formatBytes(new TextEncoder().encode(input).length), [input]);
  const outputBytes = useMemo(
    () => (result ? formatBytes(new TextEncoder().encode(result.output).length) : '—'),
    [result]
  );

  const run = () => {
    setBusy(true);
    window.setTimeout(() => {
      try {
        setResult(spec.run(input, options));
      } catch (error) {
        setResult({ output: '', error: error instanceof Error ? error.message : 'That operation failed.' });
      } finally {
        setBusy(false);
      }
    }, 0);
  };

  const download = () => {
    if (!result?.output) return;
    const blob = new Blob([result.output], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload({
      name: spec.downloadName ?? 'localkit-output.txt',
      blob,
      url,
      size: blob.size,
      mimeType: 'text/plain',
    });
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <Panel
          title={spec.inputLabel}
          actions={
            <div className="flex items-center gap-1.5">
              {spec.sample && (
                <button
                  type="button"
                  onClick={() => setInput(spec.sample ?? '')}
                  className="lk-interactive rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  Sample
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setInput('');
                  setResult(null);
                }}
                className="lk-interactive inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <RotateCcw className="h-3 w-3" />
                Clear
              </button>
            </div>
          }
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={spec.inputPlaceholder}
            spellCheck={false}
            rows={12}
            className="w-full resize-y rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
          />
        </Panel>

        <div className="space-y-4">
          {(spec.options?.length ?? 0) > 0 && (
            <Panel title="Options">
              <div className="space-y-3">
                {(spec.options ?? []).map((option) => {
                  if (option.kind === 'toggle') {
                    return (
                      <Toggle
                        key={option.id}
                        label={option.label}
                        hint={option.hint}
                        checked={Boolean(options[option.id])}
                        onChange={(next) => setOptions((prev) => ({ ...prev, [option.id]: next }))}
                      />
                    );
                  }
                  if (option.kind === 'select') {
                    return (
                      <SelectField
                        key={option.id}
                        label={option.label}
                        value={String(options[option.id])}
                        options={option.options}
                        hint={option.hint}
                        onChange={(next) => setOptions((prev) => ({ ...prev, [option.id]: next }))}
                      />
                    );
                  }
                  if (option.kind === 'number') {
                    return (
                      <NumberField
                        key={option.id}
                        label={option.label}
                        value={Number(options[option.id])}
                        min={option.min}
                        max={option.max}
                        unit={option.unit}
                        hint={option.hint}
                        onChange={(next) => setOptions((prev) => ({ ...prev, [option.id]: next }))}
                      />
                    );
                  }
                  return (
                    <TextField
                      key={option.id}
                      label={option.label}
                      value={String(options[option.id])}
                      placeholder={option.placeholder}
                      hint={option.hint}
                      onChange={(next) => setOptions((prev) => ({ ...prev, [option.id]: next }))}
                    />
                  );
                })}
              </div>
            </Panel>
          )}

          <Panel title="Run">
            <PrimaryButton
              onClick={run}
              busy={busy}
              disabled={input.trim() === ''}
              icon={<Play className="h-3.5 w-3.5" />}
              busyLabel="Working…"
            >
              Run
            </PrimaryButton>
            <p className="mt-2 text-[11px] leading-snug text-[var(--text-muted)]">
              Processing stays in this tab. Nothing is uploaded.
            </p>
          </Panel>
        </div>
      </div>

      <ErrorCallout message={result?.error ?? ''} />

      {result && !result.error && (
        <Panel
          title={spec.outputLabel}
          description={result.note}
          actions={
            <div className="flex items-center gap-1.5">
              <CopyButton text={result.output} label="Copy" />
              <button
                type="button"
                onClick={download}
                className="lk-interactive rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)]"
              >
                Download
              </button>
            </div>
          }
        >
          <CodeBlock code={result.output} label={spec.outputLabel} language={spec.outputLanguage ?? 'text'} maxHeight={460} />
        </Panel>
      )}

      {spec.extra}

      <StatGrid
        columns={4}
        items={[
          { label: 'Input', value: inputBytes },
          { label: 'Output', value: outputBytes },
          ...(result?.stats ?? [{ label: 'Lines in', value: String(input.split('\n').length) }]),
        ]}
      />
    </div>
  );
};
