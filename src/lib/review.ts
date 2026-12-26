import type { CategoryColor } from '@/theme/tokens';
import type { DateKey, Mood, Tables } from '@/types';

import { addDays, addMonths, diffDays, range, startOfWeek, toKey } from './date';
import { alive, itemsByDate, occurrenceId } from './day';
import { activityLevel, activityOf, dayStats } from './stats';
import { buildStrip, type Strip } from './strip';

export type Span = 'week' | 'month';

export type ReviewDay = { date: DateKey; mood: Mood | null; level: number; strip: Strip; future: boolean };

export type Review = {
  from: DateKey;
  to: DateKey;
  days: ReviewDay[];
  /** Days of the first week that belong to the month before. */
  lead: number;
  done: number;
  total: number;
  /** Finished in the period before, when anything was planned then. */
  doneBefore: number | null;
  /** Still going on: it is compared with as many days of the period before. */
  partial: boolean;
  focusMinutes: number;
  /** 0–1, or `null` when no habit was due. */
  habits: number | null;
  /** Most common weather; ties go to the brighter one. */
  mood: Mood | null;
  categories: { id: string; name: string; color: CategoryColor; count: number }[];
  /** Goal steps finished in the period. */
  steps: { id: string; title: string; goal: string }[];
  good: { date: DateKey; text: string }[];
};

export function spanOf(span: Span, date: DateKey, weekStart: 0 | 1): { from: DateKey; to: DateKey } {
  const from = span === 'week' ? startOfWeek(date, weekStart) : `${date.slice(0, 7)}-01`;
  return { from, to: span === 'week' ? addDays(from, 6) : addDays(addMonths(from, 1), -1) };
}

export function buildReview(tables: Tables, span: Span, date: DateKey, weekStart: 0 | 1, today: DateKey): Review {
  const { from, to } = spanOf(span, date, weekStart);
  const dates = range(from, diffDays(from, to) + 1);
  // What is planned for the days still ahead says nothing about how the week went.
  const stats = dayStats(tables, dates.filter((d) => d <= today));
  const statOf = new Map(stats.map((s) => [s.date, s]));
  const items = itemsByDate(tables, dates);
  const sessions = alive(tables.focusSessions);
  const sum = (pick: (s: (typeof stats)[number]) => number) => stats.reduce((n, s) => n + pick(s), 0);

  const days = dates.map((d): ReviewDay => {
    const reflection = tables.reflections[d];
    const list = items[d]!;
    return {
      date: d,
      mood: reflection && !reflection.deletedAt ? reflection.mood : null,
      level: statOf.has(d) ? activityLevel(activityOf(statOf.get(d)!)) : 0,
      strip: buildStrip(list, tables.categories, {
        focus: sessions.filter((s) => s.date === d),
        doneTimes: Object.fromEntries(list.map((i) => [i.key, tables.occurrences[occurrenceId(i.task.id, d)]?.doneAt ?? null])),
      }),
      future: d > today,
    };
  });

  const counts: Record<string, number> = {};
  for (const s of stats) for (const [id, n] of Object.entries(s.byCategory)) counts[id] = (counts[id] ?? 0) + n;
  const moods = days.flatMap((d) => (d.mood ? [d.mood] : []));
  const often = (m: Mood) => moods.filter((x) => x === m).length;

  const partial = today >= from && today < to;
  const before = spanOf(span, addDays(from, -1), weekStart);
  const past = dayStats(tables, range(before.from, Math.min(diffDays(before.from, before.to) + 1, partial ? stats.length : Infinity)));
  const planned = sum((s) => s.habitsDue);
  const inside = (iso: string | null) => {
    if (!iso) return false;
    const key = toKey(new Date(iso));
    return key >= from && key <= to;
  };

  return {
    from,
    to,
    days,
    lead: diffDays(startOfWeek(from, weekStart), from),
    done: sum((s) => s.done),
    total: sum((s) => s.total),
    doneBefore: past.some((s) => s.total) ? past.reduce((n, s) => n + s.done, 0) : null,
    partial,
    focusMinutes: Math.round(sum((s) => s.focusSeconds) / 60),
    habits: planned ? sum((s) => s.habitsMet) / planned : null,
    mood: ([5, 4, 3, 2, 1] as const).reduce<Mood | null>(
      (best, m) => (often(m) > (best ? often(best) : 0) ? m : best),
      null,
    ),
    categories: Object.entries(counts)
      .map(([id, count]) => ({ id, count, name: tables.categories[id]?.name ?? '–', color: tables.categories[id]?.color ?? 'periwinkle' }))
      .sort((a, b) => b.count - a.count),
    steps: alive(tables.milestones)
      .filter((m) => inside(m.doneAt))
      .map((m) => ({ id: m.id, title: m.title, goal: tables.goals[m.goalId]?.title ?? '' })),
    good: days.flatMap((d) => {
      const r = tables.reflections[d.date];
      return r && !r.deletedAt && r.good.trim() ? [{ date: d.date, text: r.good.trim() }] : [];
    }),
  };
}
