import type { DateKey, DayItem, ExternalEvent, Minutes, Tables, Task } from '@/types';

import { addDays } from './date';
import { nextOccurrence, occursOn } from './recurrence';

export const occurrenceId = (taskId: string, date: DateKey) => `${taskId}_${date}`;
export const habitLogId = (habitId: string, date: DateKey) => `${habitId}_${date}`;

export function alive<T extends { deletedAt: string | null }>(table: Record<string, T>): T[] {
  return Object.values(table).filter((row) => !row.deletedAt);
}

export const byOrder = <T extends { order: number; id: string }>(a: T, b: T) =>
  a.order - b.order || (a.id < b.id ? -1 : 1);

export function resolveItem(
  task: Task,
  date: DateKey,
  occurrences: Tables['occurrences'],
): DayItem | null {
  if (task.deletedAt || !task.date) return null;
  if (!task.recurrence) {
    if (task.date !== date) return null;
    return {
      key: task.id,
      task,
      date,
      done: !!task.doneAt,
      start: task.start,
      duration: task.duration,
      repeating: false,
      stepsDone: task.stepsDone,
    };
  }
  if (!occursOn(task.recurrence, task.date, date)) return null;
  const own = occurrences[occurrenceId(task.id, date)];
  const change = own && !own.deletedAt ? own : undefined;
  if (change?.skipped) return null;
  return {
    key: occurrenceId(task.id, date),
    task,
    date,
    done: !!change?.doneAt,
    start: change?.start ?? task.start,
    duration: change?.duration ?? task.duration,
    repeating: true,
    stepsDone: change?.stepsDone ?? [],
  };
}

/** Timed items first in clock order, then the rest in list order. */
export function compareItems(a: DayItem, b: DayItem): number {
  if (a.start !== null && b.start !== null) return a.start - b.start || byOrder(a.task, b.task);
  if (a.start !== null) return -1;
  if (b.start !== null) return 1;
  return byOrder(a.task, b.task);
}

type TaskTables = Pick<Tables, 'tasks' | 'occurrences'>;

export function itemsOn(tables: TaskTables, date: DateKey): DayItem[] {
  const items: DayItem[] = [];
  for (const task of Object.values(tables.tasks)) {
    const item = resolveItem(task, date, tables.occurrences);
    if (item) items.push(item);
  }
  return items.sort(compareItems);
}

export function itemsByDate(tables: TaskTables, dates: DateKey[]): Record<DateKey, DayItem[]> {
  const result: Record<DateKey, DayItem[]> = Object.fromEntries(dates.map((d) => [d, []]));
  const first = dates[0];
  const last = dates[dates.length - 1];
  if (!first || !last) return result;
  for (const task of Object.values(tables.tasks)) {
    if (task.deletedAt || !task.date || task.date > last) continue;
    if (!task.recurrence) {
      const item = resolveItem(task, task.date, tables.occurrences);
      if (item) result[task.date]?.push(item);
      continue;
    }
    for (const date of dates) {
      const item = resolveItem(task, date, tables.occurrences);
      if (item) result[date]!.push(item);
    }
  }
  for (const list of Object.values(result)) list.sort(compareItems);
  return result;
}

/** One-off tasks from earlier days that were never finished. */
export function overdueItems(tables: TaskTables, today: DateKey): DayItem[] {
  return alive(tables.tasks)
    .filter((t) => !t.recurrence && !t.doneAt && t.date !== null && t.date < today)
    .map((t) => resolveItem(t, t.date!, tables.occurrences)!)
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : compareItems(a, b)));
}

export type Placed<T> = { item: T; column: number; columns: number };

/** Lays overlapping blocks side by side; each cluster shares one column count. */
export function layoutBlocks<T extends { start: Minutes; duration: Minutes }>(
  blocks: T[],
): Placed<T>[] {
  const sorted = [...blocks].sort((a, b) => a.start - b.start || b.duration - a.duration);
  const placed: Placed<T>[] = [];
  let cluster: Placed<T>[] = [];
  let columnEnds: number[] = [];
  let clusterEnd = -1;

  const flush = () => {
    for (const p of cluster) p.columns = columnEnds.length;
    placed.push(...cluster);
    cluster = [];
    columnEnds = [];
  };

  for (const item of sorted) {
    if (item.start >= clusterEnd) flush();
    const end = item.start + Math.max(item.duration, 20);
    let column = columnEnds.findIndex((e) => e <= item.start);
    if (column === -1) column = columnEnds.length;
    columnEnds[column] = end;
    clusterEnd = Math.max(cluster.length ? clusterEnd : 0, end);
    cluster.push({ item, column, columns: 1 });
  }
  flush();
  return placed;
}

export type Slot = { start: Minutes; end: Minutes };

/** Gaps inside working hours once timed items and calendar events are taken out. */
export function freeSlots(
  items: Pick<DayItem, 'start' | 'duration'>[],
  events: Pick<ExternalEvent, 'start' | 'duration'>[],
  from: Minutes,
  to: Minutes,
): Slot[] {
  const busy = [...items, ...events]
    .filter((b): b is { start: number; duration: number } => b.start !== null)
    .map((b) => ({ start: b.start, end: b.start + b.duration }))
    .sort((a, b) => a.start - b.start);
  const slots: Slot[] = [];
  let cursor = from;
  for (const b of busy) {
    if (b.start > cursor) slots.push({ start: cursor, end: Math.min(b.start, to) });
    cursor = Math.max(cursor, b.end);
    if (cursor >= to) break;
  }
  if (cursor < to) slots.push({ start: cursor, end: to });
  return slots.filter((s) => s.end - s.start >= 15);
}

/** The day to open a task on when none is given: its latest occurrence, else its first one to come. */
export function itemToOpen(task: Task, today: DateKey, occurrences: Tables['occurrences']): DayItem {
  if (task.recurrence && task.date) {
    for (let date = today, i = 0; date >= task.date && i < 400; date = addDays(date, -1), i++) {
      const item = resolveItem(task, date, occurrences);
      if (item) return item;
    }
    const next = nextOccurrence(task.recurrence, task.date, today);
    const item = next && resolveItem(task, next, occurrences);
    if (item) return item;
  }
  return {
    key: task.id,
    task,
    date: task.date ?? today,
    done: !!task.doneAt,
    start: task.start,
    duration: task.duration,
    repeating: !!task.recurrence,
    stepsDone: task.stepsDone,
  };
}
