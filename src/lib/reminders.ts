import type { DateKey, Tables } from '@/types';

import { dateAt, range } from './date';
import { itemsByDate } from './day';

export type Reminder = { id: string; title: string; at: Date; start: number };

/** Upcoming reminders, soonest first. iOS keeps at most 64 scheduled, so the list is capped. */
export function upcomingReminders(
  tables: Pick<Tables, 'tasks' | 'occurrences'>,
  today: DateKey,
  now: Date,
  limit = 48,
): Reminder[] {
  const byDate = itemsByDate(tables, range(today, 7));
  return Object.values(byDate)
    .flat()
    .filter((i) => !i.done && i.start !== null && i.task.reminder !== null)
    .map((i) => ({
      id: `task:${i.key}`,
      title: i.task.title,
      at: dateAt(i.date, i.start! - i.task.reminder!),
      start: i.start!,
    }))
    .filter((r) => r.at > now)
    .sort((a, b) => a.at.getTime() - b.at.getTime())
    .slice(0, limit);
}
