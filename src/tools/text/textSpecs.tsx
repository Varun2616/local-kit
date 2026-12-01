import {
  dedupeLines,
  duplicateWordFinders,
  extractEmails,
  extractHashtags,
  extractMarkdownLinks,
  extractMentions,
  extractNumbers,
  extractPhoneNumbers,
  extractUrls,
  fancyToPlain,
  findReplace,
  htmlToMarkdown,
  markdownToToc,
  numberLines,
  redactText,
  removeEmptyLines,
  removeExtraSpaces,
  repeatedPhrases,
  reverseLines,
  shuffleLines,
  smartQuotes,
  slugify,
  sortLines,
  stripHtml,
  toCamelCase,
  toConstantCase,
  toDotCase,
  toFancyText,
  toKebabCase,
  toPascalCase,
  toPathCase,
  toSentenceCase,
  toSnakeCase,
  toTitleCase,
  toUpsideDown,
  trimLines,
  visualiseWhitespace,
  type FancyStyle,
  type RedactOptions,
} from '../../engines/text';
import type { OptionValue, TextToolSpec, TransformOutcome } from '../shared/TextTransformTool';
import {
  numberOption,
  selectOption,
  textOption,
  toggleOption,
} from '../shared/TextTransformTool';

type Opts = Record<string, OptionValue>;

const str = (options: Opts, id: string, fallback = ''): string => {
  const value = options[id];
  return typeof value === 'string' ? value : fallback;
};

const int = (options: Opts, id: string, fallback: number): number => {
  const value = Number(options[id]);
  return Number.isFinite(value) ? Math.floor(value) : fallback;
};

const flag = (options: Opts, id: string): boolean => options[id] === true;

const lineCount = (value: string): number => (value === '' ? 0 : value.split('\n').length);

const listOutcome = (values: string[], noun: string): TransformOutcome => ({
  output: values.join('\n'),
  note: values.length === 0 ? `No ${noun} found.` : `${values.length} unique ${noun}.`,
});

const matchSummary = (_input: string, output: string) => [
  { label: 'Unique matches', value: String(lineCount(output)) },
  { label: 'Characters', value: String(output.length) },
];

const CASE_TRANSFORMS: Record<string, (value: string) => string> = {
  camel: toCamelCase,
  pascal: toPascalCase,
  snake: toSnakeCase,
  kebab: toKebabCase,
  constant: toConstantCase,
  dot: toDotCase,
  path: toPathCase,
  sentence: toSentenceCase,
  title: toTitleCase,
  lower: (value) => value.toLowerCase(),
  upper: (value) => value.toUpperCase(),
  slug: (value) => slugify(value),
};

const CASE_OPTIONS = [
  { id: 'camel', label: 'camelCase' },
  { id: 'pascal', label: 'PascalCase' },
  { id: 'snake', label: 'snake_case' },
  { id: 'kebab', label: 'kebab-case' },
  { id: 'constant', label: 'CONSTANT_CASE' },
  { id: 'dot', label: 'dot.case' },
  { id: 'path', label: 'path/case' },
  { id: 'sentence', label: 'Sentence case' },
  { id: 'title', label: 'Title Case' },
  { id: 'lower', label: 'lowercase' },
  { id: 'upper', label: 'UPPERCASE' },
  { id: 'slug', label: 'slug' },
];

const FANCY_OPTIONS = [
  { id: 'bold', label: 'Bold' },
  { id: 'italic', label: 'Italic' },
  { id: 'boldItalic', label: 'Bold italic' },
  { id: 'cursive', label: 'Cursive' },
  { id: 'smallCaps', label: 'Small caps' },
  { id: 'bubble', label: 'Bubble' },
  { id: 'strikethrough', label: 'Strikethrough' },
];

const fancy = (input: string, style: string): string => toFancyText(input, style as FancyStyle);

const REDACT_TOGGLES = [
  toggleOption('emails', 'Email addresses', true),
  toggleOption('phones', 'Phone numbers', true),
  toggleOption('urls', 'URLs and links', true),
  toggleOption('creditCards', 'Credit card numbers', true),
  toggleOption('numbers', 'Long numbers (4+ digits)', false, 'Runs after card and phone redaction.'),
];

const redactOptionsFrom = (options: Opts): RedactOptions => ({
  emails: flag(options, 'emails'),
  phones: flag(options, 'phones'),
  urls: flag(options, 'urls'),
  numbers: flag(options, 'numbers'),
  creditCards: flag(options, 'creditCards'),
  style: str(options, 'style', 'mask') === 'label' ? 'label' : 'mask',
  maskChar: '•',
});

/** Per-tool configuration. The component in TextSuite.tsx is intentionally dumb. */
export const TEXT_SPECS: Record<string, TextToolSpec> = {
  'bold-text-generator': {
    inputLabel: 'Text to make bold',
    placeholder: 'Type a caption, headline, or chat message…',
    hint: 'Uses Unicode mathematical bold glyphs, so it stays plain text when pasted anywhere.',
    sample: `Ship it today.\nThe new text suite is live.`,
    outputLabel: 'Bold text',
    transform: (input) => ({ output: fancy(input, 'bold') }),
  },

  'bubble-text': {
    inputLabel: 'Text to turn into bubbles',
    placeholder: 'Type a short label or social caption…',
    hint: 'Circled letters render on most systems; a few fonts fall back to plain text.',
    sample: `BIG NEWS\nnew tools inside`,
    outputLabel: 'Bubble text',
    transform: (input) => ({ output: fancy(input, 'bubble') }),
  },

  'camel-case': {
    inputLabel: 'Words to convert',
    placeholder: 'user profile settings',
    hint: 'Splits on spaces, hyphens, underscores, and camel-case boundaries.',
    sample: `user profile settings\nAPI response time\norder_2 total`,
    outputLabel: 'camelCase',
    transform: (input) => ({ output: toCamelCase(input) }),
  },

  'case-converter': {
    inputLabel: 'Text to convert',
    placeholder: 'Paste a title, identifier, or sentence…',
    hint: 'Every case style in this suite is available from one selector.',
    sample: `Local Text Utilities\nsort and clean your text`,
    outputLabel: 'Converted text',
    options: [selectOption('style', 'Case style', 'camel', CASE_OPTIONS)],
    transform: (input, options) => ({
      output: (CASE_TRANSFORMS[str(options, 'style', 'camel')] ?? toCamelCase)(input),
    }),
  },

  'constant-case': {
    inputLabel: 'Words to convert',
    placeholder: 'HTTP status code',
    sample: `max retry count\napi base url\ntimeout-ms`,
    outputLabel: 'CONSTANT_CASE',
    transform: (input) => ({ output: toConstantCase(input) }),
  },

  'cursive-text-generator': {
    inputLabel: 'Text to curl',
    placeholder: 'Type something worth a flourish…',
    hint: 'Mathematical script glyphs — copy-paste safe, not a font.',
    sample: `A little flourish.\nGood morning, friend.`,
    outputLabel: 'Cursive text',
    transform: (input) => ({ output: fancy(input, 'cursive') }),
  },

  'dot-case': {
    inputLabel: 'Words to convert',
    placeholder: 'config dot case value',
    sample: `Button primary background\nicon size large`,
    outputLabel: 'dot.case',
    transform: (input) => ({ output: toDotCase(input) }),
  },

  'duplicate-word-finder': {
    inputLabel: 'Text to scan for repetition',
    placeholder: 'Paste an article, essay, or chat log…',
    hint: 'Counts every word of two or more characters, ignoring case and punctuation.',
    sample: `The draft was good, but the the second paragraph repeated\nthe same point twice. Good writers cut cut what they can.`,
    outputLabel: 'Repeated words',
    transform: (input) => {
      const rows = duplicateWordFinders(input);
      return {
        output: rows.map((row) => `${row.phrase}: ${row.count}`).join('\n'),
        note: rows.length === 0 ? 'No word is used more than once.' : `${rows.length} words repeat.`,
      };
    },
    summary: (input) => {
      const rows = duplicateWordFinders(input);
      const extra = rows.reduce((sum, row) => sum + row.count - 1, 0);
      return [
        { label: 'Repeated words', value: String(rows.length) },
        { label: 'Extra occurrences', value: String(extra) },
        { label: 'Most used', value: rows[0] ? `${rows[0].phrase} (${rows[0].count})` : '—' },
      ];
    },
  },

  'extract-emails': {
    inputLabel: 'Text containing email addresses',
    placeholder: 'Paste a contact list, invoice, or email thread…',
    hint: 'Deduplicated and trimmed of trailing punctuation.',
    sample: `Contact sales@example.com or support@localkit.app.\nOps: ops.team@example.co.uk · Billing: billing@example.com`,
    outputLabel: 'Email addresses',
    transform: (input) => listOutcome(extractEmails(input), 'email addresses'),
    summary: matchSummary,
  },

  'extract-hashtags': {
    inputLabel: 'Text containing hashtags',
    placeholder: 'Paste a social post or a list of captions…',
    hint: 'Matches hashtags with letters, numbers, or underscores, two characters or longer.',
    sample: `New drop this Friday #launch #design\nFollow #localkit for more #offline tools.`,
    outputLabel: 'Hashtags',
    transform: (input) => listOutcome(extractHashtags(input), 'hashtags'),
    summary: matchSummary,
  },

  'extract-mentions': {
    inputLabel: 'Text containing mentions',
    placeholder: 'Paste a thread with @handles…',
    sample: `Thanks @maya for the review.\nLooping in @sam.dev and @lee_ops for timing.`,
    outputLabel: 'Mentions',
    transform: (input) => listOutcome(extractMentions(input), 'mentions'),
    summary: matchSummary,
  },

  'extract-numbers': {
    inputLabel: 'Text containing numbers',
    placeholder: 'Paste a report, invoice, or data dump…',
    hint: 'Keeps signs and decimals, strips thousands separators.',
    sample: `Revenue was 12,480.50 in March, down -3.2%.\nUnits: 240 shipped, 18 pending.`,
    outputLabel: 'Numbers',
    transform: (input) => listOutcome(extractNumbers(input), 'numbers'),
    summary: matchSummary,
  },

  'extract-phone-numbers': {
    inputLabel: 'Text containing phone numbers',
    placeholder: 'Paste a contact list or signature block…',
    hint: 'Matches international prefixes, spaces, dots, and parentheses.',
    sample: `Call +1 (415) 555-0134 or +44 20 7946 0958.\nLocal line: 555.019.2001`,
    outputLabel: 'Phone numbers',
    transform: (input) => listOutcome(extractPhoneNumbers(input), 'phone numbers'),
    summary: matchSummary,
  },

  'extract-urls': {
    inputLabel: 'Text containing URLs',
    placeholder: 'Paste a document with links…',
    hint: 'Accepts http, https, and www links; strips trailing punctuation.',
    sample: `Docs live at https://localkit.app/docs and www.example.com/guide.\nChangelog: https://example.com/changelog#v1-4`,
    outputLabel: 'URLs',
    transform: (input) => listOutcome(extractUrls(input), 'URLs'),
    summary: matchSummary,
  },

  'fancy-text-generator': {
    inputLabel: 'Text to style',
    placeholder: 'Type a caption or headline…',
    sample: `Weekend mode: on.\nCoffee first, then code.`,
    outputLabel: 'Styled text',
    options: [selectOption('style', 'Style', 'bold', FANCY_OPTIONS, 'Strikethrough works by adding combining marks to each letter.')],
    transform: (input, options) => ({ output: fancy(input, str(options, 'style', 'bold')) }),
  },

  'fancy-to-plain-text': {
    inputLabel: 'Styled text to recover',
    placeholder: 'Paste bold, italic, cursive, bubble, or small-caps text…',
    hint: 'Reverses every style this suite generates and drops strikethrough marks.',
    sample: `𝐁𝐨𝐥𝐝 𝐭𝐞𝐱𝐭 and 𝒸𝓊𝓇𝓈𝒾𝓋ℯ 𝒻ℴ𝓃𝓉\nⒷⓤⓑⓑⓛⓔ letters and ᴛɪɴʏ ᴄᴀᴘꜱ`,
    outputLabel: 'Plain text',
    transform: (input) => ({ output: fancyToPlain(input) }),
    summary: (input, output) => [
      { label: 'Styled characters', value: String([...input].length) },
      { label: 'Recovered characters', value: String([...output].length) },
    ],
  },

  'find-replace': {
    inputLabel: 'Text to edit',
    placeholder: 'Paste the document you want to search…',
    hint: 'Regex mode supports $1…$9 backreferences in the replacement.',
    sample: `The teh quick brown fox jumped over teh lazy dog.\nTEH fox landed safely.`,
    outputLabel: 'Replaced text',
    options: [
      textOption('find', 'Find', 'teh', 'Plain text unless regex mode is on.'),
      textOption('replace', 'Replace with', 'the', 'Use $1…$9 with regex capture groups.'),
      toggleOption('regex', 'Regular expression', false),
      toggleOption('caseSensitive', 'Case sensitive', true),
      toggleOption('wholeWord', 'Whole words only', true),
      numberOption('limit', 'Max replacements', 0, 0, 10000, 'matches', '0 replaces every match.'),
    ],
    transform: (input, options) => {
      const result = findReplace(input, {
        find: str(options, 'find'),
        replace: str(options, 'replace'),
        regex: flag(options, 'regex'),
        caseSensitive: flag(options, 'caseSensitive'),
        wholeWord: flag(options, 'wholeWord'),
        limit: int(options, 'limit', 0),
      });
      return {
        output: result.output,
        error: result.error,
        note: result.error ? undefined : `${result.count} replacement${result.count === 1 ? '' : 's'}.`,
      };
    },
    summary: (input, output, options) => {
      const result = findReplace(input, {
        find: str(options, 'find'),
        replace: str(options, 'replace'),
        regex: flag(options, 'regex'),
        caseSensitive: flag(options, 'caseSensitive'),
        wholeWord: flag(options, 'wholeWord'),
        limit: int(options, 'limit', 0),
      });
      return [
        { label: 'Matches replaced', value: String(result.count) },
        { label: 'Input', value: `${input.length} chars` },
        { label: 'Output', value: `${output.length} chars` },
      ];
    },
  },

  'html-to-markdown': {
    inputLabel: 'HTML to convert',
    placeholder: '<h1>Title</h1><p>Some <strong>bold</strong> text.</p>',
    hint: 'Scripts and styles are dropped; headings, lists, links, and code become Markdown.',
    sample: `<h1>Release notes</h1>\n<p>The <strong>text suite</strong> now has <a href="https://example.com/changelog">notes</a>.</p>\n<ul><li>Faster startup</li><li>New tools</li></ul>`,
    outputLabel: 'Markdown',
    outputKind: 'markdown',
    transform: (input) => {
      const output = htmlToMarkdown(input);
      return { output, note: `${lineCount(output)} lines of Markdown.` };
    },
    summary: (input, output) => [
      { label: 'Input tags', value: String((input.match(/<[a-z][^>]*>/gi) ?? []).length) },
      { label: 'Markdown lines', value: String(lineCount(output)) },
      { label: 'Characters', value: String(output.length) },
    ],
  },

  'italic-text-generator': {
    inputLabel: 'Text to italicise',
    placeholder: 'Type a term or a whole sentence…',
    sample: `Emphasis matters.\nRead the fine print.`,
    outputLabel: 'Italic text',
    transform: (input) => ({ output: fancy(input, 'italic') }),
  },

  'kebab-case': {
    inputLabel: 'Words to convert',
    placeholder: 'Primary button colour',
    sample: `Primary button colour\nMax retry count\nOrder 2 total`,
    outputLabel: 'kebab-case',
    transform: (input) => ({ output: toKebabCase(input) }),
  },

  'line-numbers': {
    inputLabel: 'Lines to number',
    placeholder: 'Paste the lines you want numbered…',
    hint: 'Padding zero-fills the number to the width of the last line number.',
    sample: `Install dependencies\nRun the dev server\nOpen the local URL\nShip it`,
    outputLabel: 'Numbered lines',
    options: [
      numberOption('start', 'Start at', 1, 0, 100000),
      textOption('separator', 'Separator', '. ', 'Sits between the number and the line.'),
      toggleOption('pad', 'Zero-pad numbers', false),
    ],
    transform: (input, options) => ({
      output: numberLines(input, int(options, 'start', 1), str(options, 'separator', '. '), flag(options, 'pad')),
    }),
    summary: (_input, output, options) => [
      { label: 'Numbered lines', value: String(lineCount(output)) },
      { label: 'Starts at', value: String(int(options, 'start', 1)) },
    ],
  },

  lowercase: {
    inputLabel: 'Text to lower-case',
    placeholder: 'Paste text with mixed casing…',
    hint: 'Only letters change; line breaks, punctuation, and spacing are untouched.',
    sample: `The QUICK Brown Fox\nJumps OVER the Lazy Dog.`,
    outputLabel: 'Lowercase text',
    transform: (input) => ({ output: input.toLowerCase() }),
  },

  'markdown-link-extractor': {
    inputLabel: 'Markdown to scan for links',
    placeholder: 'Paste a README, changelog, or notes file…',
    hint: 'Reads inline links and bare <https://…> links, deduplicated by URL.',
    sample: `Start with the [engine notes](https://example.com/engines) and the [API guide](https://example.com/api).\nBare links such as <https://example.com/changelog> count too.`,
    outputLabel: 'Links',
    outputKind: 'markdown',
    transform: (input) => {
      const links = extractMarkdownLinks(input);
      return {
        output: links.map((link) => `- [${link.text}](${link.url})`).join('\n'),
        note: `${links.length} unique link${links.length === 1 ? '' : 's'}.`,
      };
    },
    summary: (input) => {
      const links = extractMarkdownLinks(input);
      const domains = new Set(
        links
          .map((link) => {
            try {
              return new URL(link.url).hostname;
            } catch {
              return '';
            }
          })
          .filter(Boolean)
      );
      return [
        { label: 'Unique links', value: String(links.length) },
        { label: 'Domains', value: String(domains.size) },
      ];
    },
  },

  'markdown-toc': {
    inputLabel: 'Markdown document',
    placeholder: '# Title\n\n## Section\n\n### Subsection',
    hint: 'Fenced code blocks are skipped, and anchors follow the same slug rules as the rest of the suite.',
    sample: `# LocalKit handbook\n## Getting started\n### Install\n## Text tools\n### Counters`,
    outputLabel: 'Table of contents',
    outputKind: 'markdown',
    options: [numberOption('depth', 'Deepest heading', 4, 1, 6, 'levels', '1 keeps only H1; 6 keeps every level.')],
    transform: (input, options) => {
      const output = markdownToToc(input, int(options, 'depth', 4));
      const headings = output.split('\n').filter(Boolean).length;
      return {
        output,
        note: headings === 0 ? 'No headings at that depth.' : `${headings} headings.`,
      };
    },
    summary: (_input, output) => [
      { label: 'Headings', value: String(output.split('\n').filter(Boolean).length) },
      { label: 'TOC entries', value: String(lineCount(output)) },
    ],
  },

  'pascal-case': {
    inputLabel: 'Words to convert',
    placeholder: 'Text analysis result',
    sample: `text analysis result\nuser profile card\nhttp error page`,
    outputLabel: 'PascalCase',
    transform: (input) => ({ output: toPascalCase(input) }),
  },

  'path-case': {
    inputLabel: 'Words to convert',
    placeholder: 'src tools text suite',
    sample: `src tools text suite\npublic icons arrow left`,
    outputLabel: 'path/case',
    transform: (input) => ({ output: toPathCase(input) }),
  },

  'remove-duplicate-lines': {
    inputLabel: 'Lines to deduplicate',
    placeholder: 'Paste a list with repeated lines…',
    hint: 'The first occurrence keeps its position; later copies are removed.',
    sample: `apples\nbananas\nApples\ncarrots\nbananas`,
    outputLabel: 'Unique lines',
    options: [toggleOption('caseSensitive', 'Case sensitive', true, 'Turn off to treat Apples and apples as the same line.')],
    transform: (input, options) => ({ output: dedupeLines(input, flag(options, 'caseSensitive')) }),
    summary: (input, output) => [
      { label: 'Removed lines', value: String(lineCount(input) - lineCount(output)) },
      { label: 'Remaining lines', value: String(lineCount(output)) },
    ],
  },

  'remove-empty-lines': {
    inputLabel: 'Lines to compact',
    placeholder: 'Paste text with blank lines…',
    hint: 'Lines containing only spaces or tabs are removed too.',
    sample: `First paragraph.\n\n\nSecond paragraph.\n   \nThird paragraph.`,
    outputLabel: 'Compacted text',
    transform: (input) => ({ output: removeEmptyLines(input) }),
    summary: (input, output) => [
      { label: 'Removed lines', value: String(lineCount(input) - lineCount(output)) },
      { label: 'Remaining lines', value: String(lineCount(output)) },
    ],
  },

  'remove-extra-spaces': {
    inputLabel: 'Text with extra whitespace',
    placeholder: 'Paste text with double spaces and blank runs…',
    hint: 'Collapses runs of spaces and tabs, trims line edges, and keeps at most one blank line between paragraphs.',
    sample: 'Too    many   spaces.\n\n\n\nToo many blank lines.\nTrailing spaces here   ',
    outputLabel: 'Cleaned text',
    transform: (input) => ({ output: removeExtraSpaces(input) }),
    summary: (input, output) => [
      { label: 'Collapsed characters', value: String(input.length - output.length) },
      { label: 'Output lines', value: String(lineCount(output)) },
    ],
  },

  'repeated-phrase-finder': {
    inputLabel: 'Text to scan for doubled words',
    placeholder: 'Paste a draft to catch "the the" style slips…',
    hint: 'Only adjacent duplicates such as "very very" are reported, not general word frequency.',
    sample: `This is is the final draft.\nWe should really really check it before before publishing.`,
    outputLabel: 'Doubled words',
    transform: (input) => {
      const found = repeatedPhrases(input);
      return {
        output: found.join('\n'),
        note: found.length === 0 ? 'No adjacent duplicates found.' : `${found.length} doubled phrase${found.length === 1 ? '' : 's'}.`,
      };
    },
    summary: (_input, output) => [
      { label: 'Doubled phrases', value: String(lineCount(output)) },
      { label: 'First', value: output.split('\n')[0] || '—' },
    ],
  },

  'reverse-lines': {
    inputLabel: 'Lines to reverse',
    placeholder: 'Paste a list to flip top-to-bottom…',
    hint: 'Reverses line order only; the text inside each line is unchanged.',
    sample: `first\nsecond\nthird\nfourth`,
    outputLabel: 'Reversed lines',
    transform: (input) => ({ output: reverseLines(input) }),
    summary: (_input, output) => [{ label: 'Lines', value: String(lineCount(output)) }],
  },

  'sentence-case': {
    inputLabel: 'Sentence to normalise',
    placeholder: 'the QUICK brown fox jumps OVER the lazy dog.',
    hint: 'Upper-cases the first letter and lower-cases everything else, so use it one sentence at a time.',
    sample: `the QUICK brown fox jumps OVER the lazy dog.\nTHIS IS A SECOND SENTENCE.`,
    outputLabel: 'Sentence case',
    transform: (input) => ({ output: toSentenceCase(input) }),
  },

  'shuffle-lines': {
    inputLabel: 'Lines to shuffle',
    placeholder: 'Paste a list to randomise…',
    hint: 'Uses a seeded random generator, so the same seed always gives the same order.',
    sample: `alpha\nbravo\ncharlie\ndelta\necho`,
    outputLabel: 'Shuffled lines',
    options: [numberOption('seed', 'Random seed', 1, 1, 99999)],
    transform: (input, options) => ({ output: shuffleLines(input, int(options, 'seed', 1)) }),
    summary: (_input, output, options) => [
      { label: 'Lines', value: String(lineCount(output)) },
      { label: 'Seed', value: String(int(options, 'seed', 1)) },
    ],
  },

  'slug-generator': {
    inputLabel: 'Title to slugify',
    placeholder: 'How to build a text suite',
    hint: 'Folds accents to ASCII where possible and drops other punctuation.',
    sample: `How to Build a Text Suite\nCafé & Crème — 2026\nLOCAL KIT: getting started!`,
    outputLabel: 'Slug',
    options: [selectOption('separator', 'Separator', '-', [
      { id: '-', label: 'Hyphen (kebab)' },
      { id: '_', label: 'Underscore' },
    ])],
    transform: (input, options) => ({ output: slugify(input, str(options, 'separator', '-')) }),
  },

  'small-caps-text': {
    inputLabel: 'Text to set in small caps',
    placeholder: 'Type a label or a quiet aside…',
    hint: 'Uses small-cap glyphs; a few letters sit on the baseline and some fonts fall back.',
    sample: `Local Kit\nIndependent tools`,
    outputLabel: 'Small caps',
    transform: (input) => ({ output: fancy(input, 'smallCaps') }),
  },

  'smart-quotes': {
    inputLabel: 'Typography to curl',
    placeholder: 'Paste straight quotes, dashes, and ellipses…',
    hint: 'Converts straight quotes to curly ones, -- to an em dash, and ... to an ellipsis.',
    sample: `She said, "It's done" -- and left...\nHe replied, 'Fine.'`,
    outputLabel: 'Curly text',
    transform: (input) => ({ output: smartQuotes(input) }),
  },

  'snake-case': {
    inputLabel: 'Words to convert',
    placeholder: 'User profile setting',
    sample: `User profile setting\nAPI base URL\norder 2 total`,
    outputLabel: 'snake_case',
    transform: (input) => ({ output: toSnakeCase(input) }),
  },

  'sort-lines': {
    inputLabel: 'Lines to sort',
    placeholder: 'Paste one item per line…',
    hint: 'Natural order compares digits as numbers, so item 2 sorts before item 10.',
    sample: `banana\nApple\ncherry\ndate`,
    outputLabel: 'Sorted lines',
    options: [selectOption('mode', 'Sort order', 'asc', [
      { id: 'asc', label: 'A → Z' },
      { id: 'desc', label: 'Z → A' },
      { id: 'length', label: 'Shortest first' },
      { id: 'natural', label: 'Natural (2 before 10)' },
    ])],
    transform: (input, options) => ({
      output: sortLines(input, str(options, 'mode', 'asc') as 'asc' | 'desc' | 'length' | 'natural'),
    }),
    summary: (_input, output, options) => [
      { label: 'Lines sorted', value: String(lineCount(output)) },
      { label: 'Order', value: str(options, 'mode', 'asc') },
    ],
  },

  'strikethrough-text': {
    inputLabel: 'Text to strike through',
    placeholder: 'Type text to cross out…',
    hint: 'Each character gets a combining strike mark, so it survives copy-paste.',
    sample: `Old price: 49\nSold out`,
    outputLabel: 'Struck text',
    transform: (input) => ({ output: fancy(input, 'strikethrough') }),
  },

  'strip-html-tags': {
    inputLabel: 'HTML to strip',
    placeholder: '<p>Hello <strong>world</strong></p>',
    hint: 'Removes scripts and styles, keeps block breaks, and decodes common entities.',
    sample: `<h2>Weekly update</h2>\n<p>We shipped <strong>three</strong> tools &amp; fixed a bug.</p>\n<ul><li>Counters</li><li>Diffs</li></ul>`,
    outputLabel: 'Plain text',
    transform: (input) => {
      const output = stripHtml(input);
      const words = output.trim() ? output.trim().split(/\s+/).length : 0;
      return { output, note: `${words} words of plain text.` };
    },
    summary: (_input, output) => [
      { label: 'Output words', value: String(output.trim() ? output.trim().split(/\s+/).length : 0) },
      { label: 'Output lines', value: String(lineCount(output)) },
    ],
  },

  'text-cleaner': {
    inputLabel: 'Messy text',
    placeholder: 'Paste text copied from a PDF, email, or spreadsheet…',
    hint: 'Passes run in order: trim each line, collapse spacing, drop empty lines.',
    sample: '  Heading with padding   \n\n\nBody    text   with gaps.\n\nAnother   paragraph.   ',
    outputLabel: 'Cleaned text',
    options: [
      toggleOption('trim', 'Trim line edges', true),
      toggleOption('collapse', 'Collapse extra spaces', true),
      toggleOption('empty', 'Remove empty lines', true),
    ],
    transform: (input, options) => {
      let output = input;
      if (flag(options, 'trim')) output = trimLines(output);
      if (flag(options, 'collapse')) output = removeExtraSpaces(output);
      if (flag(options, 'empty')) output = removeEmptyLines(output);
      const passes = [
        flag(options, 'trim') && 'trim',
        flag(options, 'collapse') && 'collapse spaces',
        flag(options, 'empty') && 'drop blank lines',
      ].filter(Boolean);
      return {
        output,
        note: passes.length === 0 ? 'No cleaning passes enabled.' : `Applied: ${passes.join(' → ')}.`,
      };
    },
    summary: (input, output) => [
      { label: 'Characters removed', value: String(Math.max(0, input.length - output.length)) },
      { label: 'Output lines', value: String(lineCount(output)) },
    ],
  },

  'text-redactor': {
    inputLabel: 'Text to redact',
    placeholder: 'Paste a support ticket, log line, or email…',
    hint: 'Runs entirely in the page — nothing is sent anywhere.',
    sample: `Hi, I'm maya@example.com and my card is 4242 4242 4242 4242.\nCall +1 (415) 555-0134 or visit https://example.com/account/9812.\nOrder 77881234 shipped today.`,
    outputLabel: 'Redacted text',
    options: [
      ...REDACT_TOGGLES,
      selectOption('style', 'Mask style', 'mask', [
        { id: 'mask', label: 'Masked characters (••••)' },
        { id: 'label', label: 'Labels ([EMAIL], [CARD])' },
      ]),
    ],
    transform: (input, options) => {
      const result = redactText(input, redactOptionsFrom(options));
      const total = Object.values(result.counts).reduce((sum, value) => sum + value, 0);
      return {
        output: result.output,
        note: total === 0 ? 'Nothing matched the enabled detectors.' : `${total} item${total === 1 ? '' : 's'} redacted.`,
      };
    },
    summary: (input, _output, options) => {
      const counts = redactText(input, redactOptionsFrom(options)).counts;
      return [
        { label: 'Emails', value: String(counts.emails) },
        { label: 'Phones', value: String(counts.phones) },
        { label: 'URLs', value: String(counts.urls) },
        { label: 'Cards', value: String(counts.creditCards) },
        { label: 'Numbers', value: String(counts.numbers) },
      ];
    },
  },

  'title-case': {
    inputLabel: 'Title to capitalise',
    placeholder: 'the quick guide to local tools',
    hint: 'Keeps short words like "of" and "the" lower-case unless they come first.',
    sample: `the quick guide to local tools\na tale of two cities`,
    outputLabel: 'Title Case',
    transform: (input) => ({ output: toTitleCase(input) }),
  },

  'trim-whitespace': {
    inputLabel: 'Lines to trim',
    placeholder: 'Paste indented or padded lines…',
    hint: 'Removes leading and trailing spaces and tabs from every line; internal spacing stays.',
    sample: '  padded heading   \n    indented bullet\nno padding here',
    outputLabel: 'Trimmed lines',
    transform: (input) => ({ output: trimLines(input) }),
    summary: (input, output) => [
      { label: 'Whitespace removed', value: String(Math.max(0, input.length - output.length)) },
      { label: 'Lines', value: String(lineCount(output)) },
    ],
  },

  uppercase: {
    inputLabel: 'Text to upper-case',
    placeholder: 'Paste text with mixed casing…',
    hint: 'Only letters change; accent marks and punctuation are preserved.',
    sample: `The quick brown fox\njumps over the lazy dog.`,
    outputLabel: 'Uppercase text',
    transform: (input) => ({ output: input.toUpperCase() }),
  },

  'upside-down-text': {
    inputLabel: 'Text to flip',
    placeholder: 'Type something to turn upside down…',
    hint: 'Reverses the order and swaps in lookalike glyphs — screen readers will not read it as the original.',
    sample: `hello world\ngood luck`,
    outputLabel: 'Flipped text',
    transform: (input) => ({ output: toUpsideDown(input) }),
  },

  'whitespace-visualizer': {
    inputLabel: 'Text with hidden whitespace',
    placeholder: 'Paste text copied from a spreadsheet, email, or PDF…',
    hint: 'Marks space as ·, tab as →, newline as ¶, carriage return as ␍, and non-breaking space as ⍽.',
    sample: 'Column one\tColumn two\nThree   spaces  here\nA non-breaking\u00a0space.',
    outputLabel: 'Visualised text',
    outputKind: 'code',
    transform: (input) => ({ output: visualiseWhitespace(input) }),
    summary: (input, output) => [
      { label: 'Tabs', value: String((input.match(/\t/g) ?? []).length) },
      { label: 'Non-breaking spaces', value: String((input.match(/\u00a0/g) ?? []).length) },
      { label: 'Lines', value: String(lineCount(output)) },
    ],
  },
};
