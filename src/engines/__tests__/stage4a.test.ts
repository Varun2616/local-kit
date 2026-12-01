import { describe, expect, it } from 'vitest';
import rawCatalog from '../../../tools-by-category.json';
import { ALL_TOOLS, IMPLEMENTED_SLUGS } from '../../registry/catalog';
import { renderImplementedTool } from '../../registry/toolRoutes';
import {
  addDays,
  calculateAge,
  countWorkingDays,
  dateDifference,
  formatSecondsHms,
  isoWeekNumber,
  parseTimeHms,
} from '../dates';
import { formatHashtags, formatSocialLineBreaks, splitIntoThread } from '../social';
import {
  amountInWords,
  evaluateMathExpression,
  fromRomanNumeral,
  numberToWords,
  toRomanNumeral,
} from '../words';

describe('Stage 4A catalogue & routes', () => {
  it('implements every /business, /social, and non-media /utilities tool', () => {
    const audioShared = new Set(['metronome', 'noise-generator', 'tone-generator']);
    const slugs = [
      ...rawCatalog.business,
      ...rawCatalog.social,
      ...rawCatalog.utilities.filter((s) => !audioShared.has(s)),
    ];
    for (const slug of slugs) {
      expect(IMPLEMENTED_SLUGS.has(slug), `${slug} not implemented`).toBe(true);
      expect(renderImplementedTool(slug), `${slug} has no route`).not.toBeNull();
    }
    expect(ALL_TOOLS.filter((t) => t.implemented).length).toBeGreaterThanOrEqual(508);
  });
});

describe('Words & math engine', () => {
  it('converts numbers and currency amounts to words', () => {
    expect(numberToWords(42089)).toBe('forty-two thousand eighty-nine');
    expect(amountInWords(125.5, 'USD')).toBe('One hundred twenty-five dollars and fifty cents only');
  });

  it('converts Roman numerals both ways', () => {
    expect(toRomanNumeral(2026)).toBe('MMXXVI');
    expect(fromRomanNumeral('MMXXVI')).toBe(2026);
  });

  it('evaluates scientific expressions without eval', () => {
    expect(evaluateMathExpression('sqrt(144) + 2^5')).toBe(44);
    expect(evaluateMathExpression('sin(30)', true)).toBeCloseTo(0.5, 6);
  });
});

describe('Dates & social engines', () => {
  it('computes calendar differences, age, working days, and ISO weeks', () => {
    expect(addDays('2026-12-01', 10)).toBe('2026-12-11');
    expect(dateDifference('2026-12-01', '2026-12-08').totalDays).toBe(7);
    expect(countWorkingDays('2026-12-07', '2026-12-11')).toBe(5);
    expect(calculateAge('2000-01-01', '2026-12-01').years).toBe(26);
    expect(isoWeekNumber('2026-12-01').week).toBe(49);
    expect(formatSecondsHms(parseTimeHms('01:30:45'))).toBe('01:30:45');
  });

  it('formats hashtags, social line breaks, and thread splits', () => {
    expect(formatHashtags('webdev, pwa, WebDev', 'camel')).toBe('#Webdev #Pwa');
    expect(formatSocialLineBreaks('A\n\nB', true)).toBe('A\n\u2800\nB');
    const posts = splitIntoThread('one two three four five six seven eight nine ten', 22, true);
    expect(posts.length).toBeGreaterThan(1);
    expect(posts[0]).toContain('(1/');
  });
});
