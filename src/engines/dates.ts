export function addDays(isoDate: string, days: number): string {
  const base = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(base.getTime())) throw new Error('Enter a valid date (YYYY-MM-DD).');
  base.setUTCDate(base.getUTCDate() + Math.trunc(days));
  return base.toISOString().slice(0, 10);
}

export function dateDifference(startIso: string, endIso: string): {
  totalDays: number;
  weeks: number;
  remainingDays: number;
  yearsApprox: number;
  monthsApprox: number;
  weekdays: number;
} {
  const a = new Date(`${startIso}T00:00:00Z`);
  const b = new Date(`${endIso}T00:00:00Z`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) {
    throw new Error('Enter valid start and end dates.');
  }
  const [lo, hi] = a <= b ? [a, b] : [b, a];
  const totalDays = Math.round((hi.getTime() - lo.getTime()) / 86_400_000);
  const weekdays = countWorkingDays(lo.toISOString().slice(0, 10), hi.toISOString().slice(0, 10));
  return {
    totalDays,
    weeks: Math.floor(totalDays / 7),
    remainingDays: totalDays % 7,
    yearsApprox: Math.round((totalDays / 365.2425) * 100) / 100,
    monthsApprox: Math.round((totalDays / 30.436875) * 10) / 10,
    weekdays,
  };
}

export function countWorkingDays(startIso: string, endIso: string): number {
  const a = new Date(`${startIso}T00:00:00Z`);
  const b = new Date(`${endIso}T00:00:00Z`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) {
    throw new Error('Enter valid start and end dates.');
  }
  const [lo, hi] = a <= b ? [new Date(a), new Date(b)] : [new Date(b), new Date(a)];
  let count = 0;
  const cursor = new Date(lo);
  while (cursor <= hi) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) count++;
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return count;
}

export function calculateAge(birthIso: string, onIso: string): {
  years: number;
  months: number;
  days: number;
  totalDays: number;
  nextBirthdayDays: number;
} {
  const birth = new Date(`${birthIso}T00:00:00Z`);
  const on = new Date(`${onIso}T00:00:00Z`);
  if (Number.isNaN(birth.getTime()) || Number.isNaN(on.getTime())) {
    throw new Error('Enter valid birth and reference dates.');
  }
  if (birth > on) throw new Error('Birth date cannot be in the future.');

  let years = on.getUTCFullYear() - birth.getUTCFullYear();
  let months = on.getUTCMonth() - birth.getUTCMonth();
  let days = on.getUTCDate() - birth.getUTCDate();

  if (days < 0) {
    const prevMonthLastDay = new Date(Date.UTC(on.getUTCFullYear(), on.getUTCMonth(), 0)).getUTCDate();
    days += prevMonthLastDay;
    months--;
  }
  if (months < 0) {
    months += 12;
    years--;
  }

  const totalDays = Math.round((on.getTime() - birth.getTime()) / 86_400_000);
  let nextBday = new Date(Date.UTC(on.getUTCFullYear(), birth.getUTCMonth(), birth.getUTCDate()));
  if (nextBday < on) {
    nextBday = new Date(Date.UTC(on.getUTCFullYear() + 1, birth.getUTCMonth(), birth.getUTCDate()));
  }
  const nextBirthdayDays = Math.round((nextBday.getTime() - on.getTime()) / 86_400_000);

  return { years, months, days, totalDays, nextBirthdayDays };
}

export function isoWeekNumber(isoDate: string): { year: number; week: number; dayOfYear: number; weekday: string } {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) throw new Error('Enter a valid date (YYYY-MM-DD).');

  const startOfYear = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const dayOfYear = Math.floor((d.getTime() - startOfYear.getTime()) / 86_400_000) + 1;

  const target = new Date(d.getTime());
  const dayNum = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const diff = (target.getTime() - firstThursday.getTime()) / 86_400_000;
  const week = 1 + Math.round((diff - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);

  const weekday = new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone: 'UTC' }).format(d);
  return { year: target.getUTCFullYear(), week, dayOfYear, weekday };
}

export function parseTimeHms(hms: string): number {
  const parts = hms.trim().split(':').map(Number);
  if (parts.some((n) => !Number.isFinite(n) || n < 0) || parts.length < 2 || parts.length > 3) {
    throw new Error('Use HH:MM or HH:MM:SS format.');
  }
  if (parts.length === 2) return parts[0] * 3600 + parts[1] * 60;
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

export function formatSecondsHms(totalSeconds: number): string {
  const sign = totalSeconds < 0 ? '-' : '';
  const abs = Math.abs(Math.round(totalSeconds));
  const h = Math.floor(abs / 3600);
  const m = Math.floor((abs % 3600) / 60);
  const s = abs % 60;
  return `${sign}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function relativeTimeFromNow(targetDate: Date, now: Date = new Date()): string {
  const diffSec = Math.round((targetDate.getTime() - now.getTime()) / 1000);
  const abs = Math.abs(diffSec);
  const suffix = diffSec >= 0 ? 'from now' : 'ago';
  if (abs < 60) return `${abs} second${abs === 1 ? '' : 's'} ${suffix}`;
  const mins = Math.round(abs / 60);
  if (mins < 60) return `${mins} minute${mins === 1 ? '' : 's'} ${suffix}`;
  const hrs = Math.round(abs / 3600);
  if (hrs < 24) return `${hrs} hour${hrs === 1 ? '' : 's'} ${suffix}`;
  const days = Math.round(abs / 86_400);
  if (days < 365) return `${days} day${days === 1 ? '' : 's'} ${suffix}`;
  const years = Math.round((days / 365.2425) * 10) / 10;
  return `${years} year${years === 1 ? '' : 's'} ${suffix}`;
}

export const WORLD_TIMEZONES = [
  'UTC',
  'America/New_York',
  'America/Chicago',
  'America/Los_Angeles',
  'Europe/London',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
] as const;

export function formatInTimezone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    timeZone,
    dateStyle: 'medium',
    timeStyle: 'medium',
    hour12: false,
  }).format(date);
}
