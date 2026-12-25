import type { DateKey, Habit, Tables } from '@/types';

import { addDays, range, weekdayOf } from './date';
import { alive, habitLogId, itemsByDate } from './day';

export const isScheduled = (habit: Habit, date: DateKey) =>
  date >= habit.startDate && habit.weekdays.includes(weekdayOf(date));

export function habitCount(logs: Tables['habitLogs'], habitId: string, date: DateKey): number {
  const log = logs[habitLogId(habitId, date)];
  return log && !log.deletedAt ? log.count : 0;
}

export const habitMet = (habit: Habit, logs: Tables['habitLogs'], date: DateKey) =>
  habitCount(logs, habit.id, date) >= habit.target;

/** Consecutive scheduled days met. Today only counts once it is done; it never breaks a streak. */
export function habitStreak(habit: Habit, logs: Tables['habitLogs'], today: DateKey): number {
  let streak = 0;
  let date = today;
  if (!isScheduled(habit, date) || !habitMet(habit, logs, date)) date = addDays(date, -1);
  while (date >= habit.startDate) {
    if (isScheduled(habit, date)) {
      if (!habitMet(habit, logs, date)) break;
      streak++;
    }
    date = addDays(date, -1);
  }
  return streak;
}

export function habitRate(
  habit: Habit,
  logs: Tables['habitLogs'],
  today: DateKey,
  days = 30,
): number | null {
  const scheduled = range(addDays(today, -(days - 1)), days).filter(
    (d) => isScheduled(habit, d) && (d !== today || habitMet(habit, logs, d)),
  );
  if (!scheduled.length) return null;
  return scheduled.filter((d) => habitMet(habit, logs, d)).length / scheduled.length;
}

/** Heat level 0–4 for one habit on one day. */
export function habitLevel(habit: Habit, logs: Tables['habitLogs'], date: DateKey): number {
  const count = habitCount(logs, habit.id, date);
  return count === 0 ? 0 : Math.max(1, Math.round((Math.min(count, habit.target) / habit.target) * 4));
}

export type DayStat = {
  date: DateKey;
  total: number;
  done: number;
  byCategory: Record<string, number>;
  habitsDue: number;
  habitsMet: number;
  focusSeconds: number;
};

export function dayStats(tables: Tables, dates: DateKey[]): DayStat[] {
  const items = itemsByDate(tables, dates);
  const habits = alive(tables.habits);
  const focus: Record<DateKey, number> = {};
  for (const s of alive(tables.focusSessions)) focus[s.date] = (focus[s.date] ?? 0) + s.seconds;

  return dates.map((date) => {
    const list = items[date] ?? [];
    const byCategory: Record<string, number> = {};
    for (const item of list) {
      if (item.done) byCategory[item.task.categoryId] = (byCategory[item.task.categoryId] ?? 0) + 1;
    }
    const due = habits.filter((h) => isScheduled(h, date));
    return {
      date,
      total: list.length,
      done: list.filter((i) => i.done).length,
      byCategory,
      habitsDue: due.length,
      habitsMet: due.filter((h) => habitMet(h, tables.habitLogs, date)).length,
      focusSeconds: focus[date] ?? 0,
    };
  });
}

/** Everything finished that day, as one number for the activity heatmap. */
export const activityOf = (s: DayStat) => s.done + s.habitsMet + Math.round(s.focusSeconds / 1800);

export function activityLevel(value: number): number {
  if (value <= 0) return 0;
  return value <= 1 ? 1 : value <= 3 ? 2 : value <= 6 ? 3 : 4;
}

/** Days in a row with something finished, ending today or yesterday. */
export function activeStreak(stats: DayStat[]): number {
  let streak = 0;
  for (let i = stats.length - 1; i >= 0; i--) {
    if (activityOf(stats[i]!) > 0) streak++;
    else if (i !== stats.length - 1) break;
  }
  return streak;
}

export function goalProgress(
  tables: Pick<Tables, 'milestones' | 'tasks'>,
  goalId: string,
): { done: number; total: number; ratio: number } {
  const steps = alive(tables.milestones).filter((m) => m.goalId === goalId);
  const units = steps.length
    ? steps.map((m) => !!m.doneAt)
    : alive(tables.tasks)
        .filter((t) => t.goalId === goalId && !t.recurrence)
        .map((t) => !!t.doneAt);
  const done = units.filter(Boolean).length;
  return { done, total: units.length, ratio: units.length ? done / units.length : 0 };
}
