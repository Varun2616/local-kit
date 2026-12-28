import React, { useEffect, useMemo, useState } from 'react';
import { Download, Play, RotateCcw } from 'lucide-react';
import {
  Callout,
  CodeBlock,
  CopyButton,
  ErrorCallout,
  Field,
  Grid2,
  NumberField,
  Panel,
  PrimaryButton,
  Segmented,
  SelectField,
  StatGrid,
  TextField,
  Toggle,
} from '../../components/ui/Controls';
import { base32Decode, base32Encode, fromBase64Url } from '../../engines/crypto';
import { parseCsv } from '../../engines/csv';
import {
  asciiTable,
  formatCss,
  formatHtml,
  formatSql,
  formatXml,
  formatYaml,
  minifyHtml,
  minifySql,
  mockFromSchema,
  mockJson,
  numberBase,
  sqlInClause,
  sqlInsertFromRows,
  validateXml,
} from '../../engines/dev';
import {
  decodeHtmlEntities,
  diffLines,
  encodeHtmlEntities,
  escapeRegExp,
  fromAsciiCodes,
  fromMorse,
  rot13,
  summariseDiff,
  toAsciiCodes,
  toMorse,
} from '../../engines/text';
import { CodeTool } from '../shared/CodeTool';
import { downloadBlobImmediate } from '../../utils/download';
import { formatBytes } from '../../utils/format';
import { TextTransformTool } from '../shared/TextTransformTool';

export type DevCodeMode =
  | 'ascii-converter'
  | 'ascii-table'
  | 'base32-encoder'
  | 'base64-decode'
  | 'binary-converter'
  | 'browser-info'
  | 'code-point-converter'
  | 'css-minifier'
  | 'diff-checker'
  | 'hex-decoder'
  | 'hex-encoder'
  | 'html-decode'
  | 'html-entities'
  | 'html-formatter'
  | 'html-minifier'
  | 'html-playground'
  | 'javascript-playground'
  | 'keyboard-tester'
  | 'mock-json'
  | 'morse-code'
  | 'number-base-converter'
  | 'octal-converter'
  | 'og-image-maker'
  | 'regex-escape'
  | 'regex-library'
  | 'regex-match-extractor'
  | 'regex-splitter'
  | 'regex-tester'
  | 'rot13'
  | 'sql-formatter'
  | 'sql-in-clause'
  | 'sql-insert-generator'
  | 'sql-minifier'
  | 'unicode-converter'
  | 'xml-formatter'
  | 'xml-validator'
  | 'yaml-formatter';

const INPUT_CLASS =
  'w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] placeholder:text-[var(--text-muted)] outline-none focus:border-[var(--accent)]';

const REGEX_LIBRARY: { name: string; pattern: string; flags: string; sample: string; note: string }[] = [
  { name: 'Email address', pattern: '[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}', flags: 'g', sample: 'Contact team@localkit.dev or admin@example.org', note: 'Practical RFC-style email match' },
  { name: 'HTTP / HTTPS URL', pattern: 'https?:\\/\\/[^\\s/$.?#].[^\\s]*', flags: 'gi', sample: 'Visit https://varun2616.github.io/local-kit/ for docs', note: 'Matches web URLs in prose' },
  { name: 'IPv4 address', pattern: '\\b(?:(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\.){3}(?:25[0-5]|2[0-4]\\d|[01]?\\d\\d?)\\b', flags: 'g', sample: 'Hosts: 192.168.1.1 and 10.0.0.254', note: 'Validates 0-255 octets' },
  { name: 'UUID (v1-v7)', pattern: '[0-9a-f]{8}-[0-9a-f]{4}-[1-7][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}', flags: 'gi', sample: 'id=550e8400-e29b-41d4-a716-446655440000', note: 'Standard dashed 128-bit UUID' },
  { name: 'Semantic Version (SemVer)', pattern: 'v?(0|[1-9]\\d*)\\.(0|[1-9]\\d*)\\.(0|[1-9]\\d*)(?:-([0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?(?:\\+([0-9A-Za-z-]+(?:\\.[0-9A-Za-z-]+)*))?', flags: 'g', sample: 'Releases: 1.0.0, v2.4.1-beta.1+build42', note: 'SemVer 2.0.0 compliant' },
  { name: 'ISO-8601 Date (YYYY-MM-DD)', pattern: '\\b\\d{4}-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\\d|3[01])\\b', flags: 'g', sample: 'Shipped 2026-12-01, planned 2027-01-15', note: 'Calendar date check' },
  { name: 'Hex Color (#RGB / #RRGGBB)', pattern: '#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\\b', flags: 'g', sample: 'Colors: #2563eb, #0f172a, #fff', note: '3, 6, or 8 hex digits' },
  { name: 'JWT Token', pattern: 'eyJ[A-Za-z0-9_-]+\\.eyJ[A-Za-z0-9_-]+\\.[A-Za-z0-9_-]+', flags: 'g', sample: 'Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.sig123', note: 'Three Base64URL segments' },
  { name: 'Slug (lowercase kebab)', pattern: '^[a-z0-9]+(?:-[a-z0-9]+)*$', flags: 'gm', sample: 'pdf-merge\nvalid-slug-2\nInvalid Slug', note: 'URL-safe lowercase slug' },
  { name: 'MAC Address', pattern: '(?:[0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}', flags: 'g', sample: 'eth0 00:1A:2B:3C:4D:5E', note: 'Colon or hyphen separated' },
];

function bytesToHex(bytes: Uint8Array, sep: string, upper: boolean): string {
  const parts = Array.from(bytes, (b) => b.toString(16).padStart(2, '0'));
  const joined = parts.join(sep);
  return upper ? joined.toUpperCase() : joined;
}

function hexToBytes(hex: string): Uint8Array {
  const clean = hex.replace(/0x/gi, '').replace(/[^0-9a-fA-F]/g, '');
  if (clean.length === 0) return new Uint8Array(0);
  if (clean.length % 2 !== 0) throw new Error('Hex input must have an even number of hex digits.');
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < clean.length; i += 2) {
    out[i / 2] = parseInt(clean.slice(i, i + 2), 16);
  }
  return out;
}

function decodeBase64Flexible(input: string): { text: string; byteCount: number } {
  const trimmed = input.trim();
  if (!trimmed) return { text: '', byteCount: 0 };
  const bytes = fromBase64Url(trimmed);
  return {
    text: new TextDecoder('utf-8', { fatal: false }).decode(bytes),
    byteCount: bytes.length,
  };
}

export const DevCodeSuite: React.FC<{ mode: DevCodeMode }> = ({ mode }) => {
  switch (mode) {
    case 'rot13':
      return (
        <TextTransformTool
          outputFileName="rot13.txt"
          spec={{
            inputLabel: 'Input text',
            outputLabel: 'ROT13 output',
            placeholder: 'Type or paste text to apply ROT13…',
            sample: 'Uryyb Jbeyq! Applying ROT13 twice restores the original text.',
            transform: (input) => ({ output: rot13(input) }),
          }}
        />
      );

    case 'morse-code':
      return (
        <TextTransformTool
          outputFileName="morse.txt"
          spec={{
            inputLabel: 'Input',
            outputLabel: 'Converted output',
            placeholder: 'Enter plain text or Morse code (dots and dashes)…',
            sample: 'SOS LocalKit',
            options: [
              {
                id: 'direction',
                label: 'Direction',
                kind: 'select',
                value: 'encode',
                options: [
                  { id: 'encode', label: 'Text → Morse' },
                  { id: 'decode', label: 'Morse → Text' },
                ],
              },
            ],
            transform: (input, opts) => ({
              output: opts.direction === 'decode' ? fromMorse(input) : toMorse(input),
            }),
          }}
        />
      );

    case 'ascii-converter':
      return (
        <TextTransformTool
          outputFileName="ascii.txt"
          spec={{
            inputLabel: 'Input',
            outputLabel: 'Converted output',
            placeholder: 'Enter text or numeric character codes…',
            sample: 'LocalKit',
            options: [
              {
                id: 'direction',
                label: 'Direction',
                kind: 'select',
                value: 'encode',
                options: [
                  { id: 'encode', label: 'Text → ASCII' },
                  { id: 'decode', label: 'ASCII → Text' },
                ],
              },
              {
                id: 'base',
                label: 'Base',
                kind: 'select',
                value: '10',
                options: [
                  { id: '10', label: 'Decimal (10)' },
                  { id: '16', label: 'Hexadecimal (16)' },
                  { id: '2', label: 'Binary (2)' },
                ],
              },
            ],
            transform: (input, opts) => {
              const base = Number(opts.base) as 10 | 16 | 2;
              return {
                output: opts.direction === 'decode' ? fromAsciiCodes(input, base) : toAsciiCodes(input, base),
              };
            },
          }}
        />
      );

    case 'binary-converter':
      return (
        <TextTransformTool
          outputFileName="binary.txt"
          spec={{
            inputLabel: 'Input',
            outputLabel: 'Output',
            placeholder: 'Enter text or 8-bit binary groups…',
            sample: 'Hello',
            options: [
              {
                id: 'direction',
                label: 'Direction',
                kind: 'select',
                value: 'encode',
                options: [
                  { id: 'encode', label: 'Text → Binary' },
                  { id: 'decode', label: 'Binary → Text' },
                ],
              },
            ],
            transform: (input, opts) => {
              if (opts.direction === 'decode') {
                const tokens = input.trim().split(/\s+/).filter(Boolean);
                const bytes = new Uint8Array(
                  tokens.map((tok) => {
                    if (!/^[01]{1,8}$/.test(tok)) throw new Error(`Invalid byte token: "${tok}"`);
                    return parseInt(tok, 2);
                  })
                );
                return { output: new TextDecoder().decode(bytes) };
              }
              const bytes = new TextEncoder().encode(input);
              return {
                output: Array.from(bytes, (b) => b.toString(2).padStart(8, '0')).join(' '),
              };
            },
          }}
        />
      );

    case 'octal-converter':
      return (
        <TextTransformTool
          outputFileName="octal.txt"
          spec={{
            inputLabel: 'Input',
            outputLabel: 'Output',
            placeholder: 'Enter text or space-separated octal bytes…',
            sample: 'LocalKit',
            options: [
              {
                id: 'direction',
                label: 'Direction',
                kind: 'select',
                value: 'encode',
                options: [
                  { id: 'encode', label: 'Text → Octal' },
                  { id: 'decode', label: 'Octal → Text' },
                ],
              },
            ],
            transform: (input, opts) => {
              if (opts.direction === 'decode') {
                const tokens = input.trim().split(/\s+/).filter(Boolean);
                const bytes = new Uint8Array(
                  tokens.map((tok) => {
                    if (!/^[0-7]{1,3}$/.test(tok)) throw new Error(`Invalid octal byte: "${tok}"`);
                    return parseInt(tok, 8);
                  })
                );
                return { output: new TextDecoder().decode(bytes) };
              }
              const bytes = new TextEncoder().encode(input);
              return {
                output: Array.from(bytes, (b) => b.toString(8).padStart(3, '0')).join(' '),
              };
            },
          }}
        />
      );

    case 'hex-encoder':
      return (
        <TextTransformTool
          outputFileName="encoded.hex.txt"
          spec={{
            inputLabel: 'Plain text (UTF-8)',
            outputLabel: 'Hexadecimal bytes',
            placeholder: 'Enter text to encode as hex bytes…',
            sample: 'LocalKit 2026',
            options: [
              {
                id: 'separator',
                label: 'Byte separator',
                kind: 'select',
                value: ' ',
                options: [
                  { id: ' ', label: 'Space (4c 6f)' },
                  { id: '', label: 'None (4c6f)' },
                  { id: ':', label: 'Colon (4c:6f)' },
                  { id: '\\x', label: 'C-escape (\\x4c)' },
                ],
              },
              { id: 'upper', label: 'Uppercase hex', kind: 'toggle', value: false },
            ],
            transform: (input, opts) => {
              const bytes = new TextEncoder().encode(input);
              if (opts.separator === '\\x') {
                const hex = Array.from(bytes, (b) => {
                  const h = b.toString(16).padStart(2, '0');
                  return `\\x${opts.upper ? h.toUpperCase() : h}`;
                }).join('');
                return { output: hex };
              }
              return { output: bytesToHex(bytes, String(opts.separator), Boolean(opts.upper)) };
            },
          }}
        />
      );

    case 'hex-decoder':
      return (
        <TextTransformTool
          outputFileName="decoded.txt"
          spec={{
            inputLabel: 'Hex string',
            outputLabel: 'Decoded UTF-8 text',
            placeholder: 'Paste hex bytes (e.g. 4c 6f 63 61 6c 4b 69 74)…',
            sample: '4c 6f 63 61 6c 4b 69 74',
            transform: (input) => {
              const bytes = hexToBytes(input);
              return {
                output: new TextDecoder('utf-8', { fatal: false }).decode(bytes),
                note: `Decoded ${bytes.length} byte(s).`,
              };
            },
          }}
        />
      );

    case 'base32-encoder':
      return (
        <TextTransformTool
          outputFileName="base32.txt"
          spec={{
            inputLabel: 'Input',
            outputLabel: 'Output',
            placeholder: 'Enter UTF-8 text or RFC 4648 Base32 string…',
            sample: 'LocalKit',
            options: [
              {
                id: 'direction',
                label: 'Direction',
                kind: 'select',
                value: 'encode',
                options: [
                  { id: 'encode', label: 'Encode' },
                  { id: 'decode', label: 'Decode' },
                ],
              },
              { id: 'pad', label: 'Include = padding', kind: 'toggle', value: true },
            ],
            transform: (input, opts) => {
              if (opts.direction === 'decode') {
                const bytes = base32Decode(input);
                return { output: new TextDecoder('utf-8', { fatal: false }).decode(bytes) };
              }
              const bytes = new TextEncoder().encode(input);
              return { output: base32Encode(bytes, Boolean(opts.pad)) };
            },
          }}
        />
      );

    case 'base64-decode':
      return (
        <TextTransformTool
          outputFileName="decoded.txt"
          spec={{
            inputLabel: 'Base64 or Base64URL string',
            outputLabel: 'Decoded UTF-8 text',
            placeholder: 'Paste Base64 or Base64URL payload…',
            sample: 'TG9jYWxLaXQgLS0gMTAwJSBvZmZsaW5l',
            transform: (input) => {
              const res = decodeBase64Flexible(input);
              return {
                output: res.text,
                note: `Decoded ${res.byteCount} byte(s).`,
              };
            },
          }}
        />
      );

    case 'code-point-converter':
    case 'unicode-converter':
      return (
        <TextTransformTool
          outputFileName="unicode.txt"
          spec={{
            inputLabel: 'Input',
            outputLabel: 'Converted output',
            placeholder: 'Enter text or Unicode escapes (U+1F680, \\u0041, \\u{1F680})…',
            sample: 'Hello — LocalKit Ω',
            options: [
              {
                id: 'format',
                label: 'Format',
                kind: 'select',
                value: 'u-plus',
                options: [
                  { id: 'u-plus', label: 'Text → U+XXXX' },
                  { id: 'js-escape', label: 'Text → JS \\u{XXXX}' },
                  { id: 'css-escape', label: 'Text → CSS \\XXXX' },
                  { id: 'decode', label: 'Escapes → Text' },
                ],
              },
            ],
            transform: (input, opts) => {
              if (opts.format === 'decode') {
                const decoded = input
                  .replace(/\\u\{([0-9a-fA-F]+)\}/g, (_, h) => String.fromCodePoint(parseInt(h, 16)))
                  .replace(/\\u([0-9a-fA-F]{4})/g, (_, h) => String.fromCharCode(parseInt(h, 16)))
                  .replace(/U\+([0-9a-fA-F]{4,6})/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)));
                return { output: decoded };
              }
              const cps = Array.from(input);
              const mapped = cps.map((ch) => {
                const cp = ch.codePointAt(0)!;
                const hex = cp.toString(16).toUpperCase().padStart(4, '0');
                if (opts.format === 'js-escape') return cp > 127 ? `\\u{${cp.toString(16)}}` : ch;
                if (opts.format === 'css-escape') return `\\${hex}`;
                return `U+${hex}`;
              });
              return { output: opts.format === 'js-escape' ? mapped.join('') : mapped.join(' ') };
            },
          }}
        />
      );

    case 'html-entities':
      return (
        <TextTransformTool
          outputFileName="entities.txt"
          spec={{
            inputLabel: 'Input text or HTML',
            outputLabel: 'HTML entities',
            placeholder: 'Enter text or HTML markup to encode/decode entities…',
            sample: '<div class="note">5 < 10 & "café"</div>',
            options: [
              {
                id: 'direction',
                label: 'Mode',
                kind: 'select',
                value: 'encode-min',
                options: [
                  { id: 'encode-min', label: 'Encode minimal' },
                  { id: 'encode-all', label: 'Encode non-ASCII' },
                  { id: 'decode', label: 'Decode entities' },
                ],
              },
            ],
            transform: (input, opts) => ({
              output:
                opts.direction === 'decode'
                  ? decodeHtmlEntities(input)
                  : encodeHtmlEntities(input, opts.direction === 'encode-all' ? 'all' : 'minimal'),
            }),
          }}
        />
      );

    case 'html-decode':
      return (
        <TextTransformTool
          outputFileName="decoded.html"
          spec={{
            inputLabel: 'Encoded HTML entities',
            outputLabel: 'Decoded text',
            placeholder: 'Paste HTML entities such as &lt;div&gt; &amp; &#x2713;…',
            sample: '&lt;h1&gt;LocalKit &amp; Privacy &#x2713;&lt;/h1&gt;',
            transform: (input) => ({ output: decodeHtmlEntities(input) }),
          }}
        />
      );

    case 'regex-escape':
      return (
        <TextTransformTool
          outputFileName="escaped-regex.txt"
          spec={{
            inputLabel: 'Literal string',
            outputLabel: 'Escaped regex pattern',
            placeholder: 'Paste literal text containing regex metacharacters…',
            sample: 'https://example.com/api/v1/users?active=true&role=[admin]',
            transform: (input) => ({ output: escapeRegExp(input) }),
          }}
        />
      );

    case 'html-formatter':
      return (
        <CodeTool
          spec={{
            inputLabel: 'HTML input',
            inputPlaceholder: '<div><p>Hello</p></div>',
            outputLabel: 'Formatted HTML',
            sample: '<section class="card"><h2>LocalKit</h2><p>Fast, <strong>offline</strong> utilities.</p></section>',
            downloadName: 'formatted.html',
            options: [{ id: 'indent', label: 'Indent spaces', kind: 'number', value: 2, min: 1, max: 8 }],
            run: (input, opts) => ({ output: formatHtml(input, Number(opts.indent)) }),
          }}
        />
      );

    case 'html-minifier':
      return (
        <CodeTool
          spec={{
            inputLabel: 'HTML input',
            inputPlaceholder: 'Paste HTML to strip comments and extra whitespace…',
            outputLabel: 'Minified HTML',
            sample: '<!-- comment -->\n<div class="box">\n  <p>Hello world</p>\n</div>',
            downloadName: 'minified.html',
            run: (input) => {
              const output = minifyHtml(input);
              const before = new TextEncoder().encode(input).length;
              const after = new TextEncoder().encode(output).length;
              return {
                output,
                stats: [
                  { label: 'Before', value: formatBytes(before) },
                  { label: 'After', value: formatBytes(after) },
                ],
              };
            },
          }}
        />
      );

    case 'css-minifier':
      return (
        <CodeTool
          spec={{
            inputLabel: 'CSS input',
            inputPlaceholder: 'Paste CSS rules to minify…',
            outputLabel: 'Minified CSS',
            sample: '.card {\n  display: flex;\n  gap: 12px;\n  /* spacing */\n  padding: 16px;\n}',
            downloadName: 'styles.min.css',
            options: [{ id: 'sort', label: 'Sort properties alphabetically', kind: 'toggle', value: false }],
            run: (input, opts) => {
              const output = formatCss(input, {
                indent: 2,
                sortProperties: Boolean(opts.sort),
                minify: true,
              });
              return { output };
            },
          }}
        />
      );

    case 'sql-formatter':
      return (
        <CodeTool
          spec={{
            inputLabel: 'SQL query',
            inputPlaceholder: 'SELECT id, name FROM users WHERE active = 1 ORDER BY created_at DESC;',
            outputLabel: 'Formatted SQL',
            sample: 'select u.id, u.email, count(o.id) as orders from users u left join orders o on o.user_id = u.id where u.active = 1 group by u.id, u.email order by orders desc;',
            downloadName: 'formatted.sql',
            options: [
              { id: 'uppercase', label: 'Uppercase keywords', kind: 'toggle', value: true },
              { id: 'indent', label: 'Indent spaces', kind: 'number', value: 2, min: 2, max: 8 },
            ],
            run: (input, opts) => ({
              output: formatSql(input, {
                indent: Number(opts.indent),
                keywordCase: opts.uppercase ? 'upper' : 'preserve',
                linesBetweenStatements: 2,
              }),
            }),
          }}
        />
      );

    case 'sql-minifier':
      return (
        <CodeTool
          spec={{
            inputLabel: 'SQL input',
            inputPlaceholder: 'Paste SQL to strip comments and collapse whitespace…',
            outputLabel: 'Minified SQL',
            sample: '-- Fetch active accounts\nSELECT id,\n       email\nFROM accounts\nWHERE status = \'active\';',
            downloadName: 'minified.sql',
            run: (input) => ({ output: minifySql(input) }),
          }}
        />
      );

    case 'sql-in-clause':
      return (
        <CodeTool
          spec={{
            inputLabel: 'Values (one per line or comma-separated)',
            inputPlaceholder: '101\n102\n103\nalpha',
            outputLabel: 'SQL IN (...) clause',
            sample: '101\n102\n103\n404',
            downloadName: 'in-clause.sql',
            options: [{ id: 'column', label: 'Column name', kind: 'text', value: 'id' }],
            run: (input, opts) => {
              const values = input
                .split(/[\r\n,]+/)
                .map((s) => s.trim())
                .filter(Boolean);
              return {
                output: sqlInClause(values, String(opts.column || 'id')),
                stats: [{ label: 'Values', value: String(values.length) }],
              };
            },
          }}
        />
      );

    case 'sql-insert-generator':
      return (
        <CodeTool
          spec={{
            inputLabel: 'CSV rows (header row + data)',
            inputPlaceholder: 'id,name,role\n1,Ada,admin\n2,Linus,editor',
            outputLabel: 'SQL INSERT statements',
            sample: 'id,name,role\n1,Ada,admin\n2,Linus,editor',
            downloadName: 'inserts.sql',
            options: [
              { id: 'table', label: 'Table name', kind: 'text', value: 'users' },
              {
                id: 'quote',
                label: 'Identifier style',
                kind: 'select',
                value: 'double',
                options: [
                  { id: 'double', label: 'Standard ("col")' },
                  { id: 'backtick', label: 'MySQL (`col`)' },
                  { id: 'single', label: 'Single' },
                ],
              },
            ],
            run: (input, opts) => {
              const parsed = parseCsv(input, { delimiter: ',', hasHeader: true });
              const output = sqlInsertFromRows(
                {
                  name: String(opts.table || 'records'),
                  columns: parsed.headers,
                  rows: parsed.rows,
                },
                String(opts.quote) as 'single' | 'double' | 'backtick'
              );
              return {
                output,
                stats: [{ label: 'Rows', value: String(parsed.rows.length) }],
              };
            },
          }}
        />
      );

    case 'xml-formatter':
      return (
        <CodeTool
          spec={{
            inputLabel: 'XML input',
            inputPlaceholder: '<root><item id="1">Value</item></root>',
            outputLabel: 'Formatted XML',
            sample: '<catalog><book id="1"><title>LocalKit</title><offline>true</offline></book></catalog>',
            downloadName: 'formatted.xml',
            options: [{ id: 'indent', label: 'Indent spaces', kind: 'number', value: 2, min: 1, max: 8 }],
            run: (input, opts) => {
              const res = formatXml(input, Number(opts.indent));
              return { output: res.output, error: res.error };
            },
          }}
        />
      );

    case 'xml-validator':
      return (
        <CodeTool
          spec={{
            inputLabel: 'XML input',
            inputPlaceholder: 'Paste XML to check well-formedness…',
            outputLabel: 'Validation result',
            sample: '<config version="1.0"><enabled>true</enabled></config>',
            run: (input) => {
              const res = validateXml(input);
              if (!res.valid) {
                return {
                  output: '',
                  error: res.error ?? 'Invalid XML',
                };
              }
              return {
                output: `Valid well-formed XML document.${res.rootElement ? ` Root: <${res.rootElement}>` : ''}`,
                note: res.elementCount !== undefined ? `${res.elementCount} element(s) parsed.` : undefined,
              };
            },
          }}
        />
      );

    case 'yaml-formatter':
      return <YamlFormatterView />;

    case 'ascii-table':
      return <AsciiTableView />;

    case 'number-base-converter':
      return <NumberBaseView />;

    case 'diff-checker':
      return <DiffCheckerView />;

    case 'regex-tester':
    case 'regex-match-extractor':
    case 'regex-splitter':
      return <RegexSuiteView mode={mode} />;

    case 'regex-library':
      return <RegexLibraryView />;

    case 'mock-json':
      return <MockJsonView />;

    case 'html-playground':
      return <HtmlPlaygroundView />;

    case 'javascript-playground':
      return <JsPlaygroundView />;

    case 'keyboard-tester':
      return <KeyboardTesterView />;

    case 'browser-info':
      return <BrowserInfoView />;

    case 'og-image-maker':
      return <OgImageMakerView />;
  }
};

const YamlFormatterView: React.FC = () => {
  const [input, setInput] = useState('name: localkit\nstage: 3\nfeatures:\n  - offline\n  - private\n');
  const [indent, setIndent] = useState<2 | 4>(2);
  const [output, setOutput] = useState('');
  const [error, setError] = useState('');

  const run = async () => {
    const res = await formatYaml(input, indent);
    setOutput(res.output);
    setError(res.error ?? '');
  };

  useEffect(() => {
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-4">
      <Grid2>
        <Panel title="YAML input">
          <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={12} className={INPUT_CLASS} />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
            <Segmented
              value={String(indent)}
              onChange={(v) => setIndent(Number(v) as 2 | 4)}
              options={[
                { id: '2', label: '2 spaces' },
                { id: '4', label: '4 spaces' },
              ]}
            />
            <PrimaryButton onClick={run} icon={<Play className="h-3.5 w-3.5" />}>
              Format YAML
            </PrimaryButton>
          </div>
        </Panel>
        <Panel title="Formatted YAML" actions={<CopyButton text={output} />}>
          {error ? <ErrorCallout message={error} /> : <CodeBlock label="YAML" code={output} maxHeight={350} />}
        </Panel>
      </Grid2>
    </div>
  );
};

const AsciiTableView: React.FC = () => {
  const [input, setInput] = useState('Tool,Category,Offline\nMerge PDF,pdf,Yes\nFile Hash,files,Yes\nRegex Tester,developer,Yes');
  const [delimiter, setDelimiter] = useState(',');
  const [borders, setBorders] = useState(true);
  const [align, setAlign] = useState<'left' | 'right' | 'center'>('left');

  const table = useMemo(() => {
    const rows = input
      .split(/\r?\n/)
      .filter((line) => line.trim() !== '')
      .map((line) => line.split(delimiter).map((c) => c.trim()));
    return asciiTable(rows, { borders, align });
  }, [input, delimiter, borders, align]);

  return (
    <div className="space-y-4">
      <Panel title="Delimited rows">
        <textarea value={input} onChange={(e) => setInput(e.target.value)} rows={6} className={INPUT_CLASS} />
        <div className="mt-3 flex flex-wrap items-center gap-4">
          <SelectField
            label="Delimiter"
            value={delimiter}
            onChange={setDelimiter}
            options={[
              { id: ',', label: 'Comma (,)' },
              { id: '\t', label: 'Tab' },
              { id: '|', label: 'Pipe (|)' },
            ]}
          />
          <Segmented
            value={align}
            onChange={setAlign}
            options={[
              { id: 'left', label: 'Left' },
              { id: 'center', label: 'Center' },
              { id: 'right', label: 'Right' },
            ]}
          />
          <Toggle label="Box borders" checked={borders} onChange={setBorders} />
        </div>
      </Panel>
      <Panel title="ASCII / Box-drawing table" actions={<CopyButton text={table} />}>
        <CodeBlock code={table} />
      </Panel>
    </div>
  );
};

const NumberBaseView: React.FC = () => {
  const [value, setValue] = useState('255');
  const [fromBase, setFromBase] = useState<2 | 8 | 10 | 16 | 36>(10);

  const parsed = useMemo(() => {
    try {
      return { res: numberBase(value, fromBase), error: '' };
    } catch (e) {
      return { res: null, error: e instanceof Error ? e.message : 'Invalid number' };
    }
  }, [value, fromBase]);

  return (
    <div className="space-y-4">
      <Panel title="Input number & radix">
        <Grid2>
          <TextField label="Value" value={value} onChange={setValue} mono placeholder="255 or 0xFF" />
          <SelectField
            label="Input base"
            value={String(fromBase)}
            onChange={(v) => setFromBase(Number(v) as 2 | 8 | 10 | 16 | 36)}
            options={[
              { id: '2', label: 'Binary (base 2)' },
              { id: '8', label: 'Octal (base 8)' },
              { id: '10', label: 'Decimal (base 10)' },
              { id: '16', label: 'Hexadecimal (base 16)' },
              { id: '36', label: 'Base 36' },
            ]}
          />
        </Grid2>
      </Panel>
      {parsed.error && <ErrorCallout message={parsed.error} />}
      {parsed.res && (
        <StatGrid
          items={[
            { label: 'Decimal (10)', value: parsed.res.dec },
            { label: 'Hex (16)', value: `0x${parsed.res.hex}` },
            { label: 'Binary (2)', value: parsed.res.bin },
            { label: 'Octal (8)', value: `0o${parsed.res.oct}` },
            { label: 'Base 36', value: parsed.res.b36 },
          ]}
        />
      )}
    </div>
  );
};

const DiffCheckerView: React.FC = () => {
  const [left, setLeft] = useState('const port = 3000;\nconst cache = false;\nexport const mode = "dev";');
  const [right, setRight] = useState('const port = 4173;\nconst cache = true;\nconst pwa = true;\nexport const mode = "prod";');

  const lines = useMemo(() => diffLines(left, right), [left, right]);
  const stats = useMemo(() => summariseDiff(lines), [lines]);

  return (
    <div className="space-y-4">
      <Grid2>
        <Panel title="Original (Left)">
          <textarea value={left} onChange={(e) => setLeft(e.target.value)} rows={8} className={INPUT_CLASS} />
        </Panel>
        <Panel title="Modified (Right)">
          <textarea value={right} onChange={(e) => setRight(e.target.value)} rows={8} className={INPUT_CLASS} />
        </Panel>
      </Grid2>
      <StatGrid
        items={[
          { label: 'Added lines', value: `+${stats.added}` },
          { label: 'Removed lines', value: `-${stats.removed}` },
          { label: 'Unchanged', value: String(stats.unchanged) },
        ]}
      />
      <Panel title="Unified line diff">
        <div className="max-h-80 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] font-mono text-xs">
          {lines.map((line, i) => (
            <div
              key={i}
              className={[
                'px-3 py-1 whitespace-pre-wrap',
                line.op === 'insert'
                  ? 'bg-[var(--success-soft)] text-[var(--success)]'
                  : line.op === 'delete'
                    ? 'bg-[var(--danger-soft)] text-[var(--danger)]'
                    : 'text-[var(--text-secondary)]',
              ].join(' ')}
            >
              {line.op === 'insert' ? '+ ' : line.op === 'delete' ? '- ' : '  '}
              {line.text}
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
};

const RegexSuiteView: React.FC<{ mode: 'regex-tester' | 'regex-match-extractor' | 'regex-splitter' }> = ({
  mode,
}) => {
  const [pattern, setPattern] = useState('(\\w+)@([\\w.-]+\\.\\w+)');
  const [flags, setFlags] = useState('g');
  const [text, setText] = useState('Reach alice@example.com or bob@localkit.dev for help.');

  const result = useMemo(() => {
    try {
      const safeFlags = flags.includes('g') ? flags : mode === 'regex-tester' ? flags : `${flags}g`;
      const re = new RegExp(pattern, safeFlags);
      if (mode === 'regex-splitter') {
        const parts = text.split(new RegExp(pattern, flags.replace('g', '')));
        return { error: '', matches: [] as RegExpExecArray[], splitParts: parts };
      }
      const matches: RegExpExecArray[] = [];
      if (re.global) {
        let m: RegExpExecArray | null;
        while ((m = re.exec(text)) !== null) {
          matches.push(m);
          if (m[0] === '') re.lastIndex++;
          if (matches.length >= 500) break;
        }
      } else {
        const m = re.exec(text);
        if (m) matches.push(m);
      }
      return { error: '', matches, splitParts: [] as string[] };
    } catch (e) {
      return {
        error: e instanceof Error ? e.message : 'Invalid regular expression.',
        matches: [],
        splitParts: [],
      };
    }
  }, [pattern, flags, text, mode]);

  const extractedText = useMemo(
    () =>
      mode === 'regex-splitter'
        ? result.splitParts.join('\n')
        : result.matches.map((m) => m[0]).join('\n'),
    [mode, result]
  );

  return (
    <div className="space-y-4">
      <Panel title="Regular expression">
        <Grid2>
          <TextField label="Pattern" value={pattern} onChange={setPattern} mono placeholder="\\b\\w+\\b" />
          <TextField label="Flags" value={flags} onChange={setFlags} mono placeholder="gim" />
        </Grid2>
        <div className="mt-3">
          <Field label="Test string">
            <textarea value={text} onChange={(e) => setText(e.target.value)} rows={6} className={INPUT_CLASS} />
          </Field>
        </div>
      </Panel>

      {result.error && <ErrorCallout message={result.error} />}

      {!result.error && mode === 'regex-tester' && (
        <Panel title={`Matches (${result.matches.length})`} actions={<CopyButton text={extractedText} />}>
          {result.matches.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">No matches found.</p>
          ) : (
            <div className="max-h-72 overflow-y-auto divide-y divide-[var(--border-subtle)] text-xs font-mono">
              {result.matches.map((m, idx) => (
                <div key={idx} className="py-2 space-y-1">
                  <div className="flex justify-between">
                    <span className="font-semibold text-[var(--accent)]">{m[0]}</span>
                    <span className="text-[var(--text-muted)]">index {m.index}</span>
                  </div>
                  {m.length > 1 && (
                    <div className="text-[11px] text-[var(--text-secondary)]">
                      Groups: {m.slice(1).map((g, gi) => `$${gi + 1}=${JSON.stringify(g)}`).join(' · ')}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </Panel>
      )}

      {!result.error && (mode === 'regex-match-extractor' || mode === 'regex-splitter') && (
        <Panel
          title={
            mode === 'regex-splitter'
              ? `Split segments (${result.splitParts.length})`
              : `Extracted matches (${result.matches.length})`
          }
          actions={<CopyButton text={extractedText} />}
        >
          <CodeBlock code={extractedText || '(empty)'} />
        </Panel>
      )}
    </div>
  );
};

const RegexLibraryView: React.FC = () => {
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState(REGEX_LIBRARY[0]);
  const [probe, setProbe] = useState(REGEX_LIBRARY[0].sample);

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    return REGEX_LIBRARY.filter(
      (r) => !q || r.name.toLowerCase().includes(q) || r.note.toLowerCase().includes(q)
    );
  }, [filter]);

  const hits = useMemo(() => {
    try {
      const re = new RegExp(selected.pattern, selected.flags);
      return Array.from(probe.matchAll(re.global ? re : new RegExp(selected.pattern, `${selected.flags}g`))).map(
        (m) => m[0]
      );
    } catch {
      return [];
    }
  }, [selected, probe]);

  return (
    <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
      <Panel title="Patterns">
        <TextField label="Filter" value={filter} onChange={setFilter} placeholder="Search patterns…" />
        <div className="mt-3 space-y-1 max-h-96 overflow-y-auto">
          {filtered.map((item) => (
            <button
              key={item.name}
              type="button"
              onClick={() => {
                setSelected(item);
                setProbe(item.sample);
              }}
              className={[
                'w-full rounded-lg border px-3 py-2 text-left text-xs',
                selected.name === item.name
                  ? 'border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                  : 'border-[var(--border-subtle)] bg-[var(--bg-canvas)] text-[var(--text-secondary)]',
              ].join(' ')}
            >
              {item.name}
            </button>
          ))}
        </div>
      </Panel>
      <Panel title={selected.name} description={selected.note} actions={<CopyButton text={selected.pattern} />}>
        <CodeBlock code={`/${selected.pattern}/${selected.flags}`} />
        <div className="mt-3 space-y-2">
          <Field label="Live test input">
            <textarea value={probe} onChange={(e) => setProbe(e.target.value)} rows={4} className={INPUT_CLASS} />
          </Field>
          <p className="text-xs text-[var(--text-secondary)]">
            Matches ({hits.length}):{' '}
            <span className="font-mono text-[var(--accent)]">
              {hits.length > 0 ? hits.join(', ') : 'none'}
            </span>
          </p>
        </div>
      </Panel>
    </div>
  );
};

const MockJsonView: React.FC = () => {
  const [schema, setSchema] = useState('id: uuid\nname: name\nemail: email\ncompany: company\nactive: boolean');
  const [count, setCount] = useState(5);
  const [seed, setSeed] = useState(42);
  const [useSchema, setUseSchema] = useState(true);

  const output = useMemo(() => {
    try {
      if (useSchema) return mockFromSchema(schema, count);
      return mockJson(
        [
          { name: 'id', type: 'uuid' },
          { name: 'name', type: 'name' },
          { name: 'email', type: 'email' },
        ],
        count,
        seed
      );
    } catch (e) {
      return `// Error: ${e instanceof Error ? e.message : 'Unable to generate mock JSON'}`;
    }
  }, [schema, count, seed, useSchema]);

  return (
    <div className="space-y-4">
      <Panel title="Schema & generation">
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberField label="Row count" value={count} onChange={setCount} min={1} max={200} />
          <NumberField label="Seed" value={seed} onChange={setSeed} min={1} max={99999} />
          <div className="flex items-end pb-1">
            <Toggle label="Custom schema lines" checked={useSchema} onChange={setUseSchema} />
          </div>
        </div>
        {useSchema && (
          <div className="mt-3">
            <Field label="Fields (name: type — uuid, name, email, phone, url, number, boolean, date, company, city)">
              <textarea value={schema} onChange={(e) => setSchema(e.target.value)} rows={5} className={INPUT_CLASS} />
            </Field>
          </div>
        )}
      </Panel>
      <Panel title="Generated JSON" actions={<CopyButton text={output} />}>
        <CodeBlock code={output} maxHeight={350} />
      </Panel>
    </div>
  );
};

const HtmlPlaygroundView: React.FC = () => {
  const [html, setHtml] = useState('<main class="card">\n  <h1>LocalKit Sandbox</h1>\n  <p>Zero network requests. Live preview updates immediately.</p>\n  <button id="btn">Click me</button>\n</main>');
  const [css, setCss] = useState('body { font-family: system-ui; padding: 24px; background: #f8fafc; color: #0f172a; }\n.card { background: white; border: 1px solid #cbd5e1; border-radius: 12px; padding: 20px; }\nbutton { background: #2563eb; color: white; border: 0; border-radius: 8px; padding: 8px 14px; cursor: pointer; }');

  const srcDoc = `<!doctype html><html><head><style>${css}</style></head><body>${html}</body></html>`;

  return (
    <div className="space-y-4">
      <Grid2>
        <Panel title="HTML">
          <textarea value={html} onChange={(e) => setHtml(e.target.value)} rows={10} className={INPUT_CLASS} />
        </Panel>
        <Panel title="CSS">
          <textarea value={css} onChange={(e) => setCss(e.target.value)} rows={10} className={INPUT_CLASS} />
        </Panel>
      </Grid2>
      <Panel title="Sandboxed live preview">
        <iframe
          title="HTML Playground Preview"
          srcDoc={srcDoc}
          sandbox=""
          className="h-72 w-full rounded-lg border border-[var(--border-subtle)] bg-white"
        />
      </Panel>
    </div>
  );
};

const JsPlaygroundView: React.FC = () => {
  const [code, setCode] = useState('const nums = [1, 2, 3, 4, 5];\nconsole.log("Sum:", nums.reduce((a, b) => a + b, 0));\nreturn nums.map(n => n * n);');
  const [logs, setLogs] = useState<string[]>([]);
  const [retVal, setRetVal] = useState<string>('');
  const [error, setError] = useState('');

  const run = () => {
    const captured: string[] = [];
    setError('');
    const fakeConsole = {
      log: (...args: unknown[]) => captured.push(args.map((a) => (typeof a === 'string' ? a : JSON.stringify(a))).join(' ')),
      warn: (...args: unknown[]) => captured.push(`[warn] ${args.map(String).join(' ')}`),
      error: (...args: unknown[]) => captured.push(`[error] ${args.map(String).join(' ')}`),
    };
    try {
      const fn = new Function('console', code);
      const res = fn(fakeConsole);
      setLogs(captured);
      setRetVal(res === undefined ? 'undefined' : JSON.stringify(res, null, 2));
    } catch (e) {
      setLogs(captured);
      setRetVal('');
      setError(e instanceof Error ? e.message : 'Execution error');
    }
  };

  return (
    <div className="space-y-4">
      <Panel
        title="JavaScript snippet"
        actions={
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setLogs([]);
                setRetVal('');
                setError('');
              }}
              className="lk-interactive inline-flex items-center gap-1 rounded-md border border-[var(--border-subtle)] px-2.5 py-1 text-xs"
            >
              <RotateCcw className="h-3 w-3" />
              Clear output
            </button>
            <PrimaryButton onClick={run} icon={<Play className="h-3.5 w-3.5" />}>
              Run
            </PrimaryButton>
          </div>
        }
      >
        <textarea value={code} onChange={(e) => setCode(e.target.value)} rows={10} className={INPUT_CLASS} />
      </Panel>
      {error && <ErrorCallout message={error} />}
      <Grid2>
        <Panel title="Console output">
          <CodeBlock code={logs.length > 0 ? logs.join('\n') : '(no console output)'} />
        </Panel>
        <Panel title="Return value">
          <CodeBlock code={retVal || '—'} />
        </Panel>
      </Grid2>
    </div>
  );
};

const KeyboardTesterView: React.FC = () => {
  const [last, setLast] = useState<{
    key: string;
    code: string;
    keyCode: number;
    shift: boolean;
    ctrl: boolean;
    alt: boolean;
    meta: boolean;
  } | null>(null);
  const [history, setHistory] = useState<string[]>([]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') return;
      e.preventDefault();
      setLast({
        key: e.key === ' ' ? 'Space' : e.key,
        code: e.code,
        keyCode: e.keyCode,
        shift: e.shiftKey,
        ctrl: e.ctrlKey,
        alt: e.altKey,
        meta: e.metaKey,
      });
      setHistory((prev) => [`${e.code} (${e.key === ' ' ? 'Space' : e.key})`, ...prev].slice(0, 16));
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <div className="space-y-4">
      <Callout tone="info">Press any key on your keyboard to inspect its DOM KeyboardEvent properties (Ctrl/Cmd+K remains reserved for tool search).</Callout>
      <StatGrid
        items={[
          { label: 'event.key', value: last?.key ?? '—' },
          { label: 'event.code', value: last?.code ?? '—' },
          { label: 'Legacy keyCode', value: last ? String(last.keyCode) : '—' },
          {
            label: 'Modifiers',
            value: last
              ? [last.ctrl && 'Ctrl', last.shift && 'Shift', last.alt && 'Alt', last.meta && 'Meta'].filter(Boolean).join(' + ') || 'None'
              : '—',
          },
        ]}
      />
      <Panel title="Recent keystrokes">
        <div className="flex flex-wrap gap-1.5">
          {history.length === 0 ? (
            <span className="text-xs text-[var(--text-muted)]">Waiting for keypress…</span>
          ) : (
            history.map((item, i) => (
              <span
                key={i}
                className="rounded-md border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-2 py-1 font-mono text-xs"
              >
                {item}
              </span>
            ))
          )}
        </div>
      </Panel>
    </div>
  );
};

const BrowserInfoView: React.FC = () => {
  const nav = typeof navigator !== 'undefined' ? navigator : null;
  const scr = typeof screen !== 'undefined' ? screen : null;
  const info = {
    userAgent: nav?.userAgent ?? '',
    platform: nav?.platform ?? '',
    language: nav?.language ?? '',
    languages: nav?.languages?.join(', ') ?? '',
    hardwareConcurrency: nav?.hardwareConcurrency ?? 0,
    devicePixelRatio: typeof window !== 'undefined' ? window.devicePixelRatio : 1,
    viewport: typeof window !== 'undefined' ? `${window.innerWidth} × ${window.innerHeight}` : '',
    screen: scr ? `${scr.width} × ${scr.height} (${scr.colorDepth}-bit)` : '',
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    online: nav?.onLine ?? true,
    serviceWorkerSupported: typeof navigator !== 'undefined' && 'serviceWorker' in navigator,
    webCryptoSupported: typeof crypto !== 'undefined' && 'subtle' in crypto,
  };

  return (
    <div className="space-y-4">
      <StatGrid
        items={[
          { label: 'Viewport', value: info.viewport },
          { label: 'Screen', value: info.screen },
          { label: 'DPR', value: `${info.devicePixelRatio}x` },
          { label: 'CPU threads', value: String(info.hardwareConcurrency) },
          { label: 'Timezone', value: info.timezone },
          { label: 'Web Crypto', value: info.webCryptoSupported ? 'Available' : 'Unavailable' },
        ]}
      />
      <Panel title="Environment JSON" actions={<CopyButton text={JSON.stringify(info, null, 2)} />}>
        <CodeBlock code={JSON.stringify(info, null, 2)} />
      </Panel>
    </div>
  );
};

const OgImageMakerView: React.FC = () => {
  const [title, setTitle] = useState('LocalKit — Offline Utility Suite');
  const [subtitle, setSubtitle] = useState('Private browser-side tools for PDFs, files, images, and code.');
  const [domain, setDomain] = useState('varun2616.github.io/local-kit');
  const [bg, setBg] = useState('#11141B');
  const [accent, setAccent] = useState('#2563EB');

  const metaSnippet = `<meta property="og:title" content="${title}" />\n<meta property="og:description" content="${subtitle}" />\n<meta property="og:image" content="https://${domain}/og-image.png" />\n<meta name="twitter:card" content="summary_large_image" />`;

  const exportPng = () => {
    const canvas = document.createElement('canvas');
    canvas.width = 1200;
    canvas.height = 630;
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 1200, 630);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 0, 1200, 12);

    ctx.fillStyle = '#F8FAFC';
    ctx.font = '700 58px sans-serif';
    ctx.fillText(title.slice(0, 48), 72, 230, 1056);

    ctx.fillStyle = '#94A3B8';
    ctx.font = '400 30px sans-serif';
    ctx.fillText(subtitle.slice(0, 74), 72, 310, 1056);

    ctx.fillStyle = accent;
    ctx.font = '600 24px monospace';
    ctx.fillText(domain, 72, 540);

    canvas.toBlob((blob) => {
      if (blob) downloadBlobImmediate(blob, 'og-image-1200x630.png', 'image/png');
      canvas.width = 0;
      canvas.height = 0;
    }, 'image/png');
  };

  return (
    <div className="space-y-4">
      <Panel title="Card content">
        <Grid2>
          <TextField label="Title" value={title} onChange={setTitle} />
          <TextField label="Domain / Footer" value={domain} onChange={setDomain} mono />
          <TextField label="Subtitle" value={subtitle} onChange={setSubtitle} />
          <div className="grid grid-cols-2 gap-3">
            <Field label="Background">
              <input type="color" value={bg} onChange={(e) => setBg(e.target.value)} className="h-9 w-full rounded border border-[var(--border-subtle)]" />
            </Field>
            <Field label="Accent">
              <input type="color" value={accent} onChange={(e) => setAccent(e.target.value)} className="h-9 w-full rounded border border-[var(--border-subtle)]" />
            </Field>
          </div>
        </Grid2>
      </Panel>
      <Panel
        title="1200×630 Preview"
        actions={
          <PrimaryButton onClick={exportPng} icon={<Download className="h-3.5 w-3.5" />}>
            Export PNG
          </PrimaryButton>
        }
      >
        <div
          className="rounded-xl p-8 border border-[var(--border-subtle)]"
          style={{ backgroundColor: bg, borderTop: `6px solid ${accent}` }}
        >
          <p className="text-2xl font-bold text-slate-50">{title}</p>
          <p className="mt-2 text-sm text-slate-300">{subtitle}</p>
          <p className="mt-8 font-mono text-xs font-semibold" style={{ color: accent }}>
            {domain}
          </p>
        </div>
      </Panel>
      <Panel title="Open Graph HTML tags" actions={<CopyButton text={metaSnippet} />}>
        <CodeBlock code={metaSnippet} />
      </Panel>
    </div>
  );
};
