import React, { useMemo, useState } from 'react';
import { Download, RotateCcw, Sparkles } from 'lucide-react';
import { marked } from 'marked';
import {
  analyseText,
  diffLines,
  inspectUnicode,
  loremIpsum,
  readingTimeLabel,
  summariseDiff,
  type DiffLine,
  type TextStats,
} from '../../engines/text';
import {
  Callout,
  CodeBlock,
  CopyButton,
  Panel,
  Segmented,
  Slider,
  StatGrid,
  Toggle,
} from '../../components/ui/Controls';
import { downloadBlobImmediate } from '../../utils/download';
import { formatBytes } from '../../utils/format';
import { TextTransformTool } from '../shared/TextTransformTool';
import { TEXT_SPECS } from './textSpecs';

export type TextMode =
  | 'bold-text-generator' | 'bubble-text' | 'camel-case' | 'case-converter'
  | 'character-counter' | 'constant-case' | 'cursive-text-generator' | 'dot-case'
  | 'duplicate-word-finder' | 'extract-emails' | 'extract-hashtags' | 'extract-mentions'
  | 'extract-numbers' | 'extract-phone-numbers' | 'extract-urls' | 'fancy-text-generator'
  | 'fancy-to-plain-text' | 'find-replace' | 'html-to-markdown' | 'italic-text-generator'
  | 'kebab-case' | 'line-counter' | 'line-numbers' | 'lorem-ipsum'
  | 'lowercase' | 'markdown-diff' | 'markdown-editor' | 'markdown-formatter'
  | 'markdown-link-extractor' | 'markdown-preview' | 'markdown-to-html' | 'markdown-toc'
  | 'paragraph-counter' | 'pascal-case' | 'path-case' | 'reading-time'
  | 'remove-duplicate-lines' | 'remove-empty-lines' | 'remove-extra-spaces' | 'repeated-phrase-finder'
  | 'reverse-lines' | 'sentence-case' | 'sentence-counter' | 'shuffle-lines'
  | 'slug-generator' | 'small-caps-text' | 'smart-quotes' | 'snake-case'
  | 'sort-lines' | 'strikethrough-text' | 'strip-html-tags' | 'text-analyzer'
  | 'text-cleaner' | 'text-diff' | 'text-redactor' | 'title-case'
  | 'trim-whitespace' | 'unicode-inspector' | 'uppercase' | 'upside-down-text'
  | 'whitespace-visualizer' | 'word-counter';

type StatsMode =
  | 'character-counter' | 'word-counter' | 'line-counter' | 'paragraph-counter'
  | 'sentence-counter' | 'reading-time' | 'text-analyzer';
type DiffMode = 'text-diff' | 'markdown-diff';
type MarkdownMode = 'markdown-editor' | 'markdown-preview' | 'markdown-to-html' | 'markdown-formatter';

const ACTION_BTN =
  'lk-interactive inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--accent)] hover:text-[var(--text-primary)] disabled:opacity-40';

const PREVIEW_CLASSES = [
  'max-h-[34rem] overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-sm leading-relaxed text-[var(--text-primary)]',
  '[&_h1]:mb-2 [&_h1]:mt-4 [&_h1]:text-2xl [&_h1]:font-semibold [&_h1]:tracking-tight',
  '[&_h2]:mb-1.5 [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-semibold',
  '[&_h3]:mb-1 [&_h3]:mt-3 [&_h3]:text-base [&_h3]:font-semibold',
  '[&_p]:my-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_li]:my-0.5',
  '[&_a]:text-[var(--accent)] [&_a]:underline [&_a]:underline-offset-2 [&_strong]:font-semibold',
  '[&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-[var(--border-strong)] [&_blockquote]:pl-3 [&_blockquote]:text-[var(--text-secondary)]',
  '[&_code]:rounded [&_code]:bg-[var(--bg-muted)] [&_code]:px-1 [&_code]:py-0.5 [&_code]:font-mono [&_code]:text-[0.85em]',
  '[&_pre]:my-3 [&_pre]:overflow-auto [&_pre]:rounded-lg [&_pre]:border [&_pre]:border-[var(--border-subtle)] [&_pre]:bg-[var(--bg-surface)] [&_pre]:p-3',
  '[&_pre_code]:bg-transparent [&_pre_code]:p-0',
  '[&_table]:my-3 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-[var(--border-subtle)] [&_th]:bg-[var(--bg-muted)] [&_th]:px-2 [&_th]:py-1 [&_th]:text-left [&_td]:border [&_td]:border-[var(--border-subtle)] [&_td]:px-2 [&_td]:py-1',
].join(' ');

const STATS_SAMPLE = `LocalKit keeps every utility in the browser tab.

Nothing is uploaded, saved, or logged. The text suite handles counters, case transforms,
extraction, redaction, Markdown, and line cleaning. Paste your own text to replace this sample.`;

const DIFF_LEFT = `Release notes — v1.4

- Faster startup
- New text tools
- Fix export bug

Known issues: none.`;

const DIFF_RIGHT = `Release notes — v1.5

- Faster startup
- New text and PDF tools
- Fix export bug
- Add dark mode

Known issues: Safari 14.`;

const MD_DIFF_LEFT = `# Release notes

## Text tools

- Case converter
- Word counter
- Markdown preview
`;

const MD_DIFF_RIGHT = `# Release notes

## Text tools

- Case converter and slug generator
- Word counter
- Markdown preview and HTML export
- Text redactor
`;

const MARKDOWN_SAMPLE = [
  '# LocalKit text suite',
  '',
  'Everything here runs **in your browser**. No uploads, no accounts.',
  '',
  '## What is inside',
  '',
  '- Counters and readability',
  '- Case and fancy-text transforms',
  '- Markdown preview, formatting, and HTML export',
  '',
  '> Tip: the preview is sanitised before it reaches the DOM.',
  '',
  '```ts',
  'const stats = analyseText(source);',
  'console.log(stats.words);',
  '```',
  '',
  'Read the [engine notes](https://example.com/engines) for the full API.',
  '',
  '| Tool | Status |',
  '| --- | --- |',
  '| Diff | Ready |',
  '| Redactor | Ready |',
].join('\n');

const UNICODE_SAMPLE = 'Héllo, 世界 👋\nTab:\tEnd.';

const glyphOf = (char: string): string => {
  if (char === '\n') return '↵';
  if (char === '\t') return '⇥';
  if (char === '\r') return '␍';
  if (char === ' ') return '␠';
  return char;
};

function sanitiseHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, iframe, object, embed, link, style').forEach((element) => element.remove());
  for (const element of [doc.body, ...doc.body.querySelectorAll('*')]) {
    for (const attribute of [...element.attributes]) {
      const name = attribute.name.toLowerCase();
      const value = attribute.value.replace(/[\u0000-\u0020]+/g, '').toLowerCase();
      if (name.startsWith('on') || name === 'srcdoc' || value.startsWith('javascript:')) {
        element.removeAttribute(attribute.name);
      }
    }
  }
  return doc.body.innerHTML;
}

function renderMarkdown(markdown: string): string {
  try {
    const rendered = marked.parse(markdown, { async: false });
    return sanitiseHtml(typeof rendered === 'string' ? rendered : '');
  } catch {
    return '<p>This Markdown could not be rendered.</p>';
  }
}

function formatMarkdown(input: string): string {
  const lines = input.replace(/\r\n?/g, '\n').split('\n');
  const out: string[] = [];
  let inFence = false;

  for (const raw of lines) {
    const trimmed = raw.replace(/[ \t]+$/, '');
    if (/^\s*(`{3,}|~{3,})/.test(trimmed)) {
      if (!inFence) {
        if (out.length > 0 && out[out.length - 1] !== '') out.push('');
        inFence = true;
        out.push(trimmed);
        continue;
      }
      inFence = false;
      out.push(trimmed);
      out.push('');
      continue;
    }
    if (inFence) {
      out.push(raw);
      continue;
    }

    let line = trimmed;
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      if (out.length > 0 && out[out.length - 1] !== '') out.push('');
      out.push(`${heading[1]} ${heading[2].trim()}`);
      out.push('');
      continue;
    }
    const bullet = line.match(/^(\s*)[*+]\s+(.*)$/);
    if (bullet) line = `${bullet[1]}- ${bullet[2]}`;
    const ordered = line.match(/^(\s*)(\d+)[.)]\s+(.*)$/);
    if (ordered) line = `${ordered[1]}${ordered[2]}. ${ordered[3]}`;
    out.push(line);
  }

  const cleaned: string[] = [];
  for (const line of out) {
    if (line === '' && cleaned[cleaned.length - 1] === '') continue;
    cleaned.push(line);
  }
  return cleaned.join('\n').replace(/^\n+|\n+$/g, '');
}

const SourceTextarea: React.FC<{
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  rows?: number;
}> = ({ value, onChange, placeholder, rows = 12 }) => (
  <textarea
    value={value}
    onChange={(event) => onChange(event.target.value)}
    placeholder={placeholder}
    rows={rows}
    spellCheck={false}
    className="w-full resize-y rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
  />
);

const EditorActions: React.FC<{ onSample: () => void; onClear: () => void }> = ({ onSample, onClear }) => (
  <div className="flex items-center gap-1.5">
    <button type="button" onClick={onSample} className={ACTION_BTN}>
      <Sparkles className="h-3 w-3" />
      Sample
    </button>
    <button type="button" onClick={onClear} className={ACTION_BTN}>
      <RotateCcw className="h-3 w-3" />
      Clear
    </button>
  </div>
);

/* ------------------------------ Stats ------------------------------ */

const leadStat = (mode: StatsMode, stats: TextStats): { label: string; value: string; hint: string } => {
  const perSentence = stats.sentences > 0 ? Math.round((stats.words / stats.sentences) * 10) / 10 : 0;
  switch (mode) {
    case 'character-counter':
      return { label: 'Characters', value: String(stats.characters), hint: `${stats.charactersNoSpaces} without spaces · ${formatBytes(stats.bytes)}` };
    case 'word-counter':
      return { label: 'Words', value: String(stats.words), hint: `${stats.uniqueWords} unique · ${stats.averageWordLength} letters per word on average` };
    case 'line-counter':
      return { label: 'Lines', value: String(stats.lines), hint: `${stats.nonEmptyLines} non-empty · ${stats.paragraphs} paragraphs` };
    case 'paragraph-counter':
      return { label: 'Paragraphs', value: String(stats.paragraphs), hint: `${stats.lines} lines · ${stats.sentences} sentences` };
    case 'sentence-counter':
      return { label: 'Sentences', value: String(stats.sentences), hint: `${stats.words} words · ${perSentence} words per sentence` };
    case 'reading-time':
      return { label: 'Reading time', value: readingTimeLabel(stats.readingSeconds), hint: `Speaking: ${readingTimeLabel(stats.speakingSeconds)} · 225 wpm reading, 130 wpm speaking` };
    default:
      return { label: 'Words', value: String(stats.words), hint: `${stats.characters} characters · ${stats.uniqueWords} unique words · ${stats.sentences} sentences` };
  }
};

const TextStatsTool: React.FC<{ mode: StatsMode }> = ({ mode }) => {
  const [text, setText] = useState('');
  const stats = useMemo(() => analyseText(text, 10), [text]);
  const lead = leadStat(mode, stats);
  const metrics = [
    { label: 'Characters', value: String(stats.characters) },
    { label: 'Characters (no spaces)', value: String(stats.charactersNoSpaces) },
    { label: 'Words', value: String(stats.words) },
    { label: 'Unique words', value: String(stats.uniqueWords) },
    { label: 'Sentences', value: String(stats.sentences) },
    { label: 'Paragraphs', value: String(stats.paragraphs) },
    { label: 'Lines', value: String(stats.lines) },
    { label: 'Non-empty lines', value: String(stats.nonEmptyLines) },
    { label: 'Bytes (UTF-8)', value: `${stats.bytes}` },
    { label: 'Reading time', value: readingTimeLabel(stats.readingSeconds) },
    { label: 'Speaking time', value: readingTimeLabel(stats.speakingSeconds) },
    { label: 'Avg word length', value: String(stats.averageWordLength) },
    { label: 'Longest word', value: stats.longestWord || '—' },
  ];
  const top = stats.topWords;
  const busiest = top[0]?.count ?? 1;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <Panel title="Text" description="Counts update as you type. Everything stays in this tab." actions={<EditorActions onSample={() => setText(STATS_SAMPLE)} onClear={() => setText('')} />}>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder="Paste or type text to measure…"
            rows={12}
            spellCheck={false}
            className="w-full resize-y rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 text-sm leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]"
          />
        </Panel>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <p className="text-[11px] font-medium uppercase tracking-wide text-[var(--text-muted)]">{lead.label}</p>
          <p className="mt-1 font-mono text-4xl font-semibold tabular-nums text-[var(--text-primary)]">{lead.value}</p>
          <p className="mt-2 text-xs leading-snug text-[var(--text-secondary)]">{lead.hint}</p>
        </div>
      </div>

      <StatGrid items={metrics.filter((metric) => metric.label !== lead.label)} columns={4} />

      <Panel title="Top words" description="Lower-cased, two letters or more. Bars are relative to the most frequent word.">
        {top.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">No words to count yet.</p>
        ) : (
          <table className="w-full border-collapse text-left">
            <tbody>
              {top.map((entry) => (
                <tr key={entry.word}>
                  <td className="w-28 py-0.5 pr-2.5 font-mono text-xs text-[var(--text-primary)]">{entry.word}</td>
                  <td className="py-0.5 pr-2.5">
                    <div className="h-2 overflow-hidden rounded bg-[var(--bg-muted)]">
                      <div className="h-full rounded bg-[var(--accent)]" style={{ width: `${Math.max(4, Math.round((entry.count / busiest) * 100))}%` }} />
                    </div>
                  </td>
                  <td className="w-8 py-0.5 text-right font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">{entry.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Panel>
    </div>
  );
};

/* ------------------------------- Diff ------------------------------- */

interface SplitRow {
  left?: DiffLine;
  right?: DiffLine;
}

function splitRows(diff: DiffLine[]): SplitRow[] {
  const rows: SplitRow[] = [];
  let index = 0;
  while (index < diff.length) {
    const line = diff[index];
    if (line.op === 'equal') {
      rows.push({ left: line, right: line });
      index += 1;
      continue;
    }
    const deletes: DiffLine[] = [];
    const inserts: DiffLine[] = [];
    while (index < diff.length && diff[index].op !== 'equal') {
      const item = diff[index];
      if (item.op === 'delete') deletes.push(item);
      else inserts.push(item);
      index += 1;
    }
    const length = Math.max(deletes.length, inserts.length);
    for (let i = 0; i < length; i += 1) rows.push({ left: deletes[i], right: inserts[i] });
  }
  return rows;
}

const DiffCell: React.FC<{ line?: DiffLine; side: 'left' | 'right' }> = ({ line, side }) => {
  const number = line ? (side === 'left' ? line.leftLine : line.rightLine) : undefined;
  const tone = !line
    ? 'bg-[var(--bg-muted)]'
    : line.op === 'delete'
      ? 'bg-[var(--danger-soft)]'
      : line.op === 'insert'
        ? 'bg-[var(--success-soft)]'
        : '';
  const text = line?.op === 'delete' ? 'text-[var(--danger)]' : line?.op === 'insert' ? 'text-[var(--success)]' : 'text-[var(--text-primary)]';
  return (
    <div className={`flex min-h-[1.75rem] gap-2 border-b border-[var(--border-subtle)] px-2 py-0.5 ${tone}`}>
      <span className="w-8 shrink-0 select-none text-right font-mono text-[10px] leading-5 text-[var(--text-muted)]">
        {number ?? ''}
      </span>
      <span className={`min-w-0 whitespace-pre-wrap break-all font-mono text-[11.5px] leading-5 ${text}`}>
        {line ? line.text || ' ' : ''}
      </span>
    </div>
  );
};

const DiffTool: React.FC<{ mode: DiffMode }> = ({ mode }) => {
  const isMarkdown = mode === 'markdown-diff';
  const [left, setLeft] = useState(isMarkdown ? MD_DIFF_LEFT : DIFF_LEFT);
  const [right, setRight] = useState(isMarkdown ? MD_DIFF_RIGHT : DIFF_RIGHT);
  const [view, setView] = useState<'unified' | 'split'>('unified');

  const result = useMemo(() => {
    try {
      const diff = diffLines(left, right);
      return { diff, summary: summariseDiff(diff), error: '' };
    } catch (error) {
      return {
        diff: [] as DiffLine[],
        summary: null,
        error: error instanceof Error ? error.message : 'Those inputs could not be compared.',
      };
    }
  }, [left, right]);

  const unified = useMemo(
    () =>
      ['--- original', '+++ changed', ...result.diff.map((line) => `${line.op === 'insert' ? '+' : line.op === 'delete' ? '-' : ' '}${line.text}`)].join('\n'),
    [result.diff]
  );

  const download = () =>
    downloadBlobImmediate(unified, `localkit-${mode}.diff`, 'text/plain;charset=utf-8');

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel
          title="Original"
          actions={
            <EditorActions
              onSample={() => { setLeft(isMarkdown ? MD_DIFF_LEFT : DIFF_LEFT); setRight(isMarkdown ? MD_DIFF_RIGHT : DIFF_RIGHT); }}
              onClear={() => { setLeft(''); setRight(''); }}
            />
          }
        >
          <SourceTextarea value={left} onChange={setLeft} placeholder="Paste the original text…" rows={10} />
        </Panel>
        <Panel title="Changed" actions={<CopyButton text={right} label="Copy changed" />}>
          <SourceTextarea value={right} onChange={setRight} placeholder="Paste the changed text…" rows={10} />
        </Panel>
      </div>

      {result.error ? (
        <Callout tone="danger">{result.error}</Callout>
      ) : (
        <>
          <StatGrid
            columns={4}
            items={result.summary ? [
              { label: 'Added lines', value: `+${result.summary.added}` },
              { label: 'Removed lines', value: `−${result.summary.removed}` },
              { label: 'Similarity', value: `${Math.round(result.summary.similarity * 100)}%` },
              { label: 'Unchanged', value: String(result.summary.unchanged) },
            ] : []}
          />

          <Panel
            title="Changes"
            description={`${isMarkdown ? 'Markdown' : 'Plain text'} · choose unified or side-by-side.`}
            actions={
              <div className="flex flex-wrap items-center gap-1.5">
                <Segmented
                  value={view}
                  onChange={setView}
                  options={[{ id: 'unified', label: 'Unified' }, { id: 'split', label: 'Split' }]}
                  ariaLabel="Diff layout"
                  size="sm"
                />
                <CopyButton text={unified} label="Copy diff" />
                <button type="button" onClick={download} disabled={left === '' && right === ''} className={ACTION_BTN}>
                  <Download className="h-3 w-3" />
                  .diff
                </button>
              </div>
            }
          >
            {left === '' && right === '' ? (
              <p className="text-xs text-[var(--text-muted)]">Both sides are empty.</p>
            ) : view === 'unified' ? (
              <div className="max-h-[30rem] overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-[11.5px] leading-5">
                {result.diff.map((line, index) => {
                  const tone =
                    line.op === 'insert'
                      ? 'border-[var(--success)] bg-[var(--success-soft)] text-[var(--success)]'
                      : line.op === 'delete'
                        ? 'border-[var(--danger)] bg-[var(--danger-soft)] text-[var(--danger)]'
                        : 'border-transparent text-[var(--text-primary)]';
                  return (
                    <div key={index} className={`flex gap-2 border-l-2 px-2 ${tone}`}>
                      <span className="w-8 shrink-0 select-none text-right text-[10px] text-[var(--text-muted)]">
                        {line.leftLine ?? ''}
                      </span>
                      <span className="w-8 shrink-0 select-none text-right text-[10px] text-[var(--text-muted)]">
                        {line.rightLine ?? ''}
                      </span>
                      <span className="min-w-0 whitespace-pre-wrap break-all">
                        <span className="mr-1 inline-block w-2 select-none text-[var(--text-muted)]">
                          {line.op === 'insert' ? '+' : line.op === 'delete' ? '-' : ' '}
                        </span>
                        {line.text || ' '}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="max-h-[30rem] overflow-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)]">
                {splitRows(result.diff).map((row, index) => (
                  <div key={index} className="grid grid-cols-2">
                    <DiffCell line={row.left} side="left" />
                    <div className="border-l border-[var(--border-subtle)]">
                      <DiffCell line={row.right} side="right" />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Panel>
        </>
      )}
    </div>
  );
};

/* ----------------------------- Markdown ----------------------------- */

const MarkdownTool: React.FC<{ mode: MarkdownMode }> = ({ mode }) => {
  const startsOpen = mode === 'markdown-editor' || mode === 'markdown-formatter';
  const [source, setSource] = useState(MARKDOWN_SAMPLE);
  const [editorOpen, setEditorOpen] = useState(startsOpen);
  const html = useMemo(() => renderMarkdown(source), [source]);
  const formatted = useMemo(() => formatMarkdown(source), [source]);
  const isHtml = mode === 'markdown-to-html';
  const isFormatter = mode === 'markdown-formatter';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-[var(--text-secondary)]">
          {isHtml
            ? 'Markdown converted to sanitised HTML.'
            : isFormatter
              ? 'Normalises heading spacing and list markers. Fenced code blocks are left alone.'
              : 'Live preview of your Markdown.'}
        </p>
        {!startsOpen && (
          <button type="button" onClick={() => setEditorOpen((open) => !open)} className={ACTION_BTN}>
            {editorOpen ? 'Hide editor' : 'Edit source'}
          </button>
        )}
      </div>

      <div className={`grid gap-4 ${editorOpen ? 'lg:grid-cols-2' : ''}`}>
        {editorOpen && (
          <Panel
            title="Markdown source"
            description="GitHub-flavoured Markdown, rendered locally."
            actions={
              <EditorActions
                onSample={() => setSource(MARKDOWN_SAMPLE)}
                onClear={() => setSource('')}
              />
            }
          >
            <SourceTextarea value={source} onChange={setSource} placeholder="# Write Markdown here…" rows={18} />
          </Panel>
        )}
        <Panel
          title="Preview"
          description="Sanitised before rendering."
          actions={<CopyButton text={html} label="Copy HTML" />}
        >
          {source.trim() === '' ? (
            <p className="text-xs text-[var(--text-muted)]">Nothing to preview yet.</p>
          ) : (
            <div className={PREVIEW_CLASSES} dangerouslySetInnerHTML={{ __html: html }} />
          )}
        </Panel>
      </div>

      {isHtml && (
        <Panel title="Sanitised HTML" description="Ready to paste into a page.">
          <CodeBlock code={html} label="output.html" language="html" maxHeight={420} />
        </Panel>
      )}

      {isFormatter && (
        <Panel
          title="Formatted Markdown"
          description="Headings get one space and a blank line; bullets become -, ordered markers become 1."
          actions={<CopyButton text={formatted} label="Copy Markdown" />}
        >
          <CodeBlock code={formatted} label="formatted.md" language="markdown" maxHeight={360} />
        </Panel>
      )}

      <p className="text-[11px] leading-snug text-[var(--text-muted)]">
        Preview is sanitised: script, iframe, object, embed, link and style elements, every on* attribute, and
        javascript: URLs are stripped before rendering.
      </p>
    </div>
  );
};

/* ------------------------------ Unicode ----------------------------- */

const UnicodeInspector: React.FC = () => {
  const [text, setText] = useState(UNICODE_SAMPLE);
  const rows = useMemo(() => inspectUnicode(text), [text]);
  const blocks = new Set(rows.map((row) => row.name)).size;
  const bytes = rows.reduce((sum, row) => sum + row.utf8.split(' ').length, 0);
  const supplementary = rows.filter((row) => row.decimal > 0xffff).length;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_17rem]">
        <Panel title="Text to inspect" description="Shows the first 400 characters, one code point per row." actions={<EditorActions onSample={() => setText(UNICODE_SAMPLE)} onClear={() => setText('')} />}>
          <SourceTextarea value={text} onChange={setText} placeholder="Paste characters to inspect…" rows={5} />
        </Panel>
        <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          <StatGrid columns={2} items={[
            { label: 'Characters', value: String(rows.length) },
            { label: 'UTF-8 bytes', value: String(bytes) },
            { label: 'Blocks', value: String(blocks) },
            { label: 'Above BMP', value: String(supplementary) },
          ]} />
        </div>
      </div>

      {text.length > 400 && <Callout tone="info">Only the first 400 characters are inspected.</Callout>}

      <Panel title="Code points" description="Every row is one Unicode code point, in source order.">
        {rows.length === 0 ? (
          <p className="text-xs text-[var(--text-muted)]">Nothing to inspect yet.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-[var(--border-subtle)]">
            <table className="w-full min-w-[56rem] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)] text-[10px] uppercase tracking-wide text-[var(--text-muted)]">
                  <th className="px-2 py-1.5 font-medium">Glyph</th><th className="px-2 py-1.5 font-medium">Code point</th><th className="px-2 py-1.5 font-medium">Decimal</th>
                  <th className="px-2 py-1.5 font-medium">Block</th><th className="px-2 py-1.5 font-medium">Category</th><th className="px-2 py-1.5 font-medium">UTF-8</th>
                  <th className="px-2 py-1.5 font-medium">UTF-16</th><th className="px-2 py-1.5 font-medium">HTML entity</th><th className="px-2 py-1.5 font-medium">Copy</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row, index) => (
                  <tr key={`${row.codePoint}-${index}`} className="border-b border-[var(--border-subtle)] last:border-b-0">
                    <td className="px-2 py-1.5">
                      <span className="inline-flex h-7 min-w-7 items-center justify-center rounded border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-1 font-mono text-base text-[var(--text-primary)]">
                        {glyphOf(row.char)}
                      </span>
                    </td>
                    <td className="px-2 py-1.5 font-mono text-[11px] text-[var(--text-primary)]">{row.codePoint}</td>
                    <td className="px-2 py-1.5 font-mono text-[11px] tabular-nums text-[var(--text-secondary)]">{row.decimal}</td>
                    <td className="px-2 py-1.5 text-[var(--text-secondary)]">{row.name}</td>
                    <td className="px-2 py-1.5 text-[var(--text-secondary)]">{row.category}</td>
                    <td className="px-2 py-1.5 font-mono text-[11px] text-[var(--text-secondary)]">{row.utf8}</td>
                    <td className="px-2 py-1.5 font-mono text-[11px] text-[var(--text-secondary)]">{row.utf16}</td>
                    <td className="px-2 py-1.5 font-mono text-[11px] text-[var(--text-secondary)]">{row.htmlEntity}</td>
                    <td className="px-2 py-1.5">
                      <CopyButton text={row.char} label="Copy" className="px-1.5 py-0.5" />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <p className="text-[11px] leading-snug text-[var(--text-muted)]">
        Block and category names are readable approximations from a built-in table, not ICU data, so rare scripts
        may show as “Unassigned / other”.
      </p>
    </div>
  );
};

/* ------------------------------ Lorem ------------------------------- */

const LoremTool: React.FC = () => {
  const [unit, setUnit] = useState<'paragraphs' | 'sentences' | 'words'>('paragraphs');
  const [count, setCount] = useState(3);
  const [vocabulary, setVocabulary] = useState<'classic' | 'design'>('classic');
  const [startClassic, setStartClassic] = useState(true);
  const output = loremIpsum(count, unit, vocabulary, startClassic);
  const stats = analyseText(output);

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_18rem]">
      <Panel
        title="Placeholder text"
        description={`${stats.words} words · ${stats.characters} characters · ${readingTimeLabel(stats.readingSeconds)} to read`}
        actions={
          <div className="flex items-center gap-1.5">
            <CopyButton text={output} label="Copy text" />
            <button type="button" onClick={() => downloadBlobImmediate(output, 'localkit-lorem.txt', 'text/plain;charset=utf-8')} className={ACTION_BTN}>
              <Download className="h-3 w-3" />
              .txt
            </button>
          </div>
        }
      >
        <pre className="max-h-[34rem] overflow-auto whitespace-pre-wrap break-words rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-4 text-sm leading-relaxed text-[var(--text-primary)]">
          {output}
        </pre>
      </Panel>

      <Panel title="Generate">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">Unit</span>
            <Segmented value={unit} onChange={setUnit} ariaLabel="Lorem unit" options={[
              { id: 'paragraphs', label: 'Paragraphs' },
              { id: 'sentences', label: 'Sentences' },
              { id: 'words', label: 'Words' },
            ]} />
          </div>
          <Slider label="Count" value={count} onChange={setCount} min={1} max={20} />
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-[var(--text-secondary)]">Vocabulary</span>
            <Segmented value={vocabulary} onChange={setVocabulary} ariaLabel="Lorem vocabulary" options={[
              { id: 'classic', label: 'Classic Latin' },
              { id: 'design', label: 'Design brief' },
            ]} />
          </div>
          <Toggle label="Start with classic lorem ipsum" checked={startClassic} onChange={setStartClassic} hint="Only applies to the classic vocabulary." />
          <p className="text-[11px] leading-snug text-[var(--text-muted)]">Fixed seed, so the same settings always produce the same text.</p>
        </div>
      </Panel>
    </div>
  );
};

/* ----------------------------- Dispatch ----------------------------- */

export const TextSuite: React.FC<{ mode: TextMode }> = ({ mode }) => {
  switch (mode) {
    case 'character-counter':
    case 'word-counter':
    case 'line-counter':
    case 'paragraph-counter':
    case 'sentence-counter':
    case 'reading-time':
    case 'text-analyzer':
      return <TextStatsTool key={mode} mode={mode} />;
    case 'text-diff':
    case 'markdown-diff':
      return <DiffTool key={mode} mode={mode} />;
    case 'markdown-editor':
    case 'markdown-preview':
    case 'markdown-to-html':
    case 'markdown-formatter':
      return <MarkdownTool key={mode} mode={mode} />;
    case 'unicode-inspector':
      return <UnicodeInspector />;
    case 'lorem-ipsum':
      return <LoremTool />;
    default:
      break;
  }

  const spec = TEXT_SPECS[mode];
  if (!spec) {
    return <Callout tone="warn">No text tool is mapped to “{mode}”.</Callout>;
  }
  return <TextTransformTool key={mode} spec={spec} outputFileName={`localkit-${mode}.txt`} />;
};
