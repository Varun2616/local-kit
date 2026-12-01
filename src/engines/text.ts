/**
 * Shared text engine.
 *
 * Pure, synchronous string transforms. Every /text tool and the text-shaped
 * /developer tools call into these functions so the same operation behaves
 * identically wherever it appears, and so the transform rules are testable
 * without a DOM.
 */

/* ------------------------------------------------------------------ */
/* Tokenising                                                          */
/* ------------------------------------------------------------------ */

/**
 * Splits an identifier or prose string into words, handling camelCase,
 * PascalCase, ALLCAPS runs, digits and separators.
 */
export function splitWords(input: string): string[] {
  return input
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
    .replace(/([a-zA-Z])(\d)/g, '$1 $2')
    .replace(/(\d)([a-zA-Z])/g, '$1 $2')
    .split(/[\s_\-./\\:;,()[\]{}"'`|+*=&#@!?<>\u2010-\u2015]+/)
    .map((word) => word.trim())
    .filter(Boolean);
}

const capitalize = (word: string): string =>
  word.length === 0 ? word : word[0].toUpperCase() + word.slice(1);

/* ------------------------------------------------------------------ */
/* Case conversions                                                    */
/* ------------------------------------------------------------------ */

export const toCamelCase = (input: string): string =>
  splitWords(input)
    .map((word, index) => (index === 0 ? word.toLowerCase() : capitalize(word.toLowerCase())))
    .join('');

export const toPascalCase = (input: string): string =>
  splitWords(input)
    .map((word) => capitalize(word.toLowerCase()))
    .join('');

export const toSnakeCase = (input: string): string =>
  splitWords(input)
    .map((word) => word.toLowerCase())
    .join('_');

export const toKebabCase = (input: string): string =>
  splitWords(input)
    .map((word) => word.toLowerCase())
    .join('-');

export const toConstantCase = (input: string): string =>
  splitWords(input)
    .map((word) => word.toUpperCase())
    .join('_');

export const toDotCase = (input: string): string =>
  splitWords(input)
    .map((word) => word.toLowerCase())
    .join('.');

export const toPathCase = (input: string): string =>
  splitWords(input)
    .map((word) => word.toLowerCase())
    .join('/');

export const toSentenceCase = (input: string): string => {
  const trimmed = input.trim().replace(/\s+/g, ' ');
  if (!trimmed) return '';
  return trimmed.charAt(0).toUpperCase() + trimmed.slice(1).toLowerCase();
};

const SMALL_WORDS = new Set([
  'a', 'an', 'and', 'as', 'at', 'but', 'by', 'en', 'for', 'if', 'in', 'nor', 'of',
  'on', 'or', 'per', 'the', 'to', 'v', 'via', 'vs',
]);

export const toTitleCase = (input: string): string =>
  input
    .toLowerCase()
    .split(/(\s+)/)
    .map((chunk, index) => {
      if (/^\s+$/.test(chunk) || chunk === '') return chunk;
      const bare = chunk.replace(/[^\w'’-]/g, '');
      if (index > 0 && SMALL_WORDS.has(bare)) return chunk;
      return chunk.replace(/^([^\w]*)(\w)/, (_, prefix: string, first: string) => `${prefix}${first.toUpperCase()}`);
    })
    .join('');

function escapeSep(separator: string): string {
  return separator.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** ASCII-folding slugifier: keeps unicode letters where no fold exists. */
export function slugify(input: string, separator = '-'): string {
  return input
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .toLowerCase()
    .replace(/[\s_-]+/g, separator)
    .replace(new RegExp(`^${escapeSep(separator)}+|${escapeSep(separator)}+$`, 'g'), '');
}

/* ------------------------------------------------------------------ */
/* Statistics                                                          */
/* ------------------------------------------------------------------ */

export interface TextStats {
  characters: number;
  charactersNoSpaces: number;
  words: number;
  uniqueWords: number;
  sentences: number;
  paragraphs: number;
  lines: number;
  nonEmptyLines: number;
  bytes: number;
  readingSeconds: number;
  speakingSeconds: number;
  longestWord: string;
  averageWordLength: number;
  topWords: { word: string; count: number }[];
}

export function analyseText(input: string, topCount = 8): TextStats {
  const words = input.trim() ? input.trim().split(/\s+/).filter(Boolean) : [];
  const sentences = input
    .split(/(?<=[.!?…])\s+|\n{2,}/)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
  const paragraphs = input.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const lines = input === '' ? [] : input.split('\n');
  const frequency = new Map<string, number>();
  for (const raw of words) {
    const word = raw.toLowerCase().replace(/[^\p{L}\p{N}'-]/gu, '');
    if (word.length < 2) continue;
    frequency.set(word, (frequency.get(word) ?? 0) + 1);
  }
  const topWords = [...frequency.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, topCount)
    .map(([word, count]) => ({ word, count }));
  const longestWord = words.reduce((longest, word) => (word.length > longest.length ? word : longest), '');

  return {
    characters: input.length,
    charactersNoSpaces: input.replace(/\s/g, '').length,
    words: words.length,
    uniqueWords: frequency.size,
    sentences: sentences.length,
    paragraphs: paragraphs.length,
    lines: lines.length,
    nonEmptyLines: lines.filter((line) => line.trim().length > 0).length,
    bytes: new TextEncoder().encode(input).length,
    readingSeconds: Math.round((words.length / 225) * 60),
    speakingSeconds: Math.round((words.length / 130) * 60),
    longestWord,
    averageWordLength: words.length === 0 ? 0 : Math.round((words.reduce((s, w) => s + w.length, 0) / words.length) * 10) / 10,
    topWords,
  };
}

export function readingTimeLabel(seconds: number): string {
  if (seconds <= 0) return '0 min';
  if (seconds < 60) return `${seconds} sec`;
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return remainder === 0 ? `${minutes} min` : `${minutes} min ${remainder} sec`;
}

/* ------------------------------------------------------------------ */
/* Line operations                                                     */
/* ------------------------------------------------------------------ */

export function sortLines(input: string, mode: 'asc' | 'desc' | 'length' | 'natural' = 'asc'): string {
  const lines = input.split('\n');
  const collator = new Intl.Collator(undefined, { numeric: mode === 'natural', sensitivity: 'base' });
  const sorted = [...lines].sort((a, b) => {
    if (mode === 'length') return a.length - b.length || collator.compare(a, b);
    return collator.compare(a, b);
  });
  if (mode === 'desc') sorted.reverse();
  return sorted.join('\n');
}

export function dedupeLines(input: string, caseSensitive = true): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const line of input.split('\n')) {
    const key = caseSensitive ? line : line.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(line);
  }
  return out.join('\n');
}

export function reverseLines(input: string): string {
  return input.split('\n').reverse().join('\n');
}

export function shuffleLines(input: string, seed = 1): string {
  const lines = input.split('\n');
  const rng = mulberry32(seed);
  for (let i = lines.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [lines[i], lines[j]] = [lines[j], lines[i]];
  }
  return lines.join('\n');
}

export function numberLines(input: string, start = 1, separator = '. ', pad = false): string {
  const lines = input.split('\n');
  const width = String(start + lines.length - 1).length;
  return lines
    .map((line, i) => {
      const n = String(start + i);
      return `${pad ? n.padStart(width, '0') : n}${separator}${line}`;
    })
    .join('\n');
}

export const removeEmptyLines = (input: string): string =>
  input.split('\n').filter((line) => line.trim().length > 0).join('\n');

export const trimLines = (input: string): string =>
  input.split('\n').map((line) => line.trim()).join('\n');

/** Collapses runs of spaces/tabs to one space and at most two blank lines. */
export function removeExtraSpaces(input: string): string {
  return input
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/* ------------------------------------------------------------------ */
/* Extraction                                                          */
/* ------------------------------------------------------------------ */

const EMAIL_RE = /[\w.!#$%&'*+/=?^`{|}~-]+@[\w-]+(?:\.[\w-]+)+/g;
const URL_RE = /\bhttps?:\/\/[^\s<>"'`]+|\bwww\.[^\s<>"'`]+/gi;
const PHONE_RE = /\+?\d[\d\s().-]{7,}\d/g;
const HASHTAG_RE = /(?:^|\s)#([\p{L}\p{N}_]{2,})/gu;
const MENTION_RE = /(?:^|\s)@([\p{L}\p{N}_.]{2,})/gu;

export function extractUnique(input: string, pattern: RegExp, mapper?: (m: RegExpMatchArray) => string): string[] {
  const results = new Set<string>();
  for (const match of input.matchAll(pattern)) {
    const value = mapper ? mapper(match) : match[0];
    if (value) results.add(value.trim());
  }
  return [...results];
}

export const extractEmails = (input: string): string[] =>
  extractUnique(input, EMAIL_RE, (m) => m[0].replace(/[.,;:]$/, ''));

export const extractUrls = (input: string): string[] =>
  extractUnique(input, URL_RE, (m) => m[0].replace(/[.,;:)\]]+$/, ''));

export const extractPhoneNumbers = (input: string): string[] =>
  extractUnique(input, PHONE_RE, (m) => m[0].trim());

export const extractHashtags = (input: string): string[] =>
  extractUnique(input, HASHTAG_RE, (m) => `#${m[1]}`);

export const extractMentions = (input: string): string[] =>
  extractUnique(input, MENTION_RE, (m) => `@${m[1]}`);

export const extractNumbers = (input: string): string[] =>
  extractUnique(input, /-?\d[\d,]*(?:\.\d+)?/g, (m) => m[0].replace(/,/g, ''));

/* ------------------------------------------------------------------ */
/* Find & replace                                                      */
/* ------------------------------------------------------------------ */

export interface FindReplaceOptions {
  find: string;
  replace: string;
  regex: boolean;
  caseSensitive: boolean;
  wholeWord: boolean;
  limit: number;
}

export interface FindReplaceResult {
  output: string;
  count: number;
  error?: string;
}

export function findReplace(input: string, options: FindReplaceOptions): FindReplaceResult {
  if (options.find === '') return { output: input, count: 0 };
  let pattern: RegExp;
  try {
    const source = options.regex ? options.find : options.find.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const bounded = options.wholeWord ? `\\b${source}\\b` : source;
    pattern = new RegExp(bounded, options.caseSensitive ? 'g' : 'gi');
  } catch (error) {
    return { output: input, count: 0, error: error instanceof Error ? error.message : 'Invalid pattern.' };
  }
  let count = 0;
  const output = input.replace(pattern, (...args) => {
    if (options.limit > 0 && count >= options.limit) return args[0] as string;
    count++;
    if (!options.regex) return options.replace;
    // Support $1..$9 backreferences for the regex mode.
    return options.replace.replace(/\$(\d)/g, (_, index: string) => String(args[Number(index)] ?? ''));
  });
  return { output, count };
}

/* ------------------------------------------------------------------ */
/* Character transforms                                                */
/* ------------------------------------------------------------------ */

export function rot13(input: string): string {
  return input.replace(/[a-z]/gi, (char) => {
    const base = char <= 'Z' ? 65 : 97;
    return String.fromCharCode(((char.charCodeAt(0) - base + 13) % 26) + base);
  });
}

const MORSE: Record<string, string> = {
  a: '.-', b: '-...', c: '-.-.', d: '-..', e: '.', f: '..-.', g: '--.', h: '....',
  i: '..', j: '.---', k: '-.-', l: '.-..', m: '--', n: '-.', o: '---', p: '.--.',
  q: '--.-', r: '.-.', s: '...', t: '-', u: '..-', v: '...-', w: '.--', x: '-..-',
  y: '-.--', z: '--..', '0': '-----', '1': '.----', '2': '..---', '3': '...--',
  '4': '....-', '5': '.....', '6': '-....', '7': '--...', '8': '---..', '9': '----.',
  '.': '.-.-.-', ',': '--..--', '?': '..--..', "'": '.----.', '!': '-.-.--',
  '/': '-..-.', '(': '-.--.', ')': '-.--.-', '&': '.-...', ':': '---...',
  ';': '-.-.-.', '=': '-...-', '+': '.-.-.', '-': '-....-', '_': '..--.-',
  '"': '.-..-.', '$': '...-..-', '@': '.--.-.',
};

export function toMorse(input: string): string {
  return input
    .toLowerCase()
    .split('')
    .map((char) => (char === ' ' ? '/' : MORSE[char] ?? ''))
    .filter(Boolean)
    .join(' ');
}

export function fromMorse(input: string): string {
  const reverse = new Map(Object.entries(MORSE).map(([letter, code]) => [code, letter]));
  return input
    .trim()
    .split(/\s+/)
    .map((token) => (token === '/' ? ' ' : reverse.get(token) ?? '?'))
    .join('');
}

export const toAsciiCodes = (input: string, base: 10 | 16 | 2 = 10): string =>
  [...input]
    .map((char) => {
      const code = char.codePointAt(0) ?? 0;
      if (base === 16) return `0x${code.toString(16).toUpperCase()}`;
      if (base === 2) return `0b${code.toString(2).padStart(8, '0')}`;
      return String(code);
    })
    .join(' ');

export const fromAsciiCodes = (input: string, base: 10 | 16 | 2 = 10): string => {
  const tokens = input.trim().split(/[\s,]+/).filter(Boolean);
  return tokens
    .map((token) => {
      const clean = token.replace(/^0x/i, '').replace(/^0b/i, '');
      const value = parseInt(clean, base === 16 ? 16 : base === 2 ? 2 : 10);
      return Number.isFinite(value) ? String.fromCodePoint(value) : '';
    })
    .join('');
};

export interface UnicodeCharInfo {
  char: string;
  codePoint: string;
  decimal: number;
  name: string;
  category: string;
  utf8: string;
  utf16: string;
  htmlEntity: string;
}

export function inspectUnicode(input: string): UnicodeCharInfo[] {
  return [...input.slice(0, 400)].map((char) => {
    const code = char.codePointAt(0) ?? 0;
    const bytes = [...new TextEncoder().encode(char)].map((b) => b.toString(16).toUpperCase().padStart(2, '0'));
    const units = [...Array(char.length)].map((_, i) => `U+${char.charCodeAt(i).toString(16).toUpperCase().padStart(4, '0')}`);
    return {
      char,
      codePoint: `U+${code.toString(16).toUpperCase().padStart(4, '0')}`,
      decimal: code,
      name: unicodeName(code),
      category: unicodeCategory(code),
      utf8: bytes.join(' '),
      utf16: units.join(' '),
      htmlEntity: `&#${code};`,
    };
  });
}

/** A readable approximation of Unicode block names (no ICU dependency). */
function unicodeName(code: number): string {
  const blocks: [number, number, string][] = [
    [0x0000, 0x001f, 'C0 control'],
    [0x0020, 0x007e, 'Basic Latin'],
    [0x00a0, 0x00ff, 'Latin-1 Supplement'],
    [0x0100, 0x017f, 'Latin Extended-A'],
    [0x0370, 0x03ff, 'Greek and Coptic'],
    [0x0400, 0x04ff, 'Cyrillic'],
    [0x0590, 0x05ff, 'Hebrew'],
    [0x0600, 0x06ff, 'Arabic'],
    [0x0900, 0x097f, 'Devanagari'],
    [0x2000, 0x206f, 'General Punctuation'],
    [0x20a0, 0x20cf, 'Currency Symbols'],
    [0x2190, 0x21ff, 'Arrows'],
    [0x2200, 0x22ff, 'Mathematical Operators'],
    [0x2500, 0x257f, 'Box Drawing'],
    [0x25a0, 0x25ff, 'Geometric Shapes'],
    [0x2600, 0x26ff, 'Miscellaneous Symbols'],
    [0x1f300, 0x1f5ff, 'Miscellaneous Symbols and Pictographs'],
    [0x1f600, 0x1f64f, 'Emoticons'],
    [0x1f900, 0x1f9ff, 'Supplemental Symbols and Pictographs'],
  ];
  for (const [start, end, name] of blocks) {
    if (code >= start && code <= end) return name;
  }
  return 'Unassigned / other';
}

function unicodeCategory(code: number): string {
  const char = String.fromCodePoint(code);
  if (/\p{Lu}/u.test(char)) return 'Uppercase letter';
  if (/\p{Ll}/u.test(char)) return 'Lowercase letter';
  if (/\p{Nd}/u.test(char)) return 'Decimal number';
  if (/\p{P}/u.test(char)) return 'Punctuation';
  if (/\p{S}/u.test(char)) return 'Symbol';
  if (/\p{Zs}/u.test(char)) return 'Space separator';
  if (/\p{Cc}/u.test(char)) return 'Control';
  if (/\p{Emoji_Presentation}/u.test(char)) return 'Emoji';
  return 'Other';
}

const WHITESPACE_LABELS: [RegExp, string][] = [
  [/ /g, '·'],
  [/\t/g, '→'],
  [/\n/g, '¶\n'],
  [/\r/g, '␍'],
  [/\u00a0/g, '⍽'],
];

export function visualiseWhitespace(input: string): string {
  let out = input;
  for (const [pattern, replacement] of WHITESPACE_LABELS) {
    out = out.replace(pattern, replacement);
  }
  return out;
}

/* ------------------------------------------------------------------ */
/* Smart typography                                                    */
/* ------------------------------------------------------------------ */

export function smartQuotes(input: string): string {
  return input
    .replace(/(^|[\s([{])"/g, '$1\u201c')
    .replace(/"/g, '\u201d')
    .replace(/(^|[\s([{])'/g, '$1\u2018')
    .replace(/'/g, '\u2019')
    .replace(/--/g, '\u2014')
    .replace(/\.\.\./g, '\u2026');
}

/* ------------------------------------------------------------------ */
/* HTML / Markdown                                                     */
/* ------------------------------------------------------------------ */

export function stripHtml(input: string): string {
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<\/(p|div|h[1-6]|li|tr|blockquote)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

const HTML_ENTITY_MAP: Record<string, string> = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', copy: '©',
  reg: '®', trade: '™', hellip: '…', mdash: '—', ndash: '–', laquo: '«',
  raquo: '»', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', euro: '€',
  pound: '£', yen: '¥', cent: '¢', deg: '°', plusmn: '±', times: '×',
  divide: '÷', frac12: '½', frac14: '¼', frac34: '¾', sup2: '²', sup3: '³',
  micro: 'µ', para: '¶', sect: '§', middot: '·', bull: '•', dagger: '†',
  permil: '‰', prime: '′', Prime: '″', larr: '←', rarr: '→', uarr: '↑',
  darr: '↓', harr: '↔', infin: '∞', ne: '≠', le: '≤', ge: '≥', asymp: '≈',
  sum: '∑', prod: '∏', radic: '√', int: '∫', part: '∂', nabla: '∇',
};

export function decodeHtmlEntities(input: string): string {
  return input.replace(/&(#x?[0-9a-f]+|[a-z][a-z0-9]*);/gi, (match, body: string) => {
    if (body.startsWith('#x') || body.startsWith('#X')) {
      const code = parseInt(body.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    if (body.startsWith('#')) {
      const code = parseInt(body.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : match;
    }
    return HTML_ENTITY_MAP[body] ?? HTML_ENTITY_MAP[body.toLowerCase()] ?? match;
  });
}

export function encodeHtmlEntities(input: string, mode: 'minimal' | 'all'): string {
  if (mode === 'all') {
    return [...input]
      .map((char) => {
        const code = char.codePointAt(0) ?? 0;
        if (code > 127 || char === '<' || char === '>' || char === '&' || char === '"' || char === "'") {
          return `&#${code};`;
        }
        return char;
      })
      .join('');
  }
  return input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function htmlToMarkdown(input: string): string {
  return input
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_, level: string, text: string) => `\n\n${'#'.repeat(Number(level))} ${text.trim()}\n\n`)
    .replace(/<strong[^>]*>([\s\S]*?)<\/strong>/gi, '**$1**')
    .replace(/<b[^>]*>([\s\S]*?)<\/b>/gi, '**$1**')
    .replace(/<em[^>]*>([\s\S]*?)<\/em>/gi, '_$1_')
    .replace(/<i[^>]*>([\s\S]*?)<\/i>/gi, '_$1_')
    .replace(/<code[^>]*>([\s\S]*?)<\/code>/gi, '`$1`')
    .replace(/<pre[^>]*>([\s\S]*?)<\/pre>/gi, (_, code: string) => `\n\`\`\`\n${code.trim()}\n\`\`\`\n`)
    .replace(/<a[^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi, '[$2]($1)')
    .replace(/<img[^>]*src=["']([^"']+)["'][^>]*alt=["']([^"']*)["'][^>]*>/gi, '![$2]($1)')
    .replace(/<img[^>]*alt=["']([^"']*)["'][^>]*src=["']([^"']+)["'][^>]*>/gi, '![$1]($2)')
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, '- $1\n')
    .replace(/<blockquote[^>]*>([\s\S]*?)<\/blockquote>/gi, (_, text: string) => `\n> ${stripHtml(text).trim()}\n`)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|section|article|tr)>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function markdownToToc(input: string, maxDepth = 4): string {
  const lines = input.split('\n');
  const entries: { depth: number; text: string; anchor: string }[] = [];
  let inFence = false;
  for (const line of lines) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const match = line.match(/^(#{1,6})\s+(.+?)\s*#*$/);
    if (!match) continue;
    const depth = match[1].length;
    if (depth > maxDepth) continue;
    const text = match[2].trim();
    entries.push({ depth, text, anchor: `#${slugify(text)}` });
  }
  return entries
    .map((entry) => `${'  '.repeat(entry.depth - 1)}- [${entry.text}](${entry.anchor})`)
    .join('\n');
}

export function extractMarkdownLinks(input: string): { text: string; url: string }[] {
  const links: { text: string; url: string }[] = [];
  const seen = new Set<string>();
  for (const match of input.matchAll(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g)) {
    const url = match[2];
    if (seen.has(url)) continue;
    seen.add(url);
    links.push({ text: match[1], url });
  }
  for (const match of input.matchAll(/<(https?:\/\/[^>\s]+)>/g)) {
    if (seen.has(match[1])) continue;
    seen.add(match[1]);
    links.push({ text: match[1], url: match[1] });
  }
  return links;
}

/* ------------------------------------------------------------------ */
/* Diff                                                                */
/* ------------------------------------------------------------------ */

export type DiffOp = 'equal' | 'insert' | 'delete';

export interface DiffLine {
  op: DiffOp;
  text: string;
  leftLine?: number;
  rightLine?: number;
}

/** Myers-style LCS diff over lines, capped so pathological inputs stay responsive. */
export function diffLines(left: string, right: string): DiffLine[] {
  const a = left.split('\n');
  const b = right.split('\n');
  if (a.length * b.length > 4_000_000) {
    throw new Error('Those files are too large to diff in the browser (over 4M line pairs).');
  }
  const table: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  let leftNo = 1;
  let rightNo = 1;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      out.push({ op: 'equal', text: a[i], leftLine: leftNo++, rightLine: rightNo++ });
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      out.push({ op: 'delete', text: a[i], leftLine: leftNo++ });
      i++;
    } else {
      out.push({ op: 'insert', text: b[j], rightLine: rightNo++ });
      j++;
    }
  }
  while (i < a.length) out.push({ op: 'delete', text: a[i++], leftLine: leftNo++ });
  while (j < b.length) out.push({ op: 'insert', text: b[j++], rightLine: rightNo++ });
  return out;
}

export interface DiffSummary {
  added: number;
  removed: number;
  unchanged: number;
  similarity: number;
}

export function summariseDiff(diff: DiffLine[]): DiffSummary {
  const added = diff.filter((d) => d.op === 'insert').length;
  const removed = diff.filter((d) => d.op === 'delete').length;
  const unchanged = diff.filter((d) => d.op === 'equal').length;
  const total = added + removed + unchanged;
  return {
    added,
    removed,
    unchanged,
    similarity: total === 0 ? 1 : Math.round((unchanged / total) * 1000) / 1000,
  };
}

export function wordDiff(left: string, right: string): { op: DiffOp; value: string }[] {
  const a = left.split(/(\s+)/).filter((t) => t !== '');
  const b = right.split(/(\s+)/).filter((t) => t !== '');
  const table: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--) {
    for (let j = b.length - 1; j >= 0; j--) {
      table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
    }
  }
  const out: { op: DiffOp; value: string }[] = [];
  let i = 0;
  let j = 0;
  const push = (op: DiffOp, value: string) => {
    const last = out[out.length - 1];
    if (last && last.op === op) last.value += value;
    else out.push({ op, value });
  };
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      push('equal', a[i]);
      i++;
      j++;
    } else if (table[i + 1][j] >= table[i][j + 1]) {
      push('delete', a[i++]);
    } else {
      push('insert', b[j++]);
    }
  }
  while (i < a.length) push('delete', a[i++]);
  while (j < b.length) push('insert', b[j++]);
  return out;
}

/* ------------------------------------------------------------------ */
/* Redaction                                                           */
/* ------------------------------------------------------------------ */

export interface RedactOptions {
  emails: boolean;
  phones: boolean;
  urls: boolean;
  numbers: boolean;
  creditCards: boolean;
  style: 'mask' | 'label';
  maskChar: string;
}

export function redactText(input: string, options: RedactOptions): { output: string; counts: Record<string, number> } {
  const counts: Record<string, number> = { emails: 0, phones: 0, urls: 0, numbers: 0, creditCards: 0 };
  let out = input;
  const mask = (value: string, label: string): string =>
    options.style === 'label' ? `[${label}]` : options.maskChar.repeat(Math.min(12, Math.max(4, value.length)));

  if (options.creditCards) {
    out = out.replace(/\b(?:\d[ -]*?){13,16}\b/g, (m) => {
      counts.creditCards++;
      return mask(m, 'CARD');
    });
  }
  if (options.emails) {
    out = out.replace(EMAIL_RE, (m) => {
      counts.emails++;
      return mask(m, 'EMAIL');
    });
  }
  if (options.urls) {
    out = out.replace(URL_RE, (m) => {
      counts.urls++;
      return mask(m, 'URL');
    });
  }
  if (options.phones) {
    out = out.replace(PHONE_RE, (m) => {
      counts.phones++;
      return mask(m, 'PHONE');
    });
  }
  if (options.numbers) {
    out = out.replace(/\b\d{4,}\b/g, (m) => {
      counts.numbers++;
      return mask(m, 'NUMBER');
    });
  }
  return { output: out, counts };
}

/* ------------------------------------------------------------------ */
/* Fancy text                                                          */
/* ------------------------------------------------------------------ */

const FANCY_MAPS: Record<string, { upper: string; lower?: string; digits?: string }> = {
  bold: {
    upper: '𝐀𝐁𝐂𝐃𝐄𝐅𝐆𝐇𝐈𝐉𝐊𝐋𝐌𝐍𝐎𝐏𝐐𝐑𝐒𝐓𝐔𝐕𝐖𝐗𝐘𝐙',
    lower: '𝐚𝐛𝐜𝐝𝐞𝐟𝐠𝐡𝐢𝐣𝐤𝐥𝐦𝐧𝐨𝐩𝐪𝐫𝐬𝐭𝐮𝐯𝐰𝐱𝐲𝐳',
    digits: '𝟎𝟏𝟐𝟑𝟒𝟓𝟔𝟕𝟖𝟗',
  },
  italic: {
    upper: '𝐴𝐵𝐶𝐷𝐸𝐹𝐺𝐻𝐼𝐽𝐾𝐿𝑀𝑁𝑂𝑃𝑄𝑅𝑆𝑇𝑈𝑉𝑊𝑋𝑌𝑍',
    lower: '𝑎𝑏𝑐𝑑𝑒𝑓𝑔ℎ𝑖𝑗𝑘𝑙𝑚𝑛𝑜𝑝𝑞𝑟𝑠𝑡𝑢𝑣𝑤𝑥𝑦𝑧',
  },
  boldItalic: {
    upper: '𝑨𝑩𝑪𝑫𝑬𝑭𝑮𝑯𝑰𝑱𝑲𝑳𝑴𝑵𝑶𝑷𝑸𝑹𝑺𝑻𝑼𝑽𝑾𝑿𝒀𝒁',
    lower: '𝒂𝒃𝒄𝒅𝒆𝒇𝒈𝒉𝒊𝒋𝒌𝒍𝒎𝒏𝒐𝒑𝒒𝒓𝒔𝒕𝒖𝒗𝒘𝒙𝒚𝒛',
  },
  cursive: {
    upper: '𝒜ℬ𝒞𝒟ℰℱ𝒢ℋℐ𝒥𝒦ℒℳ𝒩𝒪𝒫𝒬ℛ𝒮𝒯𝒰𝒱𝒲𝒳𝒴𝒵',
    lower: '𝒶𝒷𝒸𝒹ℯ𝒻ℊ𝒽𝒾𝒿𝓀𝓁𝓂𝓃ℴ𝓅𝓆𝓇𝓈𝓉𝓊𝓋𝓌𝓍𝓎𝓏',
  },
  smallCaps: {
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    lower: 'ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘQʀꜱᴛᴜᴠᴡxʏᴢ',
  },
  bubble: {
    upper: 'ⒶⒷⒸⒹⒺⒻⒼⒽⒾⒿⓀⓁⓂⓃⓄⓅⓆⓇⓈⓉⓊⓋⓌⓍⓎⓏ',
    lower: 'ⓐⓑⓒⓓⓔⓕⓖⓗⓘⓙⓚⓛⓜⓝⓞⓟⓠⓡⓢⓣⓤⓥⓦⓧⓨⓩ',
    digits: '⓪①②③④⑤⑥⑦⑧⑨',
  },
  strikethrough: {
    upper: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
    lower: 'abcdefghijklmnopqrstuvwxyz',
  },
};

export type FancyStyle = keyof typeof FANCY_MAPS;

function mapRange(char: string, from: string, to: string): string | null {
  const index = from.indexOf(char);
  if (index < 0) return null;
  return [...to][index] ?? null;
}

export function toFancyText(input: string, style: FancyStyle): string {
  if (style === 'strikethrough') {
    return [...input].map((char) => (char === ' ' ? ' ' : `${char}\u0336`)).join('');
  }
  const map = FANCY_MAPS[style];
  return [...input]
    .map((char) => {
      if (char >= 'A' && char <= 'Z') return mapRange(char, 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', map.upper) ?? char;
      if (char >= 'a' && char <= 'z' && map.lower) {
        return mapRange(char, 'abcdefghijklmnopqrstuvwxyz', map.lower) ?? char;
      }
      if (char >= '0' && char <= '9' && map.digits) return mapRange(char, '0123456789', map.digits) ?? char;
      return char;
    })
    .join('');
}

const UPSIDE_DOWN: Record<string, string> = {
  a: 'ɐ', b: 'q', c: 'ɔ', d: 'p', e: 'ǝ', f: 'ɟ', g: 'ƃ', h: 'ɥ', i: 'ᴉ', j: 'ɾ',
  k: 'ʞ', l: 'l', m: 'ɯ', n: 'u', o: 'o', p: 'd', q: 'b', r: 'ɹ', s: 's', t: 'ʇ',
  u: 'n', v: 'ʌ', w: 'ʍ', x: 'x', y: 'ʎ', z: 'z',
  A: '∀', B: '𐐒', C: 'Ɔ', D: '◖', E: 'Ǝ', F: 'Ⅎ', G: '⅁', H: 'H', I: 'I', J: 'ſ',
  K: 'ʞ', L: '˥', M: 'W', N: 'N', O: 'O', P: 'Ԁ', Q: 'Ò', R: 'ᴚ', S: 'S', T: '⊥',
  U: '∩', V: 'Λ', W: 'M', X: 'X', Y: '⅄', Z: 'Z',
  '.': '˙', ',': "'", '?': '¿', '!': '¡', "'": ',', '"': '„', '(': ')', ')': '(',
  '[': ']', ']': '[', '{': '}', '}': '{', '<': '>', '>': '<', '&': '⅋', '_': '‾',
  '0': '0', '1': 'Ɩ', '2': 'ᄅ', '3': 'Ɛ', '4': 'ㄣ', '5': 'ϛ', '6': '9', '7': 'ㄥ', '8': '8', '9': '6',
};

export const toUpsideDown = (input: string): string =>
  [...input].reverse().map((char) => UPSIDE_DOWN[char] ?? char).join('');

/** Reverses every fancy-text mapping back to ASCII. */
export function fancyToPlain(input: string): string {
  let out = input;
  for (const [style, map] of Object.entries(FANCY_MAPS)) {
    if (style === 'strikethrough') continue;
    const upper = [...map.upper];
    const lower = map.lower ? [...map.lower] : [];
    const digits = map.digits ? [...map.digits] : [];
    upper.forEach((char, i) => {
      out = out.split(char).join(String.fromCharCode(65 + i));
    });
    lower.forEach((char, i) => {
      out = out.split(char).join(String.fromCharCode(97 + i));
    });
    digits.forEach((char, i) => {
      out = out.split(char).join(String(i));
    });
  }
  return out.replace(/\u0336/g, '');
}

/* ------------------------------------------------------------------ */
/* Misc                                                                */
/* ------------------------------------------------------------------ */

export function duplicateWordFinders(input: string): { phrase: string; count: number }[] {
  const words = input.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? [];
  const counts = new Map<string, number>();
  for (const word of words) counts.set(word, (counts.get(word) ?? 0) + 1);
  return [...counts.entries()]
    .filter(([, count]) => count > 1)
    .sort((a, b) => b[1] - a[1])
    .map(([phrase, count]) => ({ phrase, count }));
}

/** Finds repeated adjacent phrase pairs such as "the the". */
export function repeatedPhrases(input: string): string[] {
  const words = input.match(/[\p{L}\p{N}']+/gu) ?? [];
  const found: string[] = [];
  for (let i = 0; i < words.length - 1; i++) {
    if (words[i].toLowerCase() === words[i + 1].toLowerCase() && words[i].length > 1) {
      found.push(`${words[i]} ${words[i + 1]}`);
    }
  }
  return [...new Set(found)];
}

export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const LOREM = [
  'lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing', 'elit', 'sed', 'do',
  'eiusmod', 'tempor', 'incididunt', 'ut', 'labore', 'et', 'dolore', 'magna', 'aliqua', 'enim',
  'ad', 'minim', 'veniam', 'quis', 'nostrud', 'exercitation', 'ullamco', 'laboris', 'nisi',
  'aliquip', 'ex', 'ea', 'commodo', 'consequat', 'duis', 'aute', 'irure', 'in', 'reprehenderit',
  'voluptate', 'velit', 'esse', 'cillum', 'fugiat', 'nulla', 'pariatur', 'excepteur', 'sint',
  'occaecat', 'cupidatat', 'non', 'proident', 'sunt', 'culpa', 'qui', 'officia', 'deserunt',
  'mollit', 'anim', 'id', 'est', 'laborum',
];

const DESIGN_WORDS = [
  'layout', 'type', 'scale', 'rhythm', 'grid', 'contrast', 'hierarchy', 'whitespace', 'token',
  'component', 'variant', 'motion', 'easing', 'surface', 'elevation', 'border', 'radius',
  'palette', 'hue', 'chroma', 'lightness', 'legibility', 'baseline', 'measure', 'kerning',
  'leading', 'tracking', 'density', 'spacing', 'alignment', 'proximity', 'affordance',
];

export function loremIpsum(
  units: number,
  mode: 'paragraphs' | 'sentences' | 'words',
  vocabulary: 'classic' | 'design' = 'classic',
  startWithClassic = true
): string {
  const pool = vocabulary === 'design' ? DESIGN_WORDS : LOREM;
  const rng = mulberry32(42);
  const sentence = (min = 6, max = 16): string => {
    const length = min + Math.floor(rng() * (max - min));
    const words = Array.from({ length }, () => pool[Math.floor(rng() * pool.length)]);
    return `${capitalize(words.join(' '))}.`;
  };
  if (mode === 'words') {
    const words = Array.from({ length: units }, () => pool[Math.floor(rng() * pool.length)]);
    return words.join(' ');
  }
  if (mode === 'sentences') {
    return Array.from({ length: units }, () => sentence()).join(' ');
  }
  const paragraphs = Array.from({ length: units }, () =>
    Array.from({ length: 3 + Math.floor(rng() * 3) }, () => sentence()).join(' ')
  );
  if (startWithClassic && vocabulary === 'classic') {
    paragraphs[0] = `Lorem ipsum dolor sit amet, consectetur adipiscing elit. ${paragraphs[0]}`;
  }
  return paragraphs.join('\n\n');
}

export function escapeRegExp(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function reverseString(input: string): string {
  return [...input].reverse().join('');
}
