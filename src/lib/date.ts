import type { DateKey, Minutes } from '@/types';

const pad = (n: number) => String(n).padStart(2, '0');

export function toKey(date: Date): DateKey {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Noon, so that daylight-saving shifts never move the date. */
export function fromKey(key: DateKey): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, m! - 1, d!, 12);
}

export const todayKey = () => toKey(new Date());

export function addDays(key: DateKey, days: number): DateKey {
  const date = fromKey(key);
  date.setDate(date.getDate() + days);
  return toKey(date);
}

/** Keeps the day of month where possible: Jan 31 + 1 month is Feb 28 or 29. */
export function addMonths(key: DateKey, months: number): DateKey {
  const [y, m, d] = key.split('-').map(Number);
  const first = new Date(y!, m! - 1 + months, 1, 12);
  const last = new Date(first.getFullYear(), first.getMonth() + 1, 0).getDate();
  first.setDate(Math.min(d!, last));
  return toKey(first);
}

export function diffDays(from: DateKey, to: DateKey): number {
  return Math.round((fromKey(to).getTime() - fromKey(from).getTime()) / 86_400_000);
}

export const weekdayOf = (key: DateKey) => fromKey(key).getDay();

export function startOfWeek(key: DateKey, weekStart: 0 | 1): DateKey {
  return addDays(key, -((weekdayOf(key) - weekStart + 7) % 7));
}

export function range(from: DateKey, count: number): DateKey[] {
  return Array.from({ length: count }, (_, i) => addDays(from, i));
}

export const weekOf = (key: DateKey, weekStart: 0 | 1) => range(startOfWeek(key, weekStart), 7);

/** Whole weeks covering the month: 28, 35 or 42 days. */
export function monthGrid(key: DateKey, weekStart: 0 | 1): DateKey[] {
  const first = `${key.slice(0, 7)}-01`;
  const start = startOfWeek(first, weekStart);
  const end = addDays(addMonths(first, 1), -1);
  const days = diffDays(start, end) + 1;
  return range(start, Math.ceil(days / 7) * 7);
}

export const sameMonth = (a: DateKey, b: DateKey) => a.slice(0, 7) === b.slice(0, 7);

export function nowMinutes(date = new Date()): Minutes {
  return date.getHours() * 60 + date.getMinutes();
}

export function dateAt(key: DateKey, minutes: Minutes): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y!, m! - 1, d!, 0, minutes);
}

export const clock = (minutes: Minutes) => {
  const m = ((minutes % 1440) + 1440) % 1440;
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
};

export const snap = (minutes: Minutes, step = 15) => Math.round(minutes / step) * step;
export const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));
