/**
 * Shared delimited-data engine.
 *
 * RFC 4180-compliant CSV/TSV parsing and writing plus the column profiling the
 * /data tools need. Deliberately dependency-free: a parser we control is
 * auditable, handles quoted newlines, and never silently mangles a row.
 */

export type Delimiter = ',' | ';' | '\t' | '|';

export interface CsvParseOptions {
  delimiter?: Delimiter | 'auto';
  hasHeader?: boolean;
  trimCells?: boolean;
  skipEmptyLines?: boolean;
}

export interface CsvTable {
  headers: string[];
  rows: string[][];
  delimiter: Delimiter;
  hasHeader: boolean;
  errors: { line: number; message: string }[];
}

export function detectDelimiter(input: string): Delimiter {
  const sample = input.split(/\r?\n/).slice(0, 20).join('\n');
  const candidates: Delimiter[] = [',', '\t', ';', '|'];
  let best: Delimiter = ',';
  let bestScore = -1;
  for (const candidate of candidates) {
    const counts = sample.split(/\r?\n/).map((line) => countUnquoted(line, candidate));
    const nonZero = counts.filter((c) => c > 0);
    if (nonZero.length === 0) continue;
    const consistency = nonZero.filter((c) => c === nonZero[0]).length / counts.length;
    const score = consistency * 10 + nonZero[0];
    if (score > bestScore) {
      bestScore = score;
      best = candidate;
    }
  }
  return best;
}

function countUnquoted(line: string, delimiter: string): number {
  let inQuotes = false;
  let count = 0;
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (char === '"') {
      if (inQuotes && line[i + 1] === '"') i++;
      else inQuotes = !inQuotes;
    } else if (char === delimiter && !inQuotes) {
      count++;
    }
  }
  return count;
}

export function parseCsv(input: string, options: CsvParseOptions = {}): CsvTable {
  const delimiter =
    options.delimiter && options.delimiter !== 'auto' ? options.delimiter : detectDelimiter(input);
  const trimCells = options.trimCells ?? false;
  const skipEmptyLines = options.skipEmptyLines ?? true;
  const errors: CsvTable['errors'] = [];
  const records: string[][] = [];

  let field = '';
  let row: string[] = [];
  let inQuotes = false;
  let line = 1;
  let rowStartLine = 1;

  const pushField = () => {
    row.push(trimCells ? field.trim() : field);
    field = '';
  };
  const pushRow = () => {
    pushField();
    const isEmpty = row.every((cell) => cell.trim() === '');
    if (!(skipEmptyLines && isEmpty)) records.push(row);
    row = [];
    rowStartLine = line + 1;
  };

  for (let i = 0; i < input.length; i++) {
    const char = input[i];
    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          field += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        if (char === '\n') line++;
        field += char;
      }
      continue;
    }
    if (char === '"' && field.trim() === '') {
      inQuotes = true;
      field = '';
      continue;
    }
    if (char === delimiter) {
      pushField();
      continue;
    }
    if (char === '\r') continue;
    if (char === '\n') {
      line++;
      pushRow();
      continue;
    }
    field += char;
  }
  if (field !== '' || row.length > 0) pushRow();
  if (inQuotes) {
    errors.push({ line: rowStartLine, message: 'Unterminated quoted field — the file may be truncated.' });
  }

  const width = records.reduce((max, record) => Math.max(max, record.length), 0);
  for (let r = 0; r < records.length; r++) {
    if (records[r].length !== width) {
      errors.push({
        line: r + 1,
        message: `Row has ${records[r].length} cells but the widest row has ${width}.`,
      });
    }
  }

  const hasHeader = options.hasHeader ?? true;
  const headers = hasHeader
    ? (records[0] ?? []).map((cell, index) => (cell.trim() === '' ? `column_${index + 1}` : cell.trim()))
    : Array.from({ length: width }, (_, i) => `column_${i + 1}`);
  const rows = (hasHeader ? records.slice(1) : records).map((record) => {
    const copy = record.slice(0, width);
    while (copy.length < width) copy.push('');
    return copy;
  });

  return { headers, rows, delimiter, hasHeader, errors };
}

export function escapeCsvCell(value: string, delimiter: Delimiter): string {
  const needsQuotes =
    value.includes(delimiter) ||
    value.includes('"') ||
    value.includes('\n') ||
    value.includes('\r') ||
    /^\s|\s$/.test(value);
  return needsQuotes ? `"${value.replace(/"/g, '""')}"` : value;
}

export function toCsv(table: { headers: string[]; rows: string[][] }, delimiter: Delimiter = ',', includeHeader = true): string {
  const lines: string[] = [];
  if (includeHeader) lines.push(table.headers.map((h) => escapeCsvCell(h, delimiter)).join(delimiter));
  for (const row of table.rows) {
    lines.push(row.map((cell) => escapeCsvCell(cell ?? '', delimiter)).join(delimiter));
  }
  return lines.join('\n');
}

/* ------------------------------------------------------------------ */
/* Column profiling                                                    */
/* ------------------------------------------------------------------ */

export type ColumnType = 'number' | 'date' | 'boolean' | 'empty' | 'text' | 'mixed';

export interface ColumnProfile {
  index: number;
  name: string;
  type: ColumnType;
  filled: number;
  empty: number;
  unique: number;
  top: { value: string; count: number }[];
  numeric: NumericSummary | null;
  samples: string[];
}

export interface NumericSummary {
  count: number;
  min: number;
  max: number;
  mean: number;
  median: number;
  stdDev: number;
  sum: number;
}

const NUMBER_RE = /^-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}(?:[ T]\d{2}:\d{2}(?::\d{2})?)?$|^\d{1,2}\/\d{1,2}\/\d{2,4}$/;

export function summarizeNumbers(values: number[]): NumericSummary | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const sum = values.reduce((s, v) => s + v, 0);
  const mean = sum / values.length;
  const variance = values.reduce((s, v) => s + (v - mean) ** 2, 0) / values.length;
  const mid = Math.floor(sorted.length / 2);
  return {
    count: values.length,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    mean: round(mean, 4),
    median: round(sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid], 4),
    stdDev: round(Math.sqrt(variance), 4),
    sum: round(sum, 4),
  };
}

export function round(value: number, digits = 2): number {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

export function profileColumn(table: CsvTable, index: number): ColumnProfile {
  const values = table.rows.map((row) => row[index] ?? '');
  const nonEmpty = values.filter((value) => value.trim() !== '');
  const frequency = new Map<string, number>();
  for (const value of nonEmpty) frequency.set(value, (frequency.get(value) ?? 0) + 1);
  const top = [...frequency.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5)
    .map(([value, count]) => ({ value, count }));

  const numericValues = nonEmpty.filter((value) => NUMBER_RE.test(value.trim())).map(Number);
  const dateCount = nonEmpty.filter((value) => DATE_RE.test(value.trim())).length;
  const boolCount = nonEmpty.filter((value) => /^(true|false|yes|no|0|1)$/i.test(value.trim())).length;

  let type: ColumnType = 'text';
  if (nonEmpty.length === 0) type = 'empty';
  else if (numericValues.length === nonEmpty.length) type = 'number';
  else if (dateCount / nonEmpty.length > 0.9) type = 'date';
  else if (boolCount === nonEmpty.length) type = 'boolean';
  else if (numericValues.length > 0 || dateCount > 0) type = 'mixed';

  return {
    index,
    name: table.headers[index] ?? `column_${index + 1}`,
    type,
    filled: nonEmpty.length,
    empty: values.length - nonEmpty.length,
    unique: frequency.size,
    top,
    numeric: type === 'number' ? summarizeNumbers(numericValues) : null,
    samples: nonEmpty.slice(0, 3),
  };
}

export function profileTable(table: CsvTable): ColumnProfile[] {
  return table.headers.map((_, index) => profileColumn(table, index));
}

/* ------------------------------------------------------------------ */
/* Row operations                                                      */
/* ------------------------------------------------------------------ */

export function sortTable(
  table: CsvTable,
  columnIndex: number,
  direction: 'asc' | 'desc' = 'asc',
  numeric = false
): CsvTable {
  const rows = [...table.rows].sort((a, b) => {
    const left = a[columnIndex] ?? '';
    const right = b[columnIndex] ?? '';
    if (numeric) {
      const ln = Number(left);
      const rn = Number(right);
      if (Number.isFinite(ln) && Number.isFinite(rn)) return direction === 'asc' ? ln - rn : rn - ln;
    }
    const comparison = left.localeCompare(right, undefined, { numeric: true, sensitivity: 'base' });
    return direction === 'asc' ? comparison : -comparison;
  });
  return { ...table, rows };
}

export function filterTable(table: CsvTable, columnIndex: number, query: string, mode: 'contains' | 'equals' | 'regex' = 'contains'): CsvTable {
  if (query === '') return table;
  let test: (value: string) => boolean;
  if (mode === 'regex') {
    const re = new RegExp(query, 'i');
    test = (value) => re.test(value);
  } else if (mode === 'equals') {
    test = (value) => value === query;
  } else {
    const needle = query.toLowerCase();
    test = (value) => value.toLowerCase().includes(needle);
  }
  return { ...table, rows: table.rows.filter((row) => test(row[columnIndex] ?? '')) };
}

export function dedupeRows(table: CsvTable, columns?: number[]): { table: CsvTable; removed: number } {
  const indices = columns ?? table.headers.map((_, i) => i);
  const seen = new Set<string>();
  const rows: string[][] = [];
  for (const row of table.rows) {
    const key = indices.map((i) => row[i] ?? '').join('\u0000');
    if (seen.has(key)) continue;
    seen.add(key);
    rows.push(row);
  }
  return { table: { ...table, rows }, removed: table.rows.length - rows.length };
}

export function cleanTable(
  table: CsvTable,
  options: { trim: boolean; dropEmptyRows: boolean; fillEmpty: string; normaliseHeaders: boolean }
): CsvTable {
  let rows = table.rows.map((row) =>
    row.map((cell) => {
      const trimmed = options.trim ? cell.trim() : cell;
      return trimmed === '' ? options.fillEmpty : trimmed;
    })
  );
  if (options.dropEmptyRows) rows = rows.filter((row) => row.some((cell) => cell !== ''));
  const headers = options.normaliseHeaders
    ? table.headers.map((header, i) => header.trim() || `column_${i + 1}`)
    : table.headers;
  return { ...table, headers, rows };
}

export function splitColumn(table: CsvTable, columnIndex: number, separator: string, newNames?: [string, string]): CsvTable {
  const headers = [...table.headers];
  const name = headers[columnIndex] ?? `column_${columnIndex + 1}`;
  headers.splice(columnIndex, 1, newNames?.[0] ?? `${name}_1`, newNames?.[1] ?? `${name}_2`);
  const rows = table.rows.map((row) => {
    const parts = (row[columnIndex] ?? '').split(separator);
    const next = [...row];
    next.splice(columnIndex, 1, parts[0] ?? '', parts.slice(1).join(separator));
    return next;
  });
  return { ...table, headers, rows };
}

export function mergeColumns(table: CsvTable, indices: number[], separator: string, name: string): CsvTable {
  const sorted = [...indices].sort((a, b) => a - b);
  const headers = table.headers.filter((_, i) => !sorted.includes(i));
  headers.splice(sorted[0], 0, name);
  const rows = table.rows.map((row) => {
    const merged = sorted.map((i) => row[i] ?? '').filter((v) => v !== '').join(separator);
    const next = row.filter((_, i) => !sorted.includes(i));
    next.splice(sorted[0], 0, merged);
    return next;
  });
  return { ...table, headers, rows };
}

/* ------------------------------------------------------------------ */
/* Format conversion                                                   */
/* ------------------------------------------------------------------ */

export function tableToObjects(table: CsvTable): Record<string, string>[] {
  return table.rows.map((row) => {
    const record: Record<string, string> = {};
    table.headers.forEach((header, index) => {
      record[header] = row[index] ?? '';
    });
    return record;
  });
}

export function jsonToTable(data: unknown): CsvTable {
  if (!Array.isArray(data)) {
    if (typeof data === 'object' && data !== null) return jsonToTable([data]);
    throw new Error('JSON must be an array of objects (or a single object) to convert to CSV.');
  }
  if (data.length === 0) return { headers: [], rows: [], delimiter: ',', hasHeader: true, errors: [] };
  const headers: string[] = [];
  for (const entry of data) {
    if (typeof entry !== 'object' || entry === null) {
      throw new Error('Every array item must be an object to convert to CSV.');
    }
    for (const key of Object.keys(entry)) {
      if (!headers.includes(key)) headers.push(key);
    }
  }
  const rows = data.map((entry) =>
    headers.map((header) => {
      const value = (entry as Record<string, unknown>)[header];
      if (value === null || value === undefined) return '';
      if (typeof value === 'object') return JSON.stringify(value);
      return String(value);
    })
  );
  return { headers, rows, delimiter: ',', hasHeader: true, errors: [] };
}

/* ------------------------------------------------------------------ */
/* Statistics                                                          */
/* ------------------------------------------------------------------ */

export function percentile(values: number[], p: number): number {
  if (values.length === 0) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const index = (p / 100) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
}

export function histogram(values: number[], buckets = 10): { from: number; to: number; count: number }[] {
  if (values.length === 0) return [];
  const min = Math.min(...values);
  const max = Math.max(...values);
  if (min === max) return [{ from: min, to: max, count: values.length }];
  const width = (max - min) / buckets;
  const out = Array.from({ length: buckets }, (_, i) => ({
    from: min + i * width,
    to: min + (i + 1) * width,
    count: 0,
  }));
  for (const value of values) {
    const index = Math.min(buckets - 1, Math.floor((value - min) / width));
    out[index].count++;
  }
  return out;
}

export function mode(values: number[]): number[] {
  if (values.length === 0) return [];
  const freq = new Map<number, number>();
  for (const value of values) freq.set(value, (freq.get(value) ?? 0) + 1);
  const max = Math.max(...freq.values());
  return [...freq.entries()].filter(([, count]) => count === max).map(([value]) => value);
}
