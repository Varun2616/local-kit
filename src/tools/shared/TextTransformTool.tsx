import React, { useMemo, useState } from 'react';
import { ArrowRight, RotateCcw, Sparkles } from 'lucide-react';
import {
  CodeBlock,
  CopyButton,
  NumberField,
  Panel,
  SelectField,
  Slider,
  StatGrid,
  TextField,
  Toggle,
} from '../../components/ui/Controls';
import { triggerDownload } from '../../utils/download';
import { formatBytes } from '../../utils/format';

export type OptionValue = string | number | boolean;

export interface ToolOption {
  id: string;
  label: string;
  kind: 'select' | 'toggle' | 'number' | 'slider' | 'text';
  value: OptionValue;
  options?: { id: string; label: string }[];
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  hint?: string;
}

export interface TransformOutcome {
  output: string;
  note?: string;
  error?: string;
}

export interface TextToolSpec {
  inputLabel: string;
  placeholder: string;
  hint?: string;
  sample?: string;
  options?: ToolOption[];
  outputLabel: string;
  outputKind?: 'text' | 'code' | 'markdown';
  transform: (input: string, options: Record<string, OptionValue>) => TransformOutcome;
  /** Optional secondary readout shown under the output (e.g. counts). */
  summary?: (input: string, output: string, options: Record<string, OptionValue>) => { label: string; value: string }[];
}

function defaultsOf(spec: TextToolSpec): Record<string, OptionValue> {
  const out: Record<string, OptionValue> = {};
  for (const option of spec.options ?? []) out[option.id] = option.value;
  return out;
}

export const TextTransformTool: React.FC<{
  spec: TextToolSpec;
  outputFileName: string;
  initialInput?: string;
}> = ({ spec, outputFileName, initialInput }) => {
  const [input, setInput] = useState(initialInput ?? '');
  const [options, setOptions] = useState<Record<string, OptionValue>>(() => defaultsOf(spec));

  const result = useMemo<TransformOutcome>(() => {
    if (input.trim() === '') return { output: '' };
    try {
      return spec.transform(input, options);
    } catch (error) {
      return { output: '', error: error instanceof Error ? error.message : 'That transform failed.' };
    }
  }, [input, options, spec]);

  const summaryItems = useMemo(() => {
    const items = spec.summary?.(input, result.output, options) ?? [];
    return items.length > 0
      ? items
      : [
          { label: 'Input', value: `${input.length} chars` },
          { label: 'Output', value: result.output === '' ? '—' : `${result.output.length} chars` },
          { label: 'Size', value: formatBytes(new TextEncoder().encode(result.output).length) },
        ];
  }, [input, result.output, options, spec]);

  const download = () => {
    const blob = new Blob([result.output], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    triggerDownload({ name: outputFileName, blob, url, size: blob.size, mimeType: 'text/plain' });
    window.setTimeout(() => URL.revokeObjectURL(url), 4000);
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <Panel
          title={spec.inputLabel}
          description={spec.hint}
          actions={
            <div className="flex items-center gap-1.5">
              {spec.sample && (
                <button
                  type="button"
                  onClick={() => setInput(spec.sample ?? '')}
                  className="lk-interactive inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <Sparkles className="h-3 w-3" />
                  Sample
                </button>
              )}
              <button
                type="button"
                onClick={() => setInput('')}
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
            placeholder={spec.placeholder}
            spellCheck={false}
            rows={14}
            className="w-full resize-y rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
          />
        </Panel>

        <div className="space-y-4">
          {(spec.options?.length ?? 0) > 0 && (
            <Panel title="Options">
              <div className="space-y-3">
                {(spec.options ?? []).map((option) => {
                  const value = options[option.id];
                  if (option.kind === 'toggle') {
                    return (
                      <Toggle
                        key={option.id}
                        label={option.label}
                        hint={option.hint}
                        checked={Boolean(value)}
                        onChange={(next) => setOptions((prev) => ({ ...prev, [option.id]: next }))}
                      />
                    );
                  }
                  if (option.kind === 'select') {
                    return (
                      <SelectField
                        key={option.id}
                        label={option.label}
                        value={String(value)}
                        options={option.options ?? []}
                        hint={option.hint}
                        onChange={(next) => setOptions((prev) => ({ ...prev, [option.id]: next }))}
                      />
                    );
                  }
                  if (option.kind === 'slider') {
                    return (
                      <Slider
                        key={option.id}
                        label={option.label}
                        value={Number(value)}
                        min={option.min ?? 0}
                        max={option.max ?? 100}
                        step={option.step ?? 1}
                        unit={option.unit}
                        hint={option.hint}
                        onChange={(next) => setOptions((prev) => ({ ...prev, [option.id]: next }))}
                      />
                    );
                  }
                  if (option.kind === 'text') {
                    return (
                      <TextField
                        key={option.id}
                        label={option.label}
                        value={String(value)}
                        hint={option.hint}
                        onChange={(next) => setOptions((prev) => ({ ...prev, [option.id]: next }))}
                      />
                    );
                  }
                  return (
                    <NumberField
                      key={option.id}
                      label={option.label}
                      value={Number(value)}
                      min={option.min}
                      max={option.max}
                      step={option.step}
                      unit={option.unit}
                      hint={option.hint}
                      onChange={(next) => setOptions((prev) => ({ ...prev, [option.id]: next }))}
                    />
                  );
                })}
              </div>
            </Panel>
          )}

          <Panel title="Run">
            <p className="text-[11px] leading-snug text-[var(--text-muted)]">
              Runs on every keystroke in this tab. Nothing is uploaded, saved, or logged.
            </p>
          </Panel>
        </div>
      </div>

      {result.error && (
        <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3.5 py-2 text-xs text-[var(--danger)]">
          {result.error}
        </div>
      )}

      <Panel
        title={spec.outputLabel}
        description={result.note}
        actions={
          <div className="flex items-center gap-1.5">
            <CopyButton text={result.output} label="Copy output" />
            <button
              type="button"
              onClick={download}
              disabled={result.output === ''}
              className="lk-interactive rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              Download
            </button>
          </div>
        }
      >
        {result.output === '' ? (
          <p className="flex items-center gap-1.5 text-xs text-[var(--text-muted)]">
            <ArrowRight className="h-3.5 w-3.5" />
            Output appears here as you type.
          </p>
        ) : spec.outputKind === 'code' ? (
          <CodeBlock code={result.output} label={spec.outputLabel} maxHeight={420} language="text" />
        ) : (
          <pre className="max-h-[420px] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
            {result.output}
          </pre>
        )}
      </Panel>

      <StatGrid items={summaryItems} columns={4} />
    </div>
  );
};

/** Small helper used by the tool registry to keep option declarations terse. */
export function selectOption(
  id: string,
  label: string,
  value: string,
  options: { id: string; label: string }[],
  hint?: string
): ToolOption {
  return { id, label, kind: 'select', value, options, hint };
}

export function toggleOption(id: string, label: string, value: boolean, hint?: string): ToolOption {
  return { id, label, kind: 'toggle', value, hint };
}

export function rangeOption(
  id: string,
  label: string,
  value: number,
  min: number,
  max: number,
  step = 1,
  unit?: string,
  hint?: string
): ToolOption {
  return { id, label, kind: 'slider', value, min, max, step, unit, hint };
}

export function textOption(id: string, label: string, value: string, hint?: string): ToolOption {
  return { id, label, kind: 'text', value, hint };
}

export function numberOption(
  id: string,
  label: string,
  value: number,
  min?: number,
  max?: number,
  unit?: string,
  hint?: string
): ToolOption {
  return { id, label, kind: 'number', value, min, max, unit, hint };
}

export const textFieldPlaceholder = (label: string): string => `Paste or type ${label.toLowerCase()} here…`;
