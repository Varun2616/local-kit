import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Dices, Pause, Play, RotateCcw } from 'lucide-react';
import { FileDropzone } from '../../components/FileDropzone';
import {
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
import {
  addDays,
  calculateAge,
  countWorkingDays,
  dateDifference,
  formatInTimezone,
  formatSecondsHms,
  isoWeekNumber,
  parseTimeHms,
  relativeTimeFromNow,
  WORLD_TIMEZONES,
} from '../../engines/dates';
import {
  buildVcardPayload,
  buildWifiQrPayload,
  generateQrDataUrl,
  generateQrSvg,
  renderBarcodeSvg,
  scanQrFromImageData,
} from '../../engines/qr';
import { downloadBlobImmediate } from '../../utils/download';

export type UtilDateTimerRandomMode =
  | 'add-days'
  | 'age-calculator'
  | 'date-difference'
  | 'duration-calculator'
  | 'time-calculator'
  | 'working-days'
  | 'week-number'
  | 'relative-time'
  | 'iso-8601-formatter'
  | 'timezone-converter'
  | 'world-clock'
  | 'countdown-timer'
  | 'stopwatch'
  | 'pomodoro-timer'
  | 'timer'
  | 'dice-roller'
  | 'random-number'
  | 'random-picker'
  | 'random-color'
  | 'random-name'
  | 'qr-generator'
  | 'qr-scanner'
  | 'vcard-qr'
  | 'wifi-qr'
  | 'barcode-generator'
  | 'ean-barcode'
  | 'upc-barcode';

const INPUT_CLASS =
  'w-full rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-canvas)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] outline-none focus:border-[var(--accent)]';

export const UtilitiesDateTimerRandomSuite: React.FC<{ mode: UtilDateTimerRandomMode }> = ({
  mode,
}) => {
  switch (mode) {
    case 'add-days':
    case 'age-calculator':
    case 'date-difference':
    case 'working-days':
    case 'week-number':
      return <DateMathView mode={mode} />;
    case 'duration-calculator':
    case 'time-calculator':
      return <TimeMathView />;
    case 'relative-time':
    case 'iso-8601-formatter':
    case 'timezone-converter':
    case 'world-clock':
      return <TimezoneIsoView mode={mode} />;
    case 'countdown-timer':
    case 'timer':
    case 'pomodoro-timer':
      return <CountdownView isPomodoro={mode === 'pomodoro-timer'} />;
    case 'stopwatch':
      return <StopwatchView />;
    case 'dice-roller':
    case 'random-number':
    case 'random-picker':
    case 'random-color':
    case 'random-name':
      return <RandomSuiteView mode={mode} />;
    case 'qr-generator':
    case 'vcard-qr':
    case 'wifi-qr':
      return <QrGeneratorView mode={mode} />;
    case 'qr-scanner':
      return <QrScannerView />;
    case 'barcode-generator':
    case 'ean-barcode':
    case 'upc-barcode':
      return <BarcodeView mode={mode} />;
  }
};

const todayIso = () => new Date().toISOString().slice(0, 10);

const DateMathView: React.FC<{
  mode: 'add-days' | 'age-calculator' | 'date-difference' | 'working-days' | 'week-number';
}> = ({ mode }) => {
  const [startDate, setStartDate] = useState(() => (mode === 'age-calculator' ? '1998-06-15' : todayIso()));
  const [endDate, setEndDate] = useState(() => (mode === 'age-calculator' ? todayIso() : addDays(todayIso(), 30)));
  const [daysOffset, setDaysOffset] = useState(30);

  const computed = useMemo(() => {
    try {
      if (mode === 'add-days') return { items: [{ label: 'Result date', value: addDays(startDate, daysOffset) }], error: '' };
      if (mode === 'age-calculator') {
        const a = calculateAge(startDate, endDate);
        return {
          items: [
            { label: 'Age', value: `${a.years}y ${a.months}m ${a.days}d` },
            { label: 'Total days', value: a.totalDays.toLocaleString() },
            { label: 'Days until next birthday', value: String(a.nextBirthdayDays) },
          ],
          error: '',
        };
      }
      if (mode === 'working-days') {
        const wd = countWorkingDays(startDate, endDate);
        return { items: [{ label: 'Weekdays (Mon–Fri)', value: String(wd) }], error: '' };
      }
      if (mode === 'week-number') {
        const wk = isoWeekNumber(startDate);
        return {
          items: [
            { label: 'ISO Week', value: `${wk.year}-W${String(wk.week).padStart(2, '0')}` },
            { label: 'Weekday', value: wk.weekday },
            { label: 'Day of year', value: String(wk.dayOfYear) },
          ],
          error: '',
        };
      }
      const diff = dateDifference(startDate, endDate);
      return {
        items: [
          { label: 'Total days', value: String(diff.totalDays) },
          { label: 'Weeks + days', value: `${diff.weeks}w ${diff.remainingDays}d` },
          { label: 'Weekdays (Mon–Fri)', value: String(diff.weekdays) },
          { label: 'Approx. months', value: String(diff.monthsApprox) },
        ],
        error: '',
      };
    } catch (e) {
      return { items: [], error: e instanceof Error ? e.message : 'Invalid date' };
    }
  }, [mode, startDate, endDate, daysOffset]);

  return (
    <div className="space-y-4">
      <Panel title="Dates">
        <Grid2>
          <Field label={mode === 'age-calculator' ? 'Birth date' : 'Date / Start date'}>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className={INPUT_CLASS} />
          </Field>
          {mode === 'add-days' ? (
            <NumberField label="Days to add (negative to subtract)" value={daysOffset} onChange={setDaysOffset} />
          ) : mode !== 'week-number' ? (
            <Field label={mode === 'age-calculator' ? 'Reference date' : 'End date'}>
              <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className={INPUT_CLASS} />
            </Field>
          ) : null}
        </Grid2>
      </Panel>
      {computed.error ? <ErrorCallout message={computed.error} /> : <StatGrid items={computed.items} />}
    </div>
  );
};

const TimeMathView: React.FC = () => {
  const [t1, setT1] = useState('09:30:00');
  const [t2, setT2] = useState('17:45:30');
  const [op, setOp] = useState<'diff' | 'add'>('diff');

  const res = useMemo(() => {
    try {
      const s1 = parseTimeHms(t1);
      const s2 = parseTimeHms(t2);
      const total = op === 'diff' ? Math.abs(s2 - s1) : s1 + s2;
      return {
        hms: formatSecondsHms(total),
        minutes: (total / 60).toFixed(2),
        hours: (total / 3600).toFixed(4),
        error: '',
      };
    } catch (e) {
      return { hms: '', minutes: '', hours: '', error: e instanceof Error ? e.message : 'Invalid time' };
    }
  }, [t1, t2, op]);

  return (
    <div className="space-y-4">
      <Panel title="Time inputs (HH:MM:SS)">
        <Grid2>
          <TextField label="Time A" value={t1} onChange={setT1} mono />
          <TextField label="Time B" value={t2} onChange={setT2} mono />
        </Grid2>
        <div className="mt-3">
          <Segmented
            value={op}
            onChange={setOp}
            options={[
              { id: 'diff', label: 'Duration |B − A|' },
              { id: 'add', label: 'Sum A + B' },
            ]}
          />
        </div>
      </Panel>
      {res.error ? (
        <ErrorCallout message={res.error} />
      ) : (
        <StatGrid
          items={[
            { label: 'HH:MM:SS', value: res.hms },
            { label: 'Total hours', value: res.hours },
            { label: 'Total minutes', value: res.minutes },
          ]}
        />
      )}
    </div>
  );
};

const TimezoneIsoView: React.FC<{
  mode: 'relative-time' | 'iso-8601-formatter' | 'timezone-converter' | 'world-clock';
}> = ({ mode }) => {
  const [now, setNow] = useState(() => new Date());
  const [isoInput, setIsoInput] = useState(() => new Date().toISOString().slice(0, 16));
  const [fromTz, setFromTz] = useState('UTC');
  const [toTz, setToTz] = useState('Asia/Kolkata');

  useEffect(() => {
    if (mode !== 'world-clock') return;
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, [mode]);

  if (mode === 'world-clock') {
    return (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {WORLD_TIMEZONES.map((tz) => (
          <div key={tz} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
            <p className="text-xs font-medium text-[var(--text-muted)]">{tz}</p>
            <p className="mt-1 font-mono text-sm font-semibold tabular-nums">
              {formatInTimezone(now, tz)}
            </p>
          </div>
        ))}
      </div>
    );
  }

  const parsedDate = new Date(isoInput);
  const valid = !Number.isNaN(parsedDate.getTime());

  return (
    <div className="space-y-4">
      <Panel title="Date / Time">
        <input
          type="datetime-local"
          value={isoInput}
          onChange={(e) => setIsoInput(e.target.value)}
          className={INPUT_CLASS}
        />
        {mode === 'timezone-converter' && (
          <Grid2 className="mt-3">
            <SelectField
              label="Reference Zone"
              value={fromTz}
              onChange={setFromTz}
              options={WORLD_TIMEZONES.map((z) => ({ id: z, label: z }))}
            />
            <SelectField
              label="Target Zone"
              value={toTz}
              onChange={setToTz}
              options={WORLD_TIMEZONES.map((z) => ({ id: z, label: z }))}
            />
          </Grid2>
        )}
      </Panel>
      {!valid ? (
        <ErrorCallout message="Choose a valid date and time." />
      ) : (
        <StatGrid
          items={
            mode === 'relative-time'
              ? [
                  { label: 'Relative to now', value: relativeTimeFromNow(parsedDate) },
                  { label: 'ISO-8601', value: parsedDate.toISOString() },
                ]
              : mode === 'iso-8601-formatter'
                ? [
                    { label: 'ISO-8601 UTC', value: parsedDate.toISOString() },
                    { label: 'Date only', value: parsedDate.toISOString().slice(0, 10) },
                    { label: 'Unix seconds', value: String(Math.floor(parsedDate.getTime() / 1000)) },
                  ]
                : [
                    { label: fromTz, value: formatInTimezone(parsedDate, fromTz) },
                    { label: toTz, value: formatInTimezone(parsedDate, toTz) },
                  ]
          }
        />
      )}
    </div>
  );
};

const CountdownView: React.FC<{ isPomodoro: boolean }> = ({ isPomodoro }) => {
  const [minutes, setMinutes] = useState(isPomodoro ? 25 : 5);
  const [remainingSec, setRemainingSec] = useState(isPomodoro ? 25 * 60 : 5 * 60);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    if (!running) return;
    const id = window.setInterval(() => {
      setRemainingSec((prev) => {
        if (prev <= 1) {
          setRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [running]);

  return (
    <div className="space-y-4">
      <Panel title={isPomodoro ? 'Pomodoro Session' : 'Countdown Timer'}>
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="font-mono text-4xl font-semibold tabular-nums">
            {formatSecondsHms(remainingSec)}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isPomodoro ? (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    setMinutes(25);
                    setRemainingSec(25 * 60);
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs"
                >
                  Focus (25m)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setRunning(false);
                    setMinutes(5);
                    setRemainingSec(5 * 60);
                  }}
                  className="rounded-lg border border-[var(--border-subtle)] px-3 py-1.5 text-xs"
                >
                  Break (5m)
                </button>
              </>
            ) : (
              <NumberField
                label="Minutes"
                value={minutes}
                onChange={(m) => {
                  setRunning(false);
                  setMinutes(m);
                  setRemainingSec(Math.max(1, m) * 60);
                }}
                min={1}
                max={360}
              />
            )}
            <PrimaryButton
              onClick={() => setRunning((r) => !r)}
              icon={running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            >
              {running ? 'Pause' : 'Start'}
            </PrimaryButton>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setRemainingSec(minutes * 60);
              }}
              className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </Panel>
    </div>
  );
};

const StopwatchView: React.FC = () => {
  const [elapsedMs, setElapsedMs] = useState(0);
  const [running, setRunning] = useState(false);
  const [laps, setLaps] = useState<number[]>([]);
  const lastTickRef = useRef<number>(0);

  useEffect(() => {
    if (!running) return;
    lastTickRef.current = performance.now();
    const id = window.setInterval(() => {
      const now = performance.now();
      setElapsedMs((prev) => prev + (now - lastTickRef.current));
      lastTickRef.current = now;
    }, 50);
    return () => window.clearInterval(id);
  }, [running]);

  const fmt = (ms: number) => {
    const mins = Math.floor(ms / 60_000);
    const secs = Math.floor((ms % 60_000) / 1000);
    const centis = Math.floor((ms % 1000) / 10);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(centis).padStart(2, '0')}`;
  };

  return (
    <div className="space-y-4">
      <Panel title="Stopwatch">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="font-mono text-4xl font-semibold tabular-nums">{fmt(elapsedMs)}</div>
          <div className="flex gap-2">
            <PrimaryButton
              onClick={() => setRunning((r) => !r)}
              icon={running ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
            >
              {running ? 'Stop' : 'Start'}
            </PrimaryButton>
            <button
              type="button"
              disabled={!running}
              onClick={() => setLaps((prev) => [elapsedMs, ...prev])}
              className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs disabled:opacity-40"
            >
              Lap
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setElapsedMs(0);
                setLaps([]);
              }}
              className="rounded-lg border border-[var(--border-subtle)] px-3 py-2 text-xs"
            >
              Reset
            </button>
          </div>
        </div>
      </Panel>
      {laps.length > 0 && (
        <Panel title="Laps">
          <div className="divide-y divide-[var(--border-subtle)] font-mono text-xs tabular-nums">
            {laps.map((l, i) => (
              <div key={i} className="flex justify-between py-1.5">
                <span>Lap {laps.length - i}</span>
                <span>{fmt(l)}</span>
              </div>
            ))}
          </div>
        </Panel>
      )}
    </div>
  );
};

const FIRST_NAMES = ['Ada', 'Linus', 'Grace', 'Alan', 'Margaret', 'Ken', 'Barbara', 'Donald', 'Radia', 'Tim'];
const LAST_NAMES = ['Lovelace', 'Torvalds', 'Hopper', 'Turing', 'Hamilton', 'Thompson', 'Liskov', 'Knuth', 'Perlman', 'Berners-Lee'];

function secureRandInt(min: number, max: number): number {
  const span = max - min + 1;
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return min + (arr[0] % span);
}

const RandomSuiteView: React.FC<{
  mode: 'dice-roller' | 'random-number' | 'random-picker' | 'random-color' | 'random-name';
}> = ({ mode }) => {
  const [sides, setSides] = useState(6);
  const [diceCount, setDiceCount] = useState(2);
  const [min, setMin] = useState(1);
  const [max, setMax] = useState(100);
  const [itemsRaw, setItemsRaw] = useState('Pizza\nRamen\nTacos\nSushi\nSalad');
  const [output, setOutput] = useState<string>('');
  const [colorHex, setColorHex] = useState('#2563EB');

  const roll = () => {
    if (mode === 'dice-roller') {
      const rolls = Array.from({ length: Math.min(20, Math.max(1, diceCount)) }, () => secureRandInt(1, sides));
      setOutput(`Rolls: ${rolls.join(', ')} (Total: ${rolls.reduce((a, b) => a + b, 0)})`);
    } else if (mode === 'random-number') {
      const lo = Math.min(min, max);
      const hi = Math.max(min, max);
      setOutput(String(secureRandInt(lo, hi)));
    } else if (mode === 'random-picker') {
      const list = itemsRaw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
      setOutput(list.length === 0 ? '(add items)' : list[secureRandInt(0, list.length - 1)]);
    } else if (mode === 'random-color') {
      const arr = new Uint8Array(3);
      crypto.getRandomValues(arr);
      const hex = `#${Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase()}`;
      setColorHex(hex);
      setOutput(hex);
    } else {
      const list = Array.from({ length: 5 }, () => {
        const f = FIRST_NAMES[secureRandInt(0, FIRST_NAMES.length - 1)];
        const l = LAST_NAMES[secureRandInt(0, LAST_NAMES.length - 1)];
        return `${f} ${l}`;
      });
      setOutput(list.join('\n'));
    }
  };

  useEffect(() => {
    roll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode]);

  return (
    <div className="space-y-4">
      <Panel
        title="Random generator (crypto.getRandomValues)"
        actions={
          <PrimaryButton onClick={roll} icon={<Dices className="h-3.5 w-3.5" />}>
            Generate
          </PrimaryButton>
        }
      >
        {mode === 'dice-roller' && (
          <Grid2>
            <NumberField label="Dice count" value={diceCount} onChange={setDiceCount} min={1} max={20} />
            <SelectField
              label="Die type"
              value={String(sides)}
              onChange={(v) => setSides(Number(v))}
              options={[4, 6, 8, 10, 12, 20, 100].map((s) => ({ id: String(s), label: `d${s}` }))}
            />
          </Grid2>
        )}
        {mode === 'random-number' && (
          <Grid2>
            <NumberField label="Minimum" value={min} onChange={setMin} />
            <NumberField label="Maximum" value={max} onChange={setMax} />
          </Grid2>
        )}
        {mode === 'random-picker' && (
          <Field label="Options (one per line)">
            <textarea value={itemsRaw} onChange={(e) => setItemsRaw(e.target.value)} rows={5} className={INPUT_CLASS} />
          </Field>
        )}
      </Panel>

      <Panel title="Result" actions={<CopyButton text={output} />}>
        {mode === 'random-color' && (
          <div className="mb-3 h-16 w-full rounded-lg border border-[var(--border-subtle)]" style={{ backgroundColor: colorHex }} />
        )}
        <CodeBlock code={output} />
      </Panel>
    </div>
  );
};

const QrGeneratorView: React.FC<{ mode: 'qr-generator' | 'vcard-qr' | 'wifi-qr' }> = ({ mode }) => {
  const [text, setText] = useState('https://varun2616.github.io/local-kit/');
  const [ssid, setSsid] = useState('Studio-WiFi');
  const [wifiPass, setWifiPass] = useState('correct-horse-battery-staple');
  const [enc, setEnc] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [hidden, setHidden] = useState(false);
  const [firstName, setFirstName] = useState('Ada');
  const [lastName, setLastName] = useState('Lovelace');
  const [org, setOrg] = useState('Analytical Engine Lab');
  const [phone, setPhone] = useState('+1-555-0100');
  const [email, setEmail] = useState('ada@example.org');
  const [dataUrl, setDataUrl] = useState('');
  const [svg, setSvg] = useState('');
  const [error, setError] = useState('');

  const payload = useMemo(() => {
    try {
      if (mode === 'wifi-qr') return buildWifiQrPayload({ ssid, password: wifiPass, encryption: enc, hidden });
      if (mode === 'vcard-qr') return buildVcardPayload({ firstName, lastName, org, phone, email });
      return text;
    } catch {
      return '';
    }
  }, [mode, text, ssid, wifiPass, enc, hidden, firstName, lastName, org, phone, email]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!payload.trim()) {
        setDataUrl('');
        setSvg('');
        return;
      }
      try {
        const [png, svgStr] = await Promise.all([generateQrDataUrl(payload), generateQrSvg(payload)]);
        if (!cancelled) {
          setDataUrl(png);
          setSvg(svgStr);
          setError('');
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : 'QR generation failed');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [payload]);

  return (
    <div className="space-y-4">
      <Panel title="QR content">
        {mode === 'qr-generator' && (
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} className={INPUT_CLASS} />
        )}
        {mode === 'wifi-qr' && (
          <Grid2>
            <TextField label="Network SSID" value={ssid} onChange={setSsid} />
            <TextField label="Password" value={wifiPass} onChange={setWifiPass} />
            <SelectField
              label="Security"
              value={enc}
              onChange={(v) => setEnc(v as typeof enc)}
              options={[
                { id: 'WPA', label: 'WPA / WPA2 / WPA3' },
                { id: 'WEP', label: 'WEP' },
                { id: 'nopass', label: 'Open (no password)' },
              ]}
            />
            <div className="flex items-end pb-1">
              <Toggle label="Hidden network" checked={hidden} onChange={setHidden} />
            </div>
          </Grid2>
        )}
        {mode === 'vcard-qr' && (
          <Grid2>
            <TextField label="First name" value={firstName} onChange={setFirstName} />
            <TextField label="Last name" value={lastName} onChange={setLastName} />
            <TextField label="Organization" value={org} onChange={setOrg} />
            <TextField label="Phone" value={phone} onChange={setPhone} />
            <TextField label="Email" value={email} onChange={setEmail} />
          </Grid2>
        )}
      </Panel>

      {error && <ErrorCallout message={error} />}

      {dataUrl && (
        <Panel
          title="Generated QR Code"
          actions={
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => downloadBlobImmediate(svg, 'qr-code.svg', 'image/svg+xml')}
                className="rounded-md border border-[var(--border-subtle)] px-2.5 py-1 text-xs"
              >
                Download SVG
              </button>
              <a
                href={dataUrl}
                download="qr-code.png"
                className="rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-[var(--accent-contrast)]"
              >
                Download PNG
              </a>
            </div>
          }
        >
          <div className="flex justify-center rounded-lg bg-white p-6">
            <img src={dataUrl} alt="QR Code" className="h-56 w-56" />
          </div>
        </Panel>
      )}
    </div>
  );
};

const QrScannerView: React.FC = () => {
  const [files, setFiles] = useState<File[]>([]);
  const [decoded, setDecoded] = useState<string | null>(null);
  const [error, setError] = useState('');

  const handleFiles = async (next: File[]) => {
    setFiles(next);
    setDecoded(null);
    setError('');
    if (next.length === 0) return;
    try {
      const url = URL.createObjectURL(next[0]);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error('Could not decode image.'));
        el.src = url;
      });
      URL.revokeObjectURL(url);
      const canvas = document.createElement('canvas');
      canvas.width = img.naturalWidth;
      canvas.height = img.naturalHeight;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height);
      canvas.width = 0;
      canvas.height = 0;
      const result = await scanQrFromImageData(data);
      if (!result) setError('No QR code detected in that image.');
      else setDecoded(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Scan failed');
    }
  };

  return (
    <div className="space-y-4">
      <FileDropzone files={files} onFilesChange={handleFiles} accept="image/*" label="Drop an image containing a QR code" />
      {error && <ErrorCallout message={error} />}
      {decoded !== null && (
        <Panel title="Decoded QR payload" actions={<CopyButton text={decoded} />}>
          <CodeBlock code={decoded} />
        </Panel>
      )}
    </div>
  );
};

const BarcodeView: React.FC<{ mode: 'barcode-generator' | 'ean-barcode' | 'upc-barcode' }> = ({ mode }) => {
  const [format, setFormat] = useState<'CODE128' | 'EAN13' | 'UPC' | 'CODE39'>(
    mode === 'ean-barcode' ? 'EAN13' : mode === 'upc-barcode' ? 'UPC' : 'CODE128'
  );
  const [value, setValue] = useState(
    mode === 'ean-barcode' ? '5901234123457' : mode === 'upc-barcode' ? '012345678905' : 'LOCALKIT-2026'
  );
  const [error, setError] = useState('');
  const svgRef = useRef<SVGSVGElement>(null);

  useEffect(() => {
    if (!svgRef.current) return;
    renderBarcodeSvg(svgRef.current, value, format)
      .then(() => setError(''))
      .catch((e) => setError(e instanceof Error ? e.message : 'Invalid barcode value'));
  }, [value, format]);

  return (
    <div className="space-y-4">
      <Panel title="Barcode data">
        <Grid2>
          <TextField label="Value" value={value} onChange={setValue} mono />
          {mode === 'barcode-generator' && (
            <SelectField
              label="Symbology"
              value={format}
              onChange={(v) => setFormat(v as typeof format)}
              options={[
                { id: 'CODE128', label: 'CODE128 (alphanumeric)' },
                { id: 'EAN13', label: 'EAN-13 (13 digits)' },
                { id: 'UPC', label: 'UPC-A (12 digits)' },
                { id: 'CODE39', label: 'CODE39' },
              ]}
            />
          )}
        </Grid2>
      </Panel>
      {error && <ErrorCallout message={error} />}
      <Panel
        title="Rendered Barcode"
        actions={
          <button
            type="button"
            onClick={() => {
              if (!svgRef.current) return;
              downloadBlobImmediate(svgRef.current.outerHTML, `barcode-${format.toLowerCase()}.svg`, 'image/svg+xml');
            }}
            className="rounded-md bg-[var(--accent)] px-2.5 py-1 text-xs font-medium text-[var(--accent-contrast)]"
          >
            Download SVG
          </button>
        }
      >
        <div className="flex justify-center rounded-lg bg-white p-4 overflow-x-auto">
          <svg ref={svgRef} />
        </div>
      </Panel>
    </div>
  );
};
