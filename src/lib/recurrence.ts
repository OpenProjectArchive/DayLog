import type { DateKey, Recurrence } from '@/types';

import { addDays, diffDays, fromKey, startOfWeek, weekdayOf } from './date';

export function occursOn(rule: Recurrence, first: DateKey, date: DateKey): boolean {
  if (date < first || (rule.until && date > rule.until)) return false;
  const interval = Math.max(1, rule.interval);

  if (rule.freq === 'daily') return diffDays(first, date) % interval === 0;

  if (rule.freq === 'weekly') {
    const days = rule.weekdays.length ? rule.weekdays : [weekdayOf(first)];
    if (!days.includes(weekdayOf(date))) return false;
    const weeks = diffDays(startOfWeek(first, 1), startOfWeek(date, 1)) / 7;
    return weeks % interval === 0;
  }

  const a = fromKey(first);
  const b = fromKey(date);
  const months = (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth();
  if (months % interval !== 0) return false;
  // A rule for the 31st lands on the last day of shorter months.
  const lastDay = new Date(b.getFullYear(), b.getMonth() + 1, 0).getDate();
  return b.getDate() === Math.min(a.getDate(), lastDay);
}

export function nextOccurrence(rule: Recurrence, first: DateKey, from: DateKey): DateKey | null {
  let date = from < first ? first : from;
  for (let i = 0; i < 800; i++, date = addDays(date, 1)) {
    if (rule.until && date > rule.until) return null;
    if (occursOn(rule, first, date)) return date;
  }
  return null;
}
