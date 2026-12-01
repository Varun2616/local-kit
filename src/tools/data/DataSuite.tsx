import React, { useMemo, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import {
  Callout,
  CodeBlock,
  Panel,
  SelectField,
  StatGrid,
  TextField,
  Toggle,
} from '../../components/ui/Controls';
import { jsonToTable, parseCsv, toCsv, type Delimiter } from '../../engines/csv';
import { formatBytes } from '../../utils/format';
import { CodeTool } from '../shared/CodeTool';
import {
  AnalyzerPanel,
  CSV_SAMPLE,
  CSV_SQL_SPEC,
  JSON_SAMPLE,
  JSON_SQL_SPEC,
  ChartPanel,
  CleanerPanel,
  CsvConvertPanel,
  CsvToJsonPanel,
  CsvValidatorPanel,
  DataTable,
  DuplicatesPanel,
  ExportButton,
  FormatterPanel,
  JsonStructurePanels,
  JsonTree,
  MergePanel,
  MissingPanel,
  MockTool,
  SortFilterPanel,
  SplitPanel,
  StatsTool,
  StudioPanel,
  TYPESCRIPT_SPEC,
  YamlJsonTool,
  diffJson,
  escapeJsonString,
  evaluateJsonPath,
  inferJsonSchema,
  jsonStats,
  jsonType,
  parseJsonAt,
  parseJsonPath,
  safeBaseName,
  sortJsonKeys,
  unescapeJsonString,
  type JsonPathMatch,
  type JsonProblem,
} from './csvToolSpecs';

export type DataMode =
  | 'csv-analyzer'
  | 'csv-chart'
  | 'csv-cleaner'
  | 'csv-delimiter-converter'
  | 'csv-duplicates'
  | 'csv-formatter'
  | 'csv-merge-columns'
  | 'csv-missing'
  | 'csv-sort-filter'
  | 'csv-split-column'
  | 'csv-studio'
  | 'csv-to-json'
  | 'csv-to-sql'
  | 'csv-to-tsv'
  | 'csv-validator'
  | 'json-diff'
  | 'json-escape'
  | 'json-flatten'
  | 'json-formatter'
  | 'json-minifier'
  | 'json-path'
  | 'json-schema'
  | 'json-sort-keys'
  | 'json-studio'
  | 'json-to-csv'
  | 'json-to-sql'
  | 'json-to-typescript'
  | 'json-unescape'
  | 'json-unflatten'
  | 'json-validator'
  | 'json-viewer'
  | 'mock-csv'
  | 'mock-data-generator'
  | 'percentile-calculator'
  | 'standard-deviation'
  | 'statistics-calculator'
  | 'tsv-to-csv'
  | 'yaml-json';

type CsvMode =
  | 'csv-analyzer'
  | 'csv-chart'
  | 'csv-cleaner'
  | 'csv-delimiter-converter'
  | 'csv-duplicates'
  | 'csv-formatter'
  | 'csv-merge-columns'
  | 'csv-missing'
  | 'csv-sort-filter'
  | 'csv-split-column'
  | 'csv-studio'
  | 'csv-to-json'
  | 'csv-to-tsv'
  | 'csv-validator'
  | 'tsv-to-csv';

type JsonMode =
  | 'json-diff'
  | 'json-escape'
  | 'json-flatten'
  | 'json-formatter'
  | 'json-minifier'
  | 'json-path'
  | 'json-schema'
  | 'json-sort-keys'
  | 'json-studio'
  | 'json-to-csv'
  | 'json-unescape'
  | 'json-unflatten'
  | 'json-validator'
  | 'json-viewer';

type IndentKind = '2' | '4' | 'tab';

const CSV_MODES: CsvMode[] = [
  'csv-analyzer',
  'csv-chart',
  'csv-cleaner',
  'csv-delimiter-converter',
  'csv-duplicates',
  'csv-formatter',
  'csv-merge-columns',
  'csv-missing',
  'csv-sort-filter',
  'csv-split-column',
  'csv-studio',
  'csv-to-json',
  'csv-to-tsv',
  'csv-validator',
  'tsv-to-csv',
];

const JSON_MODES: JsonMode[] = [
  'json-diff',
  'json-escape',
  'json-flatten',
  'json-formatter',
  'json-minifier',
  'json-path',
  'json-schema',
  'json-sort-keys',
  'json-studio',
  'json-to-csv',
  'json-unescape',
  'json-unflatten',
  'json-validator',
  'json-viewer',
];

const isCsvMode = (mode: DataMode): mode is CsvMode => (CSV_MODES as DataMode[]).includes(mode);
const isJsonMode = (mode: DataMode): mode is JsonMode => (JSON_MODES as DataMode[]).includes(mode);

/* ------------------------------------------------------------------ */
/* Samples                                                             */
/* ------------------------------------------------------------------ */

const JSON_COMPARE_SAMPLE = `{
  "team": "LocalKit",
  "generated": "2026-02-01",
  "members": [
    {
      "id": 1,
      "name": "Ada Lovelace",
      "email": "ada@example.com",
      "admin": true,
      "score": 99,
      "tags": ["math", "engines"]
    },
    {
      "id": 3,
      "name": "Alan Turing",
      "email": "alan@example.com",
      "admin": true,
      "score": 91.25,
      "tags": ["cryptography"]
    }
  ],
  "settings": { "theme": "dark", "retentionDays": 30 }
}`;

const GHOST_BUTTON =
  'lk-interactive rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]';

const TEXTAREA_CLASS =
  'w-full resize-y rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]';

/* ------------------------------------------------------------------ */
/* CSV shell                                                           */
/* ------------------------------------------------------------------ */

const CsvTool: React.FC<{ mode: CsvMode }> = ({ mode }) => {
  const [text, setText] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [sourceName, setSourceName] = useState('');
  const [delimiter, setDelimiter] = useState<Delimiter | 'auto'>(mode === 'tsv-to-csv' ? '\t' : 'auto');
  const [hasHeader, setHasHeader] = useState(true);
  const [readError, setReadError] = useState('');

  const handleFiles = async (next: File[]) => {
    setReadError('');
    setFiles(next);
    if (next.length === 0) {
      setSourceName('');
      return;
    }
    try {
      const content = await next[0].text();
      setText(content);
      setSourceName(next[0].name);
      setDelimiter(mode === 'tsv-to-csv' ? '\t' : 'auto');
    } catch (error) {
      setReadError(error instanceof Error ? error.message : 'That file could not be read as text.');
    }
  };

  const parsed = useMemo(() => {
    if (text.trim() === '') return null;
    return parseCsv(text, {
      delimiter,
      hasHeader,
      skipEmptyLines: mode !== 'csv-cleaner' && mode !== 'csv-studio',
    });
  }, [text, delimiter, hasHeader, mode]);

  const baseName = safeBaseName(sourceName || 'data');
  const isValidator = mode === 'csv-validator';
  const structuralIssues = parsed?.errors.length ?? 0;

  const loadSample = () => {
    setText(mode === 'tsv-to-csv' ? CSV_SAMPLE.replace(/,/g, '\t') : CSV_SAMPLE);
    setSourceName('');
    setFiles([]);
    setDelimiter(mode === 'tsv-to-csv' ? '\t' : 'auto');
    setReadError('');
  };

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <Panel
          title="CSV input"
          description={sourceName === '' ? 'Drop a file or paste delimited text.' : `Loaded ${sourceName}.`}
          actions={
            <div className="flex items-center gap-1.5">
              <button type="button" onClick={loadSample} className={GHOST_BUTTON}>
                Load sample
              </button>
              <button
                type="button"
                onClick={() => {
                  setText('');
                  setFiles([]);
                  setSourceName('');
                  setReadError('');
                }}
                className={`${GHOST_BUTTON} inline-flex items-center gap-1`}
              >
                <RotateCcw className="h-3 w-3" />
                Clear
              </button>
            </div>
          }
        >
          <FileDropzone
            files={files}
            onFilesChange={(next) => {
              void handleFiles(next);
            }}
            accept=".csv,.tsv,text/csv,text/plain"
            label="Drop a CSV or TSV file"
            hint="Parsed locally with an RFC 4180 parser. Nothing is uploaded."
          />
          <label className="mt-3 block space-y-1.5">
            <span className="text-xs font-medium text-[var(--text-secondary)]">…or paste rows</span>
            <textarea
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setFiles([]);
                setSourceName('');
              }}
              rows={8}
              spellCheck={false}
              placeholder={'name,email,amount\nAda Lovelace,ada@example.com,4200'}
              className={TEXTAREA_CLASS}
            />
          </label>
        </Panel>

        <div className="space-y-4">
          <Panel title="Parsing">
            <div className="space-y-3">
              <SelectField<Delimiter | 'auto'>
                label="Delimiter"
                value={delimiter}
                onChange={setDelimiter}
                options={[
                  { id: 'auto', label: 'Auto-detect' },
                  { id: ',', label: 'Comma ( , )' },
                  { id: ';', label: 'Semicolon ( ; )' },
                  { id: '\t', label: 'Tab' },
                  { id: '|', label: 'Pipe ( | )' },
                ]}
              />
              <Toggle
                label="First row is a header"
                checked={hasHeader}
                onChange={setHasHeader}
                hint="Column names are read from row one."
              />
            </div>
          </Panel>

          <Panel title="Document">
            <StatGrid
              columns={2}
              items={[
                { label: 'Rows', value: parsed ? String(parsed.rows.length) : '—' },
                { label: 'Columns', value: parsed ? String(parsed.headers.length) : '—' },
                { label: 'Delimiter', value: parsed ? (parsed.delimiter === '\t' ? 'tab' : parsed.delimiter) : '—' },
                { label: 'Notes', value: parsed ? String(parsed.errors.length) : '—' },
              ]}
            />
            <p className="mt-2 text-[11px] leading-snug text-[var(--text-muted)]">
              {parsed
                ? `${parsed.headers.length} columns × ${parsed.rows.length} rows${structuralIssues > 0 ? ` · ${structuralIssues} structural ${structuralIssues === 1 ? 'note' : 'notes'}` : ''}`
                : 'No data parsed yet.'}
            </p>
          </Panel>
        </div>
      </div>

      {readError !== '' && <Callout tone="danger">{readError}</Callout>}

      {parsed && structuralIssues > 0 && !isValidator && (
        <Callout tone="warn">
          The parser flagged {structuralIssues} {structuralIssues === 1 ? 'issue' : 'issues'}: {parsed.errors[0].message}
          {structuralIssues > 1 ? ` (+${structuralIssues - 1} more)` : ''}
        </Callout>
      )}

      {!parsed && (
        <Panel title="Waiting for data">
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Drop a CSV/TSV file, paste rows above, or load the sample to try this tool. The parser respects quoted
            fields, escaped quotes, and embedded newlines.
          </p>
        </Panel>
      )}

      {parsed && (
        <div className="space-y-4">
          {mode === 'csv-analyzer' && <AnalyzerPanel table={parsed} />}
          {mode === 'csv-chart' && <ChartPanel table={parsed} />}
          {mode === 'csv-cleaner' && <CleanerPanel table={parsed} baseName={baseName} />}
          {mode === 'csv-delimiter-converter' && (
            <CsvConvertPanel table={parsed} baseName={baseName} title="Delimiter converter" initialTarget="," extension="csv" />
          )}
          {mode === 'csv-to-tsv' && (
            <CsvConvertPanel table={parsed} baseName={baseName} title="CSV → TSV" initialTarget={'\t'} extension="tsv" />
          )}
          {mode === 'tsv-to-csv' && (
            <CsvConvertPanel table={parsed} baseName={baseName} title="TSV → CSV" initialTarget="," extension="csv" />
          )}
          {mode === 'csv-duplicates' && <DuplicatesPanel table={parsed} baseName={baseName} />}
          {mode === 'csv-formatter' && <FormatterPanel table={parsed} baseName={baseName} />}
          {mode === 'csv-merge-columns' && <MergePanel table={parsed} baseName={baseName} />}
          {mode === 'csv-missing' && <MissingPanel table={parsed} baseName={baseName} />}
          {mode === 'csv-sort-filter' && <SortFilterPanel table={parsed} baseName={baseName} />}
          {mode === 'csv-split-column' && <SplitPanel table={parsed} baseName={baseName} />}
          {mode === 'csv-studio' && <StudioPanel table={parsed} baseName={baseName} />}
          {mode === 'csv-to-json' && <CsvToJsonPanel table={parsed} baseName={baseName} />}
          {mode === 'csv-validator' && <CsvValidatorPanel table={parsed} text={text} delimiter={delimiter} />}
        </div>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* JSON shell                                                          */
/* ------------------------------------------------------------------ */

const JsonErrorCard: React.FC<{ problem: JsonProblem }> = ({ problem }) => (
  <Panel title="Parse error">
    <Callout tone="danger">
      Line {problem.line}, column {problem.column}: {problem.message}
    </Callout>
    <pre className="mt-2 overflow-x-auto rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-[11px] leading-relaxed text-[var(--text-primary)]">
      {problem.snippet}
      {'\n'}
      {problem.caret}
    </pre>
  </Panel>
);

const JsonTool: React.FC<{ mode: JsonMode }> = ({ mode }) => {
  const [text, setText] = useState('');
  const [compareText, setCompareText] = useState('');
  const [indent, setIndent] = useState<IndentKind>('2');
  const [sortKeys, setSortKeys] = useState(false);
  const [pathQuery, setPathQuery] = useState('$.members[*].name');

  const isRaw = mode === 'json-escape' || mode === 'json-unescape';
  const parsed = useMemo(() => {
    if (isRaw || text.trim() === '') return null;
    return parseJsonAt(text);
  }, [text, isRaw]);
  const compareParsed = useMemo(() => {
    if (mode !== 'json-diff' || compareText.trim() === '') return null;
    return parseJsonAt(compareText);
  }, [mode, compareText]);

  const isValid = parsed?.ok === true;
  const parsedValue = parsed?.ok ? parsed.value : undefined;
  const stats = isValid ? jsonStats(parsedValue) : null;
  const indentValue: string | number = indent === 'tab' ? '\t' : Number(indent);
  const inputBytes = useMemo(() => new TextEncoder().encode(text).length, [text]);

  const formatted = useMemo(() => {
    if (!isValid) return '';
    return JSON.stringify(sortKeys ? sortJsonKeys(parsedValue) : parsedValue, null, indentValue) ?? '';
  }, [isValid, parsedValue, sortKeys, indentValue]);
  const compact = useMemo(() => (isValid ? JSON.stringify(parsedValue) ?? '' : ''), [isValid, parsedValue]);
  const sortedJson = useMemo(() => (isValid ? JSON.stringify(sortJsonKeys(parsedValue), null, indentValue) ?? '' : ''), [isValid, parsedValue, indentValue]);
  const schema = useMemo(() => (isValid ? JSON.stringify(inferJsonSchema(parsedValue), null, 2) : ''), [isValid, parsedValue]);

  const pathResult = useMemo<{ matches: JsonPathMatch[]; error: string }>(() => {
    if (mode !== 'json-path' || !isValid) return { matches: [], error: '' };
    try {
      return { matches: evaluateJsonPath(parsedValue, parseJsonPath(pathQuery)), error: '' };
    } catch (error) {
      return { matches: [], error: error instanceof Error ? error.message : 'Invalid path.' };
    }
  }, [mode, isValid, parsedValue, pathQuery]);

  const diff = useMemo(() => {
    if (mode !== 'json-diff' || !isValid || !compareParsed || !compareParsed.ok) return null;
    return diffJson(parsedValue, compareParsed.value);
  }, [mode, isValid, parsedValue, compareParsed]);

  const csvResult = useMemo(() => {
    if (mode !== 'json-to-csv' || !isValid) return null;
    try {
      return { table: jsonToTable(parsedValue), error: '' };
    } catch (error) {
      return { table: null, error: error instanceof Error ? error.message : 'Conversion failed.' };
    }
  }, [mode, isValid, parsedValue]);

  const escaped = isRaw && mode === 'json-escape' ? escapeJsonString(text) : '';
  const unescaped = isRaw && mode === 'json-unescape' ? unescapeJsonString(text) : '';
  const roundTripOk = mode === 'json-escape' && escaped !== '' ? JSON.parse(escaped) === text : false;

  const loadSample = () => {
    if (mode === 'json-unescape') setText('"Line one\\nLine \\"two\\" with \\\\ backslash"');
    else if (mode === 'json-escape') setText('Line one\nLine "two" with \\ backslash');
    else setText(JSON_SAMPLE);
  };

  const inputLabel =
    mode === 'json-unescape' ? 'Escaped JSON string' : mode === 'json-escape' ? 'Raw text' : 'JSON input';

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <div className="space-y-4">
          <Panel
            title={inputLabel}
            description={text === '' ? 'Paste a document or load the sample.' : `${text.length} characters loaded.`}
            actions={
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={loadSample} className={GHOST_BUTTON}>
                  Load sample
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setText('');
                    setCompareText('');
                  }}
                  className={`${GHOST_BUTTON} inline-flex items-center gap-1`}
                >
                  <RotateCcw className="h-3 w-3" />
                  Clear
                </button>
              </div>
            }
          >
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={mode === 'json-diff' ? 12 : 16}
              spellCheck={false}
              placeholder={
                isRaw
                  ? 'Paste text here'
                  : '{\n  "hello": "world",\n  "items": [1, 2, 3]\n}'
              }
              className={TEXTAREA_CLASS}
            />
            {mode === 'json-diff' && (
              <div className="mt-3 border-t border-[var(--border-subtle)] pt-3">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="text-xs font-medium text-[var(--text-secondary)]">Compare against</span>
                  <button type="button" onClick={() => setCompareText(JSON_COMPARE_SAMPLE)} className={GHOST_BUTTON}>
                    Load comparison sample
                  </button>
                </div>
                <textarea
                  value={compareText}
                  onChange={(event) => setCompareText(event.target.value)}
                  rows={12}
                  spellCheck={false}
                  placeholder={'{\n  "hello": "world",\n  "items": [1, 2, 4]\n}'}
                  className={TEXTAREA_CLASS}
                />
              </div>
            )}
          </Panel>
        </div>

        <div className="space-y-4">
          <Panel title="Status">
            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[var(--text-secondary)]">Input</span>
                <span className={isValid ? 'font-medium text-[var(--success)]' : parsed ? 'font-medium text-[var(--danger)]' : 'text-[var(--text-muted)]'}>
                  {isRaw ? 'raw text' : parsed ? (isValid ? 'valid JSON' : 'invalid JSON') : 'empty'}
                </span>
              </div>
              {mode === 'json-diff' && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[var(--text-secondary)]">Comparison</span>
                  <span className={compareParsed?.ok ? 'font-medium text-[var(--success)]' : compareParsed ? 'font-medium text-[var(--danger)]' : 'text-[var(--text-muted)]'}>
                    {compareParsed ? (compareParsed.ok ? 'valid JSON' : 'invalid JSON') : 'empty'}
                  </span>
                </div>
              )}
              <StatGrid
                columns={2}
                items={[
                  { label: 'Bytes', value: formatBytes(inputBytes) },
                  { label: 'Characters', value: String(text.length) },
                  ...(stats
                    ? [
                        { label: 'Nodes', value: String(stats.nodes) },
                        { label: 'Depth', value: String(stats.depth) },
                      ]
                    : []),
                ]}
              />
            </div>
          </Panel>

          {isValid && stats && (
            <Panel title="Shape">
              <StatGrid
                columns={2}
                items={[
                  { label: 'Type', value: stats.type },
                  { label: 'Keys / items', value: String(stats.keys) },
                ]}
              />
            </Panel>
          )}
        </div>
      </div>

      {text.trim() === '' && (
        <Panel title={isRaw ? 'Waiting for text' : 'Waiting for JSON'}>
          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            {isRaw
              ? 'Paste text above or press “Load sample”. Escaping and unescaping run entirely in this tab.'
              : 'Paste a JSON document above or press “Load sample”. Parsing happens in this tab; the error line and column are reported exactly.'}
          </p>
        </Panel>
      )}

      {parsed && !parsed.ok && <JsonErrorCard problem={parsed.problem} />}
      {mode === 'json-diff' && compareParsed && !compareParsed.ok && (
        <JsonErrorCard problem={{ ...compareParsed.problem, message: `Comparison document: ${compareParsed.problem.message}` }} />
      )}

      {isRaw && mode === 'json-escape' && (
        <Panel
          title="Escaped JSON string literal"
          description={`${text.length} characters in, ${escaped.length} escaped · round-trip ${roundTripOk ? 'verified' : 'not verified'}.`}
          actions={<ExportButton content={escaped} name="escaped-string.txt" mime="text/plain;charset=utf-8" disabled={text === ''} />}
        >
          <CodeBlock code={escaped || '""'} label="JSON string" maxHeight={320} />
        </Panel>
      )}

      {isRaw && mode === 'json-unescape' && (
        <Panel
          title="Unescaped text"
          description={`${text.length} characters in, ${unescaped.length} characters out.`}
          actions={<ExportButton content={unescaped} name="unescaped-text.txt" mime="text/plain;charset=utf-8" disabled={text === ''} />}
        >
          <CodeBlock code={unescaped || '(empty)'} label="Plain text" maxHeight={320} />
        </Panel>
      )}

      {isValid && mode === 'json-formatter' && (
        <Panel
          title="Formatted output"
          description={`${formatBytes(new TextEncoder().encode(formatted).length)} · ${indent === 'tab' ? 'tab indentation' : `${indent}-space indentation`}${sortKeys ? ' · keys sorted' : ''}.`}
          actions={<ExportButton content={formatted} name="formatted.json" mime="application/json;charset=utf-8" />}
        >
          <div className="mb-3 flex flex-wrap items-end gap-4">
            <SelectField<IndentKind>
              label="Indent"
              value={indent}
              onChange={setIndent}
              options={[
                { id: '2', label: '2 spaces' },
                { id: '4', label: '4 spaces' },
                { id: 'tab', label: 'Tab' },
              ]}
            />
            <div className="pb-1">
              <Toggle label="Sort keys recursively" checked={sortKeys} onChange={setSortKeys} />
            </div>
          </div>
          <CodeBlock code={formatted} label="JSON" maxHeight={460} />
        </Panel>
      )}

      {isValid && mode === 'json-minifier' && (
        <Panel
          title="Minified JSON"
          description={`${formatBytes(inputBytes)} → ${formatBytes(new TextEncoder().encode(compact).length)} (${compact.length} characters).`}
          actions={<ExportButton content={compact} name="minified.json" mime="application/json;charset=utf-8" />}
        >
          <CodeBlock code={compact} label="One line" maxHeight={320} />
        </Panel>
      )}

      {isValid && mode === 'json-validator' && (
        <Panel title="Validation">
          <Callout tone="info">Valid JSON — top-level value is {stats?.type}.</Callout>
          <div className="mt-3">
            <StatGrid
              columns={4}
              items={[
                { label: 'Nodes', value: String(stats?.nodes ?? 0) },
                { label: 'Max depth', value: String(stats?.depth ?? 0) },
                { label: 'Top-level keys / items', value: String(stats?.keys ?? 0) },
                { label: 'Bytes', value: formatBytes(inputBytes) },
              ]}
            />
          </div>
          <ul className="mt-3 space-y-1 text-[11px] text-[var(--text-secondary)]">
            <li>✓ Syntax accepted by the browser's strict JSON parser.</li>
            <li>✓ No trailing commas, single quotes, or unquoted keys.</li>
            <li>✓ Every value has a JSON type: object, array, string, number, boolean, or null.</li>
          </ul>
        </Panel>
      )}

      {isValid && mode === 'json-sort-keys' && (
        <Panel
          title="Sorted keys"
          description="Object keys are sorted with localeCompare at every depth; arrays keep their order."
          actions={<ExportButton content={sortedJson} name="sorted.json" mime="application/json;charset=utf-8" />}
        >
          <CodeBlock code={sortedJson} label="JSON" maxHeight={460} />
        </Panel>
      )}

      {isValid && mode === 'json-schema' && (
        <Panel
          title="Generated JSON Schema"
          description="Draft 2020-12, inferred from the document's types, required keys, and string formats."
          actions={<ExportButton content={schema} name="schema.json" mime="application/schema+json;charset=utf-8" />}
        >
          <CodeBlock code={schema} label="schema.json" maxHeight={460} />
        </Panel>
      )}

      {isValid && (mode === 'json-flatten' || mode === 'json-unflatten') && (
        <JsonStructurePanels mode={mode} value={parsedValue} />
      )}

      {isValid && mode === 'json-path' && (
        <>
          <Panel title="Path query">
            <TextField
              label="JSONPath expression"
              value={pathQuery}
              onChange={setPathQuery}
              placeholder="$.members[*].name"
              hint="Supports $.a.b, $[0], $[*], quoted keys like $['a.b'], and negative indexes."
              mono
            />
            <div className="mt-2 flex flex-wrap gap-1.5">
              {['$.members[*].name', '$.members[0]', '$.settings', '$[?]'].filter((example) => example !== '$[?]').map((example) => (
                <button key={example} type="button" onClick={() => setPathQuery(example)} className={GHOST_BUTTON}>
                  {example}
                </button>
              ))}
              <button type="button" onClick={() => setPathQuery('$')} className={GHOST_BUTTON}>
                $
              </button>
            </div>
            {pathResult.error !== '' && (
              <div className="mt-3">
                <Callout tone="danger">{pathResult.error}</Callout>
              </div>
            )}
          </Panel>

          <Panel
            title="Matches"
            description={`${pathResult.matches.length} ${pathResult.matches.length === 1 ? 'match' : 'matches'} for ${pathQuery || '$'}.`}
            actions={
              <ExportButton
                content={JSON.stringify(pathResult.matches.map((match) => match.value), null, 2)}
                name="path-matches.json"
                mime="application/json;charset=utf-8"
                disabled={pathResult.matches.length === 0}
              />
            }
          >
            {pathResult.matches.length === 0 ? (
              <p className="text-xs text-[var(--text-secondary)]">No value matches this path.</p>
            ) : (
              <div className="space-y-3">
                <DataTable
                  headers={['Path', 'Type', 'Value']}
                  rows={pathResult.matches.map((match) => [
                    match.path,
                    jsonType(match.value),
                    typeof match.value === 'string' ? match.value : JSON.stringify(match.value) ?? '',
                  ])}
                  maxHeight={320}
                />
                <CodeBlock code={JSON.stringify(pathResult.matches.map((match) => match.value), null, 2)} label="Values" maxHeight={240} />
              </div>
            )}
          </Panel>
        </>
      )}

      {isValid && mode === 'json-diff' && (
        <>
          {!compareParsed ? (
            <Callout tone="info">Paste a second JSON document in “Compare against” to see added, removed, and changed paths.</Callout>
          ) : !compareParsed.ok ? (
            <Callout tone="warn">The comparison document is not valid JSON — the parse error is shown above.</Callout>
          ) : diff ? (
            <Panel
              title="Differences"
              description={`${diff.length} ${diff.length === 1 ? 'difference' : 'differences'} between the two documents.`}
              actions={
                <ExportButton
                  content={toCsv(
                    {
                      headers: ['path', 'kind', 'left', 'right'],
                      rows: diff.map((entry) => [entry.path, entry.kind, entry.left, entry.right]),
                    },
                    ','
                  )}
                  name="json-diff.csv"
                  mime="text/csv;charset=utf-8"
                  disabled={diff.length === 0}
                />
              }
            >
              <StatGrid
                columns={3}
                items={[
                  { label: 'Added', value: String(diff.filter((entry) => entry.kind === 'added').length) },
                  { label: 'Removed', value: String(diff.filter((entry) => entry.kind === 'removed').length) },
                  { label: 'Changed', value: String(diff.filter((entry) => entry.kind === 'changed').length) },
                ]}
              />
              <div className="mt-3">
                <DataTable
                  headers={['Path', 'Kind', 'Left', 'Right']}
                  rows={diff.map((entry) => [entry.path, entry.kind, entry.left, entry.right])}
                  maxHeight={420}
                  emphasizeColumns={[1]}
                  emptyLabel="The documents are identical."
                  previewLimit={500}
                />
              </div>
              {diff.length > 500 && (
                <p className="mt-2 text-[11px] text-[var(--text-muted)]">
                  Showing the first 500 of {diff.length} differences; the CSV export includes all of them.
                </p>
              )}
            </Panel>
          ) : null}
        </>
      )}

      {isValid && mode === 'json-studio' && (
        <>
          <Panel title="Document map" description={`${stats?.nodes ?? 0} nodes · depth ${stats?.depth ?? 0} · top-level ${stats?.type}.`}>
            <Callout tone="info">
              Valid JSON · {stats?.keys ?? 0} top-level {parsedValue !== null && Array.isArray(parsedValue) ? 'items' : 'keys'} ·
              everything below is inspectable.
            </Callout>
            <div className="mt-3">
              <JsonTree value={parsedValue} />
            </div>
          </Panel>
          <Panel
            title="Formatted output"
            description="Inspect, validate, and export from one place."
            actions={<ExportButton content={formatted} name="formatted.json" mime="application/json;charset=utf-8" />}
          >
            <div className="mb-3 flex flex-wrap items-end gap-4">
              <SelectField<IndentKind>
                label="Indent"
                value={indent}
                onChange={setIndent}
                options={[
                  { id: '2', label: '2 spaces' },
                  { id: '4', label: '4 spaces' },
                  { id: 'tab', label: 'Tab' },
                ]}
              />
              <div className="pb-1">
                <Toggle label="Sort keys" checked={sortKeys} onChange={setSortKeys} />
              </div>
            </div>
            <CodeBlock code={formatted} label="JSON" maxHeight={380} />
          </Panel>
        </>
      )}

      {isValid && mode === 'json-viewer' && (
        <Panel title="Tree view" description="Click any object or array to expand or collapse it.">
          <JsonTree value={parsedValue} />
        </Panel>
      )}

      {isValid && mode === 'json-to-csv' && csvResult && (
        <>
          {csvResult.table ? (
            <Panel
              title="CSV output"
              description={`${csvResult.table.rows.length} rows · ${csvResult.table.headers.length} columns.`}
              actions={<ExportButton content={toCsv(csvResult.table, ',')} name="converted.csv" mime="text/csv;charset=utf-8" />}
            >
              <DataTable headers={csvResult.table.headers} rows={csvResult.table.rows} maxHeight={400} showIndex />
            </Panel>
          ) : (
            <Callout tone="danger">{csvResult.error || 'The JSON could not be converted to a table.'}</Callout>
          )}
        </>
      )}
    </div>
  );
};

/* ------------------------------------------------------------------ */
/* Dispatch                                                            */
/* ------------------------------------------------------------------ */

export const DataSuite: React.FC<{ mode: DataMode }> = ({ mode }) => {
  if (mode === 'yaml-json') return <YamlJsonTool />;
  if (mode === 'csv-to-sql') return <CodeTool spec={CSV_SQL_SPEC} />;
  if (mode === 'json-to-sql') return <CodeTool spec={JSON_SQL_SPEC} />;
  if (mode === 'json-to-typescript') return <CodeTool spec={TYPESCRIPT_SPEC} />;
  if (mode === 'mock-csv' || mode === 'mock-data-generator') return <MockTool mode={mode} />;
  if (mode === 'percentile-calculator' || mode === 'standard-deviation' || mode === 'statistics-calculator') {
    return <StatsTool mode={mode} />;
  }
  if (isJsonMode(mode)) return <JsonTool mode={mode} />;
  if (isCsvMode(mode)) return <CsvTool mode={mode} />;
  return <Callout tone="danger">No renderer is registered for “{mode}”.</Callout>;
};
