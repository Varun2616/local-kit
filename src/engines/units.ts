/**
 * Shared unit-conversion engine.
 *
 * One factor table per category so every converter in /utilities reads the same
 * numbers. Temperature is handled separately because it is affine, not scalar.
 */

export type UnitCategory =
  | 'length'
  | 'area'
  | 'volume'
  | 'weight'
  | 'speed'
  | 'time'
  | 'data'
  | 'pressure'
  | 'energy'
  | 'angle'
  | 'frequency';

export interface UnitDef {
  id: string;
  label: string;
  /** How many base units one of this unit equals. */
  factor: number;
  symbol: string;
}

export interface UnitTable {
  id: UnitCategory;
  label: string;
  baseUnit: string;
  units: UnitDef[];
}

const unit = (id: string, label: string, factor: number, symbol: string): UnitDef => ({ id, label, factor, symbol });

export const UNIT_TABLES: UnitTable[] = [
  {
    id: 'length',
    label: 'Length',
    baseUnit: 'm',
    units: [
      unit('nm', 'Nanometre', 1e-9, 'nm'),
      unit('um', 'Micrometre', 1e-6, 'µm'),
      unit('mm', 'Millimetre', 1e-3, 'mm'),
      unit('cm', 'Centimetre', 1e-2, 'cm'),
      unit('in', 'Inch', 0.0254, 'in'),
      unit('ft', 'Foot', 0.3048, 'ft'),
      unit('yd', 'Yard', 0.9144, 'yd'),
      unit('m', 'Metre', 1, 'm'),
      unit('km', 'Kilometre', 1000, 'km'),
      unit('mi', 'Mile', 1609.344, 'mi'),
      unit('nmi', 'Nautical mile', 1852, 'nmi'),
      unit('ly', 'Light year', 9.4607304725808e15, 'ly'),
    ],
  },
  {
    id: 'area',
    label: 'Area',
    baseUnit: 'm²',
    units: [
      unit('mm2', 'Square millimetre', 1e-6, 'mm²'),
      unit('cm2', 'Square centimetre', 1e-4, 'cm²'),
      unit('m2', 'Square metre', 1, 'm²'),
      unit('ha', 'Hectare', 10000, 'ha'),
      unit('km2', 'Square kilometre', 1e6, 'km²'),
      unit('in2', 'Square inch', 0.00064516, 'in²'),
      unit('ft2', 'Square foot', 0.09290304, 'ft²'),
      unit('yd2', 'Square yard', 0.83612736, 'yd²'),
      unit('ac', 'Acre', 4046.8564224, 'ac'),
      unit('mi2', 'Square mile', 2589988.110336, 'mi²'),
    ],
  },
  {
    id: 'volume',
    label: 'Volume',
    baseUnit: 'L',
    units: [
      unit('ml', 'Millilitre', 1e-3, 'mL'),
      unit('cl', 'Centilitre', 1e-2, 'cL'),
      unit('l', 'Litre', 1, 'L'),
      unit('m3', 'Cubic metre', 1000, 'm³'),
      unit('tsp', 'Teaspoon (US)', 0.00492892, 'tsp'),
      unit('tbsp', 'Tablespoon (US)', 0.0147868, 'tbsp'),
      unit('floz', 'Fluid ounce (US)', 0.0295735, 'fl oz'),
      unit('cup', 'Cup (US)', 0.236588, 'cup'),
      unit('pt', 'Pint (US)', 0.473176, 'pt'),
      unit('qt', 'Quart (US)', 0.946353, 'qt'),
      unit('gal', 'Gallon (US)', 3.78541, 'gal'),
      unit('galuk', 'Gallon (UK)', 4.54609, 'gal (UK)'),
    ],
  },
  {
    id: 'weight',
    label: 'Weight',
    baseUnit: 'kg',
    units: [
      unit('mg', 'Milligram', 1e-6, 'mg'),
      unit('g', 'Gram', 1e-3, 'g'),
      unit('kg', 'Kilogram', 1, 'kg'),
      unit('t', 'Metric tonne', 1000, 't'),
      unit('oz', 'Ounce', 0.0283495, 'oz'),
      unit('lb', 'Pound', 0.45359237, 'lb'),
      unit('st', 'Stone', 6.35029318, 'st'),
      unit('ton', 'US ton', 907.18474, 'ton'),
    ],
  },
  {
    id: 'speed',
    label: 'Speed',
    baseUnit: 'm/s',
    units: [
      unit('mps', 'Metres per second', 1, 'm/s'),
      unit('kmh', 'Kilometres per hour', 1 / 3.6, 'km/h'),
      unit('mph', 'Miles per hour', 0.44704, 'mph'),
      unit('kn', 'Knot', 0.514444, 'kn'),
      unit('fps', 'Feet per second', 0.3048, 'ft/s'),
      unit('mach', 'Mach (sea level)', 340.29, 'Ma'),
    ],
  },
  {
    id: 'time',
    label: 'Time',
    baseUnit: 's',
    units: [
      unit('ms', 'Millisecond', 1e-3, 'ms'),
      unit('s', 'Second', 1, 's'),
      unit('min', 'Minute', 60, 'min'),
      unit('h', 'Hour', 3600, 'h'),
      unit('d', 'Day', 86400, 'd'),
      unit('wk', 'Week', 604800, 'wk'),
      unit('mo', 'Month (30 d)', 2592000, 'mo'),
      unit('yr', 'Year (365 d)', 31536000, 'yr'),
      unit('decade', 'Decade', 315360000, 'decade'),
    ],
  },
  {
    id: 'data',
    label: 'Digital storage',
    baseUnit: 'B',
    units: [
      unit('b', 'Bit', 0.125, 'bit'),
      unit('B', 'Byte', 1, 'B'),
      unit('KB', 'Kilobyte (1000)', 1e3, 'KB'),
      unit('KiB', 'Kibibyte (1024)', 1024, 'KiB'),
      unit('MB', 'Megabyte (1000²)', 1e6, 'MB'),
      unit('MiB', 'Mebibyte (1024²)', 1048576, 'MiB'),
      unit('GB', 'Gigabyte (1000³)', 1e9, 'GB'),
      unit('GiB', 'Gibibyte (1024³)', 1073741824, 'GiB'),
      unit('TB', 'Terabyte (1000⁴)', 1e12, 'TB'),
      unit('TiB', 'Tebibyte (1024⁴)', 1099511627776, 'TiB'),
      unit('PB', 'Petabyte (1000⁵)', 1e15, 'PB'),
    ],
  },
  {
    id: 'pressure',
    label: 'Pressure',
    baseUnit: 'Pa',
    units: [
      unit('pa', 'Pascal', 1, 'Pa'),
      unit('kpa', 'Kilopascal', 1000, 'kPa'),
      unit('bar', 'Bar', 100000, 'bar'),
      unit('psi', 'Pounds per square inch', 6894.757293168, 'psi'),
      unit('atm', 'Atmosphere', 101325, 'atm'),
      unit('mmhg', 'Millimetre of mercury', 133.322387415, 'mmHg'),
      unit('torr', 'Torr', 133.322368421, 'Torr'),
    ],
  },
  {
    id: 'energy',
    label: 'Energy',
    baseUnit: 'J',
    units: [
      unit('j', 'Joule', 1, 'J'),
      unit('kj', 'Kilojoule', 1000, 'kJ'),
      unit('cal', 'Calorie (small)', 4.184, 'cal'),
      unit('kcal', 'Kilocalorie', 4184, 'kcal'),
      unit('wh', 'Watt-hour', 3600, 'Wh'),
      unit('kwh', 'Kilowatt-hour', 3.6e6, 'kWh'),
      unit('btu', 'British thermal unit', 1055.05585262, 'BTU'),
      unit('ev', 'Electronvolt', 1.602176634e-19, 'eV'),
    ],
  },
  {
    id: 'angle',
    label: 'Angle',
    baseUnit: 'deg',
    units: [
      unit('deg', 'Degree', 1, '°'),
      unit('rad', 'Radian', 180 / Math.PI, 'rad'),
      unit('grad', 'Gradian', 0.9, 'grad'),
      unit('turn', 'Turn', 360, 'turn'),
      unit('arcmin', 'Arcminute', 1 / 60, '′'),
      unit('arcsec', 'Arcsecond', 1 / 3600, '″'),
    ],
  },
  {
    id: 'frequency',
    label: 'Frequency',
    baseUnit: 'Hz',
    units: [
      unit('hz', 'Hertz', 1, 'Hz'),
      unit('khz', 'Kilohertz', 1000, 'kHz'),
      unit('mhz', 'Megahertz', 1e6, 'MHz'),
      unit('ghz', 'Gigahertz', 1e9, 'GHz'),
      unit('bpm', 'Beats per minute', 1 / 60, 'BPM'),
      unit('rpm', 'Revolutions per minute', 1 / 60, 'RPM'),
    ],
  },
];

export function getUnitTable(category: UnitCategory): UnitTable {
  const table = UNIT_TABLES.find((t) => t.id === category);
  if (!table) throw new Error(`Unknown unit category "${category}".`);
  return table;
}

export function convertUnit(
  value: number,
  category: UnitCategory | 'temperature',
  fromId: string,
  toId: string
): number {
  if (category === 'temperature') return convertTemperature(value, fromId, toId);
  const table = getUnitTable(category);
  const from = table.units.find((u) => u.id === fromId);
  const to = table.units.find((u) => u.id === toId);
  if (!from || !to) throw new Error('Unknown unit for this category.');
  return (value * from.factor) / to.factor;
}

/* ------------------------------------------------------------------ */
/* Temperature (affine)                                                */
/* ------------------------------------------------------------------ */

export const TEMPERATURE_UNITS: UnitDef[] = [
  unit('c', 'Celsius', 1, '°C'),
  unit('f', 'Fahrenheit', 1, '°F'),
  unit('k', 'Kelvin', 1, 'K'),
  unit('r', 'Rankine', 1, '°R'),
  unit('re', 'Réaumur', 1, '°Ré'),
];

export function convertTemperature(value: number, fromId: string, toId: string): number {
  const toCelsius = (v: number, id: string): number => {
    switch (id) {
      case 'c':
        return v;
      case 'f':
        return ((v - 32) * 5) / 9;
      case 'k':
        return v - 273.15;
      case 'r':
        return ((v - 491.67) * 5) / 9;
      case 're':
        return v * 1.25;
      default:
        throw new Error(`Unknown temperature unit "${id}".`);
    }
  };
  const fromCelsius = (c: number, id: string): number => {
    switch (id) {
      case 'c':
        return c;
      case 'f':
        return (c * 9) / 5 + 32;
      case 'k':
        return c + 273.15;
      case 'r':
        return ((c + 273.15) * 9) / 5;
      case 're':
        return c * 0.8;
      default:
        throw new Error(`Unknown temperature unit "${id}".`);
    }
  };
  return fromCelsius(toCelsius(value, fromId), toId);
}

/* ------------------------------------------------------------------ */
/* Formatting                                                          */
/* ------------------------------------------------------------------ */

/** Formats without exponent noise while keeping significant precision. */
export function formatNumber(value: number, maxDecimals = 6): string {
  if (!Number.isFinite(value)) return '—';
  if (value === 0) return '0';
  const abs = Math.abs(value);
  if (abs >= 1e15 || abs < 1e-6) return value.toExponential(6).replace(/\.?0+e/, 'e');
  const rounded = Number(value.toFixed(maxDecimals));
  return rounded.toLocaleString(undefined, { maximumFractionDigits: maxDecimals });
}

/** Best-fitting binary unit for a byte count. */
export function formatBinaryBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  const units = ['B', 'KiB', 'MiB', 'GiB', 'TiB', 'PiB'];
  let index = 0;
  let value = bytes;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }
  return `${formatNumber(value, 2)} ${units[index]}`;
}

/** Best-fitting decimal unit for a byte count. */
export function formatDecimalBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB', 'TB', 'PB'];
  let index = 0;
  let value = bytes;
  while (value >= 1000 && index < units.length - 1) {
    value /= 1000;
    index++;
  }
  return `${formatNumber(value, 2)} ${units[index]}`;
}

/** Every unit in a category for a given input value. */
export function convertAll(value: number, category: UnitCategory, fromId: string): { unit: UnitDef; value: number }[] {
  const table = getUnitTable(category);
  return table.units.map((u) => ({ unit: u, value: convertUnit(value, category, fromId, u.id) }));
}

/* ------------------------------------------------------------------ */
/* Arithmetic helpers used by several calculators                      */
/* ------------------------------------------------------------------ */

export const gcd = (a: number, b: number): number => {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y) [x, y] = [y, x % y];
  return x;
};

export const lcm = (a: number, b: number): number => {
  if (a === 0 || b === 0) return 0;
  return Math.abs((a * b) / gcd(a, b));
};

export function simplifyFraction(numerator: number, denominator: number): { numerator: number; denominator: number } {
  if (denominator === 0) throw new Error('A fraction cannot have a zero denominator.');
  const sign = denominator < 0 ? -1 : 1;
  const divisor = gcd(numerator, denominator) || 1;
  return { numerator: (numerator / divisor) * sign, denominator: Math.abs(denominator / divisor) };
}

export const factorial = (n: number): bigint => {
  if (n < 0 || !Number.isInteger(n)) throw new Error('Factorial is only defined for non-negative integers.');
  if (n > 5000) throw new Error('That factorial is too large to compute in the browser (limit 5000).');
  let result = 1n;
  for (let i = 2n; i <= BigInt(n); i++) result *= i;
  return result;
};

export const isPrime = (n: number): boolean => {
  if (!Number.isInteger(n) || n < 2) return false;
  if (n < 4) return true;
  if (n % 2 === 0 || n % 3 === 0) return false;
  for (let i = 5; i * i <= n; i += 6) {
    if (n % i === 0 || n % (i + 2) === 0) return false;
  }
  return true;
};

export function primeFactors(n: number): number[] {
  if (!Number.isInteger(n) || n < 2) return [];
  const factors: number[] = [];
  let value = n;
  for (let d = 2; d * d <= value; d++) {
    while (value % d === 0) {
      factors.push(d);
      value /= d;
    }
  }
  if (value > 1) factors.push(value);
  return factors;
}

export function solveQuadratic(a: number, b: number, c: number): { roots: string[]; discriminant: number; kind: 'real' | 'repeated' | 'complex' } {
  if (a === 0) {
    if (b === 0) return { roots: [], discriminant: 0, kind: 'real' };
    return { roots: [formatNumber(-c / b, 8)], discriminant: b * b - 4 * a * c, kind: 'real' };
  }
  const d = b * b - 4 * a * c;
  if (d < 0) {
    const real = -b / (2 * a);
    const imag = Math.sqrt(-d) / (2 * a);
    return {
      roots: [`${formatNumber(real, 6)} + ${formatNumber(Math.abs(imag), 6)}i`, `${formatNumber(real, 6)} − ${formatNumber(Math.abs(imag), 6)}i`],
      discriminant: d,
      kind: 'complex',
    };
  }
  if (d === 0) return { roots: [formatNumber(-b / (2 * a), 10)], discriminant: 0, kind: 'repeated' };
  const sqrt = Math.sqrt(d);
  return {
    roots: [formatNumber((-b + sqrt) / (2 * a), 10), formatNumber((-b - sqrt) / (2 * a), 10)],
    discriminant: d,
    kind: 'real',
  };
}
