import React, { useMemo, useState } from 'react';
import {
  CopyButton,
  ErrorCallout,
  Grid2,
  NumberField,
  Panel,
  Segmented,
  SelectField,
  StatGrid,
  TextField,
  Toggle,
} from '../../components/ui/Controls';
import { average, weightedAverage } from '../../engines/finance';
import {
  convertAll,
  convertUnit,
  factorial,
  formatBinaryBytes,
  formatDecimalBytes,
  formatNumber,
  gcd,
  getUnitTable,
  isPrime,
  lcm,
  primeFactors,
  simplifyFraction,
  solveQuadratic,
  TEMPERATURE_UNITS,
  UNIT_TABLES,
  type UnitCategory,
} from '../../engines/units';
import {
  amountInWords,
  CURRENCY_UNITS,
  evaluateMathExpression,
  fromRomanNumeral,
  numberToWords,
  toRomanNumeral,
} from '../../engines/words';

export type UtilConvertMathMode =
  | 'length-converter'
  | 'area-converter'
  | 'volume-converter'
  | 'weight-converter'
  | 'speed-converter'
  | 'temperature-converter'
  | 'bytes-converter'
  | 'unit-converter'
  | 'average-calculator'
  | 'weighted-average'
  | 'exponent-calculator'
  | 'factorial-calculator'
  | 'fraction-calculator'
  | 'gcd-lcm'
  | 'logarithm-calculator'
  | 'modulo-calculator'
  | 'percentage-calculator'
  | 'percentage-change'
  | 'prime-checker'
  | 'proportion-calculator'
  | 'quadratic-solver'
  | 'ratio-calculator'
  | 'resolution-calculator'
  | 'scientific-calculator'
  | 'number-to-words'
  | 'amount-in-words'
  | 'roman-numerals';

const INPUT_CLASS =
  'w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] outline-none focus:border-[var(--accent)]';

export const UtilitiesConvertMathSuite: React.FC<{ mode: UtilConvertMathMode }> = ({ mode }) => {
  switch (mode) {
    case 'length-converter':
    case 'area-converter':
    case 'volume-converter':
    case 'weight-converter':
    case 'speed-converter':
    case 'temperature-converter':
    case 'bytes-converter':
    case 'unit-converter':
      return <UnitConverterView mode={mode} />;
    case 'average-calculator':
    case 'weighted-average':
      return <AverageView weighted={mode === 'weighted-average'} />;
    case 'exponent-calculator':
      return <ExponentView />;
    case 'factorial-calculator':
      return <FactorialView />;
    case 'fraction-calculator':
      return <FractionView />;
    case 'gcd-lcm':
      return <GcdLcmView />;
    case 'logarithm-calculator':
      return <LogarithmView />;
    case 'modulo-calculator':
      return <ModuloView />;
    case 'percentage-calculator':
    case 'percentage-change':
      return <PercentageView mode={mode} />;
    case 'prime-checker':
      return <PrimeView />;
    case 'proportion-calculator':
    case 'ratio-calculator':
      return <RatioProportionView mode={mode} />;
    case 'quadratic-solver':
      return <QuadraticView />;
    case 'resolution-calculator':
      return <ResolutionView />;
    case 'scientific-calculator':
      return <ScientificCalcView />;
    case 'number-to-words':
    case 'amount-in-words':
      return <WordsView isAmount={mode === 'amount-in-words'} />;
    case 'roman-numerals':
      return <RomanView />;
  }
};

const UnitConverterView: React.FC<{ mode: UtilConvertMathMode }> = ({ mode }) => {
  const fixedCat: UnitCategory | 'temperature' | null =
    mode === 'length-converter'
      ? 'length'
      : mode === 'area-converter'
        ? 'area'
        : mode === 'volume-converter'
          ? 'volume'
          : mode === 'weight-converter'
            ? 'weight'
            : mode === 'speed-converter'
              ? 'speed'
              : mode === 'temperature-converter'
                ? 'temperature'
                : mode === 'bytes-converter'
                  ? 'data'
                  : null;

  const [category, setCategory] = useState<UnitCategory | 'temperature'>(fixedCat ?? 'length');
  const activeCat = fixedCat ?? category;

  const units = useMemo(
    () => (activeCat === 'temperature' ? TEMPERATURE_UNITS : getUnitTable(activeCat).units),
    [activeCat]
  );

  const [value, setValue] = useState(100);
  const [fromId, setFromId] = useState(() => units[0]?.id ?? 'm');
  const [toId, setToId] = useState(() => units[1]?.id ?? units[0]?.id ?? 'km');

  const safeFrom = units.some((u) => u.id === fromId) ? fromId : units[0].id;
  const safeTo = units.some((u) => u.id === toId) ? toId : units[Math.min(1, units.length - 1)].id;

  const converted = useMemo(() => convertUnit(value, activeCat, safeFrom, safeTo), [value, activeCat, safeFrom, safeTo]);

  const allTable = useMemo(() => {
    if (activeCat === 'temperature') {
      return TEMPERATURE_UNITS.map((u) => ({ unit: u, value: convertUnit(value, 'temperature', safeFrom, u.id) }));
    }
    return convertAll(value, activeCat, safeFrom);
  }, [value, activeCat, safeFrom]);

  return (
    <div className="space-y-4">
      <Panel title="Unit conversion">
        {!fixedCat && (
          <div className="mb-3">
            <SelectField
              label="Category"
              value={activeCat}
              onChange={(v) => setCategory(v as UnitCategory | 'temperature')}
              options={[
                ...UNIT_TABLES.map((t) => ({ id: t.id, label: t.label })),
                { id: 'temperature', label: 'Temperature' },
              ]}
            />
          </div>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberField label="Value" value={value} onChange={setValue} step="any" />
          <SelectField
            label="From"
            value={safeFrom}
            onChange={setFromId}
            options={units.map((u) => ({ id: u.id, label: `${u.label} (${u.symbol})` }))}
          />
          <SelectField
            label="To"
            value={safeTo}
            onChange={setToId}
            options={units.map((u) => ({ id: u.id, label: `${u.label} (${u.symbol})` }))}
          />
        </div>
      </Panel>

      <StatGrid
        items={[
          {
            label: 'Converted result',
            value: `${formatNumber(converted)} ${units.find((u) => u.id === safeTo)?.symbol ?? ''}`,
          },
          ...(mode === 'bytes-converter'
            ? [
                {
                  label: 'IEC Binary (1024)',
                  value: formatBinaryBytes(convertUnit(value, 'data', safeFrom, 'B')),
                },
                {
                  label: 'SI Decimal (1000)',
                  value: formatDecimalBytes(convertUnit(value, 'data', safeFrom, 'B')),
                },
              ]
            : []),
        ]}
      />

      <Panel title="All units">
        <div className="grid gap-2 sm:grid-cols-3 text-xs">
          {allTable.map((row) => (
            <div
              key={row.unit.id}
              className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3 py-2"
            >
              <span className="text-[var(--text-secondary)]">{row.unit.label}</span>
              <span className="font-mono font-semibold tabular-nums">
                {formatNumber(row.value)} {row.unit.symbol}
              </span>
            </div>
          ))}
        </div>
      </Panel>
    </div>
  );
};

const AverageView: React.FC<{ weighted: boolean }> = ({ weighted }) => {
  const [raw, setRaw] = useState(weighted ? '90, 0.4\n82, 0.3\n95, 0.3' : '12, 18, 25, 30, 40');

  const stats = useMemo(() => {
    try {
      if (weighted) {
        const items = raw
          .split(/\r?\n/)
          .map((l) => l.trim())
          .filter(Boolean)
          .map((line) => {
            const [v, w] = line.split(/[,\s]+/).map(Number);
            if (!Number.isFinite(v) || !Number.isFinite(w)) throw new Error(`Invalid row: "${line}"`);
            return { value: v, weight: w };
          });
        const res = weightedAverage(items);
        return { main: res.average, sub: res.totalWeight, count: items.length, error: '' };
      }
      const nums = raw
        .split(/[\s,;]+/)
        .map((s) => s.trim())
        .filter(Boolean)
        .map(Number);
      if (nums.some((n) => !Number.isFinite(n))) throw new Error('Enter valid numbers separated by commas or spaces.');
      const avg = average(nums);
      return { main: avg, sub: nums.reduce((a, b) => a + b, 0), count: nums.length, error: '' };
    } catch (e) {
      return { main: 0, sub: 0, count: 0, error: e instanceof Error ? e.message : 'Invalid input' };
    }
  }, [raw, weighted]);

  return (
    <div className="space-y-4">
      <Panel title={weighted ? 'Values & weights (value, weight per line)' : 'Numbers (comma or newline separated)'}>
        <textarea value={raw} onChange={(e) => setRaw(e.target.value)} rows={6} className={INPUT_CLASS} />
      </Panel>
      {stats.error ? (
        <ErrorCallout message={stats.error} />
      ) : (
        <StatGrid
          items={[
            { label: weighted ? 'Weighted Average' : 'Mean Average', value: String(stats.main) },
            { label: weighted ? 'Total Weight' : 'Sum', value: String(stats.sub) },
            { label: 'Count', value: String(stats.count) },
          ]}
        />
      )}
    </div>
  );
};

const ExponentView: React.FC = () => {
  const [base, setBase] = useState(2);
  const [exp, setExp] = useState(10);
  const res = useMemo(() => base ** exp, [base, exp]);
  return (
    <div className="space-y-4">
      <Panel title="Power x^y">
        <Grid2>
          <NumberField label="Base (x)" value={base} onChange={setBase} step="any" />
          <NumberField label="Exponent (y)" value={exp} onChange={setExp} step="any" />
        </Grid2>
      </Panel>
      <StatGrid items={[{ label: `${base}^${exp}`, value: Number.isFinite(res) ? res.toLocaleString() : 'Infinity' }]} />
    </div>
  );
};

const FactorialView: React.FC = () => {
  const [n, setN] = useState(10);
  const res = useMemo(() => {
    try {
      const val = factorial(Math.min(170, Math.max(0, Math.trunc(n)))).toString();
      return { val, error: '' };
    } catch (e) {
      return { val: '', error: e instanceof Error ? e.message : 'Invalid integer' };
    }
  }, [n]);

  return (
    <div className="space-y-4">
      <Panel title="Factorial n! (0–170)">
        <NumberField label="Integer n" value={n} onChange={setN} min={0} max={170} />
      </Panel>
      {res.error ? (
        <ErrorCallout message={res.error} />
      ) : (
        <Panel title={`${Math.trunc(n)}!`} actions={<CopyButton text={res.val} />}>
          <p className="break-all font-mono text-sm font-semibold">{res.val}</p>
        </Panel>
      )}
    </div>
  );
};

const FractionView: React.FC = () => {
  const [aNum, setANum] = useState(1);
  const [aDen, setADen] = useState(3);
  const [bNum, setBNum] = useState(1);
  const [bDen, setBDen] = useState(6);
  const [op, setOp] = useState<'add' | 'sub' | 'mul' | 'div'>('add');

  const res = useMemo(() => {
    try {
      if (aDen === 0 || bDen === 0) throw new Error('Denominator cannot be zero.');
      let n = 0;
      let d = 1;
      if (op === 'add') {
        n = aNum * bDen + bNum * aDen;
        d = aDen * bDen;
      } else if (op === 'sub') {
        n = aNum * bDen - bNum * aDen;
        d = aDen * bDen;
      } else if (op === 'mul') {
        n = aNum * bNum;
        d = aDen * bDen;
      } else {
        if (bNum === 0) throw new Error('Cannot divide by 0.');
        n = aNum * bDen;
        d = aDen * bNum;
      }
      const simp = simplifyFraction(n, d);
      return { simp, decimal: n / d, error: '' };
    } catch (e) {
      return { simp: null, decimal: 0, error: e instanceof Error ? e.message : 'Invalid fraction' };
    }
  }, [aNum, aDen, bNum, bDen, op]);

  return (
    <div className="space-y-4">
      <Panel title="Fractions">
        <div className="grid gap-3 sm:grid-cols-5 items-end">
          <NumberField label="A numerator" value={aNum} onChange={setANum} />
          <NumberField label="A denominator" value={aDen} onChange={setADen} />
          <SelectField
            label="Operation"
            value={op}
            onChange={(v) => setOp(v as typeof op)}
            options={[
              { id: 'add', label: '+ Add' },
              { id: 'sub', label: '− Subtract' },
              { id: 'mul', label: '× Multiply' },
              { id: 'div', label: '÷ Divide' },
            ]}
          />
          <NumberField label="B numerator" value={bNum} onChange={setBNum} />
          <NumberField label="B denominator" value={bDen} onChange={setBDen} />
        </div>
      </Panel>
      {res.error ? (
        <ErrorCallout message={res.error} />
      ) : (
        res.simp && (
          <StatGrid
            items={[
              { label: 'Simplified fraction', value: `${res.simp.numerator}/${res.simp.denominator}` },
              { label: 'Decimal', value: formatNumber(res.decimal) },
            ]}
          />
        )
      )}
    </div>
  );
};

const GcdLcmView: React.FC = () => {
  const [raw, setRaw] = useState('24, 36, 60');
  const res = useMemo(() => {
    const nums = raw
      .split(/[\s,;]+/)
      .map((s) => s.trim())
      .filter(Boolean)
      .map(Number);
    if (nums.length === 0 || nums.some((n) => !Number.isInteger(n) || n === 0)) {
      return { g: 0, l: 0, error: 'Enter non-zero integers.' };
    }
    let g = Math.abs(nums[0]);
    let l = Math.abs(nums[0]);
    for (let i = 1; i < nums.length; i++) {
      g = gcd(g, nums[i]);
      l = lcm(l, nums[i]);
    }
    return { g, l, error: '' };
  }, [raw]);

  return (
    <div className="space-y-4">
      <Panel title="Integers (comma or space separated)">
        <TextField label="Numbers" value={raw} onChange={setRaw} mono />
      </Panel>
      {res.error ? (
        <ErrorCallout message={res.error} />
      ) : (
        <StatGrid
          items={[
            { label: 'GCD (Greatest Common Divisor)', value: String(res.g) },
            { label: 'LCM (Least Common Multiple)', value: String(res.l) },
          ]}
        />
      )}
    </div>
  );
};

const LogarithmView: React.FC = () => {
  const [x, setX] = useState(1000);
  const [base, setBase] = useState(10);
  const valid = x > 0 && base > 0 && base !== 1;
  return (
    <div className="space-y-4">
      <Panel title="Logarithm log_b(x)">
        <Grid2>
          <NumberField label="Value (x > 0)" value={x} onChange={setX} step="any" />
          <NumberField label="Base (b > 0, b ≠ 1)" value={base} onChange={setBase} step="any" />
        </Grid2>
      </Panel>
      {!valid ? (
        <ErrorCallout message="Requires x > 0, base > 0, and base ≠ 1." />
      ) : (
        <StatGrid
          items={[
            { label: `log_${base}(${x})`, value: formatNumber(Math.log(x) / Math.log(base)) },
            { label: `ln(${x})`, value: formatNumber(Math.log(x)) },
            { label: `log10(${x})`, value: formatNumber(Math.log10(x)) },
            { label: `log2(${x})`, value: formatNumber(Math.log2(x)) },
          ]}
        />
      )}
    </div>
  );
};

const ModuloView: React.FC = () => {
  const [a, setA] = useState(47);
  const [b, setB] = useState(5);
  return (
    <div className="space-y-4">
      <Panel title="Dividend & Divisor">
        <Grid2>
          <NumberField label="Dividend (a)" value={a} onChange={setA} step="any" />
          <NumberField label="Divisor (b)" value={b} onChange={setB} step="any" />
        </Grid2>
      </Panel>
      {b === 0 ? (
        <ErrorCallout message="Divisor cannot be zero." />
      ) : (
        <StatGrid
          items={[
            { label: 'Remainder (a % b)', value: String(a % b) },
            { label: 'Euclidean mod', value: String(((a % b) + Math.abs(b)) % Math.abs(b)) },
            { label: 'Integer quotient', value: String(Math.trunc(a / b)) },
          ]}
        />
      )}
    </div>
  );
};

const PercentageView: React.FC<{ mode: 'percentage-calculator' | 'percentage-change' }> = ({ mode }) => {
  const [a, setA] = useState(mode === 'percentage-change' ? 120 : 15);
  const [b, setB] = useState(mode === 'percentage-change' ? 150 : 200);

  return (
    <div className="space-y-4">
      <Panel title={mode === 'percentage-change' ? 'Initial & new value' : 'Percentage inputs'}>
        <Grid2>
          <NumberField label={mode === 'percentage-change' ? 'Original value' : 'Percentage (%) / Part'} value={a} onChange={setA} step="any" />
          <NumberField label={mode === 'percentage-change' ? 'New value' : 'Base / Whole'} value={b} onChange={setB} step="any" />
        </Grid2>
      </Panel>
      {mode === 'percentage-change' ? (
        a === 0 ? (
          <ErrorCallout message="Original value cannot be zero for percentage change." />
        ) : (
          <StatGrid
            items={[
              { label: 'Percentage change', value: `${formatNumber(((b - a) / a) * 100)}%` },
              { label: 'Absolute difference', value: formatNumber(b - a) },
            ]}
          />
        )
      ) : (
        <StatGrid
          items={[
            { label: `${a}% of ${b}`, value: formatNumber((a / 100) * b) },
            { label: `${a} is what % of ${b}`, value: b === 0 ? '—' : `${formatNumber((a / b) * 100)}%` },
            { label: `${b} + ${a}%`, value: formatNumber(b * (1 + a / 100)) },
            { label: `${b} − ${a}%`, value: formatNumber(b * (1 - a / 100)) },
          ]}
        />
      )}
    </div>
  );
};

const PrimeView: React.FC = () => {
  const [n, setN] = useState(97);
  const whole = Math.trunc(n);
  const prime = isPrime(whole);
  const factors = whole > 1 && whole <= 1_000_000_000 ? primeFactors(whole) : [];
  return (
    <div className="space-y-4">
      <Panel title="Integer primality & factorization">
        <NumberField label="Integer" value={n} onChange={setN} min={0} max={1_000_000_000} />
      </Panel>
      <StatGrid
        items={[
          { label: `${whole} is prime?`, value: prime ? 'Prime' : 'Composite / Not prime' },
          { label: 'Prime factors', value: factors.length > 0 ? factors.join(' × ') : '—' },
        ]}
      />
    </div>
  );
};

const RatioProportionView: React.FC<{ mode: 'ratio-calculator' | 'proportion-calculator' }> = ({ mode }) => {
  const [a, setA] = useState(1920);
  const [b, setB] = useState(1080);
  const [c, setC] = useState(1280);

  const d = a === 0 ? 0 : (b * c) / a;
  const simp = a > 0 && b > 0 && Number.isInteger(a) && Number.isInteger(b) ? simplifyFraction(a, b) : null;

  return (
    <div className="space-y-4">
      <Panel title={mode === 'ratio-calculator' ? 'Ratio A : B' : 'Proportion A : B = C : X'}>
        <Grid2>
          <NumberField label="A" value={a} onChange={setA} step="any" />
          <NumberField label="B" value={b} onChange={setB} step="any" />
          {mode === 'proportion-calculator' && <NumberField label="C" value={c} onChange={setC} step="any" />}
        </Grid2>
      </Panel>
      <StatGrid
        items={[
          ...(simp ? [{ label: 'Simplified ratio', value: `${simp.numerator} : ${simp.denominator}` }] : []),
          { label: 'Decimal (A / B)', value: b === 0 ? '—' : formatNumber(a / b) },
          ...(mode === 'proportion-calculator' ? [{ label: 'Solved X', value: a === 0 ? '—' : formatNumber(d) }] : []),
        ]}
      />
    </div>
  );
};

const QuadraticView: React.FC = () => {
  const [a, setA] = useState(1);
  const [b, setB] = useState(-5);
  const [c, setC] = useState(6);

  const solved = useMemo(() => {
    try {
      return { res: solveQuadratic(a, b, c), error: '' };
    } catch (e) {
      return { res: null, error: e instanceof Error ? e.message : 'Invalid equation' };
    }
  }, [a, b, c]);

  return (
    <div className="space-y-4">
      <Panel title="ax² + bx + c = 0">
        <div className="grid gap-3 sm:grid-cols-3">
          <NumberField label="a" value={a} onChange={setA} step="any" />
          <NumberField label="b" value={b} onChange={setB} step="any" />
          <NumberField label="c" value={c} onChange={setC} step="any" />
        </div>
      </Panel>
      {solved.error ? (
        <ErrorCallout message={solved.error} />
      ) : (
        solved.res && (
          <StatGrid
            items={[
              { label: 'Discriminant (Δ)', value: String(solved.res.discriminant) },
              { label: 'Root nature', value: solved.res.kind },
              { label: 'Roots', value: solved.res.roots.join(', ') },
            ]}
          />
        )
      )}
    </div>
  );
};

const ResolutionView: React.FC = () => {
  const [width, setWidth] = useState(2560);
  const [height, setHeight] = useState(1440);
  const g = width > 0 && height > 0 ? gcd(width, height) : 1;
  const mp = (width * height) / 1_000_000;
  return (
    <div className="space-y-4">
      <Panel title="Pixel dimensions">
        <Grid2>
          <NumberField label="Width (px)" value={width} onChange={setWidth} min={1} />
          <NumberField label="Height (px)" value={height} onChange={setHeight} min={1} />
        </Grid2>
      </Panel>
      <StatGrid
        items={[
          { label: 'Aspect ratio', value: `${Math.round(width / g)}:${Math.round(height / g)}` },
          { label: 'Total pixels', value: (width * height).toLocaleString() },
          { label: 'Megapixels', value: `${mp.toFixed(2)} MP` },
          { label: 'RGBA uncompressed', value: formatBinaryBytes(width * height * 4) },
        ]}
      />
    </div>
  );
};

const ScientificCalcView: React.FC = () => {
  const [expr, setExpr] = useState('sqrt(144) + sin(30) * 10 + 2^5');
  const [degMode, setDegMode] = useState(true);
  const evalRes = useMemo(() => {
    try {
      return { value: evaluateMathExpression(expr, degMode), error: '' };
    } catch (e) {
      return { value: null, error: e instanceof Error ? e.message : 'Invalid expression' };
    }
  }, [expr, degMode]);

  return (
    <div className="space-y-4">
      <Panel title="Scientific expression">
        <TextField label="Expression (supports + - * / ^ % sin cos tan sqrt abs ln log pow pi e)" value={expr} onChange={setExpr} mono />
        <div className="mt-3">
          <Toggle label="Degrees for sin/cos/tan (off = radians)" checked={degMode} onChange={setDegMode} />
        </div>
      </Panel>
      {evalRes.error ? (
        <ErrorCallout message={evalRes.error} />
      ) : (
        <StatGrid
          items={[
            { label: 'Result', value: formatNumber(evalRes.value ?? 0, 10) },
            { label: 'Scientific notation', value: (evalRes.value ?? 0).toExponential(6) },
          ]}
        />
      )}
    </div>
  );
};

const WordsView: React.FC<{ isAmount: boolean }> = ({ isAmount }) => {
  const [num, setNum] = useState(isAmount ? 1245.5 : 42089);
  const [currency, setCurrency] = useState('USD');

  const out = useMemo(() => {
    try {
      return { text: isAmount ? amountInWords(num, currency) : numberToWords(num), error: '' };
    } catch (e) {
      return { text: '', error: e instanceof Error ? e.message : 'Invalid number' };
    }
  }, [num, currency, isAmount]);

  return (
    <div className="space-y-4">
      <Panel title={isAmount ? 'Amount & currency' : 'Number'}>
        <Grid2>
          <NumberField label="Value" value={num} onChange={setNum} step="any" />
          {isAmount && (
            <SelectField
              label="Currency"
              value={currency}
              onChange={setCurrency}
              options={Object.keys(CURRENCY_UNITS).map((c) => ({ id: c, label: c }))}
            />
          )}
        </Grid2>
      </Panel>
      {out.error ? (
        <ErrorCallout message={out.error} />
      ) : (
        <Panel title="Written words" actions={<CopyButton text={out.text} />}>
          <p className="text-sm font-medium capitalize text-[var(--text-primary)]">{out.text}</p>
        </Panel>
      )}
    </div>
  );
};

const RomanView: React.FC = () => {
  const [dir, setDir] = useState<'to' | 'from'>('to');
  const [val, setVal] = useState('2026');

  const out = useMemo(() => {
    try {
      return {
        text: dir === 'to' ? toRomanNumeral(Number(val)) : String(fromRomanNumeral(val)),
        error: '',
      };
    } catch (e) {
      return { text: '', error: e instanceof Error ? e.message : 'Invalid Roman numeral' };
    }
  }, [dir, val]);

  return (
    <div className="space-y-4">
      <Panel title="Roman numerals (1–3999)">
        <div className="space-y-3">
          <Segmented
            value={dir}
            onChange={(next) => {
              setDir(next);
              setVal(next === 'to' ? '2026' : 'MMXXVI');
            }}
            options={[
              { id: 'to', label: 'Arabic → Roman' },
              { id: 'from', label: 'Roman → Arabic' },
            ]}
          />
          <TextField label={dir === 'to' ? 'Integer (1–3999)' : 'Roman numeral'} value={val} onChange={setVal} mono />
        </div>
      </Panel>
      {out.error ? (
        <ErrorCallout message={out.error} />
      ) : (
        <StatGrid items={[{ label: 'Result', value: out.text }]} />
      )}
    </div>
  );
};
