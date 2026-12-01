const ONES = [
  '',
  'one',
  'two',
  'three',
  'four',
  'five',
  'six',
  'seven',
  'eight',
  'nine',
  'ten',
  'eleven',
  'twelve',
  'thirteen',
  'fourteen',
  'fifteen',
  'sixteen',
  'seventeen',
  'eighteen',
  'nineteen',
];

const TENS = [
  '',
  '',
  'twenty',
  'thirty',
  'forty',
  'fifty',
  'sixty',
  'seventy',
  'eighty',
  'ninety',
];

const SCALES = ['', 'thousand', 'million', 'billion', 'trillion', 'quadrillion'];

function chunkToWords(n: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(n / 100);
  const rem = n % 100;
  if (hundreds > 0) {
    parts.push(`${ONES[hundreds]} hundred`);
  }
  if (rem > 0) {
    if (rem < 20) {
      parts.push(ONES[rem]);
    } else {
      const t = Math.floor(rem / 10);
      const o = rem % 10;
      parts.push(o > 0 ? `${TENS[t]}-${ONES[o]}` : TENS[t]);
    }
  }
  return parts.join(' ');
}

export function integerToWords(n: number): string {
  if (!Number.isFinite(n) || !Number.isInteger(n)) {
    throw new Error('Enter a finite whole integer.');
  }
  if (Math.abs(n) > 999_999_999_999_999) {
    throw new Error('Number exceeds supported 15-digit scale.');
  }
  if (n === 0) return 'zero';
  if (n < 0) return `negative ${integerToWords(-n)}`;

  let rem = n;
  let scaleIdx = 0;
  const groups: string[] = [];
  while (rem > 0) {
    const chunk = rem % 1000;
    if (chunk > 0) {
      const words = chunkToWords(chunk);
      groups.unshift(SCALES[scaleIdx] ? `${words} ${SCALES[scaleIdx]}` : words);
    }
    rem = Math.floor(rem / 1000);
    scaleIdx++;
  }
  return groups.join(' ');
}

export function numberToWords(value: number): string {
  if (!Number.isFinite(value)) throw new Error('Enter a finite number.');
  const sign = value < 0 ? 'negative ' : '';
  const absStr = Math.abs(value).toString();
  const [intPart, decPart] = absStr.split('.');
  const intWords = integerToWords(Number(intPart));
  if (!decPart) return sign + intWords;
  const decWords = decPart
    .split('')
    .map((d) => (d === '0' ? 'zero' : ONES[Number(d)]))
    .join(' ');
  return `${sign}${intWords} point ${decWords}`;
}

export const CURRENCY_UNITS: Record<string, { major: string; majorPlural: string; minor: string; minorPlural: string }> = {
  USD: { major: 'dollar', majorPlural: 'dollars', minor: 'cent', minorPlural: 'cents' },
  EUR: { major: 'euro', majorPlural: 'euros', minor: 'cent', minorPlural: 'cents' },
  GBP: { major: 'pound', majorPlural: 'pounds', minor: 'penny', minorPlural: 'pence' },
  INR: { major: 'rupee', majorPlural: 'rupees', minor: 'paisa', minorPlural: 'paise' },
  JPY: { major: 'yen', majorPlural: 'yen', minor: 'sen', minorPlural: 'sen' },
};

export function amountInWords(amount: number, currency = 'USD'): string {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new Error('Amount must be zero or positive.');
  }
  const spec = CURRENCY_UNITS[currency] ?? CURRENCY_UNITS.USD;
  const totalCents = Math.round(amount * 100);
  const whole = Math.floor(totalCents / 100);
  const cents = totalCents % 100;
  const majorLabel = whole === 1 ? spec.major : spec.majorPlural;
  const minorLabel = cents === 1 ? spec.minor : spec.minorPlural;
  const main = `${integerToWords(whole)} ${majorLabel}`;
  const sub = cents > 0 ? ` and ${integerToWords(cents)} ${minorLabel}` : '';
  const full = `${main}${sub} only`;
  return full.charAt(0).toUpperCase() + full.slice(1);
}

const ROMAN_PAIRS: [number, string][] = [
  [1000, 'M'],
  [900, 'CM'],
  [500, 'D'],
  [400, 'CD'],
  [100, 'C'],
  [90, 'XC'],
  [50, 'L'],
  [40, 'XL'],
  [10, 'X'],
  [9, 'IX'],
  [5, 'V'],
  [4, 'IV'],
  [1, 'I'],
];

const ROMAN_VALUES: Record<string, number> = {
  I: 1,
  V: 5,
  X: 10,
  L: 50,
  C: 100,
  D: 500,
  M: 1000,
};

export function toRomanNumeral(num: number): string {
  if (!Number.isInteger(num) || num < 1 || num > 3999) {
    throw new Error('Standard Roman numerals support integers from 1 to 3999.');
  }
  let n = num;
  let out = '';
  for (const [val, sym] of ROMAN_PAIRS) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return out;
}

export function fromRomanNumeral(roman: string): number {
  const clean = roman.trim().toUpperCase();
  if (!/^[IVXLCDM]+$/.test(clean)) {
    throw new Error('Use valid Roman numeral characters (I, V, X, L, C, D, M).');
  }
  let total = 0;
  for (let i = 0; i < clean.length; i++) {
    const cur = ROMAN_VALUES[clean[i]];
    const next = i + 1 < clean.length ? ROMAN_VALUES[clean[i + 1]] : 0;
    total += cur < next ? -cur : cur;
  }
  if (toRomanNumeral(total) !== clean) {
    throw new Error(`"${clean}" is not in canonical Roman numeral form.`);
  }
  return total;
}

/** Safe recursive-descent scientific math expression evaluator (no eval/Function). */
export function evaluateMathExpression(expr: string, degMode = true): number {
  const cleaned = expr.trim();
  if (!cleaned) throw new Error('Enter a mathematical expression.');

  const tokens: string[] = [];
  let i = 0;
  while (i < cleaned.length) {
    const ch = cleaned[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let num = '';
      while (i < cleaned.length && /[0-9.eE]/.test(cleaned[i])) {
        if ((cleaned[i] === 'e' || cleaned[i] === 'E') && (cleaned[i + 1] === '+' || cleaned[i + 1] === '-')) {
          num += cleaned[i] + cleaned[i + 1];
          i += 2;
          continue;
        }
        num += cleaned[i++];
      }
      tokens.push(num);
      continue;
    }
    if (/[a-zA-Z_]/.test(ch)) {
      let id = '';
      while (i < cleaned.length && /[a-zA-Z0-9_]/.test(cleaned[i])) id += cleaned[i++];
      tokens.push(id.toLowerCase());
      continue;
    }
    if ('+-*/%^(),'.includes(ch)) {
      tokens.push(ch);
      i++;
      continue;
    }
    throw new Error(`Unexpected character "${ch}".`);
  }

  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  const toRad = (x: number) => (degMode ? (x * Math.PI) / 180 : x);

  const parseExpr = (): number => parseAddSub();

  const parseAddSub = (): number => {
    let left = parseMulDiv();
    while (peek() === '+' || peek() === '-') {
      const op = consume();
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  };

  const parseMulDiv = (): number => {
    let left = parsePower();
    while (peek() === '*' || peek() === '/' || peek() === '%') {
      const op = consume();
      const right = parsePower();
      if (op === '*') left *= right;
      else if (op === '/') {
        if (right === 0) throw new Error('Division by zero.');
        left /= right;
      } else {
        if (right === 0) throw new Error('Modulo by zero.');
        left %= right;
      }
    }
    return left;
  };

  const parsePower = (): number => {
    const base = parseUnary();
    if (peek() === '^') {
      consume();
      return base ** parsePower();
    }
    return base;
  };

  const parseUnary = (): number => {
    if (peek() === '-') {
      consume();
      return -parseUnary();
    }
    if (peek() === '+') {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): number => {
    const tok = peek();
    if (tok === undefined) throw new Error('Unexpected end of expression.');
    if (tok === '(') {
      consume();
      const val = parseExpr();
      if (consume() !== ')') throw new Error('Missing closing parenthesis.');
      return val;
    }
    if (/^[0-9.]/.test(tok)) {
      consume();
      const num = Number(tok);
      if (!Number.isFinite(num)) throw new Error(`Invalid number "${tok}".`);
      return num;
    }
    if (/^[a-z]/.test(tok)) {
      consume();
      if (tok === 'pi') return Math.PI;
      if (tok === 'e') return Math.E;
      if (consume() !== '(') throw new Error(`Expected "(" after function "${tok}".`);
      const args: number[] = [parseExpr()];
      while (peek() === ',') {
        consume();
        args.push(parseExpr());
      }
      if (consume() !== ')') throw new Error(`Missing ")" after "${tok}(...)".`);
      const x = args[0];
      switch (tok) {
        case 'sin':
          return Math.sin(toRad(x));
        case 'cos':
          return Math.cos(toRad(x));
        case 'tan':
          return Math.tan(toRad(x));
        case 'sqrt':
          if (x < 0) throw new Error('sqrt of negative number.');
          return Math.sqrt(x);
        case 'abs':
          return Math.abs(x);
        case 'ln':
          if (x <= 0) throw new Error('ln domain requires x > 0.');
          return Math.log(x);
        case 'log':
          if (x <= 0) throw new Error('log10 domain requires x > 0.');
          return Math.log10(x);
        case 'pow':
          return Math.pow(x, args[1] ?? 2);
        case 'round':
          return Math.round(x);
        case 'floor':
          return Math.floor(x);
        case 'ceil':
          return Math.ceil(x);
        default:
          throw new Error(`Unknown function "${tok}".`);
      }
    }
    throw new Error(`Unexpected token "${tok}".`);
  };

  const result = parseExpr();
  if (pos < tokens.length) throw new Error(`Unexpected trailing token "${tokens[pos]}".`);
  if (!Number.isFinite(result)) throw new Error('Result is not a finite number.');
  return result;
}
