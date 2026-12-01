import React, { useId, useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import {
  Callout,
  CodeBlock,
  CopyButton,
  Panel,
  Segmented,
  StatGrid,
  TextField,
  Toggle,
} from '../../components/ui/Controls';
import { downloadBlobImmediate } from '../../utils/download';

export type DesignCssMode = 'css-formatter' | 'css-playground';

const BTN =
  'lk-interactive inline-flex items-center gap-1.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[11px] font-medium text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)] disabled:cursor-not-allowed disabled:opacity-40';

/* ---------------------------- CSS parsing ---------------------------- */

interface CssDecl {
  kind: 'decl';
  raw: string;
}
interface CssBlock {
  kind: 'block';
  prelude: string;
  children: CssNode[];
}
interface CssComment {
  kind: 'comment';
  text: string;
}
type CssNode = CssDecl | CssBlock | CssComment;

type RawToken = { type: 'text' | 'open' | 'close' | 'semicolon' | 'comment'; value: string };

/** Splits CSS into text runs, comments, block delimiters and semicolons. */
function tokenizeCss(css: string): RawToken[] {
  const tokens: RawToken[] = [];
  let buffer = '';
  let parens = 0;
  let i = 0;
  const flush = () => {
    if (buffer.trim()) tokens.push({ type: 'text', value: buffer });
    buffer = '';
  };
  while (i < css.length) {
    const ch = css[i];
    if (ch === '/' && css[i + 1] === '*') {
      flush();
      const end = css.indexOf('*/', i + 2);
      const stop = end === -1 ? css.length : end + 2;
      tokens.push({ type: 'comment', value: css.slice(i, stop) });
      i = stop;
      continue;
    }
    if (ch === '"' || ch === "'") {
      let j = i + 1;
      while (j < css.length) {
        if (css[j] === '\\') {
          j += 2;
          continue;
        }
        if (css[j] === ch) {
          j += 1;
          break;
        }
        j += 1;
      }
      buffer += css.slice(i, j);
      i = j;
      continue;
    }
    if (ch === '(') parens += 1;
    else if (ch === ')' && parens > 0) parens -= 1;
    else if (parens === 0 && (ch === '{' || ch === '}' || ch === ';')) {
      flush();
      tokens.push({ type: ch === '{' ? 'open' : ch === '}' ? 'close' : 'semicolon', value: ch });
      i += 1;
      continue;
    }
    buffer += ch;
    i += 1;
  }
  flush();
  return tokens;
}

function parseCss(css: string): CssNode[] {
  const tokens = tokenizeCss(css);
  let index = 0;
  const parseNodes = (top = false): CssNode[] => {
    const nodes: CssNode[] = [];
    let pending = '';
    const flush = () => {
      if (pending.trim()) nodes.push({ kind: 'decl', raw: collapse(pending) });
      pending = '';
    };
    while (index < tokens.length) {
      const token = tokens[index];
      index += 1;
      if (token.type === 'text') {
        pending += token.value;
        continue;
      }
      if (token.type === 'comment') {
        if (pending.trim() === '') nodes.push({ kind: 'comment', text: token.value });
        else pending += token.value;
        continue;
      }
      if (token.type === 'open') {
        const prelude = collapse(pending);
        pending = '';
        nodes.push({ kind: 'block', prelude, children: parseNodes() });
        continue;
      }
      if (token.type === 'semicolon') {
        flush();
        continue;
      }
      // A closing brace. At the top level a stray one is ignored so the rest of
      // the sheet still formats instead of being silently dropped.
      flush();
      if (top) continue;
      return nodes;
    }
    flush();
    return nodes;
  };
  return parseNodes(true);
}

const collapse = (value: string): string => value.replace(/\s+/g, ' ').trim();
const normaliseSelector = (prelude: string): string => collapse(prelude).replace(/\s*,\s*/g, ', ');

function declParts(raw: string): { property: string; value: string } | null {
  if (raw.startsWith('@')) return null;
  const text = collapse(raw);
  const colon = text.indexOf(':');
  if (colon <= 0) return null;
  const property = text.slice(0, colon).trim();
  const value = text.slice(colon + 1).trim();
  return property && value ? { property, value } : null;
}

function sortDeclarations(nodes: CssNode[]): CssNode[] {
  if (nodes.some((node) => node.kind === 'block')) return nodes;
  const declarations = nodes.filter((node): node is CssDecl => node.kind === 'decl');
  if (declarations.length < 2) return nodes;
  const others = nodes.filter((node) => node.kind !== 'decl');
  const sorted = [...declarations].sort((a, b) => (declParts(a.raw)?.property ?? '').localeCompare(declParts(b.raw)?.property ?? ''));
  return [...others, ...sorted];
}

/* ---------------------------- Formatter ---------------------------- */

interface FormatOptions {
  indent: number;
  sortProperties: boolean;
  minify: boolean;
}

const MINIFY_COMMENT = /\/\*[\s\S]*?\*\//g;

function formatCss(css: string, options: FormatOptions): string {
  const lines: string[] = [];
  const emit = (nodes: CssNode[], depth: number) => {
    const pad = ' '.repeat(depth * options.indent);
    for (const node of nodes) {
      if (node.kind === 'comment') {
        lines.push(`${pad}${node.text.trim()}`);
        continue;
      }
      if (node.kind === 'decl') {
        const parts = declParts(node.raw);
        lines.push(parts ? `${pad}${parts.property}: ${parts.value};` : `${pad}${collapse(node.raw)};`);
        continue;
      }
      lines.push(`${pad}${normaliseSelector(node.prelude)} {`);
      emit(options.sortProperties ? sortDeclarations(node.children) : node.children, depth + 1);
      lines.push(`${pad}}`);
    }
  };
  emit(parseCss(css), 0);
  return lines.join('\n');
}

function minifyCss(css: string, options: FormatOptions): string {
  const emit = (nodes: CssNode[], separator: string): string =>
    nodes
      .map((node) => {
        if (node.kind === 'comment') return '';
        if (node.kind === 'decl') {
          const parts = declParts(node.raw);
          return parts ? `${parts.property}:${parts.value}` : collapse(node.raw).replace(/\/\*[\s\S]*?\*\//g, '');
        }
        const children = options.sortProperties ? sortDeclarations(node.children) : node.children;
        return `${collapse(node.prelude)}{${emit(children, ';').replace(/};/g, '}').replace(/;+$/, '')}}`;
      })
      .filter(Boolean)
      .join(separator);
  return emit(parseCss(css.replace(MINIFY_COMMENT, '')), '');
}

const PREFIX_RULES: { property: string; prefix: string }[] = [
  { property: 'backdrop-filter', prefix: '-webkit-backdrop-filter' },
  { property: 'user-select', prefix: '-webkit-user-select' },
  { property: 'appearance', prefix: '-webkit-appearance' },
  { property: 'mask', prefix: '-webkit-mask' },
  { property: 'mask-image', prefix: '-webkit-mask-image' },
  { property: 'clip-path', prefix: '-webkit-clip-path' },
  { property: 'text-size-adjust', prefix: '-webkit-text-size-adjust' },
];

function prefixWarnings(css: string): { property: string; prefix: string }[] {
  const probe = css.replace(/\s+/g, ' ');
  return PREFIX_RULES.filter((rule) => new RegExp(`(^|[;{ ])${rule.property}\\s*:`).test(probe) && !probe.includes(rule.prefix));
}

const SAMPLE_CSS = `/* LocalKit sample */
:root{--accent:#2563eb;--radius:12px}
.card {  display:flex; gap: 12px; backdrop-filter: blur(8px); }
.card .title{font-size:18px;font-weight:600}
@media (min-width: 768px) {
  .card { padding: 24px; user-select: none; }
  .card .body { line-height: 1.6 }
}`;

const CssFormatter: React.FC = () => {
  const [source, setSource] = useState(SAMPLE_CSS);
  const [indent, setIndent] = useState('2');
  const [sortProperties, setSortProperties] = useState(false);
  const [minify, setMinify] = useState(false);
  const options: FormatOptions = { indent: Number(indent), sortProperties, minify };
  const output = useMemo(() => (minify ? minifyCss(source, options) : formatCss(source, options)), [source, indent, sortProperties, minify]);
  const before = new Blob([source]).size;
  const after = new Blob([output]).size;
  const saved = before > 0 ? Math.round((1 - after / before) * 100) : 0;
  const warnings = useMemo(() => prefixWarnings(source), [source]);

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-2">
        <Panel title="Input" description="Paste any stylesheet — comments, at-rules and nested blocks survive.">
          <TextField label="CSS" value={source} onChange={setSource} multiline rows={16} mono />
        </Panel>
        <Panel
          title={minify ? 'Minified' : 'Formatted'}
          description={minify ? 'Comments removed, whitespace collapsed, final semicolons dropped.' : 'Two-space indentation per block by default.'}
          actions={
            <div className="flex flex-wrap gap-2">
              <CopyButton text={output} label="Copy" />
              <button type="button" onClick={() => downloadBlobImmediate(output, minify ? 'localkit.min.css' : 'localkit.css', 'text/css')} className={BTN}>
                <Download className="h-3 w-3" /> .css
              </button>
            </div>
          }
        >
          <CodeBlock code={output} label={minify ? 'minified css' : 'css'} maxHeight={360} />
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Options">
          <div className="space-y-3">
            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[var(--text-secondary)]">Indentation</span>
              <Segmented value={indent} onChange={setIndent} options={[{ id: '2', label: '2 spaces' }, { id: '4', label: '4 spaces' }, { id: '8', label: 'Tab width' }]} />
            </div>
            <Toggle label="Sort properties alphabetically" checked={sortProperties} onChange={setSortProperties} hint="Applied per block; blocks with nested rules are left alone." />
            <Toggle label="Minify" checked={minify} onChange={setMinify} hint="Overrides indentation and strips comments." />
            <StatGrid
              columns={3}
              items={[
                { label: 'Before', value: `${before} B` },
                { label: 'After', value: `${after} B` },
                { label: minify ? 'Saved' : 'Change', value: `${saved}%` },
              ]}
            />
          </div>
        </Panel>
        <Panel title="Vendor prefixes" description="Properties in this file that commonly need a webkit prefix.">
          {warnings.length === 0 ? (
            <Callout tone="info">No missing prefixes among the properties this checker knows about.</Callout>
          ) : (
            <div className="space-y-1.5">
              {warnings.map((rule) => (
                <div key={rule.property} className="flex items-center justify-between gap-2 rounded-lg border border-[var(--warning)]/40 bg-[var(--warning)]/10 px-2.5 py-1.5">
                  <span className="font-mono text-[11px] text-[var(--warning)]">{rule.property}</span>
                  <span className="font-mono text-[10px] text-[var(--text-secondary)]">add {rule.prefix}</span>
                </div>
              ))}
              <p className="pt-1 text-[11px] text-[var(--text-muted)]">Warnings only — the formatted output is never rewritten behind your back.</p>
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
};

/* ---------------------------- Scoping ---------------------------- */

function splitSelectors(prelude: string): string[] {
  const parts: string[] = [];
  let current = '';
  let depth = 0;
  for (const ch of prelude) {
    if (ch === '(' || ch === '[') depth += 1;
    if (ch === ')' || ch === ']') depth -= 1;
    if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  parts.push(current);
  return parts.map((part) => part.trim()).filter(Boolean);
}

function scopeCss(css: string, scope: string): string {
  const nodes = parseCss(css);
  const declarations = (list: CssNode[]): string =>
    list
      .map((node) => {
        if (node.kind === 'decl') {
          const parts = declParts(node.raw);
          return parts ? `${parts.property}: ${parts.value};` : '';
        }
        if (node.kind === 'block') return rules([node]);
        return '';
      })
      .filter(Boolean)
      .join(' ');
  function rules(list: CssNode[]): string {
    return list
      .map((node) => {
        if (node.kind === 'comment') return node.text;
        if (node.kind === 'decl') return '';
        const prelude = collapse(node.prelude);
        if (/^@(keyframes|-webkit-keyframes)/i.test(prelude)) {
          const frames = node.children
            .map((child) => (child.kind === 'block' ? `${collapse(child.prelude)} { ${declarations(child.children)} }` : ''))
            .filter(Boolean)
            .join(' ');
          return `${prelude} { ${frames} }`;
        }
        if (prelude.startsWith('@')) {
          if (/^@(font-face|page|property|counter-style)/i.test(prelude)) return `${prelude} { ${declarations(node.children)} }`;
          return `${prelude} { ${rules(node.children)} }`;
        }
        const selectors = splitSelectors(prelude).map((selector) => (selector === ':root' || selector === 'html' || selector === 'body' ? scope : `${scope} ${selector}`));
        return `${selectors.join(', ')} { ${declarations(node.children)} }`;
      })
      .filter(Boolean)
      .join('\n');
  }
  return rules(nodes);
}

/* ---------------------------- Playground ---------------------------- */

type SampleId = 'card' | 'stats' | 'article';

const SAMPLES: { id: SampleId; label: string; css: string; classes: string }[] = [
  {
    id: 'card',
    label: 'Profile card',
    classes: '.card, .card__media, .card__body, .card__title, .card__text, .tag',
    css: `.card {
  display: flex;
  gap: 16px;
  max-width: 420px;
  padding: 20px;
  border-radius: 16px;
  background: #ffffff;
  box-shadow: 0 18px 40px -24px rgba(17, 19, 24, 0.45);
}
.card__media {
  display: flex;
  align-items: center;
  justify-content: center;
  width: 72px;
  height: 72px;
  flex: 0 0 auto;
  border-radius: 12px;
  background: linear-gradient(135deg, #6366f1, #22d3ee);
  color: #ffffff;
  font-weight: 700;
  font-size: 22px;
}
.card__title { margin: 6px 0 4px; font-size: 18px; }
.card__text { margin: 0; font-size: 13px; line-height: 1.5; color: #4a5160; }
.tag {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 999px;
  background: #eef2ff;
  color: #4338ca;
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}`,
  },
  {
    id: 'stats',
    label: 'Stats row',
    classes: '.stats, .stat, .stat__value, .stat__label',
    css: `.stats {
  display: flex;
  gap: 12px;
  flex-wrap: wrap;
}
.stat {
  min-width: 120px;
  padding: 16px 18px;
  border-radius: 14px;
  background: #111318;
  color: #ffffff;
}
.stat__value {
  display: block;
  font-size: 28px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.stat__label {
  display: block;
  margin-top: 2px;
  font-size: 11px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
  opacity: 0.65;
}`,
  },
  {
    id: 'article',
    label: 'Article block',
    classes: '.article, .article__lede, .article__title, .article__body',
    css: `.article {
  max-width: 520px;
  padding: 24px;
  background: #ffffff;
  border-radius: 16px;
}
.article__title {
  margin: 0 0 8px;
  font-size: 28px;
  line-height: 1.15;
}
.article__lede {
  margin: 0 0 12px;
  font-size: 15px;
  color: #4a5160;
}
.article__body {
  margin: 0;
  font-size: 13px;
  line-height: 1.7;
  color: #6c7484;
}`,
  },
];

const SampleMarkup: React.FC<{ id: SampleId }> = ({ id }) => {
  if (id === 'stats') {
    return (
      <div className="stats">
        <div className="stat"><span className="stat__value">546</span><span className="stat__label">tools</span></div>
        <div className="stat"><span className="stat__value">0</span><span className="stat__label">uploads</span></div>
        <div className="stat"><span className="stat__value">100%</span><span className="stat__label">offline</span></div>
      </div>
    );
  }
  if (id === 'article') {
    return (
      <div className="article">
        <h2 className="article__title">A quieter kind of local</h2>
        <p className="article__lede">Every tool runs in the browser. Nothing is uploaded, ever.</p>
        <p className="article__body">Edit the stylesheet and the card updates as you type. Selectors are rewritten to a private scope, so nothing here can leak into the rest of the app.</p>
      </div>
    );
  }
  return (
    <div className="card">
      <div className="card__media">LK</div>
      <div className="card__body">
        <span className="tag">Local</span>
        <h3 className="card__title">Offline by default</h3>
        <p className="card__text">Edit the CSS on the left. Every selector is scoped to this preview.</p>
      </div>
    </div>
  );
};

const CssPlayground: React.FC = () => {
  const rawId = useId();
  const scopeId = rawId.replace(/[^a-zA-Z0-9_-]/g, '') || 'playground';
  const scope = `[data-lk-play="${scopeId}"]`;
  const [sampleId, setSampleId] = useState<SampleId>('card');
  const sample = SAMPLES.find((entry) => entry.id === sampleId) ?? SAMPLES[0];
  const [css, setCss] = useState(sample.css);
  const safe = css.replace(/<\/?style/gi, '');
  const scoped = useMemo(() => scopeCss(safe, scope), [safe, scope]);

  const pickSample = (id: SampleId) => {
    const next = SAMPLES.find((entry) => entry.id === id) ?? SAMPLES[0];
    setSampleId(id);
    setCss(next.css);
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <style id={`lk-play-style-${scopeId}`}>{scoped}</style>
      <div className="space-y-4">
        <Panel
          title="Stylesheet"
          description="Applied live. Every rule is rewritten with the preview's scope selector."
          actions={
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setCss(sample.css)} className={BTN}>Reset</button>
              <CopyButton text={safe} label="Copy CSS" />
            </div>
          }
        >
          <div className="space-y-3">
            <Segmented
              value={sampleId}
              onChange={pickSample}
              options={SAMPLES.map((entry) => ({ id: entry.id, label: entry.label }))}
            />
            <TextField label="CSS" value={css} onChange={setCss} multiline rows={16} mono />
            <p className="text-[11px] text-[var(--text-muted)]">
              Classes in this sample: <span className="font-mono text-[var(--text-secondary)]">{sample.classes}</span>. A{' '}
              <span className="font-mono">:root</span> rule is aimed at the preview container itself.
            </p>
          </div>
        </Panel>
      </div>
      <div className="space-y-4">
        <Panel title="Live preview" description="Rendered inside a scoped container — no styles escape it.">
          <div
            data-lk-play={scopeId}
            className="flex min-h-72 items-center justify-center overflow-auto rounded-xl border border-[var(--border-subtle)] p-6"
            style={{ background: '#f4f4ef' }}
          >
            <SampleMarkup id={sampleId} />
          </div>
        </Panel>
        <CodeBlock code={scoped} label="Scoped CSS" maxHeight={220} />
      </div>
    </div>
  );
};

/* ---------------------------- Entry ---------------------------- */

export const DesignCssTool: React.FC<{ mode: DesignCssMode }> = ({ mode }) => {
  if (mode === 'css-playground') return <CssPlayground />;
  if (mode === 'css-formatter') return <CssFormatter />;
  return <Callout tone="warn">Unknown CSS mode {mode}.</Callout>;
};
