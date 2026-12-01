/**
 * Shared presentation pieces and pure generators for the /data suite.
 *
 * DataSuite.tsx stays a dispatcher: every table, chart, statistics panel,
 * CSV workbench and JSON generator used by the 38 /data slugs is built once
 * here. Nothing in this file touches the network or hardcodes output — the
 * mock generator is the only place that invents values, which is its job.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronRight, Download } from 'lucide-react';
import {
  Callout,
  CodeBlock,
  NumberField,
  Panel,
  Segmented,
  SelectField,
  Slider,
  StatGrid,
  TextField,
  Toggle,
} from '../../components/ui/Controls';
import {
  cleanTable,
  dedupeRows,
  escapeCsvCell,
  filterTable,
  histogram,
  mergeColumns,
  mode as computeMode,
  parseCsv,
  percentile,
  profileTable,
  sortTable,
  splitColumn,
  summarizeNumbers,
  tableToObjects,
  toCsv,
  type ColumnType,
  type CsvTable,
  type Delimiter,
} from '../../engines/csv';
import { toPascalCase } from '../../engines/text';
import { downloadBlobImmediate } from '../../utils/download';
import { FileDropzone } from '../../components/FileDropzone';
import { CodeTool, type CodeToolSpec } from '../shared/CodeTool';

/* ------------------------------------------------------------------ */
/* Formatting helpers                                                  */
/* ------------------------------------------------------------------ */

export function formatNumber(value: number, digits = 2): string {
  if (!Number.isFinite(value)) return '—';
  const absolute = Math.abs(value);
  if (absolute !== 0 && (absolute >= 1e9 || absolute < 0.0001)) return value.toExponential(2);
  return value.toLocaleString('en-US', { maximumFractionDigits: digits });
}

export function formatPercent(ratio: number, digits = 1): string {
  if (!Number.isFinite(ratio)) return '—';
  return `${(ratio * 100).toFixed(digits)}%`;
}

const NUMERIC_CELL = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const NUMERIC_DISPLAY = /^-?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
export const isNumericCell = (value: string): boolean => NUMERIC_CELL.test(value.trim());

export const DELIMITER_OPTIONS: { id: Delimiter | 'auto'; label: string }[] = [
  { id: 'auto', label: 'Auto-detect' },
  { id: ',', label: 'Comma ( , )' },
  { id: ';', label: 'Semicolon ( ; )' },
  { id: '\t', label: 'Tab' },
  { id: '|', label: 'Pipe ( | )' },
];

export function delimiterLabel(value: Delimiter | 'auto'): string {
  if (value === 'auto') return 'auto-detected';
  if (value === '\t') return 'tab';
  if (value === ',') return 'comma';
  if (value === ';') return 'semicolon';
  return 'pipe';
}

export function truncate(value: string, length: number): string {
  return value.length > length ? `${value.slice(0, Math.max(1, length - 1))}…` : value;
}

export function safeBaseName(name: string): string {
  return name.replace(/\.[^.]+$/, '').replace(/[^\w.-]+/g, '-') || 'data';
}

export const ExportButton: React.FC<{
  content: string;
  name: string;
  mime?: string;
  label?: string;
  disabled?: boolean;
}> = ({ content, name, mime = 'text/plain;charset=utf-8', label = 'Download', disabled = false }) => (
  <button
    type="button"
    disabled={disabled}
    onClick={() => downloadBlobImmediate(content, name, mime)}
    className="lk-interactive inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 py-1 text-[11px] font-medium text-[var(--accent-contrast)] hover:bg-[var(--accent-hover)] disabled:cursor-not-allowed disabled:opacity-40"
  >
    <Download className="h-3 w-3" />
    {label}
  </button>
);

/* ------------------------------------------------------------------ */
/* Table                                                               */
/* ------------------------------------------------------------------ */

export interface DataTableProps {
  headers: string[];
  rows: string[][];
  maxHeight?: number;
  showIndex?: boolean;
  startIndex?: number;
  highlightRows?: Set<number>;
  emphasizeColumns?: number[];
  emptyLabel?: string;
  caption?: string;
  /** Rows rendered at once; exports still use every row. */
  previewLimit?: number;
}

export const DataTable: React.FC<DataTableProps> = ({
  headers,
  rows,
  maxHeight = 340,
  showIndex = false,
  startIndex = 1,
  highlightRows,
  emphasizeColumns,
  emptyLabel = 'No rows to show.',
  caption,
  previewLimit = 50,
}) => {
  const visibleRows = useMemo(() => rows.slice(0, Math.max(0, previewLimit)), [rows, previewLimit]);
  const numericColumns = useMemo(
    () =>
      headers.map((_, column) => {
        let filled = 0;
        let numeric = 0;
        const limit = visibleRows.length;
        for (let r = 0; r < limit; r++) {
          const value = (visibleRows[r][column] ?? '').trim();
          if (value === '') continue;
          filled++;
          if (NUMERIC_DISPLAY.test(value)) numeric++;
        }
        return filled > 0 && numeric / filled >= 0.8;
      }),
    [headers, visibleRows]
  );

  const columnCount = headers.length + (showIndex ? 1 : 0);

  return (
    <div className="overflow-hidden rounded-lg border border-[var(--border-subtle)]">
      <div className="overflow-auto" style={{ maxHeight }}>
        <table className="min-w-full border-separate border-spacing-0 text-left text-xs">
          <thead>
            <tr>
              {showIndex && (
                <th
                  scope="col"
                  className="sticky top-0 z-10 border-b border-[var(--border-strong)] bg-[var(--bg-muted)] px-2.5 py-2 text-right font-mono text-[10px] font-semibold uppercase tracking-wide text-[var(--text-muted)]"
                >
                  #
                </th>
              )}
              {headers.map((header, column) => (
                <th
                  key={`${header}-${column}`}
                  scope="col"
                  className={`sticky top-0 z-10 border-b border-[var(--border-strong)] bg-[var(--bg-muted)] px-2.5 py-2 text-[10px] font-semibold uppercase tracking-wide ${
                    numericColumns[column] ? 'text-right' : 'text-left'
                  } ${emphasizeColumns?.includes(column) ? 'text-[var(--accent)]' : 'text-[var(--text-secondary)]'}`}
                >
                  <span className="inline-block max-w-[16rem] truncate align-bottom" title={header}>
                    {header === '' ? `column_${column + 1}` : header}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 || headers.length === 0 ? (
              <tr>
                <td colSpan={Math.max(1, columnCount)} className="px-3 py-6 text-center text-[var(--text-muted)]">
                  {emptyLabel}
                </td>
              </tr>
            ) : (
              visibleRows.map((row, rowIndex) => {
                const highlighted = highlightRows?.has(rowIndex) ?? false;
                return (
                  <tr
                    key={rowIndex}
                    className={
                      highlighted
                        ? 'bg-[var(--danger-soft)]'
                        : rowIndex % 2 === 1
                          ? 'bg-[var(--bg-muted)]/40'
                          : ''
                    }
                  >
                    {showIndex && (
                      <td className="border-b border-[var(--border-subtle)] px-2.5 py-1.5 text-right font-mono text-[10px] text-[var(--text-muted)] tabular-nums">
                        {startIndex + rowIndex}
                      </td>
                    )}
                    {headers.map((_, column) => {
                      const value = row[column] ?? '';
                      const numeric = numericColumns[column];
                      return (
                        <td
                          key={column}
                          className={`border-b border-[var(--border-subtle)] px-2.5 py-1.5 align-top text-[var(--text-primary)] ${
                            numeric ? 'text-right font-mono tabular-nums' : ''
                          }`}
                        >
                          {value === '' ? (
                            <span className="text-[var(--text-muted)]">—</span>
                          ) : (
                            <span className="block max-w-[18rem] truncate" title={value}>
                              {value}
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-between gap-3 border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[10px] text-[var(--text-muted)]">
        <span className="shrink-0 tabular-nums">
          {visibleRows.length < rows.length
            ? `${visibleRows.length} of ${rows.length} rows`
            : `${rows.length} ${rows.length === 1 ? 'row' : 'rows'}`}{' '}
          · {headers.length} columns
        </span>
        {caption && (
          <span className="truncate pl-2 text-right" title={caption}>
            {caption}
          </span>
        )}
      </div>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Charts (hand-rolled SVG, no chart library)                          */
/* ------------------------------------------------------------------ */

export interface ChartPoint {
  label: string;
  value: number;
}

function niceMax(value: number): number {
  if (!Number.isFinite(value) || value <= 0) return 1;
  const exponent = Math.floor(Math.log10(value));
  const magnitude = 10 ** exponent;
  const fraction = value / magnitude;
  const step = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return step * magnitude;
}

function chartScale(values: number[]): { min: number; max: number } {
  const dataMin = Math.min(0, ...values);
  const dataMax = Math.max(0, ...values);
  const max = dataMax > 0 ? niceMax(dataMax) : 0;
  const min = dataMin < 0 ? -niceMax(-dataMin) : 0;
  if (min === 0 && max === 0) return { min: 0, max: 1 };
  return { min, max };
}

export const BarChart: React.FC<{
  data: ChartPoint[];
  orientation?: 'vertical' | 'horizontal';
  height?: number;
  valueLabel?: string;
}> = ({ data, orientation = 'vertical', height = 320, valueLabel = '' }) => {
  if (data.length === 0) return <Callout tone="warn">No grouped values to plot yet.</Callout>;
  const width = 760;
  const { min, max } = chartScale(data.map((d) => d.value));

  if (orientation === 'horizontal') {
    const rowsHeight = Math.max(140, data.length * 28 + 54);
    const labelWidth = 150;
    const valueSpace = 74;
    const plotWidth = width - labelWidth - valueSpace;
    const axisY = 12 + data.length * 28;
    const xScale = (value: number) => labelWidth + ((value - min) / (max - min)) * plotWidth;
    return (
      <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
        <svg viewBox={`0 0 ${width} ${rowsHeight}`} className="h-auto w-full" role="img" aria-label={`Horizontal bar chart${valueLabel ? ` of ${valueLabel}` : ''}`}>
          {[0, 0.25, 0.5, 0.75, 1].map((ratio) => {
            const tick = min + (max - min) * ratio;
            const x = xScale(tick);
            return (
              <g key={ratio}>
                <line x1={x} y1={10} x2={x} y2={axisY} stroke="var(--border-subtle)" strokeDasharray={ratio === 0 ? undefined : '3 4'} />
                <text x={x} y={axisY + 16} textAnchor="middle" fontSize={9.5} fill="var(--text-muted)">
                  {formatNumber(tick, 2)}
                </text>
              </g>
            );
          })}
          {data.map((point, index) => {
            const y = 12 + index * 28;
            const barX = Math.min(xScale(0), xScale(point.value));
            const barWidth = Math.max(1, Math.abs(xScale(point.value) - xScale(0)));
            return (
              <g key={`${point.label}-${index}`}>
                <title>{`${point.label}: ${formatNumber(point.value, 2)}${valueLabel ? ` ${valueLabel}` : ''}`}</title>
                <text x={labelWidth - 8} y={y + 13} textAnchor="end" fontSize={10.5} fill="var(--text-secondary)">
                  {truncate(point.label, 22)}
                </text>
                <rect x={barX} y={y + 3} width={barWidth} height={16} rx={2} fill="var(--accent)" opacity={0.9} />
                <text
                  x={point.value >= 0 ? labelWidth + plotWidth + 6 : labelWidth + plotWidth + 6}
                  y={y + 15}
                  fontSize={10}
                  fill="var(--text-primary)"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatNumber(point.value, 2)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
    );
  }

  const paddingLeft = 54;
  const paddingRight = 16;
  const paddingTop = 18;
  const paddingBottom = 58;
  const plotWidth = width - paddingLeft - paddingRight;
  const plotHeight = height - paddingTop - paddingBottom;
  const slot = plotWidth / data.length;
  const barWidth = Math.max(2, Math.min(64, slot * 0.62));
  const scaleY = (value: number) => paddingTop + plotHeight - ((value - min) / (max - min)) * plotHeight;
  const baseline = scaleY(0);
  const labelStep = Math.ceil(data.length / 16);
  const showValues = data.length <= 14;
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => min + (max - min) * ratio);

  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={`Bar chart${valueLabel ? ` of ${valueLabel}` : ''}`}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={paddingLeft} y1={scaleY(tick)} x2={width - paddingRight} y2={scaleY(tick)} stroke="var(--border-subtle)" strokeDasharray="3 4" />
            <text x={paddingLeft - 8} y={scaleY(tick) + 3} textAnchor="end" fontSize={9.5} fill="var(--text-muted)">
              {formatNumber(tick, 2)}
            </text>
          </g>
        ))}
        <line x1={paddingLeft} y1={baseline} x2={width - paddingRight} y2={baseline} stroke="var(--border-strong)" />
        {data.map((point, index) => {
          const center = paddingLeft + slot * index + slot / 2;
          const valueY = scaleY(point.value);
          const top = Math.min(valueY, baseline);
          const barHeight = Math.max(1, Math.abs(valueY - baseline));
          return (
            <g key={`${point.label}-${index}`}>
              <title>{`${point.label}: ${formatNumber(point.value, 2)}${valueLabel ? ` ${valueLabel}` : ''}`}</title>
              <rect x={center - barWidth / 2} y={top} width={barWidth} height={barHeight} rx={2} fill="var(--accent)" opacity={0.9} />
              {showValues && (
                <text
                  x={center}
                  y={point.value >= 0 ? valueY - 5 : valueY + 12}
                  textAnchor="middle"
                  fontSize={9.5}
                  fill="var(--text-secondary)"
                  style={{ fontVariantNumeric: 'tabular-nums' }}
                >
                  {formatNumber(point.value, 2)}
                </text>
              )}
              {index % labelStep === 0 && (
                <text
                  x={center}
                  y={paddingTop + plotHeight + 14}
                  transform={`rotate(-30 ${center} ${paddingTop + plotHeight + 14})`}
                  textAnchor="end"
                  fontSize={9.5}
                  fill="var(--text-muted)"
                >
                  {truncate(point.label, 18)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};

export const LineChart: React.FC<{ data: ChartPoint[]; height?: number; valueLabel?: string }> = ({
  data,
  height = 320,
  valueLabel = '',
}) => {
  if (data.length === 0) return <Callout tone="warn">No grouped values to plot yet.</Callout>;
  const width = 760;
  const { min, max } = chartScale(data.map((d) => d.value));
  const paddingLeft = 54;
  const paddingRight = 22;
  const paddingTop = 20;
  const paddingBottom = 58;
  const plotWidth = width - paddingLeft - paddingRight;
  const plotHeight = height - paddingTop - paddingBottom;
  const scaleY = (value: number) => paddingTop + plotHeight - ((value - min) / (max - min)) * plotHeight;
  const scaleX = (index: number) =>
    data.length === 1 ? paddingLeft + plotWidth / 2 : paddingLeft + (plotWidth * index) / (data.length - 1);
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((ratio) => min + (max - min) * ratio);
  const labelStep = Math.ceil(data.length / 14);
  const points = data.map((point, index) => `${scaleX(index)},${scaleY(point.value)}`).join(' ');
  const showValues = data.length <= 12;

  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label={`Line chart${valueLabel ? ` of ${valueLabel}` : ''}`}>
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={paddingLeft} y1={scaleY(tick)} x2={width - paddingRight} y2={scaleY(tick)} stroke="var(--border-subtle)" strokeDasharray="3 4" />
            <text x={paddingLeft - 8} y={scaleY(tick) + 3} textAnchor="end" fontSize={9.5} fill="var(--text-muted)">
              {formatNumber(tick, 2)}
            </text>
          </g>
        ))}
        <line x1={paddingLeft} y1={scaleY(0)} x2={width - paddingRight} y2={scaleY(0)} stroke="var(--border-strong)" />
        <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" />
        {data.map((point, index) => (
          <g key={`${point.label}-${index}`}>
            <title>{`${point.label}: ${formatNumber(point.value, 2)}${valueLabel ? ` ${valueLabel}` : ''}`}</title>
            <circle cx={scaleX(index)} cy={scaleY(point.value)} r={3.5} fill="var(--accent)" stroke="var(--bg-canvas)" strokeWidth={1.5} />
            {showValues && (
              <text x={scaleX(index)} y={scaleY(point.value) - 9} textAnchor="middle" fontSize={9.5} fill="var(--text-secondary)">
                {formatNumber(point.value, 2)}
              </text>
            )}
            {index % labelStep === 0 && (
              <text
                x={scaleX(index)}
                y={paddingTop + plotHeight + 14}
                transform={`rotate(-30 ${scaleX(index)} ${paddingTop + plotHeight + 14})`}
                textAnchor="end"
                fontSize={9.5}
                fill="var(--text-muted)"
              >
                {truncate(point.label, 18)}
              </text>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
};

export const HistogramChart: React.FC<{
  bins: { from: number; to: number; count: number }[];
  height?: number;
}> = ({ bins, height = 240 }) => {
  if (bins.length === 0) return <Callout tone="warn">No values in range to bin.</Callout>;
  const width = 760;
  const paddingLeft = 46;
  const paddingRight = 12;
  const paddingTop = 14;
  const paddingBottom = 34;
  const plotWidth = width - paddingLeft - paddingRight;
  const plotHeight = height - paddingTop - paddingBottom;
  const maxCount = Math.max(1, ...bins.map((bin) => bin.count));
  const slot = plotWidth / bins.length;
  const tickValues = [0, Math.round(maxCount / 2), maxCount].filter((value, index, arr) => arr.indexOf(value) === index);
  const labelStep = Math.ceil(bins.length / 8);

  return (
    <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2">
      <svg viewBox={`0 0 ${width} ${height}`} className="h-auto w-full" role="img" aria-label="Histogram of value frequencies">
        {tickValues.map((tick) => {
          const y = paddingTop + plotHeight - (tick / maxCount) * plotHeight;
          return (
            <g key={tick}>
              <line x1={paddingLeft} y1={y} x2={width - paddingRight} y2={y} stroke="var(--border-subtle)" strokeDasharray="3 4" />
              <text x={paddingLeft - 8} y={y + 3} textAnchor="end" fontSize={9.5} fill="var(--text-muted)">
                {tick}
              </text>
            </g>
          );
        })}
        {bins.map((bin, index) => {
          const barHeight = (bin.count / maxCount) * plotHeight;
          return (
            <g key={`${bin.from}-${index}`}>
              <title>{`${formatNumber(bin.from, 2)} – ${formatNumber(bin.to, 2)}: ${bin.count} ${bin.count === 1 ? 'value' : 'values'}`}</title>
              <rect
                x={paddingLeft + index * slot}
                y={paddingTop + plotHeight - barHeight}
                width={Math.max(1, slot - 1)}
                height={barHeight}
                fill="var(--accent)"
                opacity={0.85}
              />
              {bin.count > 0 && (
                <text
                  x={paddingLeft + index * slot + slot / 2}
                  y={paddingTop + plotHeight - barHeight - 4}
                  textAnchor="middle"
                  fontSize={9}
                  fill="var(--text-secondary)"
                >
                  {bin.count}
                </text>
              )}
              {index % labelStep === 0 && (
                <text
                  x={paddingLeft + index * slot + slot / 2}
                  y={height - 12}
                  textAnchor="middle"
                  fontSize={9}
                  fill="var(--text-muted)"
                >
                  {formatNumber(bin.from, 2)}
                </text>
              )}
            </g>
          );
        })}
        <line x1={paddingLeft} y1={paddingTop + plotHeight} x2={width - paddingRight} y2={paddingTop + plotHeight} stroke="var(--border-strong)" />
      </svg>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Statistics                                                          */
/* ------------------------------------------------------------------ */

export interface StatsSummary {
  values: number[];
  count: number;
  sum: number;
  mean: number;
  median: number;
  min: number;
  max: number;
  range: number;
  variance: number;
  sampleVariance: number;
  stdDev: number;
  sampleStdDev: number;
  q1: number;
  q3: number;
  p90: number;
  p95: number;
  p99: number;
  iqr: number;
  lowerFence: number;
  upperFence: number;
  outliers: number[];
  modes: number[];
  bins: { from: number; to: number; count: number }[];
  frequency: { value: number; count: number; share: number; cumulative: number }[];
}

function buildHistogram(values: number[], buckets: number): { from: number; to: number; count: number }[] {
  // Spreading a large array into Math.min/Math.max can exceed the argument limit,
  // so hand-roll the engine's bucket maths once the sample gets big.
  if (values.length <= 10000) return histogram(values, buckets);
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const value of values) {
    if (value < min) min = value;
    if (value > max) max = value;
  }
  if (min === max) return [{ from: min, to: max, count: values.length }];
  const width = (max - min) / buckets;
  const out = Array.from({ length: buckets }, (_, index) => ({
    from: min + index * width,
    to: min + (index + 1) * width,
    count: 0,
  }));
  for (const value of values) {
    const index = Math.min(buckets - 1, Math.floor((value - min) / width));
    out[index].count++;
  }
  return out;
}

export function computeStats(values: number[], binCount = 10): StatsSummary | null {
  if (values.length === 0) return null;
  const summary = summarizeNumbers(values);
  if (!summary) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const count = sorted.length;
  const sum = values.reduce((total, value) => total + value, 0);
  const mean = sum / count;
  const squared = sorted.reduce((total, value) => total + (value - mean) ** 2, 0);
  const variance = squared / count;
  const sampleVariance = count > 1 ? squared / (count - 1) : NaN;
  const q1 = percentile(sorted, 25);
  const q3 = percentile(sorted, 75);
  const iqr = q3 - q1;
  const lowerFence = q1 - 1.5 * iqr;
  const upperFence = q3 + 1.5 * iqr;
  const counts = new Map<number, number>();
  for (const value of sorted) counts.set(value, (counts.get(value) ?? 0) + 1);
  let running = 0;
  const frequency = [...counts.entries()].map(([value, occurrences]) => {
    running += occurrences;
    return {
      value,
      count: occurrences,
      share: occurrences / count,
      cumulative: running / count,
    };
  });

  return {
    values: sorted,
    count,
    sum,
    mean,
    median: summary.median,
    min: summary.min,
    max: summary.max,
    range: summary.max - summary.min,
    variance,
    sampleVariance,
    stdDev: Math.sqrt(variance),
    sampleStdDev: Math.sqrt(sampleVariance),
    q1,
    q3,
    p90: percentile(sorted, 90),
    p95: percentile(sorted, 95),
    p99: percentile(sorted, 99),
    iqr,
    lowerFence,
    upperFence,
    outliers: sorted.filter((value) => value < lowerFence || value > upperFence),
    modes: computeMode(sorted),
    bins: buildHistogram(sorted, binCount),
    frequency,
  };
}

export const StatsPanel: React.FC<{
  values: number[];
  title?: string;
  sourceNote?: string;
  initialBins?: number;
}> = ({ values, title = 'Statistics', sourceNote, initialBins = 10 }) => {
  const [binCount, setBinCount] = useState(initialBins);
  const stats = useMemo(() => computeStats(values, binCount), [values, binCount]);

  if (!stats) {
    return <Callout tone="warn">No numeric values yet. Add a number list or pick a numeric CSV column.</Callout>;
  }

  const percentileRows: { label: string; value: string }[] = [
    { label: 'P25 (Q1)', value: formatNumber(stats.q1, 4) },
    { label: 'P75 (Q3)', value: formatNumber(stats.q3, 4) },
    { label: 'P90', value: formatNumber(stats.p90, 4) },
    { label: 'P95', value: formatNumber(stats.p95, 4) },
    { label: 'P99', value: formatNumber(stats.p99, 4) },
    { label: 'IQR (Q3 − Q1)', value: formatNumber(stats.iqr, 4) },
    { label: 'Lower fence (Q1 − 1.5×IQR)', value: formatNumber(stats.lowerFence, 4) },
    { label: 'Upper fence (Q3 + 1.5×IQR)', value: formatNumber(stats.upperFence, 4) },
    { label: 'Mode', value: stats.modes.slice(0, 6).map((value) => formatNumber(value, 4)).join(', ') || '—' },
    { label: 'Outliers', value: `${stats.outliers.length}` },
  ];

  return (
    <div className="space-y-4">
      <Panel title={title} description={sourceNote}>
        <StatGrid
          columns={4}
          items={[
            { label: 'Count', value: String(stats.count) },
            { label: 'Sum', value: formatNumber(stats.sum, 4) },
            { label: 'Mean', value: formatNumber(stats.mean, 4) },
            { label: 'Median', value: formatNumber(stats.median, 4) },
            { label: 'Min', value: formatNumber(stats.min, 4) },
            { label: 'Max', value: formatNumber(stats.max, 4) },
            { label: 'Range', value: formatNumber(stats.range, 4) },
            { label: 'Std dev (population)', value: formatNumber(stats.stdDev, 4) },
            { label: 'Std dev (sample)', value: formatNumber(stats.sampleStdDev, 4) },
            { label: 'Variance (population)', value: formatNumber(stats.variance, 4) },
            { label: 'Variance (sample)', value: formatNumber(stats.sampleVariance, 4) },
            { label: 'Unique values', value: String(stats.frequency.length) },
          ]}
        />
      </Panel>

      <Panel title="Percentiles & spread">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {percentileRows.map((row) => (
            <div
              key={row.label}
              className="flex items-center justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px]"
            >
              <span className="text-[var(--text-secondary)]">{row.label}</span>
              <span className="font-mono text-[var(--text-primary)] tabular-nums">{row.value}</span>
            </div>
          ))}
        </div>
        <p className="mt-2 text-[11px] text-[var(--text-muted)]">
          Fences use the 1.5×IQR rule; values outside them are flagged as outliers.
        </p>
      </Panel>

      <Panel
        title="Histogram"
        description={`${stats.bins.length} equal-width bins across ${formatNumber(stats.min, 2)} – ${formatNumber(stats.max, 2)}`}
      >
        <HistogramChart bins={stats.bins} />
        <div className="mt-3 max-w-xs">
          <Slider label="Bin count" value={binCount} min={4} max={20} onChange={setBinCount} unit=" bins" />
        </div>
      </Panel>

      <Panel title="Frequency table" description="Every distinct value, its share of the sample, and the running total.">
        <DataTable
          headers={['Value', 'Count', 'Share', 'Cumulative']}
          rows={stats.frequency.map((entry) => [
            formatNumber(entry.value, 6),
            String(entry.count),
            formatPercent(entry.share, 2),
            formatPercent(entry.cumulative, 2),
          ])}
          maxHeight={280}
          emptyLabel="No values."
          previewLimit={500}
        />
      </Panel>

      <Panel title="Outliers" description="Values below Q1 − 1.5×IQR or above Q3 + 1.5×IQR.">
        {stats.outliers.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">None — every value sits inside the fences.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5">
            {stats.outliers.slice(0, 24).map((value, index) => (
              <span
                key={`${value}-${index}`}
                className="rounded-md border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-2 py-0.5 font-mono text-[11px] text-[var(--danger)] tabular-nums"
              >
                {formatNumber(value, 4)}
              </span>
            ))}
            {stats.outliers.length > 24 && (
              <span className="px-1 py-0.5 text-[11px] text-[var(--text-muted)]">+{stats.outliers.length - 24} more</span>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* JSON tree                                                           */
/* ------------------------------------------------------------------ */

const JSON_VALUE_TONE: Record<string, string> = {
  string: 'text-[var(--success)]',
  number: 'text-[var(--accent)]',
  boolean: 'text-[var(--warning)]',
  null: 'text-[var(--text-muted)]',
  undefined: 'text-[var(--text-muted)]',
};

function jsonKind(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  return typeof value;
}

const JsonLeaf: React.FC<{ value: unknown }> = ({ value }) => {
  const kind = jsonKind(value);
  const text =
    typeof value === 'string' ? `"${value}"` : value === undefined ? 'undefined' : JSON.stringify(value) ?? 'null';
  return (
    <span className="inline-flex min-w-0 items-baseline gap-1.5">
      <span className={`inline-block max-w-[34rem] truncate align-bottom ${JSON_VALUE_TONE[kind] ?? 'text-[var(--text-primary)]'}`} title={text}>
        {text}
      </span>
      <span className="shrink-0 rounded bg-[var(--bg-muted)] px-1 py-0.5 text-[9px] uppercase tracking-wide text-[var(--text-muted)]">
        {kind}
      </span>
    </span>
  );
};

const JsonNode: React.FC<{ name: string | null; value: unknown; depth: number }> = ({ name, value, depth }) => {
  const [open, setOpen] = useState(depth < 2);
  const isArray = Array.isArray(value);
  const isObject = typeof value === 'object' && value !== null && !isArray;

  if (!isArray && !isObject) {
    return (
      <div className="flex items-start gap-1.5 py-0.5 pl-4">
        {name !== null && <span className="shrink-0 text-[var(--text-secondary)]">{name}:</span>}
        <JsonLeaf value={value} />
      </div>
    );
  }

  const entries: { key: string; child: unknown }[] = isArray
    ? (value as unknown[]).map((child, index) => ({ key: `[${index}]`, child }))
    : Object.entries(value as Record<string, unknown>).map(([key, child]) => ({ key, child }));
  const visible = open ? entries.slice(0, 200) : [];

  return (
    <div>
      <button
        type="button"
        onClick={() => setOpen((previous) => !previous)}
        aria-expanded={open}
        className="lk-interactive flex w-full items-start gap-1 rounded px-1 py-0.5 text-left hover:bg-[var(--bg-muted)]/60"
      >
        <ChevronRight
          className={`mt-0.5 h-3 w-3 shrink-0 text-[var(--text-muted)] transition-transform ${open ? 'rotate-90' : ''}`}
        />
        {name !== null && <span className="shrink-0 text-[var(--text-secondary)]">{name}:</span>}
        <span className="text-[var(--text-primary)]">{isArray ? '[' : '{'}</span>
        <span className="rounded bg-[var(--bg-muted)] px-1 text-[9px] uppercase tracking-wide text-[var(--text-muted)]">
          {entries.length} {isArray ? 'items' : 'keys'}
        </span>
        <span className="text-[var(--text-primary)]">{isArray ? ']' : '}'}</span>
      </button>
      {open && (
        <div className="ml-2 border-l border-[var(--border-subtle)] pl-2">
          {visible.map((entry) => (
            <JsonNode key={entry.key} name={entry.key} value={entry.child} depth={depth + 1} />
          ))}
          {entries.length > 200 && (
            <p className="py-0.5 pl-4 text-[10px] text-[var(--text-muted)]">+{entries.length - 200} more…</p>
          )}
          {entries.length === 0 && <p className="py-0.5 pl-4 text-[10px] text-[var(--text-muted)]">empty</p>}
        </div>
      )}
    </div>
  );
};

export const JsonTree: React.FC<{ value: unknown }> = ({ value }) => (
  <div className="max-h-[420px] overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-2 font-mono text-[11.5px] leading-relaxed">
    <JsonNode name={null} value={value} depth={0} />
  </div>
);

/* ------------------------------------------------------------------ */
/* CSV panels                                                          */
/* ------------------------------------------------------------------ */

const TYPE_TONE: Record<ColumnType, string> = {
  number: 'border-[var(--accent)]/40 bg-[var(--accent-soft)] text-[var(--accent)]',
  date: 'border-[var(--success)]/40 bg-[var(--success-soft)] text-[var(--success)]',
  boolean: 'border-[var(--warning)]/40 bg-[var(--warning)]/10 text-[var(--warning)]',
  text: 'border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[var(--text-secondary)]',
  mixed: 'border-[var(--danger)]/40 bg-[var(--danger-soft)] text-[var(--danger)]',
  empty: 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-muted)]',
};

const TARGET_DELIMITERS: { id: Delimiter; label: string }[] = [
  { id: ',', label: 'Comma ( , )' },
  { id: ';', label: 'Semicolon ( ; )' },
  { id: '\t', label: 'Tab' },
  { id: '|', label: 'Pipe ( | )' },
];

function resolveIndex(key: string, headers: string[], fallback: number): number {
  const index = Number(key);
  return key !== '' && Number.isInteger(index) && index >= 0 && index < headers.length ? index : fallback;
}

function columnOptions(headers: string[]) {
  return headers.map((header, index) => ({ id: String(index), label: `${index + 1}. ${truncate(header || `column_${index + 1}`, 30)}` }));
}

function normaliseHeaderList(headers: string[]): string[] {
  const seen = new Map<string, number>();
  return headers.map((header, index) => {
    const base = header.trim() === '' ? `column_${index + 1}` : header.trim();
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    return count === 0 ? base : `${base}_${count + 2}`;
  });
}

export const AnalyzerPanel: React.FC<{ table: CsvTable }> = ({ table }) => {
  const profiles = useMemo(() => profileTable(table), [table]);

  return (
    <div className="space-y-4">
      <Panel
        title="Profile summary"
        description="Whole-table counts plus a type, fill rate and distribution read for every column."
      >
        <StatGrid
          columns={4}
          items={[
            { label: 'Rows', value: String(table.rows.length) },
            { label: 'Columns', value: String(table.headers.length) },
            { label: 'Delimiter', value: delimiterLabel(table.delimiter) },
            { label: 'Cells', value: String(table.rows.length * table.headers.length) },
          ]}
        />
      </Panel>

      <Panel title="Column profiles" description={`${profiles.length} columns profiled from ${table.rows.length} rows.`}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {profiles.map((profile) => (
            <div key={profile.index} className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
              <div className="flex items-start justify-between gap-2">
                <p className="truncate text-xs font-semibold text-[var(--text-primary)]" title={profile.name}>
                  {profile.name}
                </p>
                <span className={`shrink-0 rounded border px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wide ${TYPE_TONE[profile.type]}`}>
                  {profile.type}
                </span>
              </div>

              <div className="mt-2 grid grid-cols-3 gap-1 text-[10px] text-[var(--text-muted)]">
                <span>
                  <b className="block font-mono text-xs text-[var(--text-primary)] tabular-nums">{profile.filled}</b>
                  filled
                </span>
                <span>
                  <b className="block font-mono text-xs text-[var(--text-primary)] tabular-nums">{profile.empty}</b>
                  empty
                </span>
                <span>
                  <b className="block font-mono text-xs text-[var(--text-primary)] tabular-nums">{profile.unique}</b>
                  unique
                </span>
              </div>

              {profile.numeric && (
                <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 rounded-md bg-[var(--bg-muted)]/60 p-2 font-mono text-[10px] tabular-nums">
                  {(
                    [
                      ['min', profile.numeric.min],
                      ['median', profile.numeric.median],
                      ['mean', profile.numeric.mean],
                      ['max', profile.numeric.max],
                      ['stdDev', profile.numeric.stdDev],
                      ['sum', profile.numeric.sum],
                    ] as const
                  ).map(([label, value]) => (
                    <span key={label} className="flex items-center justify-between gap-2">
                      <span className="text-[var(--text-muted)]">{label}</span>
                      <span className="text-[var(--text-primary)]">{formatNumber(value, 2)}</span>
                    </span>
                  ))}
                </div>
              )}

              {profile.top.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-1">
                  {profile.top.map((entry) => (
                    <span
                      key={`${entry.value}-${entry.count}`}
                      className="max-w-full truncate rounded border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]"
                      title={`${entry.value} · ${entry.count} ${entry.count === 1 ? 'row' : 'rows'}`}
                    >
                      {truncate(entry.value, 18)} <span className="font-mono text-[var(--text-muted)]">{entry.count}</span>
                    </span>
                  ))}
                </div>
              )}

              {profile.samples.length > 0 && !profile.numeric && (
                <p className="mt-2 truncate text-[10px] text-[var(--text-muted)]" title={profile.samples.join(' · ')}>
                  e.g. {profile.samples.map((sample) => truncate(sample, 14)).join(' · ')}
                </p>
              )}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
};

type AggregateMode = 'sum' | 'average' | 'count' | 'min' | 'max';

const AGGREGATE_LABEL: Record<AggregateMode, string> = {
  sum: 'Sum',
  average: 'Average',
  count: 'Row count',
  min: 'Min',
  max: 'Max',
};

interface AggregateGroup {
  label: string;
  rows: number;
  value: number;
}

function aggregateGroups(table: CsvTable, categoryIndex: number, valueIndex: number, mode: AggregateMode): AggregateGroup[] {
  const buckets = new Map<string, { sum: number; numeric: number; rows: number; min: number; max: number }>();
  for (const row of table.rows) {
    const label = (row[categoryIndex] ?? '').trim() || '(empty)';
    const raw = (row[valueIndex] ?? '').trim();
    const value = Number(raw);
    const bucket = buckets.get(label) ?? { sum: 0, numeric: 0, rows: 0, min: Number.POSITIVE_INFINITY, max: Number.NEGATIVE_INFINITY };
    bucket.rows++;
    if (raw !== '' && Number.isFinite(value)) {
      bucket.numeric++;
      bucket.sum += value;
      bucket.min = Math.min(bucket.min, value);
      bucket.max = Math.max(bucket.max, value);
    }
    buckets.set(label, bucket);
  }
  return [...buckets.entries()].map(([label, bucket]) => ({
    label,
    rows: bucket.rows,
    value:
      mode === 'count'
        ? bucket.rows
        : mode === 'average'
          ? bucket.numeric > 0
            ? bucket.sum / bucket.numeric
            : 0
          : mode === 'min'
            ? bucket.numeric > 0
              ? bucket.min
              : 0
            : mode === 'max'
              ? bucket.numeric > 0
                ? bucket.max
                : 0
              : bucket.sum,
  }));
}

export const ChartPanel: React.FC<{ table: CsvTable }> = ({ table }) => {
  const profiles = useMemo(() => profileTable(table), [table]);
  const numericIndexes = profiles.filter((profile) => profile.type === 'number').map((profile) => profile.index);
  const [kind, setKind] = useState<'bar' | 'line' | 'horizontal'>('bar');
  const [mode, setMode] = useState<AggregateMode>('sum');
  const [categoryKey, setCategoryKey] = useState('');
  const [valueKey, setValueKey] = useState('');

  const defaultCategory = profiles.find((profile) => profile.type !== 'number')?.index ?? 0;
  const categoryIndex = resolveIndex(categoryKey, table.headers, defaultCategory);
  const valueIndex = resolveIndex(valueKey, table.headers, numericIndexes[0] ?? 0);
  const groups = useMemo(
    () => aggregateGroups(table, categoryIndex, valueIndex, mode),
    [table, categoryIndex, valueIndex, mode]
  );
  const ordered = useMemo(() => {
    const copy = [...groups];
    if (kind === 'line') copy.sort((a, b) => a.label.localeCompare(b.label, undefined, { numeric: true, sensitivity: 'base' }));
    else copy.sort((a, b) => b.value - a.value);
    return copy;
  }, [groups, kind]);
  const limit = kind === 'line' ? 60 : kind === 'horizontal' ? 24 : 20;
  const plotted = ordered.slice(0, limit);
  const points = plotted.map((group) => ({ label: group.label, value: group.value }));
  const numericCells = table.rows.filter((row) => isNumericCell(row[valueIndex] ?? '')).length;
  const categoryName = table.headers[categoryIndex] || `column_${categoryIndex + 1}`;
  const valueName = table.headers[valueIndex] || `column_${valueIndex + 1}`;

  return (
    <div className="space-y-4">
      <Panel title="Chart settings">
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label="Category column (x axis)" value={String(categoryIndex)} onChange={setCategoryKey} options={columnOptions(table.headers)} />
          <SelectField label="Numeric column" value={String(valueIndex)} onChange={setValueKey} options={columnOptions(table.headers)} />
        </div>
        <div className="mt-3 flex flex-wrap items-end gap-4">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Chart type</span>
            <Segmented<'bar' | 'line' | 'horizontal'>
              value={kind}
              onChange={setKind}
              options={[
                { id: 'bar', label: 'Vertical bars' },
                { id: 'line', label: 'Line' },
                { id: 'horizontal', label: 'Horizontal bars' },
              ]}
              ariaLabel="Chart type"
            />
          </div>
          <div>
            <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Aggregate</span>
            <Segmented<AggregateMode>
              value={mode}
              onChange={setMode}
              options={[
                { id: 'sum', label: 'Sum' },
                { id: 'average', label: 'Average' },
                { id: 'count', label: 'Count' },
                { id: 'min', label: 'Min' },
                { id: 'max', label: 'Max' },
              ]}
              ariaLabel="Aggregate function"
            />
          </div>
        </div>
        {mode !== 'count' && numericCells === 0 && (
          <div className="mt-3">
            <Callout tone="warn">
              “{valueName}” has no parseable numbers, so every plotted value is 0. Pick a different numeric column.
            </Callout>
          </div>
        )}
      </Panel>

      <Panel
        title={`${AGGREGATE_LABEL[mode]} of ${valueName} by ${categoryName}`}
        description={`${groups.length} groups from ${table.rows.length} rows · ${numericCells} numeric values in “${valueName}”.`}
      >
        {kind === 'line' ? (
          <LineChart data={points} valueLabel={valueName} />
        ) : (
          <BarChart data={points} orientation={kind === 'horizontal' ? 'horizontal' : 'vertical'} valueLabel={valueName} />
        )}
        {plotted.length < ordered.length && (
          <p className="mt-2 text-[11px] text-[var(--text-muted)]">
            Plotting {plotted.length} of {ordered.length} groups (sorted by {kind === 'line' ? 'label' : 'value'}); the full
            set is in the table below.
          </p>
        )}
      </Panel>

      <Panel title="Aggregated values" description="The exact numbers the chart is drawn from.">
        <DataTable
          headers={['Category', 'Rows in group', AGGREGATE_LABEL[mode]]}
          rows={ordered.map((group) => [group.label, String(group.rows), formatNumber(group.value, 4)])}
          maxHeight={300}
          emptyLabel="No rows to aggregate."
          previewLimit={500}
          caption={`grouped by ${categoryName}`}
        />
      </Panel>
    </div>
  );
};

export const CleanerPanel: React.FC<{ table: CsvTable; baseName: string }> = ({ table, baseName }) => {
  const [trim, setTrim] = useState(true);
  const [dropEmptyRows, setDropEmptyRows] = useState(true);
  const [fillEmpty, setFillEmpty] = useState('');
  const [normaliseHeaders, setNormaliseHeaders] = useState(true);

  const cleaned = useMemo(() => {
    const base = cleanTable(table, { trim, dropEmptyRows, fillEmpty, normaliseHeaders: false });
    return { ...base, headers: normaliseHeaders ? normaliseHeaderList(base.headers) : base.headers };
  }, [table, trim, dropEmptyRows, fillEmpty, normaliseHeaders]);

  const emptyCells = table.rows.reduce(
    (total, row) => total + row.filter((cell) => cell.trim() === '').length,
    0
  );
  const removed = table.rows.length - cleaned.rows.length;
  const headerChanges = cleaned.headers.filter((header, index) => header !== table.headers[index]).length;

  return (
    <div className="space-y-4">
      <Panel
        title="Cleaning rules"
        description="Trim whitespace, drop blank rows, fill holes and make header names unique."
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Toggle label="Trim every cell" hint="Removes leading and trailing whitespace." checked={trim} onChange={setTrim} />
          <Toggle
            label="Drop empty rows"
            hint="Removes rows whose cells are all blank."
            checked={dropEmptyRows}
            onChange={setDropEmptyRows}
          />
          <Toggle
            label="Normalise headers"
            hint="Trims names and suffixes duplicates with _2, _3…"
            checked={normaliseHeaders}
            onChange={setNormaliseHeaders}
          />
          <TextField
            label="Fill empty cells with"
            value={fillEmpty}
            onChange={setFillEmpty}
            placeholder="leave blank to keep cells empty"
            hint="Applied to every cell that is empty after trimming."
          />
        </div>
      </Panel>

      <Panel
        title="Before & after"
        description={`${removed} ${removed === 1 ? 'row' : 'rows'} removed, ${emptyCells} empty cells found, ${headerChanges} headers renamed.`}
      >
        <StatGrid
          columns={4}
          items={[
            { label: 'Rows before', value: String(table.rows.length) },
            { label: 'Rows after', value: String(cleaned.rows.length) },
            { label: 'Rows removed', value: String(removed) },
            { label: 'Empty cells', value: String(emptyCells) },
          ]}
        />
      </Panel>

      <Panel
        title="Cleaned preview"
        actions={<ExportButton content={toCsv(cleaned, table.delimiter)} name={`${baseName}-cleaned.csv`} mime="text/csv;charset=utf-8" />}
      >
        <DataTable headers={cleaned.headers} rows={cleaned.rows} maxHeight={360} showIndex emptyLabel="Everything was cleaned away." />
      </Panel>
    </div>
  );
};

export const CsvConvertPanel: React.FC<{
  table: CsvTable;
  baseName: string;
  title: string;
  initialTarget: Delimiter;
  extension: string;
}> = ({ table, baseName, title, initialTarget, extension }) => {
  const [target, setTarget] = useState<Delimiter>(initialTarget);
  const output = toCsv(table, target);
  const preview = output.split('\n').slice(0, 12).join('\n');

  return (
    <Panel
      title={title}
      description={`${table.rows.length} rows and ${table.headers.length} columns re-quoted for a new separator.`}
      actions={
        <ExportButton
          content={output}
          name={`${baseName}.${extension}`}
          mime={extension === 'tsv' ? 'text/tab-separated-values;charset=utf-8' : 'text/csv;charset=utf-8'}
        />
      }
    >
      <div className="max-w-xs">
        <SelectField<Delimiter>
          label="Output delimiter"
          value={target}
          onChange={(value) => setTarget(value as Delimiter)}
          options={TARGET_DELIMITERS}
          hint="Cells containing the delimiter, quotes or newlines are quoted automatically."
        />
      </div>
      <div className="mt-3 space-y-3">
        <CodeBlock code={preview || '(no rows)'} label="First lines of output" maxHeight={190} />
        <DataTable headers={table.headers} rows={table.rows} maxHeight={300} caption={`output: ${delimiterLabel(target)}-separated`} />
      </div>
    </Panel>
  );
};

export const DuplicatesPanel: React.FC<{ table: CsvTable; baseName: string }> = ({ table, baseName }) => {
  const [keys, setKeys] = useState<number[] | null>(null);
  const [mode, setMode] = useState<'highlight' | 'remove'>('highlight');
  const allKeys = table.headers.map((_, index) => index);
  const selected = (keys ?? allKeys).filter((index) => index < table.headers.length);
  const toggleKey = (index: number) =>
    setKeys(selected.includes(index) ? selected.filter((value) => value !== index) : [...selected, index].sort((a, b) => a - b));

  const duplicateRows = new Set<number>();
  const seen = new Set<string>();
  table.rows.forEach((row, index) => {
    const key = selected.map((column) => row[column] ?? '').join('\u0000');
    if (seen.has(key)) duplicateRows.add(index);
    else seen.add(key);
  });

  const canDedupe = selected.length > 0;
  const result = canDedupe ? dedupeRows(table, selected) : { table, removed: 0 };
  const output = mode === 'remove' ? result.table : table;
  const highlight = mode === 'highlight' ? duplicateRows : undefined;
  const signature = selected.join('+') || 'none';

  return (
    <div className="space-y-4">
      <Panel
        title="Duplicate key columns"
        description="Rows are duplicates when every selected column matches. Leave every column selected for whole-row matching."
      >
        <div className="flex flex-wrap gap-1.5">
          {table.headers.map((header, index) => {
            const active = selected.includes(index);
            return (
              <button
                key={`${header}-${index}`}
                type="button"
                aria-pressed={active}
                onClick={() => toggleKey(index)}
                className={`lk-interactive max-w-[15rem] truncate rounded-md border px-2 py-1 text-[11px] font-medium ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                title={`${header || `column_${index + 1}`} (${index + 1})`}
              >
                {truncate(header || `column_${index + 1}`, 22)}
              </button>
            );
          })}
        </div>
        {!canDedupe && (
          <div className="mt-3">
            <Callout tone="warn">Select at least one key column — with no keys every row would collapse into one.</Callout>
          </div>
        )}
        <div className="mt-3">
          <Segmented<'highlight' | 'remove'>
            value={mode}
            onChange={setMode}
            options={[
              { id: 'highlight', label: 'Highlight duplicates' },
              { id: 'remove', label: 'Remove duplicates' },
            ]}
            ariaLabel="Duplicate handling"
          />
        </div>
      </Panel>

      <Panel title="Duplicate report" description={`Key: ${signature === 'none' ? 'none selected' : `${selected.length} column${selected.length === 1 ? '' : 's'}`}`}>
        <StatGrid
          columns={4}
          items={[
            { label: 'Rows in file', value: String(table.rows.length) },
            { label: 'Unique rows', value: String(result.table.rows.length) },
            { label: 'Duplicates removed', value: String(result.removed) },
            { label: 'Duplicate key columns', value: String(selected.length) },
          ]}
        />
      </Panel>

      <Panel
        title={mode === 'remove' ? 'Deduplicated rows' : 'Rows with duplicates highlighted'}
        description={mode === 'remove' ? 'Only the first occurrence of each key is kept.' : `${duplicateRows.size} rows repeat an earlier key.`}
        actions={
          <ExportButton
            content={toCsv(result.table, table.delimiter)}
            name={`${baseName}-deduped.csv`}
            mime="text/csv;charset=utf-8"
            disabled={!canDedupe}
          />
        }
      >
        <DataTable
          headers={table.headers}
          rows={output.rows}
          maxHeight={360}
          showIndex
          highlightRows={highlight}
          emptyLabel="No rows left after deduplication."
        />
      </Panel>
    </div>
  );
};

const applyHeaderCase = (value: string, mode: 'preserve' | 'lower' | 'upper' | 'title'): string => {
  if (mode === 'lower') return value.toLowerCase();
  if (mode === 'upper') return value.toUpperCase();
  if (mode === 'title') {
    return value
      .toLowerCase()
      .replace(/(^|[\s_-])([a-z0-9])/g, (_match, prefix: string, letter: string) => `${prefix}${letter.toUpperCase()}`);
  }
  return value;
};

export const FormatterPanel: React.FC<{ table: CsvTable; baseName: string }> = ({ table, baseName }) => {
  const [order, setOrder] = useState<number[] | null>(null);
  const [excluded, setExcluded] = useState<number[]>([]);
  const [trim, setTrim] = useState(true);
  const [quoteStyle, setQuoteStyle] = useState<'minimal' | 'all' | 'none'>('minimal');
  const [headerCase, setHeaderCase] = useState<'preserve' | 'lower' | 'upper' | 'title'>('preserve');
  const [target, setTarget] = useState<Delimiter>(table.delimiter);

  const ordered = (() => {
    const base = (order ?? table.headers.map((_, index) => index)).filter(
      (index) => index >= 0 && index < table.headers.length
    );
    for (let index = 0; index < table.headers.length; index++) if (!base.includes(index)) base.push(index);
    return base;
  })();
  const active = ordered.filter((index) => !excluded.includes(index));

  const move = (index: number, direction: -1 | 1) => {
    const next = [...ordered];
    const at = next.indexOf(index);
    const target_ = at + direction;
    if (at < 0 || target_ < 0 || target_ >= next.length) return;
    [next[at], next[target_]] = [next[target_], next[at]];
    setOrder(next);
  };
  const toggleColumn = (index: number) =>
    setExcluded((previous) => (previous.includes(index) ? previous.filter((value) => value !== index) : [...previous, index]));

  const headers = active.map((index) => applyHeaderCase(table.headers[index] ?? `column_${index + 1}`, headerCase));
  const rows = table.rows.map((row) => active.map((index) => (trim ? (row[index] ?? '').trim() : (row[index] ?? ''))));
  const quoteCell = (value: string): string => {
    if (quoteStyle === 'all') return `"${value.replace(/"/g, '""')}"`;
    if (quoteStyle === 'none') return value;
    return escapeCsvCell(value, target);
  };
  const output = [headers, ...rows].map((row) => row.map(quoteCell).join(target)).join('\n');

  return (
    <div className="space-y-4">
      <Panel title="Column order" description="Reorder with the arrows, untick to leave a column out of the export.">
        <ul className="flex flex-wrap gap-1.5">
          {ordered.map((index, position) => {
            const included = !excluded.includes(index);
            return (
              <li
                key={index}
                className={`flex items-center gap-1 rounded-md border px-1.5 py-1 text-[11px] ${
                  included
                    ? 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-primary)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 text-[var(--text-muted)] line-through'
                }`}
              >
                <input
                  type="checkbox"
                  checked={included}
                  onChange={() => toggleColumn(index)}
                  aria-label={`Include ${table.headers[index] ?? `column_${index + 1}`}`}
                  className="h-3 w-3 accent-[var(--accent)]"
                />
                <span className="max-w-[11rem] truncate" title={table.headers[index]}>
                  {truncate(table.headers[index] || `column_${index + 1}`, 20)}
                </span>
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  disabled={position === 0}
                  aria-label={`Move ${table.headers[index]} earlier`}
                  className="lk-interactive rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                >
                  <ArrowUp className="h-3 w-3" />
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  disabled={position === ordered.length - 1}
                  aria-label={`Move ${table.headers[index]} later`}
                  className="lk-interactive rounded p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)] disabled:opacity-30"
                >
                  <ArrowDown className="h-3 w-3" />
                </button>
              </li>
            );
          })}
        </ul>
      </Panel>

      <Panel title="Formatting rules">
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField<'preserve' | 'lower' | 'upper' | 'title'>
            label="Header casing"
            value={headerCase}
            onChange={setHeaderCase}
            options={[
              { id: 'preserve', label: 'Preserve as written' },
              { id: 'lower', label: 'lowercase' },
              { id: 'upper', label: 'UPPERCASE' },
              { id: 'title', label: 'Title Case' },
            ]}
          />
          <SelectField<'minimal' | 'all' | 'none'>
            label="Quote style"
            value={quoteStyle}
            onChange={setQuoteStyle}
            options={[
              { id: 'minimal', label: 'Minimal (only when required)' },
              { id: 'all', label: 'Quote every cell' },
              { id: 'none', label: 'No quoting (may break rows)' },
            ]}
          />
          <SelectField<Delimiter>
            label="Output delimiter"
            value={target}
            onChange={(value) => setTarget(value as Delimiter)}
            options={TARGET_DELIMITERS}
          />
          <div className="flex items-end">
            <Toggle label="Trim cell whitespace" checked={trim} onChange={setTrim} />
          </div>
        </div>
      </Panel>

      <Panel
        title="Formatted preview"
        description={`${rows.length} rows · ${headers.length} of ${table.headers.length} columns exported.`}
        actions={
          <ExportButton
            content={output}
            name={`${baseName}-formatted.csv`}
            mime="text/csv;charset=utf-8"
            disabled={headers.length === 0}
          />
        }
      >
        <DataTable headers={headers} rows={rows} maxHeight={360} emptyLabel="Every column is excluded." />
      </Panel>
    </div>
  );
};

export const MergePanel: React.FC<{ table: CsvTable; baseName: string }> = ({ table, baseName }) => {
  const [selected, setSelected] = useState<number[]>([]);
  const [separator, setSeparator] = useState(' ');
  const [name, setName] = useState('');
  const canMerge = selected.length >= 2;
  const autoName = selected.map((index) => table.headers[index]).join('_') || 'merged';
  const finalName = name.trim() || autoName;
  const merged = canMerge ? mergeColumns(table, selected, separator, finalName) : null;

  const toggle = (index: number) =>
    setSelected((previous) =>
      previous.includes(index) ? previous.filter((value) => value !== index) : [...previous, index]
    );

  return (
    <div className="space-y-4">
      <Panel title="Columns to merge" description="Pick two or more columns; they are joined left to right in column order.">
        <div className="flex flex-wrap gap-1.5">
          {table.headers.map((header, index) => {
            const active = selected.includes(index);
            return (
              <button
                key={`${header}-${index}`}
                type="button"
                aria-pressed={active}
                onClick={() => toggle(index)}
                className={`lk-interactive max-w-[15rem] truncate rounded-md border px-2 py-1 text-[11px] font-medium ${
                  active
                    ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {truncate(header || `column_${index + 1}`, 22)}
              </button>
            );
          })}
        </div>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <TextField label="Separator" value={separator} onChange={setSeparator} placeholder="space" hint="Inserted between each merged value; empty values are skipped." />
          <TextField label="New column name" value={name} onChange={setName} placeholder={autoName} hint={`Defaults to “${autoName}”.`} />
        </div>
        {!canMerge && (
          <div className="mt-3">
            <Callout tone="warn">Select at least two columns to merge.</Callout>
          </div>
        )}
      </Panel>

      <Panel
        title="Merged result"
        description={merged ? `${selected.length} columns collapsed into “${finalName}”.` : 'Waiting for a selection.'}
        actions={
          <ExportButton
            content={merged ? toCsv(merged, table.delimiter) : ''}
            name={`${baseName}-merged.csv`}
            mime="text/csv;charset=utf-8"
            disabled={!merged}
          />
        }
      >
        {merged ? (
          <DataTable headers={merged.headers} rows={merged.rows} maxHeight={360} showIndex emphasizeColumns={[Math.min(...selected)]} />
        ) : (
          <p className="text-xs text-[var(--text-secondary)]">The preview appears as soon as two columns are chosen.</p>
        )}
      </Panel>
    </div>
  );
};

export const MissingPanel: React.FC<{ table: CsvTable; baseName: string }> = ({ table, baseName }) => {
  const [showWorstRows, setShowWorstRows] = useState(true);
  const total = table.rows.length;
  const stats = table.headers.map((header, index) => {
    const missing = table.rows.filter((row) => (row[index] ?? '').trim() === '').length;
    return { index, name: header || `column_${index + 1}`, missing, pct: total === 0 ? 0 : missing / total };
  });
  const totalMissing = stats.reduce((sum, entry) => sum + entry.missing, 0);
  const totalCells = total * table.headers.length;
  const worstRows = table.rows
    .map((row, index) => ({ row, index: index + 1, missing: row.filter((cell) => cell.trim() === '').length }))
    .filter((entry) => entry.missing > 0)
    .sort((a, b) => b.missing - a.missing)
    .slice(0, 15);
  const report = ['Column,Missing,Total,Share', ...stats.map((entry) => `${escapeCsvCell(entry.name, ',')},${entry.missing},${total},${(entry.pct * 100).toFixed(2)}%`)].join('\n');

  return (
    <div className="space-y-4">
      <Panel
        title="Missing values"
        description={`${formatPercent(totalCells === 0 ? 0 : totalMissing / totalCells, 2)} of all cells are blank.`}
        actions={<ExportButton content={report} name={`${baseName}-missing.csv`} mime="text/csv;charset=utf-8" label="Report CSV" />}
      >
        <div className="flex h-9 w-full overflow-hidden rounded-md border border-[var(--border-subtle)]" role="img" aria-label="Missing-value heat strip by column">
          {stats.map((entry) => (
            <div
              key={entry.index}
              className="min-w-[3px] flex-1 border-r border-[var(--bg-surface)] last:border-r-0"
              style={{ backgroundColor: `color-mix(in srgb, var(--danger) ${Math.round(entry.pct * 100)}%, var(--bg-canvas))` }}
              title={`${entry.name}: ${entry.missing} missing of ${total} (${formatPercent(entry.pct, 1)})`}
            />
          ))}
        </div>
        <div className="mt-2 flex items-center justify-between text-[10px] text-[var(--text-muted)]">
          <span>0% missing</span>
          <span className="mx-3 h-1.5 flex-1 rounded-full" style={{ background: 'linear-gradient(to right, var(--bg-canvas), var(--danger))' }} />
          <span>100% missing</span>
        </div>
        <div className="mt-2 flex flex-wrap gap-1">
          {stats.map((entry) => (
            <span key={entry.index} className="max-w-[13rem] truncate rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]" title={`${entry.name}: ${formatPercent(entry.pct, 1)}`}>
              {truncate(entry.name, 16)} <span className="font-mono text-[var(--text-muted)]">{formatPercent(entry.pct, 0)}</span>
            </span>
          ))}
        </div>
      </Panel>

      <Panel title="Per-column report">
        <DataTable
          headers={['Column', 'Missing', 'Share of rows', 'Filled']}
          rows={stats.map((entry) => [entry.name, String(entry.missing), formatPercent(entry.pct, 2), String(total - entry.missing)])}
          maxHeight={320}
          emphasizeColumns={[1, 2]}
          emptyLabel="No columns."
        />
      </Panel>

      <Panel title="Rows with the most holes" description={worstRows.length === 0 ? 'No row has a blank cell.' : `Top ${worstRows.length} of ${total} rows, sorted by missing field count.`}>
        <Toggle label="Show the worst rows" checked={showWorstRows} onChange={setShowWorstRows} />
        {showWorstRows && (
          <div className="mt-3">
            <DataTable
              headers={['Row', 'Missing fields', ...table.headers]}
              rows={worstRows.map((entry) => [String(entry.index), String(entry.missing), ...entry.row])}
              maxHeight={300}
              emptyLabel="Every row is complete."
            />
          </div>
        )}
      </Panel>
    </div>
  );
};

export const SortFilterPanel: React.FC<{ table: CsvTable; baseName: string }> = ({ table, baseName }) => {
  const [sortKey, setSortKey] = useState('');
  const [direction, setDirection] = useState<'asc' | 'desc'>('asc');
  const [numericAware, setNumericAware] = useState(true);
  const [filterKey, setFilterKey] = useState('');
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'contains' | 'equals' | 'regex'>('contains');

  const sortIndex = resolveIndex(sortKey, table.headers, 0);
  const filterIndex = resolveIndex(filterKey, table.headers, 0);

  const result = useMemo(() => {
    try {
      const filtered = query.trim() === '' ? table : filterTable(table, filterIndex, query, filterMode);
      return { table: sortTable(filtered, sortIndex, direction, numericAware), error: '' };
    } catch (error) {
      return { table, error: error instanceof Error ? error.message : 'Filter failed.' };
    }
  }, [table, filterIndex, query, filterMode, sortIndex, direction, numericAware]);

  const sortName = table.headers[sortIndex] || `column_${sortIndex + 1}`;
  const filterName = table.headers[filterIndex] || `column_${filterIndex + 1}`;

  return (
    <div className="space-y-4">
      <Panel title="Sort & filter rules">
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label="Sort by column" value={String(sortIndex)} onChange={setSortKey} options={columnOptions(table.headers)} />
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">Direction</span>
            <Segmented<'asc' | 'desc'>
              value={direction}
              onChange={setDirection}
              options={[
                { id: 'asc', label: 'Ascending' },
                { id: 'desc', label: 'Descending' },
              ]}
              ariaLabel="Sort direction"
            />
            <div className="pt-1">
              <Toggle label="Numeric-aware sorting" hint="2 sorts before 10 instead of after it." checked={numericAware} onChange={setNumericAware} />
            </div>
          </div>
          <SelectField label="Filter on column" value={String(filterIndex)} onChange={setFilterKey} options={columnOptions(table.headers)} />
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">Filter mode</span>
            <Segmented<'contains' | 'equals' | 'regex'>
              value={filterMode}
              onChange={setFilterMode}
              options={[
                { id: 'contains', label: 'Contains' },
                { id: 'equals', label: 'Equals' },
                { id: 'regex', label: 'Regex' },
              ]}
              ariaLabel="Filter mode"
            />
          </div>
        </div>
        <div className="mt-3">
          <TextField
            label="Filter query"
            value={query}
            onChange={setQuery}
            placeholder={filterMode === 'regex' ? 'e\\.g\\. ^(Ada|Grace)$' : 'leave empty to keep every row'}
            hint={`Applied to “${filterName}”${filterMode === 'regex' ? ' as a case-insensitive regular expression' : ''}.`}
          />
        </div>
        {result.error !== '' && (
          <div className="mt-3">
            <Callout tone="danger">{result.error}</Callout>
          </div>
        )}
      </Panel>

      <Panel title="Result" description={`Sorted by “${sortName}” ${direction === 'asc' ? 'ascending' : 'descending'}.`}>
        <StatGrid
          columns={4}
          items={[
            { label: 'Rows in', value: String(table.rows.length) },
            { label: 'Rows matched', value: String(result.table.rows.length) },
            { label: 'Rows filtered out', value: String(table.rows.length - result.table.rows.length) },
            { label: 'Sort mode', value: numericAware ? 'numeric' : 'text' },
          ]}
        />
      </Panel>

      <Panel
        title="Filtered preview"
        actions={
          <ExportButton
            content={toCsv(result.table, table.delimiter)}
            name={`${baseName}-filtered.csv`}
            mime="text/csv;charset=utf-8"
          />
        }
      >
        <DataTable headers={table.headers} rows={result.table.rows} maxHeight={380} showIndex emptyLabel="No row matches this filter." emphasizeColumns={[filterIndex]} />
      </Panel>
    </div>
  );
};

export const SplitPanel: React.FC<{ table: CsvTable; baseName: string }> = ({ table, baseName }) => {
  const [columnKey, setColumnKey] = useState('');
  const [separator, setSeparator] = useState(',');
  const [leftName, setLeftName] = useState('');
  const [rightName, setRightName] = useState('');
  const index = resolveIndex(columnKey, table.headers, 0);
  const sourceName = table.headers[index] || `column_${index + 1}`;
  const splitter = separator === '' ? ',' : separator;
  const first = leftName.trim() || `${sourceName}_1`;
  const second = rightName.trim() || `${sourceName}_2`;
  const result = splitColumn(table, index, splitter, [first, second] as [string, string]);
  const matched = table.rows.filter((row) => (row[index] ?? '').includes(splitter)).length;

  return (
    <div className="space-y-4">
      <Panel title="Split settings" description="Everything before the first separator goes to the first column; the rest stays in the second.">
        <div className="grid gap-3 sm:grid-cols-2">
          <SelectField label="Column to split" value={String(index)} onChange={setColumnKey} options={columnOptions(table.headers)} />
          <TextField label="Separator" value={separator} onChange={setSeparator} placeholder="," hint="Literal text, not a regular expression." />
          <TextField label="First column name" value={leftName} onChange={setLeftName} placeholder={`${sourceName}_1`} />
          <TextField label="Second column name" value={rightName} onChange={setRightName} placeholder={`${sourceName}_2`} />
        </div>
        <p className="mt-2 text-[11px] text-[var(--text-muted)]">
          {matched} of {table.rows.length} rows contain “{splitter}” in “{sourceName}”. Rows without it keep their whole value
          in “{first}”.
        </p>
      </Panel>

      <Panel
        title="Split preview"
        description={`${table.headers.length} columns became ${result.headers.length}.`}
        actions={<ExportButton content={toCsv(result, table.delimiter)} name={`${baseName}-split.csv`} mime="text/csv;charset=utf-8" />}
      >
        <DataTable headers={result.headers} rows={result.rows} maxHeight={380} showIndex emphasizeColumns={[index, index + 1]} />
      </Panel>
    </div>
  );
};

export const StudioPanel: React.FC<{ table: CsvTable; baseName: string }> = ({ table, baseName }) => {
  const [cleanOn, setCleanOn] = useState(true);
  const [trim, setTrim] = useState(true);
  const [dropEmptyRows, setDropEmptyRows] = useState(true);
  const [dedupeOn, setDedupeOn] = useState(true);
  const [dedupeKeys, setDedupeKeys] = useState<number[] | null>(null);
  const [sortOn, setSortOn] = useState(true);
  const [sortKey, setSortKey] = useState('');
  const [direction, setDirection] = useState<'asc' | 'desc'>('asc');
  const [filterOn, setFilterOn] = useState(false);
  const [filterKey, setFilterKey] = useState('');
  const [query, setQuery] = useState('');
  const [filterMode, setFilterMode] = useState<'contains' | 'equals' | 'regex'>('contains');
  const [exportFormat, setExportFormat] = useState<'csv' | 'json'>('csv');

  const allKeys = table.headers.map((_, index) => index);
  const keys = (dedupeKeys ?? allKeys).filter((index) => index < table.headers.length);
  const sortIndex = resolveIndex(sortKey, table.headers, 0);
  const filterIndex = resolveIndex(filterKey, table.headers, 0);

  const pipeline = useMemo(() => {
    const steps: { label: string; rows: number }[] = [{ label: 'Parsed input', rows: table.rows.length }];
    let working = table;
    if (cleanOn) {
      working = cleanTable(working, { trim, dropEmptyRows, fillEmpty: '', normaliseHeaders: false });
      working = { ...working, headers: normaliseHeaderList(working.headers) };
      steps.push({ label: 'Clean — trim, drop blank rows, unique headers', rows: working.rows.length });
    }
    if (dedupeOn) {
      if (keys.length === 0) {
        steps.push({ label: 'Dedupe skipped — no key columns selected', rows: working.rows.length });
      } else {
        const result = dedupeRows(working, keys);
        working = result.table;
        steps.push({ label: `Dedupe on ${keys.length} key ${keys.length === 1 ? 'column' : 'columns'}`, rows: working.rows.length });
      }
    }
    if (sortOn) {
      working = sortTable(working, sortIndex, direction, true);
      steps.push({ label: `Sort by ${table.headers[sortIndex] || `column_${sortIndex + 1}`} (${direction})`, rows: working.rows.length });
    }
    if (filterOn && query.trim() !== '') {
      try {
        working = filterTable(working, filterIndex, query, filterMode);
        steps.push({ label: `Filter ${table.headers[filterIndex] || `column_${filterIndex + 1}`} ${filterMode}`, rows: working.rows.length });
      } catch {
        steps.push({ label: 'Filter — invalid regular expression, skipped', rows: working.rows.length });
      }
    }
    return { table: working, steps };
  }, [table, cleanOn, trim, dropEmptyRows, dedupeOn, keys, sortOn, sortIndex, direction, filterOn, query, filterMode, filterIndex]);

  const output = exportFormat === 'csv' ? toCsv(pipeline.table, ',') : JSON.stringify(tableToObjects(pipeline.table), null, 2);
  const filename = `${baseName}.${exportFormat}`;

  return (
    <div className="space-y-4">
      <Panel title="Operation stack" description="Operations run in this order every time you change a setting.">
        <div className="grid gap-3 sm:grid-cols-2">
          <Toggle label="1 · Clean rows" hint="Trim cells, drop blank rows, make headers unique." checked={cleanOn} onChange={setCleanOn} />
          <Toggle label="2 · Remove duplicates" hint="Uses the key columns below." checked={dedupeOn} onChange={setDedupeOn} />
          <Toggle label="3 · Sort" hint="Numeric-aware, applied after cleaning." checked={sortOn} onChange={setSortOn} />
          <Toggle label="4 · Filter" hint="Applied last, before export." checked={filterOn} onChange={setFilterOn} />
        </div>
      </Panel>

      <Panel title="Operation settings">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Clean</p>
            <Toggle label="Trim whitespace" checked={trim} onChange={setTrim} />
            <Toggle label="Drop empty rows" checked={dropEmptyRows} onChange={setDropEmptyRows} />
          </div>
          <div className="space-y-2 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--text-muted)]">Dedupe keys</p>
            <div className="flex flex-wrap gap-1">
              {table.headers.map((header, index) => {
                const active = keys.includes(index);
                return (
                  <button
                    key={`${header}-${index}`}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      setDedupeKeys(active ? keys.filter((value) => value !== index) : [...keys, index].sort((a, b) => a - b))
                    }
                    className={`lk-interactive max-w-[11rem] truncate rounded border px-1.5 py-0.5 text-[10px] ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)]'
                    }`}
                  >
                    {truncate(header || `column_${index + 1}`, 16)}
                  </button>
                );
              })}
            </div>
          </div>
          <SelectField label="Sort column" value={String(sortIndex)} onChange={setSortKey} options={columnOptions(table.headers)} />
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">Sort direction</span>
            <Segmented<'asc' | 'desc'>
              value={direction}
              onChange={setDirection}
              options={[
                { id: 'asc', label: 'Ascending' },
                { id: 'desc', label: 'Descending' },
              ]}
              ariaLabel="Studio sort direction"
            />
          </div>
          <SelectField label="Filter column" value={String(filterIndex)} onChange={setFilterKey} options={columnOptions(table.headers)} />
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">Filter mode</span>
            <Segmented<'contains' | 'equals' | 'regex'>
              value={filterMode}
              onChange={setFilterMode}
              options={[
                { id: 'contains', label: 'Contains' },
                { id: 'equals', label: 'Equals' },
                { id: 'regex', label: 'Regex' },
              ]}
              ariaLabel="Studio filter mode"
            />
          </div>
        </div>
        <div className="mt-3">
          <TextField label="Filter query" value={query} onChange={setQuery} placeholder="leave empty to skip filtering" />
        </div>
      </Panel>

      <Panel title="Pipeline" description="Row counts after each active step.">
        <ol className="space-y-1.5">
          {pipeline.steps.map((step, index) => (
            <li
              key={`${step.label}-${index}`}
              className="flex items-center justify-between gap-3 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px]"
            >
              <span className="flex min-w-0 items-center gap-2">
                <span className="font-mono text-[var(--text-muted)]">{index}</span>
                <span className="truncate text-[var(--text-primary)]" title={step.label}>{step.label}</span>
              </span>
              <span className="shrink-0 font-mono text-[var(--text-secondary)] tabular-nums">{step.rows} rows</span>
            </li>
          ))}
        </ol>
      </Panel>

      <Panel
        title="Final preview"
        description={`${pipeline.table.rows.length} rows, ${pipeline.table.headers.length} columns — exporting as ${exportFormat.toUpperCase()}.`}
        actions={
          <div className="flex items-center gap-2">
            <Segmented<'csv' | 'json'>
              value={exportFormat}
              onChange={setExportFormat}
              options={[
                { id: 'csv', label: 'CSV' },
                { id: 'json', label: 'JSON' },
              ]}
              ariaLabel="Studio export format"
              size="sm"
            />
            <ExportButton content={output} name={filename} mime={exportFormat === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8'} />
          </div>
        }
      >
        <DataTable headers={pipeline.table.headers} rows={pipeline.table.rows} maxHeight={380} showIndex emptyLabel="The pipeline removed every row." />
      </Panel>
    </div>
  );
};

function nestKeys(record: Record<string, string>): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    const parts = key.split('.').filter((part) => part !== '');
    if (parts.length <= 1) {
      result[key] = value;
      continue;
    }
    let cursor = result;
    parts.forEach((part, index) => {
      if (index === parts.length - 1) {
        cursor[part] = value;
        return;
      }
      const next = cursor[part];
      if (typeof next === 'object' && next !== null && !Array.isArray(next)) {
        cursor = next as Record<string, unknown>;
      } else {
        const created: Record<string, unknown> = {};
        cursor[part] = created;
        cursor = created;
      }
    });
  }
  return result;
}

export const CsvToJsonPanel: React.FC<{ table: CsvTable; baseName: string }> = ({ table, baseName }) => {
  const [pretty, setPretty] = useState(true);
  const [dotPaths, setDotPaths] = useState(false);
  const objects = useMemo(
    () => tableToObjects(table).map((record) => (dotPaths ? nestKeys(record) : record)),
    [table, dotPaths]
  );
  const output = JSON.stringify(objects, null, pretty ? 2 : undefined);
  const nestedKeys = table.headers.filter((header) => header.includes('.'));

  return (
    <div className="space-y-4">
      <Panel title="JSON options">
        <div className="flex flex-wrap items-center gap-6">
          <Toggle label="Pretty print" hint="Two-space indentation." checked={pretty} onChange={setPretty} />
          <Toggle
            label="Nest dot-path keys"
            hint="header.sub becomes { header: { sub: … } }."
            checked={dotPaths}
            onChange={setDotPaths}
          />
        </div>
        {dotPaths && nestedKeys.length === 0 && (
          <div className="mt-3">
            <Callout tone="info">No header contains a dot, so every key stays flat.</Callout>
          </div>
        )}
      </Panel>

      <Panel
        title="JSON output"
        description={`${objects.length} objects · ${table.headers.length} keys per object${dotPaths ? ` · ${nestedKeys.length} dot-path headers` : ''}.`}
        actions={<ExportButton content={output} name={`${baseName}.json`} mime="application/json;charset=utf-8" />}
      >
        <CodeBlock code={output || '[]'} label="JSON" maxHeight={420} />
      </Panel>

      <Panel title="Source rows">
        <DataTable headers={table.headers} rows={table.rows} maxHeight={280} showIndex />
      </Panel>
    </div>
  );
};

export const CsvValidatorPanel: React.FC<{ table: CsvTable; text: string; delimiter: Delimiter | 'auto' }> = ({
  table,
  text,
  delimiter,
}) => {
  const issues = useMemo(() => {
    const list: { line: number; severity: 'error' | 'warning'; message: string }[] = [];
    for (const error of table.errors) list.push({ line: error.line, severity: 'error', message: error.message });
    const raw = parseCsv(text, { delimiter, hasHeader: false });
    const headerCells = raw.rows[0] ?? [];
    headerCells.forEach((cell, index) => {
      if (cell.trim() === '') list.push({ line: 1, severity: 'warning', message: `Header cell ${index + 1} is empty.` });
    });
    const headerCounts = new Map<string, number>();
    for (const header of table.headers) headerCounts.set(header, (headerCounts.get(header) ?? 0) + 1);
    for (const [header, count] of headerCounts) {
      if (count > 1) list.push({ line: 1, severity: 'error', message: `Duplicate header “${header}” appears ${count} times.` });
    }
    return list.sort((a, b) => a.line - b.line || a.message.localeCompare(b.message));
  }, [table, text, delimiter]);

  const report = toCsv(
    {
      headers: ['line', 'severity', 'message'],
      rows: issues.map((issue) => [String(issue.line), issue.severity, issue.message]),
    },
    ','
  );
  const errors = issues.filter((issue) => issue.severity === 'error').length;
  const warnings = issues.length - errors;
  const quoteErrors = table.errors.filter((error) => error.message.includes('Unterminated')).length;
  const widthErrors = table.errors.filter((error) => error.message.includes('cells')).length;

  return (
    <div className="space-y-4">
      <Panel title="Validation summary" description={`Parsed with the ${delimiterLabel(table.delimiter)} delimiter.`}>
        <StatGrid
          columns={4}
          items={[
            { label: 'Issues', value: String(issues.length) },
            { label: 'Errors', value: String(errors) },
            { label: 'Warnings', value: String(warnings) },
            { label: 'Rows parsed', value: String(table.rows.length) },
          ]}
        />
        <div className="mt-3 grid gap-2 sm:grid-cols-3">
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px]">
            <span className="block text-[var(--text-muted)]">Quote problems</span>
            <span className="font-mono text-[var(--text-primary)]">{quoteErrors}</span>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px]">
            <span className="block text-[var(--text-muted)]">Column-count mismatches</span>
            <span className="font-mono text-[var(--text-primary)]">{widthErrors}</span>
          </div>
          <div className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px]">
            <span className="block text-[var(--text-muted)]">Columns detected</span>
            <span className="font-mono text-[var(--text-primary)]">{table.headers.length}</span>
          </div>
        </div>
      </Panel>

      {issues.length === 0 ? (
        <Callout tone="info">
          No structural problems found: every row has {table.headers.length} cells, quotes are balanced, and header names are
          unique.
        </Callout>
      ) : (
        <Panel
          title="Issues by line"
          actions={<ExportButton content={report} name="validation-issues.csv" mime="text/csv;charset=utf-8" label="Report CSV" />}
        >
          <DataTable
            headers={['Line', 'Severity', 'Message']}
            rows={issues.map((issue) => [String(issue.line), issue.severity, issue.message])}
            maxHeight={360}
            showIndex={false}
            emptyLabel="No issues."
            previewLimit={500}
          />
        </Panel>
      )}

      <Panel title="Parsed rows" description="What the parser actually produced, including repaired cells.">
        <DataTable headers={table.headers} rows={table.rows} maxHeight={320} showIndex />
      </Panel>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* JSON helpers                                                        */
/* ------------------------------------------------------------------ */

export interface JsonProblem {
  message: string;
  line: number;
  column: number;
  snippet: string;
  caret: string;
}

export type JsonParseResult = { ok: true; value: unknown } | { ok: false; problem: JsonProblem };

function locateJsonError(text: string, message: string): JsonProblem {
  let line = 1;
  let column = 1;
  const positionMatch = /at position (\d+)/.exec(message);
  const lineColumnMatch = /line (\d+) column (\d+)/.exec(message);
  if (positionMatch) {
    const position = Number(positionMatch[1]);
    const before = text.slice(0, position).split('\n');
    line = before.length;
    column = before[before.length - 1].length + 1;
  } else if (lineColumnMatch) {
    line = Number(lineColumnMatch[1]);
    column = Number(lineColumnMatch[2]);
  }
  const rawLine = (text.split('\n')[line - 1] ?? '').replace(/\t/g, '  ');
  const start = Math.max(0, column - 1 - 40);
  return {
    message: message.replace(/^JSON\.parse:\s*/, ''),
    line,
    column,
    snippet: rawLine.slice(start, start + 160),
    caret: `${' '.repeat(Math.max(0, column - 1 - start))}^`,
  };
}

export function parseJsonAt(text: string): JsonParseResult {
  try {
    return { ok: true, value: JSON.parse(text) as unknown };
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid JSON.';
    return { ok: false, problem: locateJsonError(text, message) };
  }
}

export function jsonType(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'object') return 'object';
  return typeof value;
}

export function countJsonNodes(value: unknown): number {
  if (Array.isArray(value)) return 1 + value.reduce<number>((total, child) => total + countJsonNodes(child), 0);
  if (isRecord(value)) return 1 + Object.values(value).reduce<number>((total, child) => total + countJsonNodes(child), 0);
  return 1;
}

export function jsonDepth(value: unknown): number {
  if (Array.isArray(value)) {
    let deepest = 0;
    for (const child of value) deepest = Math.max(deepest, jsonDepth(child));
    return deepest + 1;
  }
  if (isRecord(value)) {
    let deepest = 0;
    for (const child of Object.values(value)) deepest = Math.max(deepest, jsonDepth(child));
    return deepest + 1;
  }
  return 1;
}

export function jsonStats(value: unknown): { type: string; nodes: number; depth: number; keys: number } {
  return {
    type: jsonType(value),
    nodes: countJsonNodes(value),
    depth: jsonDepth(value),
    keys: isRecord(value) ? Object.keys(value).length : Array.isArray(value) ? value.length : 0,
  };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/* ------------------------------------------------------------------ */
/* JSON string escaping                                                */
/* ------------------------------------------------------------------ */

export function escapeJsonString(text: string): string {
  return JSON.stringify(text);
}

export function unescapeJsonString(input: string): string {
  const trimmed = input.trim();
  const literal = /^"[\s\S]*"$/.test(trimmed) ? trimmed : `"${trimmed}"`;
  try {
    const parsed = JSON.parse(literal) as unknown;
    if (typeof parsed === 'string') return parsed;
  } catch {
    // Fall through to a forgiving manual decode for partially escaped input.
  }
  return trimmed
    .replace(/\\u([0-9a-fA-F]{4})/g, (_match, hex: string) => String.fromCharCode(Number.parseInt(hex, 16)))
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, '\t')
    .replace(/\\b/g, '\b')
    .replace(/\\f/g, '\f')
    .replace(/\\"/g, '"')
    .replace(/\\\//g, '/')
    .replace(/\\\\/g, '\\');
}

/* ------------------------------------------------------------------ */
/* Key ordering, flatten / unflatten                                   */
/* ------------------------------------------------------------------ */

export function sortJsonKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map((child) => sortJsonKeys(child));
  if (isRecord(value)) {
    const entries = Object.entries(value).sort(([left], [right]) => left.localeCompare(right));
    return Object.fromEntries(entries.map(([key, child]) => [key, sortJsonKeys(child)]));
  }
  return value;
}

export interface FlatEntry {
  path: string;
  value: unknown;
}

export function flattenJsonEntries(value: unknown, prefix = '', out: FlatEntry[] = []): FlatEntry[] {
  if (Array.isArray(value)) {
    if (value.length === 0) {
      out.push({ path: prefix || '$', value: [] });
      return out;
    }
    value.forEach((child, index) => classifyFlat(child, prefix ? `${prefix}[${index}]` : `[${index}]`, out));
    return out;
  }
  if (isRecord(value)) {
    const keys = Object.keys(value);
    if (keys.length === 0) {
      out.push({ path: prefix || '$', value: {} });
      return out;
    }
    for (const key of keys) classifyFlat(value[key], prefix ? `${prefix}.${key}` : key, out);
    return out;
  }
  out.push({ path: prefix || '$', value });
  return out;
}

function classifyFlat(value: unknown, path: string, out: FlatEntry[]): void {
  flattenJsonEntries(value, path, out);
}

export function flattenJson(value: unknown): Record<string, unknown> {
  return Object.fromEntries(flattenJsonEntries(value).map((entry) => [entry.path, entry.value]));
}

type FlatToken = string | number;

function parseFlatTokens(path: string): FlatToken[] {
  const tokens: FlatToken[] = [];
  const clean = path.trim().replace(/^\$\.?/, '');
  let index = 0;
  while (index < clean.length) {
    const char = clean[index];
    if (char === '.') {
      index++;
      continue;
    }
    if (char === '[') {
      const close = clean.indexOf(']', index);
      if (close === -1) {
        tokens.push(clean.slice(index));
        break;
      }
      const inner = clean.slice(index + 1, close).trim();
      tokens.push(/^\d+$/.test(inner) ? Number(inner) : inner.replace(/^['"]|['"]$/g, ''));
      index = close + 1;
      continue;
    }
    const start = index;
    while (index < clean.length && clean[index] !== '.' && clean[index] !== '[') index++;
    const key = clean.slice(start, index);
    if (key !== '') tokens.push(key);
  }
  return tokens;
}

export function unflattenJson(record: Record<string, unknown>): unknown {
  const paths = Object.keys(record);
  const firstTokens = parseFlatTokens(paths[0] ?? '');
  const root: Record<string, unknown> | unknown[] = typeof firstTokens[0] === 'number' ? [] : {};
  for (const path of paths) {
    const tokens = parseFlatTokens(path);
    if (tokens.length === 0) continue;
    let cursor: Record<string, unknown> | unknown[] = root;
    for (let position = 0; position < tokens.length; position++) {
      const token = tokens[position];
      const last = position === tokens.length - 1;
      if (Array.isArray(cursor)) {
        const slot = typeof token === 'number' ? token : Number(token);
        if (!Number.isInteger(slot) || slot < 0) break;
        if (last) {
          cursor[slot] = record[path];
          break;
        }
        const next = tokens[position + 1];
        let child = cursor[slot];
        if (typeof child !== 'object' || child === null) {
          child = typeof next === 'number' ? [] : {};
          cursor[slot] = child;
        }
        cursor = child as Record<string, unknown> | unknown[];
      } else {
        const key = String(token);
        if (last) {
          cursor[key] = record[path];
          break;
        }
        const next = tokens[position + 1];
        let child = cursor[key];
        if (typeof child !== 'object' || child === null) {
          child = typeof next === 'number' ? [] : {};
          cursor[key] = child;
        }
        cursor = child as Record<string, unknown> | unknown[];
      }
    }
  }
  return root;
}

/* ------------------------------------------------------------------ */
/* JSON path queries                                                   */
/* ------------------------------------------------------------------ */

export type JsonPathToken = { kind: 'key'; key: string } | { kind: 'index'; index: number } | { kind: 'wildcard' };

export interface JsonPathMatch {
  path: string;
  value: unknown;
}

export function parseJsonPath(path: string): JsonPathToken[] {
  const source = path.trim();
  const tokens: JsonPathToken[] = [];
  let index = source.startsWith('$') ? 1 : 0;
  while (index < source.length) {
    const char = source[index];
    if (char === '.') {
      index++;
      if (source[index] === '*') {
        tokens.push({ kind: 'wildcard' });
        index++;
        continue;
      }
      const start = index;
      while (index < source.length && source[index] !== '.' && source[index] !== '[') index++;
      const key = source.slice(start, index);
      if (key !== '') tokens.push({ kind: 'key', key });
      continue;
    }
    if (char === '[') {
      const close = source.indexOf(']', index);
      if (close === -1) throw new Error('Unclosed “[" in the JSON path.');
      const inner = source.slice(index + 1, close).trim();
      if (inner === '*') tokens.push({ kind: 'wildcard' });
      else if (/^-?\d+$/.test(inner)) tokens.push({ kind: 'index', index: Number(inner) });
      else tokens.push({ kind: 'key', key: inner.replace(/^['"]|['"]$/g, '') });
      index = close + 1;
      continue;
    }
    const start = index;
    while (index < source.length && source[index] !== '.' && source[index] !== '[') index++;
    const key = source.slice(start, index);
    if (key !== '') tokens.push({ kind: 'key', key });
  }
  return tokens;
}

export function evaluateJsonPath(root: unknown, tokens: JsonPathToken[]): JsonPathMatch[] {
  let matches: JsonPathMatch[] = [{ path: '$', value: root }];
  for (const token of tokens) {
    const next: JsonPathMatch[] = [];
    for (const match of matches) {
      if (token.kind === 'wildcard') {
        if (Array.isArray(match.value)) {
          match.value.forEach((child, index) => next.push({ path: `${match.path}[${index}]`, value: child }));
        } else if (isRecord(match.value)) {
          for (const [key, child] of Object.entries(match.value)) next.push({ path: `${match.path}.${key}`, value: child });
        }
        continue;
      }
      if (token.kind === 'key') {
        if (isRecord(match.value) && token.key in match.value) {
          next.push({ path: `${match.path}.${token.key}`, value: match.value[token.key] });
        }
        continue;
      }
      if (Array.isArray(match.value)) {
        const position = token.index < 0 ? match.value.length + token.index : token.index;
        if (position >= 0 && position < match.value.length) {
          next.push({ path: `${match.path}[${position}]`, value: match.value[position] });
        }
      }
    }
    matches = next;
    if (matches.length === 0) break;
  }
  return matches;
}

/* ------------------------------------------------------------------ */
/* JSON diff                                                           */
/* ------------------------------------------------------------------ */

export type JsonDiffKind = 'added' | 'removed' | 'changed';

export interface JsonDiffEntry {
  path: string;
  kind: JsonDiffKind;
  left: string;
  right: string;
}

function snippet(value: unknown): string {
  if (value === undefined) return '—';
  const encoded: unknown = JSON.stringify(value);
  return typeof encoded === 'string' ? encoded : String(value);
}

function deepEqual(left: unknown, right: unknown): boolean {
  if (Object.is(left, right)) return true;
  if (typeof left !== typeof right) return false;
  if (Array.isArray(left) && Array.isArray(right)) {
    return left.length === right.length && left.every((child, index) => deepEqual(child, right[index]));
  }
  if (isRecord(left) && isRecord(right)) {
    const leftKeys = Object.keys(left);
    const rightKeys = Object.keys(right);
    if (leftKeys.length !== rightKeys.length) return false;
    return leftKeys.every((key) => key in right && deepEqual(left[key], right[key]));
  }
  return false;
}

export function diffJson(left: unknown, right: unknown): JsonDiffEntry[] {
  const out: JsonDiffEntry[] = [];
  walkDiff(left, right, '$', out);
  return out;
}

function walkDiff(left: unknown, right: unknown, path: string, out: JsonDiffEntry[]): void {
  if (deepEqual(left, right)) return;
  if (Array.isArray(left) && Array.isArray(right)) {
    const length = Math.max(left.length, right.length);
    for (let index = 0; index < length; index++) {
      if (index >= left.length) out.push({ path: `${path}[${index}]`, kind: 'added', left: '—', right: snippet(right[index]) });
      else if (index >= right.length) out.push({ path: `${path}[${index}]`, kind: 'removed', left: snippet(left[index]), right: '—' });
      else walkDiff(left[index], right[index], `${path}[${index}]`, out);
    }
    return;
  }
  if (isRecord(left) && isRecord(right)) {
    const keys = [...new Set([...Object.keys(left), ...Object.keys(right)])].sort((a, b) => a.localeCompare(b));
    for (const key of keys) {
      const childPath = /^[A-Za-z_$][\w$]*$/.test(key) ? `${path}.${key}` : `${path}[${JSON.stringify(key)}]`;
      if (!(key in left)) out.push({ path: childPath, kind: 'added', left: '—', right: snippet(right[key]) });
      else if (!(key in right)) out.push({ path: childPath, kind: 'removed', left: snippet(left[key]), right: '—' });
      else walkDiff(left[key], right[key], childPath, out);
    }
    return;
  }
  out.push({ path, kind: 'changed', left: snippet(left), right: snippet(right) });
}

/* ------------------------------------------------------------------ */
/* JSON Schema (draft 2020-12)                                         */
/* ------------------------------------------------------------------ */

function stringFormat(value: string): string | undefined {
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return 'email';
  if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value)) return 'uuid';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(value)) return 'date-time';
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'date';
  if (/^https?:\/\/\S+$/.test(value)) return 'uri';
  return undefined;
}

export function inferJsonSchema(value: unknown): Record<string, unknown> {
  return {
    $schema: 'https://json-schema.org/draft/2020-12/schema',
    title: 'Generated schema',
    ...inferSchemaNode(value),
  };
}

function inferSchemaNode(value: unknown): Record<string, unknown> {
  if (value === null) return { type: 'null' };
  if (Array.isArray(value)) {
    if (value.length === 0) return { type: 'array', items: {} };
    return { type: 'array', items: mergeSchemas(value.map((child) => inferSchemaNode(child))) };
  }
  if (typeof value === 'string') {
    const format = stringFormat(value);
    return format ? { type: 'string', format } : { type: 'string' };
  }
  if (typeof value === 'number') return Number.isInteger(value) ? { type: 'integer' } : { type: 'number' };
  if (typeof value === 'boolean') return { type: 'boolean' };
  if (isRecord(value)) {
    const entries = Object.entries(value);
    return {
      type: 'object',
      properties: Object.fromEntries(entries.map(([key, child]) => [key, inferSchemaNode(child)])),
      required: entries.map(([key]) => key),
      additionalProperties: false,
    };
  }
  return {};
}

function mergeSchemas(schemas: Record<string, unknown>[]): Record<string, unknown> {
  if (schemas.length === 0) return {};
  const unique = new Map<string, Record<string, unknown>>();
  for (const schema of schemas) unique.set(JSON.stringify(schema), schema);
  const candidates = [...unique.values()];
  if (candidates.length === 1) return candidates[0];
  const allObjects = candidates.every((schema) => schema.type === 'object' && isRecord(schema.properties));
  if (!allObjects) return { anyOf: candidates };
  const propertyMaps = candidates.map((schema) => schema.properties as Record<string, Record<string, unknown>>);
  const keys = [...new Set(propertyMaps.flatMap((properties) => Object.keys(properties)))];
  const properties: Record<string, Record<string, unknown>> = {};
  for (const key of keys) {
    properties[key] = mergeSchemas(propertyMaps.filter((map) => key in map).map((map) => map[key]));
  }
  const keySets = propertyMaps.map((map) => new Set(Object.keys(map)));
  const required = [...keySets[0]].filter((key) => keySets.every((set) => set.has(key)));
  return { type: 'object', properties, required, additionalProperties: false };
}

/* ------------------------------------------------------------------ */
/* JSON → TypeScript                                                   */
/* ------------------------------------------------------------------ */

type TsShape =
  | { kind: 'primitive'; type: string }
  | { kind: 'array'; item: TsShape }
  | { kind: 'object'; props: { key: string; shape: TsShape; optional: boolean }[] };

function inferShape(value: unknown): TsShape {
  if (value === null) return { kind: 'primitive', type: 'null' };
  if (Array.isArray(value)) {
    if (value.length === 0) return { kind: 'array', item: { kind: 'primitive', type: 'unknown' } };
    let merged = inferShape(value[0]);
    for (let index = 1; index < value.length; index++) merged = mergeShape(merged, inferShape(value[index]));
    return { kind: 'array', item: merged };
  }
  if (typeof value === 'string') return { kind: 'primitive', type: 'string' };
  if (typeof value === 'number') return { kind: 'primitive', type: 'number' };
  if (typeof value === 'boolean') return { kind: 'primitive', type: 'boolean' };
  if (isRecord(value)) {
    return {
      kind: 'object',
      props: Object.entries(value).map(([key, child]) => ({ key, shape: inferShape(child), optional: false })),
    };
  }
  return { kind: 'primitive', type: 'unknown' };
}

function mergeShape(left: TsShape, right: TsShape): TsShape {
  if (left.kind === 'primitive' && right.kind === 'primitive') {
    if (left.type === right.type) return left;
    if (left.type === 'unknown') return right;
    if (right.type === 'unknown') return left;
    const types = [...new Set([...left.type.split(' | '), ...right.type.split(' | ')])];
    return { kind: 'primitive', type: types.join(' | ') };
  }
  if (left.kind === 'array' && right.kind === 'array') {
    return { kind: 'array', item: mergeShape(left.item, right.item) };
  }
  if (left.kind === 'object' && right.kind === 'object') {
    const keys = [...new Set([...left.props.map((prop) => prop.key), ...right.props.map((prop) => prop.key)])];
    const props = keys.map((key) => {
      const fromLeft = left.props.find((prop) => prop.key === key);
      const fromRight = right.props.find((prop) => prop.key === key);
      if (fromLeft && fromRight) {
        return { key, shape: mergeShape(fromLeft.shape, fromRight.shape), optional: fromLeft.optional || fromRight.optional };
      }
      const single = fromLeft ?? fromRight;
      return { key, shape: single ? single.shape : { kind: 'primitive' as const, type: 'unknown' }, optional: true };
    });
    return { kind: 'object', props };
  }
  return { kind: 'primitive', type: 'unknown' };
}

function singularize(word: string): string {
  const clean = word.replace(/[^A-Za-z0-9]+/g, ' ').trim();
  if (clean === '') return 'Item';
  if (/ies$/i.test(clean)) return clean.replace(/ies$/i, 'y');
  if (/(ses|xes|zes|ches|shes)$/i.test(clean)) return clean.replace(/es$/i, '');
  if (/s$/i.test(clean) && !/ss$/i.test(clean)) return clean.slice(0, -1);
  return clean;
}

export function jsonToTypescript(value: unknown, rootName = 'Root'): string {
  const declarations: string[] = [];
  const names = new Map<string, string>();
  const used = new Set<string>();
  const rootIdentifier = toPascalCase(rootName.trim() || 'Root') || 'Root';
  const signatureOf = (shape: TsShape): string => JSON.stringify(shape);
  const keyName = (key: string): string => (/^[A-Za-z_$][\w$]*$/.test(key) ? key : JSON.stringify(key));

  function uniqueName(hint: string): string {
    const base = toPascalCase(hint) || 'Item';
    let candidate = base;
    let suffix = 2;
    while (used.has(candidate) || candidate === rootIdentifier) candidate = `${base}${suffix++}`;
    used.add(candidate);
    return candidate;
  }

  function render(shape: TsShape, hint: string): string {
    if (shape.kind === 'primitive') return shape.type;
    if (shape.kind === 'array') {
      const item = render(shape.item, singularize(hint));
      const wrapped = item.includes(' | ') ? `(${item})` : item;
      return `${wrapped}[]`;
    }
    return declare(shape, hint);
  }

  function declare(shape: Extract<TsShape, { kind: 'object' }>, hint: string): string {
    const signature = signatureOf(shape);
    const existing = names.get(signature);
    if (existing) return existing;
    const name = uniqueName(hint);
    names.set(signature, name);
    const lines = shape.props.map((prop) => `  ${keyName(prop.key)}${prop.optional ? '?' : ''}: ${render(prop.shape, prop.key)};`);
    declarations.push(`export interface ${name} {\n${lines.join('\n')}\n}`);
    return name;
  }

  const shape = inferShape(value);
  if (shape.kind === 'object') {
    names.set(signatureOf(shape), rootIdentifier);
    used.add(rootIdentifier);
    const lines = shape.props.map((prop) => `  ${keyName(prop.key)}${prop.optional ? '?' : ''}: ${render(prop.shape, prop.key)};`);
    declarations.push(`export interface ${rootIdentifier} {\n${lines.join('\n')}\n}`);
    return declarations.join('\n\n');
  }
  if (shape.kind === 'array' && shape.item.kind === 'object') {
    const itemName = declare(shape.item, `${rootIdentifier}Item`);
    declarations.push(`export type ${rootIdentifier} = ${itemName}[];`);
    return declarations.join('\n\n');
  }
  if (shape.kind === 'array') {
    const item = render(shape.item, `${rootIdentifier}Item`);
    const wrapped = item.includes(' | ') ? `(${item})` : item;
    return [...declarations, `export type ${rootIdentifier} = ${wrapped}[];`].join('\n\n');
  }
  return `export type ${rootIdentifier} = ${render(shape, rootIdentifier)};`;
}

/* ------------------------------------------------------------------ */
/* SQL generation                                                      */
/* ------------------------------------------------------------------ */

export function sqlIdentifier(name: string): string {
  return `"${name.trim().replace(/"/g, '""')}"`;
}

function sqlLiteral(value: unknown): string {
  if (value === null || value === undefined) return 'NULL';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : 'NULL';
  if (typeof value === 'boolean') return value ? 'TRUE' : 'FALSE';
  if (typeof value === 'string') return `'${value.replace(/'/g, "''")}'`;
  const encoded = JSON.stringify(value) ?? 'null';
  return `'${encoded.replace(/'/g, "''")}'`;
}

function inferSqlType(values: unknown[]): string {
  const present = values.filter((value) => value !== null && value !== undefined);
  if (present.length === 0) return 'TEXT';
  if (present.every((value) => typeof value === 'boolean')) return 'BOOLEAN';
  if (present.every((value) => typeof value === 'number' && Number.isInteger(value))) return 'INTEGER';
  if (present.every((value) => typeof value === 'number')) return 'REAL';
  return 'TEXT';
}

export function jsonToSql(value: unknown, tableName: string, includeCreate = true): string {
  let records: Record<string, unknown>[];
  if (Array.isArray(value)) {
    records = value.map((entry, index) => {
      if (!isRecord(entry)) throw new Error(`Item ${index + 1} is not an object, so it cannot become a row.`);
      return entry;
    });
  } else if (isRecord(value)) {
    records = [value];
  } else {
    throw new Error('JSON must be an object or an array of objects to become SQL.');
  }
  if (records.length === 0) throw new Error('The array is empty, so there is nothing to insert.');
  const columns: string[] = [];
  for (const record of records) {
    for (const key of Object.keys(record)) if (!columns.includes(key)) columns.push(key);
  }
  if (columns.length === 0) throw new Error('No column keys were found in the JSON.');
  const table = sqlIdentifier(tableName || 'exported_data');
  const lines: string[] = [];
  if (includeCreate) {
    lines.push(`CREATE TABLE ${table} (`);
    lines.push(
      columns
        .map((column) => `  ${sqlIdentifier(column)} ${inferSqlType(records.map((record) => record[column]))}`)
        .join(',\n')
    );
    lines.push(');', '');
  }
  const columnList = columns.map((column) => sqlIdentifier(column)).join(', ');
  for (const record of records) {
    lines.push(`INSERT INTO ${table} (${columnList}) VALUES (${columns.map((column) => sqlLiteral(record[column])).join(', ')});`);
  }
  return lines.join('\n');
}

export function csvToSql(table: CsvTable, tableName: string, includeCreate = true): string {
  if (table.headers.length === 0) throw new Error('The file has no columns to turn into SQL.');
  if (table.rows.length === 0) throw new Error('The file has no data rows to insert.');
  const columns = normaliseHeaderList(table.headers);
  const profiles = profileTable(table);
  const types = profiles.map((profile) => {
    if (profile.type === 'number') {
      const integral = table.rows.every((row) => {
        const value = (row[profile.index] ?? '').trim();
        return value === '' || Number.isInteger(Number(value));
      });
      return integral ? 'INTEGER' : 'REAL';
    }
    return profile.type === 'boolean' ? 'BOOLEAN' : 'TEXT';
  });
  const tableId = sqlIdentifier(tableName || 'imported_data');
  const lines: string[] = [];
  if (includeCreate) {
    lines.push(`CREATE TABLE ${tableId} (`);
    lines.push(columns.map((column, index) => `  ${sqlIdentifier(column)} ${types[index]}`).join(',\n'));
    lines.push(');', '');
  }
  const columnList = columns.map((column) => sqlIdentifier(column)).join(', ');
  const cellLiteral = (value: string, type: string): string => {
    const trimmed = value.trim();
    if (trimmed === '') return 'NULL';
    if (type === 'INTEGER' || type === 'REAL') return Number.isFinite(Number(trimmed)) ? trimmed : 'NULL';
    if (type === 'BOOLEAN') {
      if (/^(true|1|yes)$/i.test(trimmed)) return 'TRUE';
      if (/^(false|0|no)$/i.test(trimmed)) return 'FALSE';
      return 'NULL';
    }
    return `'${trimmed.replace(/'/g, "''")}'`;
  };
  for (const row of table.rows) {
    lines.push(
      `INSERT INTO ${tableId} (${columnList}) VALUES (${table.headers
        .map((_, index) => cellLiteral(row[index] ?? '', types[index]))
        .join(', ')});`
    );
  }
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Deterministic mock rows                                             */
/* ------------------------------------------------------------------ */

export const MOCK_FIELDS = [
  { id: 'name', label: 'Full name' },
  { id: 'email', label: 'Email' },
  { id: 'phone', label: 'Phone' },
  { id: 'company', label: 'Company' },
  { id: 'city', label: 'City' },
  { id: 'date', label: 'Date' },
  { id: 'number', label: 'Number' },
  { id: 'boolean', label: 'Boolean' },
  { id: 'uuid', label: 'UUID' },
  { id: 'url', label: 'URL' },
  { id: 'ip', label: 'IP address' },
] as const;

export type MockFieldId = (typeof MOCK_FIELDS)[number]['id'];

const FIRST_NAMES = [
  'Ada', 'Grace', 'Alan', 'Katherine', 'Linus', 'Margaret', 'Guido', 'Barbara', 'Dennis', 'Radia',
  'Tim', 'Anita', 'Ken', 'Frances', 'Donald', 'Jean', 'Edsger', 'Shafi', 'Niklaus', 'Karen',
  'Bjarne', 'Sophie', 'Yukihiro', 'Lynn',
];

const LAST_NAMES = [
  'Lovelace', 'Hopper', 'Turing', 'Johnson', 'Torvalds', 'Hamilton', 'van Rossum', 'Liskov', 'Ritchie', 'Perlman',
  'Berners-Lee', 'Borg', 'Thompson', 'Allen', 'Knuth', 'Bartik', 'Dijkstra', 'Goldwasser', 'Wirth', 'Sparck Jones',
  'Stroustrup', 'Wilson', 'Matsumoto', 'Conway',
];

const COMPANIES = [
  'Northwind Traders', 'Acme Systems', 'Globex Labs', 'Initech', 'Umbrella Analytics', 'Hooli Cloud',
  'Stark Instruments', 'Wayne Logistics', 'Cyberdyne Data', 'Soylent Foods', 'Aperture Science', 'Vandelay Imports',
  'Wonka Manufacturing', 'Tyrell Optics', 'Gringotts Finance', 'Blue Sun Mining',
];

const CITIES = [
  'London', 'New York', 'Tokyo', 'Berlin', 'Toronto', 'Sydney', 'Amsterdam', 'Bengaluru', 'São Paulo', 'Nairobi',
  'Lisbon', 'Seoul', 'Cape Town', 'Mexico City', 'Stockholm', 'Dublin', 'Mumbai', 'Vancouver', 'Prague', 'Osaka',
];

function hashSeed(seed: string): number {
  let hash = 2166136261;
  for (let index = 0; index < seed.length; index++) {
    hash ^= seed.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function mulberry32(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let value = Math.imul(state ^ (state >>> 15), 1 | state);
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.min(items.length - 1, Math.floor(random() * items.length))];
}

const slugPart = (value: string): string => value.toLowerCase().replace(/[^a-z0-9]+/g, '');

function makeMockPerson(random: () => number): Record<MockFieldId, string> {
  const first = pick(FIRST_NAMES, random);
  const last = pick(LAST_NAMES, random);
  const company = pick(COMPANIES, random);
  const domain = `${slugPart(company)}.example`;
  const area = 200 + Math.floor(random() * 700);
  const prefix = 200 + Math.floor(random() * 700);
  const line = String(Math.floor(random() * 10000)).padStart(4, '0');
  const days = Math.floor(random() * 2000);
  const date = new Date(Date.UTC(2020, 0, 1) + days * 86400000).toISOString().slice(0, 10);
  const hex = (length: number): string =>
    Array.from({ length }, () => Math.floor(random() * 16).toString(16)).join('');
  const variant = (8 + Math.floor(random() * 4)).toString(16);
  return {
    name: `${first} ${last}`,
    email: `${first}.${last}@${domain}`.toLowerCase(),
    phone: `+1 (${area}) ${prefix}-${line}`,
    company,
    city: pick(CITIES, random),
    date,
    number: String(1 + Math.floor(random() * 10000)),
    boolean: random() > 0.5 ? 'true' : 'false',
    uuid: `${hex(8)}-${hex(4)}-4${hex(3)}-${variant}${hex(3)}-${hex(12)}`,
    url: `https://${domain}/${slugPart(first)}-${slugPart(last)}`,
    ip: `${1 + Math.floor(random() * 223)}.${Math.floor(random() * 256)}.${Math.floor(random() * 256)}.${1 + Math.floor(random() * 254)}`,
  };
}

export function generateMockRows(
  seed: string,
  count: number,
  fields: readonly MockFieldId[]
): { headers: string[]; rows: string[][] } {
  const random = mulberry32(hashSeed(seed.trim() || 'localkit'));
  const selected = MOCK_FIELDS.filter((field) => fields.includes(field.id));
  const total = Math.max(0, Math.min(5000, Math.floor(count)));
  const rows = Array.from({ length: total }, () => {
    const person = makeMockPerson(random);
    return selected.map((field) => person[field.id]);
  });
  return { headers: selected.map((field) => field.id as string), rows };
}

/* ------------------------------------------------------------------ */
/* Shared samples                                                     */
/* ------------------------------------------------------------------ */

export const CSV_SAMPLE = `name,email,city,amount,active,signup,notes
Ada Lovelace,ada@example.com,London,4200,true,2024-01-12,"First programmer, analyst"
Grace Hopper,grace@example.com,New York,5100.5,true,2023-11-02,
Alan Turing,alan@example.com,London,,false,2024-03-18,"Cryptography, computing"
Katherine Johnson,katherine@example.com,Hampton,3900,true,2022-07-30,"Orbital mechanics"
Ada Lovelace,ada@example.com,London,4200,true,2024-01-12,"First programmer, analyst"
   ,   ,   ,   ,   ,   ,   
Linus Torvalds,linus@example.com,Portland,4800.25,false,2021-09-14,Kernel
Margaret Hamilton,margaret@example.com,Boston,6100,true,2020-05-06,"Apollo, flight software"
Grace Hopper,grace@example.com,New York,5100.5,true,2023-11-02,
Guido van Rossum,guido@example.com,Amsterdam,4450,true,2019-12-24,Python`;

export const JSON_SAMPLE = `{
  "team": "LocalKit",
  "generated": "2026-01-15",
  "members": [
    {
      "id": 1,
      "name": "Ada Lovelace",
      "email": "ada@example.com",
      "admin": true,
      "score": 98.5,
      "tags": ["math", "engines"]
    },
    {
      "id": 2,
      "name": "Grace Hopper",
      "email": "grace@example.com",
      "admin": false,
      "score": 95,
      "tags": ["compilers"]
    },
    {
      "id": 3,
      "name": "Alan Turing",
      "email": "alan@example.com",
      "admin": false,
      "score": 91.25,
      "tags": []
    }
  ],
  "settings": { "theme": "system", "retentionDays": 30 }
}`;

export const NUMBER_SAMPLE = '12, 15, 15, 18, 21, 22, 24, 27, 31, 34, 38, 41, 44, 48, 52, 61, 78';


/* ------------------------------------------------------------------ */
/* Statistical / generator / converter tools                          */
/* ------------------------------------------------------------------ */

type StatsToolMode = 'percentile-calculator' | 'standard-deviation' | 'statistics-calculator';
type MockToolMode = 'mock-csv' | 'mock-data-generator';

const GHOST_BUTTON =
  'lk-interactive rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]';

const TEXTAREA_CLASS =
  'w-full resize-y rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]';

/* ------------------------------------------------------------------ */
/* Statistics shell (number list or CSV column)                        */
/* ------------------------------------------------------------------ */

const STATS_TITLES: Record<StatsToolMode, string> = {
  'percentile-calculator': 'Percentile calculator',
  'standard-deviation': 'Standard deviation',
  'statistics-calculator': 'Statistics calculator',
};

export const StatsTool: React.FC<{ mode: StatsToolMode }> = ({ mode }) => {
  const [source, setSource] = useState<'list' | 'csv'>('list');
  const [listText, setListText] = useState('');
  const [csvText, setCsvText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [delimiter, setDelimiter] = useState<Delimiter | 'auto'>('auto');
  const [hasHeader, setHasHeader] = useState(true);
  const [columnKey, setColumnKey] = useState('');
  const [readError, setReadError] = useState('');

  const list = useMemo(() => {
    const tokens = listText.split(/[\s,;]+/).filter((token) => token.trim() !== '');
    const values = tokens.map((token) => Number(token)).filter((value) => Number.isFinite(value));
    return { values, rejected: tokens.length - values.length };
  }, [listText]);

  const csvTable = useMemo(
    () => (csvText.trim() === '' ? null : parseCsv(csvText, { delimiter, hasHeader })),
    [csvText, delimiter, hasHeader]
  );
  const profiles = useMemo(() => (csvTable ? profileTable(csvTable) : []), [csvTable]);
  const numericIndexes = profiles.filter((profile) => profile.type === 'number').map((profile) => profile.index);
  const defaultColumn = numericIndexes[0] ?? 0;
  const parsedColumn = Number(columnKey);
  const columnIndex =
    columnKey !== '' && Number.isInteger(parsedColumn) && parsedColumn >= 0 && parsedColumn < (csvTable?.headers.length ?? 0)
      ? parsedColumn
      : defaultColumn;

  const csvValues = useMemo(() => {
    if (!csvTable) return [];
    return csvTable.rows
      .map((row) => {
        const raw = (row[columnIndex] ?? '').trim();
        return raw === '' ? Number.NaN : Number(raw);
      })
      .filter((value) => Number.isFinite(value));
  }, [csvTable, columnIndex]);

  const values = source === 'list' ? list.values : csvValues;
  const columnName = csvTable ? csvTable.headers[columnIndex] || `column_${columnIndex + 1}` : '—';

  const handleFiles = async (next: File[]) => {
    setReadError('');
    setFiles(next);
    if (next.length === 0) return;
    try {
      setCsvText(await next[0].text());
      setSource('csv');
    } catch (error) {
      setReadError(error instanceof Error ? error.message : 'That file could not be read as text.');
    }
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Panel
          title="Number source"
          description="Paste a list or read a single column out of a CSV/TSV file."
          actions={
            <button
              type="button"
              onClick={() => {
                if (source === 'list') setListText(NUMBER_SAMPLE);
                else {
                  setCsvText(CSV_SAMPLE);
                  setFiles([]);
                }
              }}
              className={GHOST_BUTTON}
            >
              Load sample
            </button>
          }
        >
          <Segmented<'list' | 'csv'>
            value={source}
            onChange={setSource}
            options={[
              { id: 'list', label: 'Number list' },
              { id: 'csv', label: 'CSV column' },
            ]}
            ariaLabel="Number source"
          />

          {source === 'list' ? (
            <label className="mt-3 block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">Numbers</span>
              <textarea
                value={listText}
                onChange={(event) => setListText(event.target.value)}
                rows={8}
                spellCheck={false}
                placeholder="12, 15, 18.5, 21"
                className={TEXTAREA_CLASS}
              />
              <span className="block text-[11px] text-[var(--text-muted)]">
                Separated by commas, spaces, semicolons, or newlines.
              </span>
            </label>
          ) : (
            <div className="mt-3 space-y-3">
              <FileDropzone
                files={files}
                onFilesChange={(next) => {
                  void handleFiles(next);
                }}
                accept=".csv,.tsv,text/csv,text/plain"
                label="Drop a CSV or TSV file"
                hint="Pick the numeric column below after loading."
              />
              <label className="block space-y-1.5">
                <span className="text-xs font-medium text-[var(--text-secondary)]">…or paste CSV text</span>
                <textarea
                  value={csvText}
                  onChange={(event) => {
                    setCsvText(event.target.value);
                    setFiles([]);
                  }}
                  rows={6}
                  spellCheck={false}
                  placeholder={'amount\n4200\n5100.5\n3900'}
                  className={TEXTAREA_CLASS}
                />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <SelectField<Delimiter | 'auto'>
                  label="Delimiter"
                  value={delimiter}
                  onChange={setDelimiter}
                  options={[
                    { id: 'auto', label: 'Auto-detect' },
                    { id: ',', label: 'Comma' },
                    { id: ';', label: 'Semicolon' },
                    { id: '\t', label: 'Tab' },
                    { id: '|', label: 'Pipe' },
                  ]}
                />
                <div className="flex items-end pb-1">
                  <Toggle label="First row is a header" checked={hasHeader} onChange={setHasHeader} />
                </div>
              </div>
              <SelectField
                label="Numeric column"
                value={String(columnIndex)}
                onChange={setColumnKey}
                options={
                  csvTable
                    ? csvTable.headers.map((header, index) => ({
                        id: String(index),
                        label: `${index + 1}. ${header || `column_${index + 1}`}${numericIndexes.includes(index) ? ' · number' : ''}`,
                      }))
                    : [{ id: '0', label: 'No CSV loaded' }]
                }
                hint={numericIndexes.length === 0 ? 'No column is fully numeric — the first column is used.' : undefined}
              />
            </div>
          )}
        </Panel>

        <Panel title="Source summary">
          <StatGrid
            columns={2}
            items={[
              { label: 'Numeric values', value: String(values.length) },
              { label: 'Source', value: source === 'list' ? 'list' : 'CSV column' },
              { label: 'Column', value: source === 'list' ? '—' : columnName },
              { label: 'Ignored tokens', value: source === 'list' ? String(list.rejected) : String(csvTable ? csvTable.rows.length - csvValues.length : 0) },
            ]}
          />
          {csvTable && (
            <p className="mt-2 text-[11px] text-[var(--text-muted)]">
              {csvTable.rows.length} rows · {csvTable.headers.length} columns · {numericIndexes.length} numeric
            </p>
          )}
          {readError !== '' && (
            <div className="mt-2">
              <Callout tone="danger">{readError}</Callout>
            </div>
          )}
        </Panel>
      </div>

      <StatsPanel
        values={values}
        title={STATS_TITLES[mode]}
        sourceNote={
          source === 'list'
            ? `${values.length} numbers from the pasted list.`
            : `${values.length} numeric cells from column “${columnName}”.`
        }
      />
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Mock data generator                                                 */
/* ------------------------------------------------------------------ */

export const MockTool: React.FC<{ mode: MockToolMode }> = ({ mode }) => {
  const [seed, setSeed] = useState('localkit-2026');
  const [count, setCount] = useState(mode === 'mock-csv' ? 25 : 10);
  const [fields, setFields] = useState<MockFieldId[]>(MOCK_FIELDS.map((field) => field.id));
  const [format, setFormat] = useState<'csv' | 'json'>(mode === 'mock-csv' ? 'csv' : 'json');

  const generated = useMemo(
    () => generateMockRows(seed, Number.isFinite(count) ? count : 0, fields),
    [seed, count, fields]
  );
  const table: CsvTable = {
    headers: generated.headers,
    rows: generated.rows,
    delimiter: ',',
    hasHeader: true,
    errors: [],
  };
  const content = format === 'csv' ? toCsv(table, ',') : JSON.stringify(tableToObjects(table), null, 2);
  const filename = format === 'csv' ? 'mock-data.csv' : 'mock-data.json';

  const toggleField = (id: MockFieldId) =>
    setFields((previous) => (previous.includes(id) ? previous.filter((field) => field !== id) : [...previous, id]));

  return (
    <div className="space-y-4">
      <Panel
        title="Generator"
        description="Seeded generation: the same seed and column set always produce the same rows."
        actions={<ExportButton content={content} name={filename} mime={format === 'csv' ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8'} disabled={fields.length === 0} />}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <TextField label="Seed" value={seed} onChange={setSeed} placeholder="any text" hint="Change it for a different (still repeatable) dataset." />
          <NumberField label="Rows" value={count} onChange={setCount} min={1} max={5000} hint="Capped at 5,000 rows to keep the tab responsive." />
        </div>
        <div className="mt-3">
          <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Columns</span>
          <div className="flex flex-wrap gap-1.5">
            {MOCK_FIELDS.map((field) => {
              const active = fields.includes(field.id);
              return (
                <button
                  key={field.id}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleField(field.id)}
                  className={`lk-interactive rounded-md border px-2 py-1 text-[11px] font-medium ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {field.label}
                </button>
              );
            })}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <div>
            <span className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">Export format</span>
            <Segmented<'csv' | 'json'>
              value={format}
              onChange={setFormat}
              options={[
                { id: 'csv', label: 'CSV' },
                { id: 'json', label: 'JSON' },
              ]}
              ariaLabel="Mock export format"
            />
          </div>
          <p className="text-[11px] text-[var(--text-muted)]">
            {generated.rows.length} rows × {generated.headers.length} columns
          </p>
        </div>
        {fields.length === 0 && (
          <div className="mt-3">
            <Callout tone="warn">Select at least one column to generate rows.</Callout>
          </div>
        )}
      </Panel>

      <Panel title="Preview" description={`Showing the first ${Math.min(generated.rows.length, 50)} of ${generated.rows.length} generated rows.`}>
        {fields.length === 0 ? (
          <p className="text-xs text-[var(--text-secondary)]">No columns selected.</p>
        ) : (
          <DataTable headers={generated.headers} rows={generated.rows.slice(0, 50)} maxHeight={360} showIndex />
        )}
      </Panel>
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* CodeTool specs                                                      */
/* ------------------------------------------------------------------ */

export const CSV_SQL_SPEC: CodeToolSpec = {
  inputLabel: 'CSV input',
  inputPlaceholder: 'name,email,amount\nAda Lovelace,ada@example.com,4200',
  inputLanguage: 'csv',
  outputLabel: 'SQL',
  outputLanguage: 'sql',
  sample: CSV_SAMPLE,
  options: [
    { id: 'tableName', label: 'Table name', kind: 'text', value: 'imported_data', placeholder: 'imported_data' },
    {
      id: 'delimiter',
      label: 'Delimiter',
      kind: 'select',
      value: 'auto',
      options: [
        { id: 'auto', label: 'Auto-detect' },
        { id: ',', label: 'Comma' },
        { id: ';', label: 'Semicolon' },
        { id: '\t', label: 'Tab' },
        { id: '|', label: 'Pipe' },
      ],
    },
    { id: 'header', label: 'First row is a header', kind: 'toggle', value: true },
    { id: 'create', label: 'Include CREATE TABLE', kind: 'toggle', value: true },
  ],
  run: (input, options) => {
    const delimiter = String(options.delimiter) as Delimiter | 'auto';
    const table = parseCsv(input, { delimiter, hasHeader: Boolean(options.header) });
    const sql = csvToSql(table, String(options.tableName) || 'imported_data', Boolean(options.create));
    return {
      output: sql,
      note: `${table.rows.length} rows inserted across ${table.headers.length} columns.`,
      stats: [
        { label: 'Rows', value: String(table.rows.length) },
        { label: 'Columns', value: String(table.headers.length) },
        { label: 'Statements', value: String(table.rows.length + (options.create ? 1 : 0)) },
      ],
    };
  },
  downloadName: 'localkit-import.sql',
};

export const JSON_SQL_SPEC: CodeToolSpec = {
  inputLabel: 'JSON input',
  inputPlaceholder: '[\n  { "id": 1, "name": "Ada", "admin": true }\n]',
  inputLanguage: 'json',
  outputLabel: 'SQL',
  outputLanguage: 'sql',
  sample: JSON_SAMPLE,
  options: [
    { id: 'tableName', label: 'Table name', kind: 'text', value: 'exported_data', placeholder: 'exported_data' },
    { id: 'create', label: 'Include CREATE TABLE', kind: 'toggle', value: true },
  ],
  run: (input, options) => {
    const parsed = parseJsonAt(input);
    if (!parsed.ok) {
      return {
        output: '',
        error: `JSON parse error on line ${parsed.problem.line}, column ${parsed.problem.column}: ${parsed.problem.message}`,
      };
    }
    const sql = jsonToSql(parsed.value, String(options.tableName) || 'exported_data', Boolean(options.create));
    const rows = Array.isArray(parsed.value) ? parsed.value.length : 1;
    return {
      output: sql,
      note: `${rows} ${rows === 1 ? 'row' : 'rows'} generated from ${jsonType(parsed.value)} input.`,
      stats: [{ label: 'Rows', value: String(rows) }],
    };
  },
  downloadName: 'localkit-import.sql',
};

export const TYPESCRIPT_SPEC: CodeToolSpec = {
  inputLabel: 'JSON input',
  inputPlaceholder: '[\n  { "id": 1, "name": "Ada" }\n]',
  inputLanguage: 'json',
  outputLabel: 'TypeScript types',
  outputLanguage: 'typescript',
  sample: JSON_SAMPLE,
  options: [{ id: 'rootName', label: 'Root type name', kind: 'text', value: 'Root', placeholder: 'Root' }],
  run: (input, options) => {
    const parsed = parseJsonAt(input);
    if (!parsed.ok) {
      return {
        output: '',
        error: `JSON parse error on line ${parsed.problem.line}, column ${parsed.problem.column}: ${parsed.problem.message}`,
      };
    }
    const source = jsonToTypescript(parsed.value, String(options.rootName) || 'Root');
    return {
      output: source,
      note: 'Interfaces are inferred from the sample; arrays of objects become named item interfaces.',
      stats: [{ label: 'Interfaces', value: String(source.split('export interface').length - 1 || 1) }],
    };
  },
  downloadName: 'localkit-types.ts',
};

/* ------------------------------------------------------------------ */
/* YAML ↔ JSON (lazy js-yaml)                                          */
/* ------------------------------------------------------------------ */

type YamlModule = typeof import('js-yaml');

function yamlErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    const mark = (error as Error & { mark?: { line?: number; column?: number } }).mark;
    if (mark && typeof mark.line === 'number' && typeof mark.column === 'number') {
      return `YAML parse error on line ${mark.line + 1}, column ${mark.column + 1}: ${error.message}`;
    }
    return error.message;
  }
  return 'YAML parsing failed.';
}

const yamlSpec = (yaml: YamlModule): CodeToolSpec => ({
  inputLabel: 'JSON or YAML input',
  inputPlaceholder: 'service: localkit\nversion: 1.0\nfeatures:\n  - offline\n  - local',
  inputLanguage: 'yaml',
  outputLabel: 'Converted output',
  outputLanguage: 'yaml',
  sample: JSON_SAMPLE,
  options: [
    {
      id: 'direction',
      label: 'Conversion',
      kind: 'select',
      value: 'yaml-to-json',
      options: [
        { id: 'yaml-to-json', label: 'YAML → JSON' },
        { id: 'json-to-yaml', label: 'JSON → YAML' },
      ],
      hint: 'JSON is valid YAML, so the same sample works both ways.',
    },
    { id: 'indent', label: 'JSON indent', kind: 'number', value: 2, min: 0, max: 8, unit: 'spaces' },
    { id: 'flow', label: 'YAML flow collections', kind: 'toggle', value: false, hint: 'Write YAML as compact { } and [ ] instead of block style.' },
  ],
  run: (input, options) => {
    const direction = String(options.direction);
    if (direction === 'yaml-to-json') {
      try {
        const value = yaml.load(input);
        if (value === undefined) return { output: '', error: 'The YAML document is empty.' };
        const requested = Number(options.indent);
        const indent = Number.isFinite(requested) ? Math.max(0, requested) : 2;
        const serialised: unknown = JSON.stringify(value, null, indent);
        return {
          output: typeof serialised === 'string' ? serialised : '',
          note: 'Parsed with js-yaml using the YAML 1.2 core schema.',
          stats: [{ label: 'Top level', value: jsonType(value) }, { label: 'Nodes', value: String(jsonStats(value).nodes) }],
        };
      } catch (error) {
        return { output: '', error: yamlErrorMessage(error) };
      }
    }
    const parsed = parseJsonAt(input);
    if (!parsed.ok) {
      return {
        output: '',
        error: `JSON parse error on line ${parsed.problem.line}, column ${parsed.problem.column}: ${parsed.problem.message}`,
      };
    }
    try {
      const output = yaml.dump(parsed.value, {
        indent: 2,
        lineWidth: 100,
        noRefs: true,
        flowLevel: Boolean(options.flow) ? 0 : -1,
      });
      return {
        output,
        note: 'Serialised with js-yaml; anchors are inlined.',
        stats: [{ label: 'Top level', value: jsonType(parsed.value) }],
      };
    } catch (error) {
      return { output: '', error: error instanceof Error ? error.message : 'YAML serialisation failed.' };
    }
  },
  downloadName: 'localkit-converted.txt',
});

export const YamlJsonTool: React.FC = () => {
  const [yaml, setYaml] = useState<YamlModule | null>(null);
  const [loadError, setLoadError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const module = await import('js-yaml');
        if (!cancelled) setYaml(module);
      } catch (error) {
        if (!cancelled) setLoadError(error instanceof Error ? error.message : 'The YAML engine could not be loaded.');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (loadError !== '') return <Callout tone="danger">YAML engine failed to load: {loadError}</Callout>;
  if (!yaml) {
    return (
      <Panel title="YAML engine">
        <p className="text-xs text-[var(--text-secondary)]">Loading the bundled YAML parser…</p>
      </Panel>
    );
  }
  return <CodeTool spec={yamlSpec(yaml)} />;
};


/* ------------------------------------------------------------------ */
/* JSON flatten / unflatten panels                                     */
/* ------------------------------------------------------------------ */

export const JsonStructurePanels: React.FC<{ mode: 'json-flatten' | 'json-unflatten'; value: unknown }> = ({
  mode,
  value,
}) => {
  if (mode === 'json-flatten') {
    const entries = flattenJsonEntries(value);
    const flattened = flattenJson(value);
    return (
      <>
        <Panel
          title="Flattened object"
          description={`${entries.length} leaf paths. Arrays use [index] notation.`}
          actions={
            <ExportButton
              content={JSON.stringify(flattened, null, 2)}
              name="flattened.json"
              mime="application/json;charset=utf-8"
            />
          }
        >
          <CodeBlock code={JSON.stringify(flattened, null, 2)} label="Flat JSON" maxHeight={360} />
        </Panel>
        <Panel title="Leaf paths">
          <DataTable
            headers={['Path', 'Type', 'Value']}
            rows={entries.map((entry) => [
              entry.path,
              jsonType(entry.value),
              typeof entry.value === 'string' ? entry.value : JSON.stringify(entry.value) ?? '',
            ])}
            maxHeight={360}
            emptyLabel="Nothing to flatten."
          />
        </Panel>
      </>
    );
  }

  if (!isRecord(value)) {
    return (
      <Callout tone="warn">
        Unflatten needs a JSON object whose keys are paths such as <code>user.name</code> or <code>items[0].id</code>.
      </Callout>
    );
  }

  const rebuilt = unflattenJson(value);
  const looksLikePaths = Object.keys(value).some((key) => key.includes('.') || key.includes('['));
  return (
    <>
      {!looksLikePaths && (
        <Callout tone="info">
          No key contains a dot or bracket, so the rebuilt document matches the input unchanged.
        </Callout>
      )}
      <Panel
        title="Rebuilt document"
        description={`${Object.keys(value).length} flat paths expanded into nested objects and arrays.`}
        actions={
          <ExportButton
            content={JSON.stringify(rebuilt, null, 2)}
            name="unflattened.json"
            mime="application/json;charset=utf-8"
          />
        }
      >
        <CodeBlock code={JSON.stringify(rebuilt, null, 2)} label="JSON" maxHeight={420} />
      </Panel>
      <Panel title="Consumed paths">
        <DataTable
          headers={['Path', 'Leaf type']}
          rows={Object.entries(value).map(([path, child]) => [path, jsonType(child)])}
          maxHeight={300}
        />
      </Panel>
    </>
  );
};
