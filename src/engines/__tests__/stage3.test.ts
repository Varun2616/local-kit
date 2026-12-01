import { describe, expect, it } from 'vitest';
import rawCatalog from '../../../tools-by-category.json';
import { ALL_TOOLS, IMPLEMENTED_SLUGS, TOOL_BY_SLUG } from '../../registry/catalog';
import { renderImplementedTool } from '../../registry/toolRoutes';
import {
  analyseText,
  decodeHtmlEntities,
  diffLines,
  findReplace,
  fromMorse,
  htmlToMarkdown,
  redactText,
  slugify,
  splitWords,
  summariseDiff,
  toCamelCase,
  toConstantCase,
  toFancyText,
  fancyToPlain,
  toKebabCase,
  toMorse,
  toPascalCase,
  toSnakeCase,
  toTitleCase,
} from '../text';
import { detectDelimiter, parseCsv, profileColumn, summarizeNumbers, toCsv } from '../csv';
import {
  explainCron,
  flattenJson,
  formatJson,
  jsonPathQuery,
  minifySql,
  numberBase,
  parseCidr,
  parseSemver,
  satisfiesSemver,
  unflattenJson,
  formatSql,
  chmodToOctal,
  octalToChmod,
  ipRangeToCidrs,
} from '../dev';
import {
  base32Decode,
  base32Encode,
  decodeJwt,
  decryptText,
  encryptText,
  generateTotp,
  hashText,
  uuidV4,
  uuidV7,
} from '../crypto';
import { convertTemperature, convertUnit, formatBinaryBytes, gcd, lcm, isPrime, solveQuadratic } from '../units';

describe('Stage 3 catalogue and routes', () => {
  it('implements every /data, /text and /security tool with a real route', () => {
    const slugs = [...rawCatalog.data, ...rawCatalog.text, ...rawCatalog.security];
    expect(slugs.length).toBe(142);
    // url-cleaner is documented as pending in the catalogue until the developer
    // suite lands; everything else here must already be live.
    for (const slug of slugs.filter((s) => s !== 'url-cleaner')) {
      expect(IMPLEMENTED_SLUGS.has(slug), `${slug} not implemented`).toBe(true);
      expect(TOOL_BY_SLUG[slug]?.implemented, `${slug} meta`).toBe(true);
      expect(renderImplementedTool(slug), `${slug} has no component`).not.toBeNull();
    }
  });

  it('never marks a tool implemented without a component behind it', () => {
    // The invariant that keeps the catalogue honest: `implemented` means a real
    // component is routed, never a placeholder. The /developer suite is not yet
    // wired, so those 134 tools must still be reported as pending.
    for (const tool of ALL_TOOLS.filter((t) => t.implemented)) {
      expect(renderImplementedTool(tool.slug), `${tool.slug} is marked live but has no route`).not.toBeNull();
    }
    const developerOnly = ALL_TOOLS.filter(
      (t) => t.primaryCategory === 'developer' && t.categories.length === 1
    );
    expect(developerOnly.every((t) => !t.implemented)).toBe(true);
  });

  it('retains the whole 546-tool catalogue', () => {
    expect(ALL_TOOLS.length).toBe(546);
    expect(ALL_TOOLS.filter((t) => t.implemented).length).toBe(324);
  });
});

describe('Text engine', () => {
  it('splits identifiers into words', () => {
    expect(splitWords('getUserIDFor2FA')).toEqual(['get', 'User', 'ID', 'For', '2', 'FA']);
  });

  it('converts between identifier cases', () => {
    expect(toCamelCase('hello world')).toBe('helloWorld');
    expect(toPascalCase('hello-world')).toBe('HelloWorld');
    expect(toSnakeCase('HelloWorld')).toBe('hello_world');
    expect(toKebabCase('HelloWorld again')).toBe('hello-world-again');
    expect(toConstantCase('max retry count')).toBe('MAX_RETRY_COUNT');
    expect(toTitleCase('the quick brown fox')).toBe('The Quick Brown Fox');
  });

  it('slugifies with a custom separator without breaking the boundary regex', () => {
    expect(slugify('Café déjà vu!')).toBe('cafe-deja-vu');
    expect(slugify('a b c', '.')).toBe('a.b.c');
  });

  it('counts text accurately', () => {
    const stats = analyseText('Hello world. This is a test.\n\nSecond paragraph here.');
    expect(stats.words).toBe(9);
    expect(stats.paragraphs).toBe(2);
    expect(stats.sentences).toBe(3);
    expect(stats.uniqueWords).toBe(8);
  });

  it('diffs lines with insertions and deletions', () => {
    const diff = diffLines('a\nb\nc', 'a\nc\nd');
    const summary = summariseDiff(diff);
    expect(summary.added).toBe(1);
    expect(summary.removed).toBe(1);
    expect(summary.unchanged).toBe(2);
  });

  it('round-trips Morse code', () => {
    const encoded = toMorse('SOS help');
    expect(fromMorse(encoded)).toBe('sos help');
  });

  it('round-trips fancy text back to plain', () => {
    const fancy = toFancyText('Hello 42', 'bold');
    expect(fancy).not.toBe('Hello 42');
    expect(fancyToPlain(fancy)).toBe('Hello 42');
  });

  it('finds and replaces with regex backreferences', () => {
    const result = findReplace('John Smith', {
      find: '(\\w+) (\\w+)',
      replace: '$2, $1',
      regex: true,
      caseSensitive: true,
      wholeWord: false,
      limit: 0,
    });
    expect(result.output).toBe('Smith, John');
    expect(result.count).toBe(1);
  });

  it('redacts emails, phones and long numbers', () => {
    const { output, counts } = redactText('Mail a@b.com or call +1 555 123 4567, card 4111111111111111', {
      emails: true,
      phones: true,
      urls: true,
      numbers: true,
      creditCards: true,
      style: 'label',
      maskChar: '*',
    });
    expect(output).toContain('[EMAIL]');
    expect(output).toContain('[CARD]');
    expect(counts.emails).toBe(1);
    expect(counts.creditCards).toBe(1);
  });

  it('converts HTML to Markdown and decodes entities', () => {
    expect(htmlToMarkdown('<h2>Title</h2><p>Hi <strong>there</strong></p>')).toBe('## Title\n\nHi **there**');
    expect(decodeHtmlEntities('Tom &amp; Jerry &copy; 2024')).toBe('Tom & Jerry © 2024');
  });
});

describe('CSV engine', () => {
  const sample = 'name,age,city\n"Doe, Jane",34,Berlin\nJohn,29,"New York"\n';

  it('parses quoted fields and detects the delimiter', () => {
    const table = parseCsv(sample, { hasHeader: true });
    expect(table.headers).toEqual(['name', 'age', 'city']);
    expect(table.rows[0]).toEqual(['Doe, Jane', '34', 'Berlin']);
    expect(detectDelimiter('a;b;c\n1;2;3')).toBe(';');
  });

  it('round-trips through toCsv', () => {
    const table = parseCsv(sample);
    const output = toCsv(table);
    expect(output).toContain('"Doe, Jane"');
    const reparsed = parseCsv(output);
    expect(reparsed.rows).toEqual(table.rows);
  });

  it('profiles columns and summarises numbers', () => {
    const table = parseCsv(sample);
    const profile = profileColumn(table, 1);
    expect(profile.type).toBe('number');
    expect(profile.numeric?.mean).toBeCloseTo(31.5, 5);
    const summary = summarizeNumbers([1, 2, 3, 4]);
    expect(summary?.median).toBe(2.5);
    expect(summary?.stdDev).toBeCloseTo(1.118, 3);
  });
});

describe('Developer engine', () => {
  it('formats and flattens JSON', () => {
    const formatted = formatJson('{"b":1,"a":{"c":2}}', 2, true);
    expect(formatted.error).toBeUndefined();
    expect(formatted.output.indexOf('"a"')).toBeLessThan(formatted.output.indexOf('"b"'));
    const flat = flattenJson({ a: { b: 1 }, list: [10, 20] }, '.');
    expect(flat).toEqual({ 'a.b': 1, 'list.0': 10, 'list.1': 20 });
    expect(unflattenJson(flat, '.')).toEqual({ a: { b: 1 }, list: [10, 20] });
  });

  it('queries JSON paths', () => {
    const data = { items: [{ id: 1 }, { id: 2 }] };
    expect(jsonPathQuery(data, '$.items[*].id')).toEqual([1, 2]);
  });

  it('formats and minifies SQL', () => {
    const formatted = formatSql('select a,b from t where a=1 and b=2', { keywordCase: 'upper', indent: 2, linesBetweenStatements: 1 });
    expect(formatted).toContain('SELECT');
    expect(formatted).toContain('FROM');
    expect(minifySql('SELECT\n  a\nFROM   t')).toBe('SELECT a FROM t');
  });

  it('converts number bases', () => {
    expect(numberBase('255', 10)).toMatchObject({ hex: 'FF', bin: '11111111', oct: '377' });
  });

  it('parses CIDR blocks and IP ranges', () => {
    const cidr = parseCidr('192.168.1.0/24');
    expect(cidr.network).toBe('192.168.1.0');
    expect(cidr.broadcast).toBe('192.168.1.255');
    expect(cidr.usableHosts).toBe(254);
    expect(cidr.isPrivate).toBe(true);
    expect(ipRangeToCidrs('10.0.0.0', '10.0.0.3')).toEqual(['10.0.0.0/30']);
  });

  it('explains cron expressions', () => {
    const cron = explainCron('0 9 * * 1-5', new Date('2026-01-01T00:00:00Z'));
    expect(cron.valid).toBe(true);
    expect(cron.next.length).toBe(5);
  });

  it('parses and satisfies semver ranges', () => {
    expect(parseSemver('1.2.3-beta.1')?.prerelease).toEqual(['beta', '1']);
    expect(satisfiesSemver('1.5.0', '^1.2.3')).toBe(true);
    expect(satisfiesSemver('2.0.0', '^1.2.3')).toBe(false);
    expect(satisfiesSemver('1.2.9', '~1.2.3')).toBe(true);
  });

  it('converts chmod notations', () => {
    expect(octalToChmod('755')).toBe('rwxr-xr-x');
    expect(chmodToOctal('-rwxr-xr-x')).toBe('755');
  });
});

describe('Crypto engine', () => {
  it('matches known hash vectors', async () => {
    expect(await hashText('MD5', '')).toBe('d41d8cd98f00b204e9800998ecf8427e');
    expect(await hashText('MD5', 'abc')).toBe('900150983cd24fb0d6963f7d28e17f72');
    expect(await hashText('SHA-256', 'abc')).toBe(
      'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'
    );
  });

  it('round-trips AES-GCM text encryption and rejects a wrong passphrase', async () => {
    const envelope = await encryptText('LocalKit secret', 'correct horse battery staple');
    expect(envelope.startsWith('LK1.')).toBe(true);
    expect(await decryptText(envelope, 'correct horse battery staple')).toBe('LocalKit secret');
    await expect(decryptText(envelope, 'wrong passphrase')).rejects.toThrow();
  });

  it('generates well-formed UUIDs', () => {
    const v4 = uuidV4();
    expect(v4).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    const v7 = uuidV7();
    expect(v7).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  });

  it('decodes a JWT without verifying it', () => {
    const token =
      'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIn0.signature';
    const decoded = decodeJwt(token);
    expect(decoded.header.alg).toBe('HS256');
    expect(decoded.payload.name).toBe('John Doe');
  });

  it('round-trips base32 and produces an RFC 6238 TOTP', async () => {
    const bytes = new Uint8Array([72, 105]);
    expect(base32Decode(base32Encode(bytes))).toEqual(bytes);
    // RFC 6238 test vector: secret "12345678901234567890" at T=59 with 8 digits.
    const secret = base32Encode(new TextEncoder().encode('12345678901234567890'));
    const totp = await generateTotp(secret, { digits: 8, timestamp: 59_000 });
    expect(totp.code).toBe('94287082');
  });
});

describe('Units engine', () => {
  it('converts linear units and affine temperatures', () => {
    expect(convertUnit(1, 'length', 'km', 'mi')).toBeCloseTo(0.621371, 5);
    expect(convertUnit(1, 'data', 'GiB', 'MB')).toBeCloseTo(1073.741824, 5);
    expect(convertTemperature(100, 'c', 'f')).toBe(212);
    expect(convertTemperature(-40, 'c', 'f')).toBe(-40);
    expect(convertTemperature(0, 'c', 'k')).toBe(273.15);
  });

  it('formats byte sizes in binary units', () => {
    expect(formatBinaryBytes(1024)).toBe('1 KiB');
    expect(formatBinaryBytes(1536)).toBe('1.5 KiB');
  });

  it('does number theory and quadratics', () => {
    expect(gcd(12, 18)).toBe(6);
    expect(lcm(4, 6)).toBe(12);
    expect(isPrime(97)).toBe(true);
    expect(isPrime(91)).toBe(false);
    const roots = solveQuadratic(1, -3, 2);
    expect(roots.kind).toBe('real');
    expect(roots.roots).toEqual(['2', '1']);
  });
});
