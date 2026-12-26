import type { DateKey, Minutes, Tables } from '@/types';

import { alive, resolveItem } from './day';

/** A finished task the focus timer was used for: how long it was meant to take, and how long it took. */
export type Effort = { title: string; categoryId: string; date: DateKey; planned: Minutes; actual: Minutes };

export type Comparison = { key: string; count: number; planned: Minutes; actual: Minutes; ratio: number };

type EffortTables = Pick<Tables, 'tasks' | 'occurrences' | 'focusSessions'>;

export function efforts(tables: EffortTables): Effort[] {
  const spent = new Map<string, { taskId: string; date: DateKey; seconds: number }>();
  for (const s of alive(tables.focusSessions)) {
    const task = s.taskId ? tables.tasks[s.taskId] : undefined;
    if (!task || task.deletedAt || !task.date) continue;
    // A repeating task is a new piece of work each day; any other may be spread over several.
    const date = task.recurrence ? s.date : task.date;
    const key = `${task.id}_${date}`;
    const sum = spent.get(key) ?? { taskId: task.id, date, seconds: 0 };
    sum.seconds += s.seconds;
    spent.set(key, sum);
  }
  return [...spent.values()].flatMap(({ taskId, date, seconds }) => {
    const item = resolveItem(tables.tasks[taskId]!, date, tables.occurrences);
    if (!item?.done || item.duration <= 0) return [];
    return [{ title: item.task.title, categoryId: item.task.categoryId, date, planned: item.duration, actual: seconds / 60 }];
  });
}

const nameOf = (title: string) => title.normalize('NFC').trim().toLowerCase();

function compare(list: Effort[], keyOf: (e: Effort) => string, least: number): Comparison[] {
  const groups = new Map<string, Effort[]>();
  for (const e of list) groups.set(keyOf(e), [...(groups.get(keyOf(e)) ?? []), e]);
  return [...groups].flatMap(([key, group]) => {
    if (group.length < least) return [];
    const mean = (pick: (e: Effort) => number) => group.reduce((n, e) => n + pick(e), 0) / group.length;
    const planned = mean((e) => e.planned);
    const actual = mean((e) => e.actual);
    return [{ key, count: group.length, planned, actual, ratio: actual / planned }];
  });
}

/** Tasks done at least twice under one name, those furthest from their plan first. `key` is the title as last written. */
export function compareTasks(list: Effort[]): Comparison[] {
  const written = new Map([...list].sort((a, b) => a.date.localeCompare(b.date)).map((e) => [nameOf(e.title), e.title]));
  return compare(list, (e) => nameOf(e.title), 2)
    .map((c) => ({ ...c, key: written.get(c.key)! }))
    .sort((a, b) => Math.abs(Math.log(b.ratio)) - Math.abs(Math.log(a.ratio)) || b.count - a.count);
}

/** `key` is the category's id. */
export const compareCategories = (list: Effort[]) =>
  compare(list, (e) => e.categoryId, 3).sort((a, b) => b.count - a.count);

/** Under a sixth off is what anyone would call "as planned". */
export const verdict = (ratio: number): 'longer' | 'shorter' | 'same' =>
  ratio > 1.15 ? 'longer' : ratio < 0.87 ? 'shorter' : 'same';

/** What a task with this name usually takes, once it has been done and timed twice. */
export function usualTime(tables: EffortTables, title: string): { minutes: Minutes; count: number } | null {
  const same = efforts(tables).filter((e) => nameOf(e.title) === nameOf(title));
  if (!nameOf(title) || same.length < 2) return null;
  const mean = same.reduce((n, e) => n + e.actual, 0) / same.length;
  return { minutes: Math.max(5, Math.round(mean / 5) * 5), count: same.length };
}
